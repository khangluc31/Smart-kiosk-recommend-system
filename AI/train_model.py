import argparse
import json
import os
import random
import re
import unicodedata
from collections import Counter
from itertools import combinations

import numpy as np
import torch

MODEL_DIR = os.getenv("MODEL_DIR", "models")
NER_DIR = os.getenv("NER_PATH", os.path.join(MODEL_DIR, "ner_model"))

LABELS = {0: "O", 1: "B-want", 2: "B-unwant", 3: "I-want", 4: "I-unwant"}
LABEL2ID = {v: k for k, v in LABELS.items()}
CONT = {LABEL2ID["B-want"]: LABEL2ID["I-want"], LABEL2ID["B-unwant"]: LABEL2ID["I-unwant"]}
TOKEN_KEYS = ("tokens", "words")
TAG_KEYS = ("labels", "tags", "ner_tags", "iob")

TRAIN_FRAC, VAL_FRAC = 0.70, 0.15


def set_seed(seed):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def parse_marked_line(line):
    tokens, labels = [], []
    for match in re.finditer(r"\[([WU]) ([^\]]+)\]|([^\[]+)", line):
        kind = match.group(1)
        segment = match.group(2) if kind else match.group(3)
        for i, token in enumerate(re.findall(r"\w+|[^\w\s]", segment)):
            tokens.append(token)
            labels.append(0 if not kind else (1 if kind == "W" else 2) + (2 if i else 0))
    if not tokens:
        raise ValueError("Empty annotated line")
    return {"text": re.sub(r"\[([WU]) ([^\]]+)\]", r"\2", line), "tokens": tokens, "labels": labels}


def generate_marked_test(source, output):
    with open(source, encoding="utf-8") as f:
        lines = [line.strip() for line in f if line.strip()]
    with open(output, "w", encoding="utf-8") as f:
        for line in lines:
            if not re.fullmatch(r"(?:\[[WU] [^\]]+\]|[^\[])+", line):
                raise ValueError(f"Malformed [W ...] / [U ...] notation: {line}")
            f.write(json.dumps(parse_marked_line(line), ensure_ascii=False) + "\n")
    print(f"Converted {len(lines)} annotated sentences to {output}")
    return output


def _norm_label(tag):
    if isinstance(tag, int) or str(tag).isdigit():
        return LABELS.get(int(tag), f"?{tag}")
    tag = str(tag).strip()
    if tag.upper() == "O":
        return "O"
    prefix, _, ent = tag.partition("-")
    return f"{prefix.upper()}-{ent.lower()}"


def spans(tags):
    out, cur = set(), None
    for i, t in enumerate(list(tags) + ["O"]):
        if cur and not (t.startswith("I-") and t[2:] == cur[0]):
            out.add((cur[0], cur[1], i))
            cur = None
        if t.startswith("B-"):
            cur = (t[2:], i)
    return out


def entity_strings(tokens, tags, kind=None):
    return {" ".join(tokens[a:b]).lower() for e, a, b in spans(tags) if kind in (None, e)}


def load_ner_data(path, drop_conflicts=True, verbose=True):
    with open(path, encoding="utf-8") as f:
        raw = f.read().strip()
    rows = json.loads(raw) if raw.startswith("[") else [json.loads(l) for l in raw.splitlines() if l.strip()]
    if isinstance(rows, dict):
        rows = next(v for v in rows.values() if isinstance(v, list))

    data, problems, seen = [], Counter(), set()
    for r in rows:
        tokens = next((r[k] for k in TOKEN_KEYS if k in r), None)
        if tokens is None and "text" in r:
            tokens = r["text"].split()
        tags = next((r[k] for k in TAG_KEYS if k in r), None)
        if tokens is None or tags is None:
            problems["missing tokens/labels"] += 1
            continue
        if len(tokens) != len(tags):
            problems["token count != label count"] += 1
            continue
        tags = [_norm_label(t) for t in tags]
        if any(t not in LABEL2ID for t in tags):
            problems["unknown label"] += 1
            continue
        for i, t in enumerate(tags):
            if t.startswith("I-") and (i == 0 or tags[i - 1][2:] != t[2:]):
                problems["orphan I- (fixed to B-)"] += 1
                tags[i] = "B-" + t[2:]
        tokens = [str(t) for t in tokens]
        key = " ".join(tokens).lower()
        if key in seen:
            problems["duplicate sentence (dropped)"] += 1
            continue
        seen.add(key)
        if drop_conflicts and entity_strings(tokens, tags, "want") & entity_strings(tokens, tags, "unwant"):
            problems["conflict: same item both want and unwant (dropped)"] += 1
            continue
        data.append((tokens, tags))

    if verbose:
        print(f"Read {len(rows)} sentences from {os.path.basename(path)}, {len(data)} usable")
        for p, c in problems.items():
            print(f"  ! {p}: {c}")
        print("  label distribution:", dict(Counter(t for _, tags in data for t in tags)))
    return data


