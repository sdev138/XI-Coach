# Psyche supervisor backend

The AI supervisor for Psyche. Two operations over a Databricks-served LLM:

- **`POST /analyze`** (Operation A) — live analysis: updates the simulated patient's
  state, returns a behavioural instruction for the voice patient, and optional
  progressive coaching for the trainee.
- **`POST /evaluate`** (Operation B) — final, evidence-grounded session evaluation.

Both return the same schema regardless of backend, chosen by `SUPERVISOR_BACKEND`:

- `databricks-fm` — direct Databricks Foundation Model API (default, demo-safe).
- `agentbricks` — a deployed Agent Bricks agent endpoint (stub; wire up once built).

## Setup

```bash
cd xi-coach-backend
cp .env.example .env        # fill in DATABRICKS_HOST and DATABRICKS_TOKEN
uv sync                      # or: pip install -e .
```

## Verify the Databricks call works

```bash
uv run python check_supervisor.py          # live analysis on a sample Emma transcript
uv run python check_supervisor.py eval      # final evaluation
```

If `SUPERVISOR_MODEL` isn't available in your workspace, set it in `.env` to one that
is (see the Foundation Model API endpoints listed in your Databricks workspace).

## Run the API

```bash
uv run uvicorn app.main:app --reload --port 8000
# GET http://localhost:8000/health
```

`.env` is gitignored — never commit your token.
