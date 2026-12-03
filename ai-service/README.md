# SPLIT AI service

An independent FastAPI service that reads transaction records only from the Spring API. It does not generate training data, train on synthetic financial records, or send financial data to Gemini or another external provider. Common expense questions are answered from saved records; optional conversational generation uses local Ollama only.

## Run locally

```powershell
cd ai-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
$env:SPRING_API_URL = "http://localhost:8081"
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Set `AI_MODEL_DIR` to change the local model-artifact directory. Artifacts contain fitted model state and metrics, are partitioned by authenticated principal and split ID, and are replaced when training runs. Keep this directory private and backed up appropriately.

The chat assistant can answer common spending questions directly from saved records without Ollama. For broader conversational answers, it can optionally use Ollama running locally. `OLLAMA_BASE_URL` defaults to `http://localhost:11434`; only `localhost`, `127.0.0.1`, or `::1` over HTTP are accepted. Configure a model like this:

```powershell
$env:OLLAMA_MODEL = "llama3.2"
$env:OLLAMA_BASE_URL = "http://localhost:11434"
```

Run focused tests with `python -m pytest -q`.

## Spring integration contract

Every AI endpoint below requires the caller's Spring session `Cookie`. The service forwards that cookie to Spring's `GET /api/auth/me` and `GET /api/expenses?splitId={id}`. It rejects missing/expired sessions and verifies split ownership before using data. Prefer `/api/auth/me` responses containing `id` (or `userId`/`email`) and `ownedSplitIds` (IDs or `{ "id": ... }` objects). For compatibility with the current name-based split records, if that ownership list is absent, it checks `GET /api/splits` and matches `ownerName` to the authenticated user's `displayName` (or `name`). Never use an unscoped expenses request.

Expense rows are expected to contain `id`, `title`, `amount`, `category`, and `expenseDate` (`YYYY-MM-DD`); invalid/incomplete rows are excluded from analysis. The Spring API remains the sole source of real transaction data.

## Endpoints

All paths are relative to the AI service (default `http://localhost:8000`):

| Method | Path | Contract |
|---|---|---|
| `GET` | `/health` | Liveness check |
| `POST` | `/api/ai/train` | JSON `{"split_id": 12}`. Fits a TF-IDF + LogisticRegression categorizer from saved labels. Per-class count must be at least five and at least two classes must qualify. Returns held-out accuracy and macro F1. Also fits IsolationForest only with at least 20 saved expenses and a linear monthly forecast only with at least four distinct months; otherwise reports an explicit unavailable reason. |
| `GET` | `/api/ai/insights?split_id=12` | Category totals, daily/weekly/monthly totals, recurring names (3+ occurrences), forecast and anomaly availability/results, and data-grounded local saving suggestions. |
| `POST` | `/api/ai/categorize` | JSON `{"split_id": 12, "title": "Taxi ride", "amount": 18.5}`. Returns `category` and model confidence; returns 503 when no trained categorizer is available. |
| `POST` | `/api/ai/chat` | JSON `{"split_id": 12, "message": "What category did I spend most on?"}`. Uses saved records for grounded answers; optionally uses local Ollama for conversational responses. Without Ollama, it answers supported expense questions directly and explains when it cannot reliably answer. |

JSON request bodies use `split_id` consistently; insights use a query parameter. The training endpoint trains category, anomaly, and forecasting models from real records; it does not fine-tune the language model. Chat uses the refreshed models and saved split data as context for answers. No endpoint accepts caller-supplied transaction rows.