def split_ner(data, val_frac, unseen_frac, seed):
    rng = random.Random(seed)
    names = sorted({s for t, l in data for s in entity_strings(t, l)})
    held = set(rng.sample(names, int(len(names) * unseen_frac))) if unseen_frac > 0 else set()
    unseen = [d for d in data if entity_strings(*d) & held]
    rest = [d for d in data if not entity_strings(*d) & held]
    rng.shuffle(rest)
    n_val = max(1, int(len(rest) * val_frac))
    print(f"  {len(names)} distinct item names; {len(held)} held out for val_unseen")
    return rest[n_val:], rest[:n_val], unseen


def strip_accents(s):
    s = s.replace("đ", "d").replace("Đ", "D")
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def augment(tokens, rng, p_lower, p_noaccent):
    if rng.random() < p_noaccent:
        tokens = [strip_accents(t) for t in tokens]
    if rng.random() < p_lower:
        tokens = [t.lower() for t in tokens]
    return tokens


def encode(tokenizer, batch, max_len=128):
    enc = tokenizer([t for t, _ in batch], is_split_into_words=True, truncation=True,
                    max_length=max_len, padding=True, return_tensors="pt")
    labels = []
    for i, (_, tags) in enumerate(batch):
        prev, row = None, []
        for w in enc.word_ids(batch_index=i):
            if w is None:
                row.append(-100)
            else:
                lid = LABEL2ID[tags[w]]
                row.append(CONT.get(lid, lid) if w == prev else lid)
            prev = w
        labels.append(row)
    enc["labels"] = torch.tensor(labels)
    return enc


@torch.no_grad()
def evaluate_ner(model, tokenizer, data, device, bs=64):
    model.eval()
    tp, n_pred, n_gold = Counter(), Counter(), Counter()
    loss_sum, n = 0.0, 0
    for s in range(0, len(data), bs):
        batch = data[s:s + bs]
        enc = encode(tokenizer, batch).to(device)
        out = model(**enc)
        loss_sum += out.loss.item() * len(batch)
        n += len(batch)
        pred_ids = out.logits.argmax(-1).cpu()
        for i, (tokens, gold) in enumerate(batch):
            pred, prev = ["O"] * len(tokens), None
            for j, w in enumerate(enc.word_ids(batch_index=i)):
                if w is not None and w != prev:
                    pred[w] = LABELS[int(pred_ids[i, j])]
                prev = w
            g, p = spans(gold), spans(pred)
            for e in ("want", "unwant"):
                gs, ps = {x for x in g if x[0] == e}, {x for x in p if x[0] == e}
                tp[e] += len(gs & ps)
                n_pred[e] += len(ps)
                n_gold[e] += len(gs)
    model.train()
    res = {"loss": loss_sum / max(n, 1)}
    for e in ("want", "unwant", "all"):
        t = sum(tp.values()) if e == "all" else tp[e]
        p = sum(n_pred.values()) if e == "all" else n_pred[e]
        g = sum(n_gold.values()) if e == "all" else n_gold[e]
        prec, rec = t / max(p, 1), t / max(g, 1)
        res[e] = 2 * prec * rec / max(prec + rec, 1e-9)
        if e == "all":
            res["P"], res["R"] = prec, rec
    return res


