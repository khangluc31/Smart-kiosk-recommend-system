
import re
from item_types import VALUED_TYPES, classify, normalize, tokens
VALUED = set(VALUED_TYPES)
FILLER = {"tôi", "mình", "muốn", "ăn", "uống", "cho", "lấy", "thêm", "gọi", "1", "một",
          "phần", "ly", "lon", "miếng", "món", "rán", "chiên", "nhé", "ạ"}
GENERIC = {"gà", "burger", "cơm", "mì", "khoai", "nước", "nước ngọt", "đồ uống",
           "tráng miệng", "salad", "ăn vặt"}
NOTHING = re.compile(r"mọi thứ|tất cả|gì cũng|không có gì|^không có$|^không$|^ko$|không dị ứng")
SPLIT = re.compile(r"\s*(?:,|;|\.|\+|\bvà\b|\bvới\b|\bthêm\b|\bkèm\b)\s*")
WANT_CLAUSE = re.compile(r"(?:muốn|thích|cho|lấy|gọi)\s+(?:ăn|uống|dùng)?\s*(.+)")


def split_items(texts):
    out = []
    for t in texts or []:
        for part in SPLIT.split(normalize(t)):
            part = part.strip()
            if part and part not in out:
                out.append(part)
    return out


def want_from_transcript(transcript):
    for sent in re.split(r"\.\s*", transcript or ""):
        s = normalize(sent)
        if not s or re.search(r"\b(không|đừng|bỏ|trừ|dị ứng|ngân sách|người)\b", s):
            continue
        m = WANT_CLAUSE.search(s)
        if m:
            return [m.group(1)]
    return []


def clean_unwant(unwant_texts, want_items):
    want_tok = [tokens(w) - FILLER for w in want_items]
    out = []
    for u in unwant_texts or []:
        n = normalize(u)
        tk = tokens(n) - FILLER
        if not tk or NOTHING.search(n) or any(tk & w for w in want_tok if w):
            continue
        out.append(u)
    return out


def _core(item):
    words = [w for w in re.findall(r"\w+", normalize(item)) if w not in FILLER]
    return set(words), " ".join(words)


def meal_types(model, j, category=None):
    meal = model.meals[j]
    types = {classify(meal["name"], category)}
    if meal.get("is_combo") or types == {"khac"}:
        types |= {model.key_type[c] for c in model.min_units(j)}
    return types & (VALUED | {"khac"})


def meal_words(model, j):
    words = tokens(model.meals[j]["name"])
    for u in model.fixed.get(j, []):
        words |= tokens(u["name"])
    for g in model.groups.get(j, []):
        if g["min"] > 0:
            for o in g["options"]:
                words |= tokens(o["name"])
    return words


def match_score(model, j, item, category=None):
    tk, phrase = _core(item)
    if not tk:
        return 0.0
    meal = model.meals[j]
    if "combo" in tk:
        if not meal.get("is_combo"):
            return 0.0
        rest = tk - {"combo"}
        return 2.0 if rest <= meal_words(model, j) else 0.5
    t = classify(item)
    if t != "khac" and t not in meal_types(model, j, category):
        return 0.0
    if tk <= tokens(meal["name"]):
        return 2.0
    if tk <= meal_words(model, j):
        return 1.5
    if t != "khac" and phrase in GENERIC:
        return 1.0
    return 0.0


def want_scores(model, meal_ids, items, categories=None):
    categories = categories or {}
    out = {}
    for item in items:
        for j in meal_ids:
            s = match_score(model, j, item, categories.get(model.meals[j]["cat_id"]))
            if s > out.get(j, 0.0):
                out[j] = s
    return out


def union_candidates(retrieved, scores, matched, k, extra=10):
    cand = list(retrieved[:k])
    seen = set(cand)
    pos = {m: i for i, m in enumerate(retrieved)}
    more = sorted((m for m in matched if m not in seen and m in pos),
                  key=lambda m: (-matched[m], pos[m]))[:extra]
    cand += more
    return cand, [scores[m] for m in cand]