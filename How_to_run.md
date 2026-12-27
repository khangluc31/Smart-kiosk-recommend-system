# How to run

KBuddy has three parts:

| Part | Folder | What it does |
|---|---|---|
| Database | `Database/` | PostgreSQL: menu, customers, orders |
| AI backend | `AI/` | FastAPI on port 8000: BERT NER, LinUCB, Two-Tower, LightGBM, Item2Vec, ILP |
| Frontend | `frontend/` | React + Vite kiosk screens on port 5173 |

Follow the steps in order: the database must be filled before the recommendation models are trained, and the models should be trained before the backend starts.

## 1. Requirements

- Python 3.10+
- PostgreSQL **15+** (`schema.sql` uses `NULLS NOT DISTINCT`)
- Node.js 18+ and npm
- Chrome or Edge, if you want to answer by voice
- A GPU is only useful for training BERT NER. Everything else trains on CPU in under a minute.

## 2. Get the code and install the Python packages

```bash
git clone https://github.com/khangluc31/Smart-kiosk-recommend-system.git
cd Smart-kiosk-recommend-system

python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate

pip install numpy pandas scikit-learn torch transformers accelerate
pip install lightgbm faiss-cpu "pulp<4"
pip install fastapi uvicorn psycopg2-binary requests
```

Keep the quotes around `"pulp<4"`. PuLP 4 removed the solver API that `AI/ilp.py` uses, so the cart steps fail with it.

Activate the virtual environment again in every new terminal that runs Python.

## 3. Create the database

```bash
psql -U postgres -c "CREATE DATABASE recsys_db"
psql -U postgres -d recsys_db -f Database/schema.sql
```

**Warning:** `schema.sql` drops all existing tables, including their data, and creates them again.

The Python scripts read the connection from environment variables:

| Variable | Default |
|---|---|
| `DB_NAME` | `recsys_db` |
| `DB_USER` | `postgres` |
| `DB_PASSWORD` | `123456` |
| `DB_HOST` | `localhost` |
| `DB_PORT` | `5432` |

If your password is different, set it in each terminal that runs Python. There is no need to edit the code. A `.env` file is not read.

```bash
export DB_PASSWORD="your_password"          # macOS / Linux
$env:DB_PASSWORD = "your_password"          # Windows PowerShell
```

## 4. Load the menu and the sample customers

```bash
cd Database
python menu.py
python dummy.py
cd ..
```

- `menu.py` downloads the KFC Vietnam menu, so it needs Internet access.
- `dummy.py` creates 200 synthetic customers and about 2,500 orders. It **deletes existing customers, sessions and orders** first, but keeps the menu.
- `dummy.py` also writes `Database/dummy_users.csv`. Use a name and phone number from this file to log in at the kiosk. Customers with 11 or more orders (`n_orders`) are treated as regulars.

## 5. Train the models

All training is in `AI/train_model.py`. Run it from the `AI/` folder.

### 5.1 BERT NER (what the customer wants and wants to avoid)

If you already have a trained model, copy it to `AI/models/ner_model/` and skip to 5.2. The folder must contain the weights (`model.safetensors`) as well as `config.json`, `tokenizer.json` and `tokenizer_config.json`.

To train it:

```bash
cd AI
python train_model.py ner ../Train/kfc_vietnam_bio_50000.jsonl ../Train/extra_ner.jsonl --test ../Train/ner_test.jsonl
```

- The first run downloads `bert-base-multilingual-cased` from Hugging Face.
- Use a GPU for the full run, for example on Kaggle or Google Colab. Upload `train_model.py`, `context.py` and the three files in `Train/`, then copy the resulting `models/ner_model/` folder back into `AI/models/`.
- For a quick check that training works, add `--max-train 500 --ner-epochs 1 --ner-dir /tmp/ner_test`. The separate `--ner-dir` avoids overwriting a good model.
- Name the training files as shown. Without file names the script uses every file in `Train/`, including the test set `ner_test.jsonl`, and the test score is then meaningless.

### 5.2 Recommendation models

```bash
python train_model.py recsys
```

This trains Two-Tower, LinUCB, LightGBM and Item2Vec, and prints the recall of each. Afterwards `AI/models/` should contain:

```text
models/
├── ner_model/       from 5.1
├── two_tower.pt
├── linucb.pkl
├── ranker.txt
└── item2vec.pkl
```

Run this step again whenever you reload the menu or the sample customers, because the models are tied to the meal IDs in the database.

## 6. Start the backend

From the `AI/` folder:

```bash
uvicorn api:app --host 127.0.0.1 --port 8000
```

Check http://127.0.0.1:8000/api/health. When everything is loaded it returns:

```json
{"ok": true, "meals": 100, "two_tower": true, "item2vec": true, "ner": true}
```

The number of meals depends on the current KFC menu. The backend also starts without the NER model (`"ner": false`), but then it ignores the budget and the food to avoid.

API documentation: http://127.0.0.1:8000/docs

## 7. Start the frontend

In a second terminal, from the project root:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Vite forwards `/api` to `http://127.0.0.1:8000`, so no configuration is needed when both run on the same machine.

If the backend runs somewhere else, create `frontend/.env.local`:

```dotenv
VITE_API_URL=http://192.168.1.10:8000
```

## 8. Try it

1. Choose **Gợi ý cho tôi**, then log in with a customer from `Database/dummy_users.csv`, or order without logging in.
2. Answer the four questions, for example `gà rán, pepsi` / `khoai tây` / `2 người` / `200 nghìn`. The budget needs a unit such as `k` or `nghìn`.
3. Add meals, press **Tiếp tục**, review the cart and the add-on suggestions, then finish the order.

The order is saved in the `orders` table.

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| `password authentication failed` | Set `DB_PASSWORD` in this terminal (step 3). |
| `syntax error at or near "NULLS"` | PostgreSQL is older than 15. |
| `Không có món chính nào` from `dummy.py` | The menu is empty. Run `menu.py` first. |
| `unexpected keyword argument 'lowBound'` or `no attribute 'PULP_CBC_CMD'` | PuLP 4 is installed. Run `pip install "pulp<4"`. |
| `NER model not found at models/ner_model` | Train or copy the model (5.1), and start the backend from the `AI/` folder. |
| `Không kết nối được máy chủ` on the kiosk | The backend is not running on port 8000. |
| `Session expired or the server was restarted` | Sessions are kept in memory. Start again from the welcome screen. |
| The kiosk does not speak | Expected for now: the backend has no text-to-speech endpoint and the screens do not call one. Voice input still works in Chrome and Edge. |

## Before you commit

`AI/models/` and `Database/dummy_users.csv` are generated and are not in `.gitignore`. Do not add them to Git: the NER weights are larger than GitHub's 100 MB file limit.

## Disclaimer

The customer names, phone numbers and purchase histories are synthetic. They do not represent real people or real KFC customers, and any resemblance is coincidental.

This project is for academic, educational and demonstration purposes and is not an official KFC product.