def ner_row(name, r):
    return (f"  {name:<12} loss {r['loss']:.4f} | F1 want {r['want']:.3f}  unwant {r['unwant']:.3f}  "
            f"all {r['all']:.3f}  (P {r['P']:.3f}  R {r['R']:.3f})")


def diagnose_ner(tr, va, un, history):
    print("\nOverfitting check (best epoch):")
    gap = tr["all"] - va["all"]
    print(f"  train F1 - val F1 = {gap:+.3f}  ->",
          "ok, not memorizing training sentences" if gap < 0.02 else "signs of memorizing training sentences")
    if un:
        gap2 = va["all"] - un["all"]
        print(f"  val F1 - val_unseen F1 = {gap2:+.3f}  ->",
              "generalizes to unseen items" if gap2 < 0.05 else
              "relies on memorized item names; needs more diverse item names / real sentences")
        if un["R"] < un["P"] - 0.05:
            print("  val_unseen: R below P -> model misses unseen items")
        elif un["P"] < un["R"] - 0.05:
            print("  val_unseen: P below R -> model tags spans that are not items")
    vl = [h["val_loss"] for h in history]
    if len(vl) >= 2 and vl[-1] > min(vl) * 1.2:
        print(f"  val loss rose from {min(vl):.4f} to {vl[-1]:.4f} -> overfitting; best epoch kept")


