# Psyche — AI Therapy Training Simulator

**A flight simulator for therapists.** Aspiring therapists practice difficult conversations
with an AI patient that talks back in real time and adapts to how they communicate, while a
private AI supervisor coaches them live and grades the session afterward.

> Everyone is building AI to replace therapists. We're building AI to make human therapists
> better. (Educational simulation — not real therapy, diagnosis, or clinical assessment.)

The patient is represented by an **abstract orb whose color tracks their real-time mood**
(terracotta = guarded → sage = open), so the therapist can see how their words land.

## Repo layout

| Path | What |
| --- | --- |
| `XI-Coach/` | Frontend — Vite + React 19 + TypeScript + Tailwind, the three screens |
| `xi-coach-backend/` | Backend — FastAPI supervisor (live analysis, evaluation, text patient replies, ElevenLabs token) |
| `HANDOFF.md` | Product/architecture handoff doc |

## Prerequisites

- **Node.js 20+** and npm
- **Python 3.12+** and [`uv`](https://docs.astral.sh/uv/) (`brew install uv`)
- A **Databricks** workspace + a personal access token with the **`all-apis`** scope
  (or `model-serving` + `model-serving-inference`), and access to a Foundation Model API
  chat endpoint (e.g. `databricks-meta-llama-3-3-70b-instruct`)
- *(Optional, for voice)* an **ElevenLabs** account + API key, and a Conversational AI agent

## Setup

### 1. Backend (`xi-coach-backend`)

```bash
cd xi-coach-backend
cp .env.example .env          # then fill it in (see below)
uv sync                        # install deps into a local venv
uv run python check_supervisor.py   # smoke test — prints a real supervisor response
uv run uvicorn app.main:app --reload --port 8000
```

Fill `xi-coach-backend/.env`:

| Var | Required | Notes |
| --- | --- | --- |
| `DATABRICKS_HOST` | ✅ | Workspace URL, e.g. `https://dbc-xxxx.cloud.databricks.com` (no trailing slash) |
| `DATABRICKS_TOKEN` | ✅ | PAT, starts with `dapi…`, `all-apis` scope |
| `SUPERVISOR_MODEL` | ✅ | A serving endpoint name, e.g. `databricks-meta-llama-3-3-70b-instruct` |
| `SUPERVISOR_BACKEND` | — | `databricks-fm` (default) or `agentbricks` (stub) |
| `ELEVENLABS_API_KEY` | voice only | For minting patient-voice tokens |
| `ELEVENLABS_ALLOWED_AGENTS` | voice only | Comma-separated agent ids the token route may mint for |
| `CORS_ORIGINS` | — | Frontend origins, e.g. `http://localhost:5173,http://localhost:5174` |

### 2. Frontend (`XI-Coach`)

```bash
cd XI-Coach
cp .env.example .env          # optional: set patient agent ids for voice
npm install
npm run dev                    # http://localhost:5173 (or next free port, e.g. 5174)
```

Fill `XI-Coach/.env` (optional — without agent ids, patients run in **text mode**):

| Var | Notes |
| --- | --- |
| `VITE_ELEVENLABS_AGENT_EMMA` | Emma's ElevenLabs agent id (public id, not a secret) |
| `VITE_ELEVENLABS_AGENT_ALEX` / `_DANIEL` | optional |
| `VITE_SUPERVISOR_URL` | defaults to `/api`, which Vite proxies to the backend on `:8000` |

The dev server proxies `/api/*` → `http://localhost:8000`, so run the backend first.

## Running the demo

1. Start the backend (`:8000`) and the frontend (`:5173`/`:5174`).
2. Open the frontend URL.
3. Pick **Emma** → **Guided** → **Start session**.
4. Talk by **voice** (if an agent id is set) or **type** in text mode. Watch the orb change
   color and the supervisor panel coach you. **End session** to see the evaluation.

## How it works

- **Patient voice** — ElevenLabs Conversational AI (real-time WebRTC). Falls back to text
  mode (typed therapist turns, LLM-generated patient replies) when no agent is configured.
- **Supervisor** — FastAPI (`/analyze`, `/evaluate`) calling a Databricks-hosted LLM with
  structured prompts. A provider interface (`app/providers/`) allows swapping in a deployed
  Agent Bricks endpoint later; the direct Foundation Model API is the default.
- **Persistence** — session transcripts + evaluations in the browser's `localStorage`.

## Secrets

**`.env` files are gitignored and must never be committed.** Only `.env.example` templates
are tracked. The ElevenLabs API key and Databricks token live solely in
`xi-coach-backend/.env`; the frontend only ever holds public agent ids. Rotate any key that
has been shared.