def train_ner(args):
    from transformers import (AutoModelForTokenClassification, AutoTokenizer,
                              get_linear_schedule_with_warmup)
    if args.test and args.test_marked:
        raise SystemExit("Use either --test or --test-marked, not both")
    if args.test_marked:
        args.test = generate_marked_test(args.test_marked, os.path.splitext(args.test_marked)[0] + ".jsonl")

    set_seed(args.seed)
    rng = random.Random(args.seed)
    data, seen = [], set()
    for path in args.data:
        for tokens, tags in load_ner_data(path, drop_conflicts=not args.keep_conflicts):
            key = " ".join(tokens).lower()
            if key not in seen:
                seen.add(key)
                data.append((tokens, tags))
    print(f"Total: {len(data)} sentences")
    train, val, unseen = split_ner(data, args.val, args.unseen, args.seed)
    if args.max_train:
        train = train[:args.max_train]
        val, unseen = val[:max(200, args.max_train // 5)], unseen[:max(200, args.max_train // 5)]
    train_probe = rng.sample(train, min(len(train), max(len(val), 500)))
    test = load_ner_data(args.test) if args.test else []
    print(f"train {len(train)} | val {len(val)} | val_unseen {len(unseen)} | test {len(test)} sentences")

    device = "cuda" if torch.cuda.is_available() else "cpu"
    print("device:", device)
    tokenizer = AutoTokenizer.from_pretrained(args.base_model)
    model = AutoModelForTokenClassification.from_pretrained(
        args.base_model, num_labels=len(LABELS), id2label=LABELS, label2id=LABEL2ID).to(device)

    steps = args.ner_epochs * ((len(train) + args.bs - 1) // args.bs)
    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=args.weight_decay)
    sched = get_linear_schedule_with_warmup(opt, int(0.1 * steps), steps)
    use_amp = device == "cuda"
    scaler = torch.amp.GradScaler("cuda", enabled=use_amp)

    select_on = "val_unseen" if unseen else "val"
    print(f"selecting best epoch by F1 on {select_on} (ties broken by lower loss)\n")
    best, best_ep, bad, step, history, best_res = (-1.0, 0.0), 0, 0, 0, [], None
    model.train()
    for ep in range(1, args.ner_epochs + 1):
        order = list(range(len(train)))
        random.shuffle(order)
        total = 0.0
        for s in range(0, len(order), args.bs):
            batch = [(augment(train[i][0], rng, args.aug_lower, args.aug_noaccent), train[i][1])
                     for i in order[s:s + args.bs]]
            enc = encode(tokenizer, batch).to(device)
            with torch.autocast(device_type=device, dtype=torch.float16, enabled=use_amp):
                loss = model(**enc).loss
            scaler.scale(loss).backward()
            scaler.unscale_(opt)
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            scaler.step(opt)
            scaler.update()
            sched.step()
            opt.zero_grad()
            total += loss.item() * len(batch)
            step += 1
            if step % 200 == 0:
                print(f"  step {step}/{steps}  loss {loss.item():.4f}")

        tr = evaluate_ner(model, tokenizer, train_probe, device)
        va = evaluate_ner(model, tokenizer, val, device)
        un = evaluate_ner(model, tokenizer, unseen, device) if unseen else None
        print(f"epoch {ep}  (train loss with augmentation: {total / len(train):.4f})")
        print(ner_row("train", tr))
        print(ner_row("val", va))
        if un:
            print(ner_row("val_unseen", un))
        history.append({"val_loss": va["loss"]})
        score = (round((un or va)["all"], 4), -(un or va)["loss"])
        if score > best:
            best, best_ep, bad, best_res = score, ep, 0, (tr, va, un)
            model.save_pretrained(args.ner_dir)
            tokenizer.save_pretrained(args.ner_dir)
            print(f"  -> best so far, saved to {args.ner_dir}/")
        else:
            bad += 1
            if bad >= args.patience:
                print(f"  -> no improvement on {select_on} for {bad} epoch(s), early stopping")
                break

    print(f"\nModel in {args.ner_dir}/ is from epoch {best_ep} ({select_on} F1 {best[0]:.3f})")
    diagnose_ner(*best_res, history)

    if test:
        model = AutoModelForTokenClassification.from_pretrained(args.ner_dir).to(device)
        print(ner_row("test (real)", evaluate_ner(model, tokenizer, test, device)))

    try:
        from context import context_processing
        cp = context_processing(model_path=args.ner_dir)
    except Exception as e:  # noqa: BLE001
        print("  (skipping context.py check:", e, ")")
        return
    print("\nSample sentences outside the dataset:")
    for text in ("cho mình 2 miếng gà rán với pepsi, không lấy khoai tây nhé",
                 "tầm 100k, đừng cho tương ớt, lấy burger zinger",
                 "pepsi thì thôi khỏi, cho anh combo nhóm",
                 "cho minh combo ga ran, khong uong 7up, nhung uong pepsi",
                 "không uống 7up nhưng uống pepsi"):
        r = cp.process(text)
        print(f"  {text!r}\n     want={r['want_text']}  unwant={r['unwant_text']}  budget={r['budget']}")



class Recall:
    def __init__(self):
        self.hit = self.total = 0

    def add(self, top, targets):
        self.hit += len(set(top) & set(targets))
        self.total += len(targets)

    @property
    def value(self):
        return self.hit / max(self.total, 1)


def print_table(title, rows, ks):
    print(f"\n{title}")
    print(f"  {'':<34}" + "".join(f"{'@' + str(k):>9}" for k in ks))
    for name, recs in rows:
        print(f"  {name:<34}" + "".join(f"{r.value:9.3f}" for r in recs))


def popular_top(counts, k, exclude=()):
    return [m for m, _ in counts.most_common() if m not in exclude][:k]


def baskets_of(orders):
    return [[m for m, _ in o["items"]] for o in orders]


def load_db():
    import ilp
    from db import Database
    with Database() as db:
        meals = db.get_meals()
        menu_model = ilp.MenuModel.from_db(db, meals)
        categories = db.get_category_names()
        orders = sorted(db.get_orders(), key=lambda o: o["created_at"])
        try:
            transcripts = dict(db._all("SELECT id::text, transcript FROM sessions "
                                       "WHERE transcript IS NOT NULL AND transcript <> ''"))
        except Exception:  # noqa: BLE001
            transcripts = {}
    return meals, orders, transcripts, menu_model, categories


def guest_queries(orders, meals):
    from features import user_features
    out = []
    for o in orders:
        if o["user_id"]:
            continue
        targets = {m for m, _ in o["items"] if m in meals}
        if targets:
            out.append({"user": user_features([], meals, o["created_at"], o["budget"]),
                        "targets": targets, "ts": o["created_at"], "order": o})
    return out


def build_all_queries(orders, meals):
    from db import Database
    from features import build_queries
    qs = build_queries(Database.group_by_user(orders), meals) + guest_queries(orders, meals)
    return sorted(qs, key=lambda q: q["ts"])


def time_split(orders):
    times = [o["created_at"] for o in orders]
    t1 = times[int(len(times) * TRAIN_FRAC)]
    t2 = times[min(int(len(times) * (TRAIN_FRAC + VAL_FRAC)), len(times) - 1)]
    return t1, t2


def load_context_processor(path, use_text=True):
    if not use_text:
        return None
    if not os.path.isdir(path):
        print(f"  ({path} not found -> ranker sim_* features = 0; train NER first to use them)")
        return None
    from context import context_processing
    return context_processing(model_path=path)


class TextContext:
    def __init__(self, cp, transcripts):
        self.cp, self.transcripts, self.cache = cp, transcripts, {}

    def __call__(self, q):
        sid = q["order"]["session_id"]
        if sid not in self.cache:
            import want
            from decide import understand
            transcript = self.transcripts.get(sid, "")
            text = understand(self.cp, transcript)
            text["want_items"] = want.split_items(text["want_text"] or want.want_from_transcript(transcript))
            self.cache[sid] = text
        return self.cache[sid]


class Retriever:
    def __init__(self, two_tower, linucb, meal_ids):
        from decide import REGULAR_THRESHOLD, TOP_K_RETRIEVE, make_x, to_two_tower_user
        self.two_tower, self.linucb, self.meal_ids = two_tower, linucb, meal_ids
        self.threshold, self.k = REGULAR_THRESHOLD, TOP_K_RETRIEVE
        self.make_x, self.to_user = make_x, to_two_tower_user

    def is_regular(self, q):
        return self.two_tower is not None and q["user"]["num_buy"] >= self.threshold

    def full(self, q):
        user = self.to_user(q["user"], q["ts"])
        n = len(self.meal_ids)
        if self.is_regular(q):
            ids, scores = self.two_tower.recommend(user, k=n, only_available=False)
            return list(ids), [float(s) for s in scores], "two_tower", user
        x = self.make_x(q["ts"], q["user"]["budget"], has_account=q["order"]["user_id"] is not None)
        arms, scores = self.linucb.select_arm(n, np.tile(x, (n, 1)))
        return [self.meal_ids[a] for a in arms], [float(s) for s in scores], "linucb", user

    def __call__(self, q, k=None):
        ids, scores, src, user = self.full(q)
        k = k or self.k
        return ids[:k], scores[:k], src, user


def train_two_tower(queries, meals, epochs, verbose=True):
    from decide import to_two_tower_user
    from regular import TwoTowerRecommender
    samples = [(to_two_tower_user(q["user"], q["ts"]), m)
               for q in queries if q["user"]["num_buy"] > 0 for m in sorted(q["targets"])]
    if not samples:
        print("  (no customers with history -> skipping two tower)")
        return None
    rec = TwoTowerRecommender()
    rec.fit(samples, meals, epochs=epochs, verbose=verbose)
    return rec


def train_linucb(orders, meal_ids, alpha=1.0):
    from decide import N_CONTEXT, linucb_history
    from unregular import linUCB
    model = linUCB(len(meal_ids), N_CONTEXT, alpha=alpha)
    model.warm_start(linucb_history(orders, {m: a for a, m in enumerate(meal_ids)}))
    return model


def train_item2vec(orders):
    from item2vec import Item2Vec
    try:
        return Item2Vec().fit(baskets_of(orders))
    except ValueError as e:
        print(f"  (skipping Item2vec: {e})")
        return None


def ranker_groups(qs, retriever, meals, text_ctx, meal_vecs, menu_model, categories):
    import want
    from ranker import build_features
    out = []
    for q in qs:
        ids, scores, src, user = retriever.full(q)
        text = text_ctx(q)
        match = want.want_scores(menu_model, ids, text["want_items"], categories)
        cand, sc = want.union_candidates(ids, dict(zip(ids, scores)), match, retriever.k)
        X = build_features(cand, sc, src, meals, user, text, meal_vecs, match)
        out.append((cand, X, np.array([float(m in q["targets"]) for m in cand])))
    return out


def train_ranker(groups):
    from ranker import Ranker
    groups = [(X, y) for _, X, y in groups if len(y) and y.sum() > 0]
    if not groups:
        print("  (no group has a correct item in the top 20 -> skipping ranker)")
        return None
    return Ranker().fit(groups)


def tune_linucb_alpha(retriever, q_val, alphas, k):
    if not q_val:
        return retriever.linucb.alpha
    res = {}
    for a in alphas:
        retriever.linucb.alpha = a
        r = Recall()
        for q in q_val:
            r.add(retriever(q, k)[0], q["targets"])
        res[a] = r.value
    best = max(res, key=res.get)
    retriever.linucb.alpha = best
    print(f"  LinUCB alpha (recall@{k} on val): " +
          ", ".join(f"{a}: {v:.3f}" for a, v in res.items()) + f"  -> chose {best}")
    return best


def eval_two_tower(two_tower, qs, pop, ks):
    from decide import to_two_tower_user
    rows = {n: [Recall() for _ in ks] for n in ("Most popular", "Favorites + popular", "Two tower")}
    for q in qs:
        tt = list(two_tower.recommend(to_two_tower_user(q["user"], q["ts"]), k=max(ks),
                                      only_available=False)[0])
        fav = q["user"]["fav_meal"] + popular_top(pop, max(ks), q["user"]["fav_meal"])
        for i, k in enumerate(ks):
            rows["Most popular"][i].add(popular_top(pop, k), q["targets"])
            rows["Favorites + popular"][i].add(fav[:k], q["targets"])
            rows["Two tower"][i].add(tt[:k], q["targets"])
    print_table("[1] Regular customers — recall (test)", rows.items(), ks)


def eval_linucb(retriever, qs, pop, pop_hour, ks):
    from features import VN_TZ, hour_bucket
    rows = {n: [Recall() for _ in ks] for n in ("Most popular", "Most popular by time slot", "LinUCB")}
    for q in qs:
        ids = retriever(q, k=max(ks))[0]
        by_hour = pop_hour.get(hour_bucket(q["ts"].astimezone(VN_TZ).hour), pop)
        for i, k in enumerate(ks):
            rows["Most popular"][i].add(popular_top(pop, k), q["targets"])
            rows["Most popular by time slot"][i].add(popular_top(by_hour, k), q["targets"])
            rows["LinUCB"][i].add(ids[:k], q["targets"])
    print_table("[2] New / guest customers — recall (test)", rows.items(), ks)


def eval_ranker(ranker, retriever, q_test, meals, text_ctx, meal_vecs, k_show, menu_model, categories):
    rows = {}
    for name, qs in (("regular", [q for q in q_test if retriever.is_regular(q)]),
                     ("new", [q for q in q_test if not retriever.is_regular(q)])):
        base, ranked = Recall(), Recall()
        for q, (ids, X, _) in zip(qs, ranker_groups(qs, retriever, meals, text_ctx, meal_vecs,
                                                    menu_model, categories)):
            base.add(ids[:k_show], q["targets"])
            ranked.add(ranker.rank(ids, X, k_show)[0], q["targets"])
        rows[f"{name}: retrieval order"] = [base]
        rows[f"{name}: LightGBM reranked"] = [ranked]
    print_table(f"[3] Top {k_show} shown — recall (test)", rows.items(), (k_show,))
    print("  top features:", ", ".join(list(ranker.feature_importance())[:6]))


def eval_item2vec(i2v, test_orders, before_test_orders, pop):
    pair = Counter()
    for b in baskets_of(before_test_orders):
        pair.update(combinations(sorted(set(b)), 2))

    def cooc_top(cart, k):
        sc = Counter()
        for c in cart:
            for (a, b), n in pair.items():
                if a == c and b not in cart:
                    sc[b] += n
                elif b == c and a not in cart:
                    sc[a] += n
        return [m for m, _ in sc.most_common(k)]

    k3 = (1, 3)
    rows = {n: [Recall() for _ in k3] for n in ("Most popular", "Co-occurrence count", "Item2vec")}
    for o in test_orders:
        b = list(dict.fromkeys(m for m, _ in o["items"]))
        if len(b) < 2:
            continue
        for hidden in b:
            cart = [m for m in b if m != hidden]
            for i, k in enumerate(k3):
                rows["Most popular"][i].add(popular_top(pop, k, cart), [hidden])
                rows["Co-occurrence count"][i].add(cooc_top(cart, k), [hidden])
                rows["Item2vec"][i].add([m for m, _ in i2v.recommend_for_cart(cart, k)], [hidden])
    print_table("[4] Add-on suggestions — hide 1 item in the cart, predict it back (test)",
                rows.items(), k3)


def train_recsys(args):
    set_seed(args.seed)
    from decide import (ITEM2VEC_PATH, RANKER_PATH, TOP_K_RETRIEVE, TOP_K_SHOW, TWO_TOWER_PATH,
                        save_linucb)
    from features import VN_TZ, hour_bucket

    meals, orders, transcripts, menu_model, categories = load_db()
    if len(orders) < 50:
        raise SystemExit(f"Only {len(orders)} orders in the database — need order data before training.")
    meal_ids = list(meals)
    t1, t2 = time_split(orders)
    o_train = [o for o in orders if o["created_at"] < t1]
    o_before_test = [o for o in orders if o["created_at"] < t2]
    o_test = [o for o in orders if o["created_at"] >= t2]

    queries = build_all_queries(orders, meals)
    q_train = [q for q in queries if q["ts"] < t1]
    q_val = [q for q in queries if t1 <= q["ts"] < t2]
    q_test = [q for q in queries if q["ts"] >= t2]
    ks = (5, TOP_K_RETRIEVE)

    pop = Counter(m for o in o_train for m, _ in o["items"])
    pop_hour = {}
    for o in o_train:
        pop_hour.setdefault(hour_bucket(o["created_at"].astimezone(VN_TZ).hour), Counter()) \
                .update(m for m, _ in o["items"])

    print("\n[1] Training two tower ...")
    two_tower = train_two_tower(q_train, meals, args.tt_epochs)

    print("\n[2] Training LinUCB ...")
    linucb = train_linucb(o_train, meal_ids, args.alpha)
    retriever = Retriever(two_tower, linucb, meal_ids)
    print(f"{len(meals)} meals | {len(orders)} orders | train {len(q_train)} / val {len(q_val)} "
          f"/ test {len(q_test)} queries (test: {sum(map(retriever.is_regular, q_test))} regular)")
    if two_tower is not None:
        eval_two_tower(two_tower, [q for q in q_test if retriever.is_regular(q)], pop, ks)
    alpha = args.alpha
    if args.tune:
        alpha = tune_linucb_alpha(retriever, [q for q in q_val if not retriever.is_regular(q)],
                                  args.alphas, TOP_K_RETRIEVE)
    eval_linucb(retriever, [q for q in q_test if not retriever.is_regular(q)], pop, pop_hour, ks)

    print("\n[3] Training LightGBM ranker ...")
    cp = load_context_processor(args.ner_dir, not args.no_text)
    meal_vecs = cp.embed_meals(meals) if cp is not None and hasattr(cp, "embed_meals") else {}
    text_ctx = TextContext(cp, transcripts)
    n_text = sum(1 for q in q_val if transcripts.get(q["order"]["session_id"]))
    print(f"  {n_text}/{len(q_val)} val sessions have a transcript")
    ranker = train_ranker(ranker_groups(q_val, retriever, meals, text_ctx, meal_vecs,
                                        menu_model, categories))
    if ranker is not None:
        eval_ranker(ranker, retriever, q_test, meals, text_ctx, meal_vecs, TOP_K_SHOW,
                    menu_model, categories)

    print("\n[4] Training Item2vec ...")
    i2v = train_item2vec(o_before_test)
    if i2v is not None:
        eval_item2vec(i2v, o_test, o_before_test, pop)

    if args.no_save:
        return
    print("\n[5] Retraining on all data and saving ...")
    os.makedirs(MODEL_DIR, exist_ok=True)
    tt = train_two_tower(queries, meals, args.tt_epochs, verbose=False)
    if tt is not None:
        tt.save(TWO_TOWER_PATH)
    save_linucb(train_linucb(orders, meal_ids, alpha), meal_ids)
    if ranker is not None:
        ranker.save(RANKER_PATH)
    i2v_all = train_item2vec(orders)
    if i2v_all is not None:
        i2v_all.save(ITEM2VEC_PATH)
    print(f"Saved to {MODEL_DIR}/ (LinUCB alpha = {alpha})")


def find_ner_data():
    import glob
    patterns = [os.getenv("NER_DATA")] if os.getenv("NER_DATA") else \
        ["data/*.json*", "../Train/*.json*", "Train/*.json*"]
    for pattern in patterns:
        files = sorted(f for f in glob.glob(pattern) if f.endswith((".json", ".jsonl")))
        if files:
            return files
    return []


def add_ner_args(p):
    p.add_argument("data", nargs="*", help="NER data files (default: $NER_DATA, data/ or ../Train/)")
    p.add_argument("--base-model", default="bert-base-multilingual-cased")
    p.add_argument("--ner-epochs", type=int, default=4, help="maximum; stops early if no improvement")
    p.add_argument("--patience", type=int, default=1)
    p.add_argument("--bs", type=int, default=32)
    p.add_argument("--lr", type=float, default=3e-5)
    p.add_argument("--weight-decay", type=float, default=0.01)
    p.add_argument("--val", type=float, default=0.05, help="fraction of sentences for validation")
    p.add_argument("--unseen", type=float, default=0.1,
                   help="fraction of item names held out for val_unseen; use 0 for the final model")
    p.add_argument("--aug-lower", type=float, default=0.15)
    p.add_argument("--aug-noaccent", type=float, default=0.15)
    p.add_argument("--test", default=None, help="labeled JSONL file for evaluation")
    p.add_argument("--test-marked", default=None, help="TXT file with [W ...] / [U ...] markup")
    p.add_argument("--max-train", type=int, default=0, help="use only N training sentences (dry run)")
    p.add_argument("--keep-conflicts", action="store_true")


def add_recsys_args(p):
    p.add_argument("--tt-epochs", type=int, default=int(os.getenv("EPOCHS", "25")))
    p.add_argument("--alpha", type=float, default=1.0, help="LinUCB alpha when not tuning")
    p.add_argument("--tune", action="store_true", help="choose LinUCB alpha by recall on val")
    p.add_argument("--alphas", type=float, nargs="+", default=[0.0, 0.1, 0.3, 1.0, 2.0])
    p.add_argument("--no-text", action="store_true", help="do not use BERT for the ranker")
    p.add_argument("--no-save", action="store_true", help="evaluate only, do not overwrite models")


def main():
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--seed", type=int, default=42)
    common.add_argument("--ner-dir", default=NER_DIR, help="where the NER model is saved / loaded")
    ap = argparse.ArgumentParser(description="Train KBuddy models")
    sub = ap.add_subparsers(dest="cmd")
    add_ner_args(sub.add_parser("ner", parents=[common], help="train NER only"))
    add_recsys_args(sub.add_parser("recsys", parents=[common], help="train recommendation models only"))
    p_all = sub.add_parser("all", parents=[common], help="train NER, then recommendation models (default)")
    add_ner_args(p_all)
    add_recsys_args(p_all)

    import sys
    argv = sys.argv[1:]
    if not argv or argv[0] not in ("ner", "recsys", "all", "-h", "--help"):
        argv = ["all"] + argv
    args = ap.parse_args(argv)

    if args.cmd in ("ner", "all"):
        print("=" * 30, "NER", "=" * 30)
        args.data = args.data or find_ner_data()
        if args.data:
            print("NER data:", ", ".join(args.data))
            train_ner(args)
        elif args.cmd == "ner":
            raise SystemExit("No NER data found. Pass file paths or put them in ../Train/")
        else:
            print("No NER data found in data/ or ../Train/ -> skipping NER (existing model in "
                  f"{args.ner_dir} is used if present)")
    if args.cmd in ("recsys", "all"):
        print("\n" + "=" * 30, "RECOMMENDATION", "=" * 30)
        train_recsys(args)


if __name__ == "__main__":
    main()