# Psyche — AI Therapy Training Simulator

**A flight simulator for therapists.** Aspiring therapists practice difficult conversations
with an AI patient that talks back in real time and adapts to how they communicate, while a
private AI supervisor coaches them live and grades the session afterward.

> Everyone is building AI to replace therapists. We're building AI to make human therapists
> better. (Educational simulation — not real therapy, diagnosis, or clinical assessment.)

The patient is represented by an **abstract orb whose color tracks their real-time mood**
(dark clay when guarded, ochre when tentative, bright sage when engaged), so the therapist
can see how their words land.

## Repo layout

| Path | What |
| --- | --- |
| `XI-Coach/` | Frontend — Vite + React 19 + TypeScript + Tailwind, the three screens |
| `xi-coach-backend/` | Backend — FastAPI supervisor (live analysis, evaluation, text patient replies, ElevenLabs token) |
| `HANDOFF.md` | Product/architecture handoff doc |

## Prerequisites

- **Node.js 22.12+** and npm
- **Python 3.11+** and [`uv`](https://docs.astral.sh/uv/) (`brew install uv`)
- An **OpenRouter** API key for Microsoft-Decision-1 and an **ElevenLabs** API key
  for the server-managed Emma agent
- *(Optional)* a **Databricks** workspace and model-serving access for the alternate
  supervisor and patient text provider

## Setup

### 1. Default Emma demo

Set `OPENROUTER_API_KEY` and `ELEVENLABS_API_KEY` in the repository-root `.env`,
using [`.env.example`](.env.example) as a template. If `ELEVENLABS_AGENT_ID` is empty,
create the private Emma agent once:

```bash
node --env-file=.env xi-coach-backend/elevenlabs/provision.mjs
```

Run the combined backend and frontend from the repo root:

```bash
npm run build
npm start
```

Open [localhost:8000](http://localhost:8000), pick **Emma** and **Guided**, and start a
session. The server draws a case briefing and connects Emma by voice. **Switch to text**
starts an ElevenLabs text conversation for the same case. **End session** opens the
transcript-backed evaluation.

### 2. Optional Databricks provider

To use the Databricks fallback in the combined app, fill in `xi-coach-backend/.env`.
The default combined server uses OpenRouter when `OPENROUTER_API_KEY` is configured.
The standalone Databricks supervisor also remains available:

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

### 3. Frontend development (`XI-Coach`)

```bash
cd XI-Coach
cp .env.example .env          # optional: set alternate patient agent ids
npm ci
npm run dev                    # http://localhost:5173 (or next free port, e.g. 5174)
```

Fill `XI-Coach/.env` to override the server-managed Emma or configure the secondary patients:

| Var | Notes |
| --- | --- |
| `VITE_ELEVENLABS_AGENT_EMMA` | Emma's ElevenLabs agent id (public id, not a secret) |
| `VITE_ELEVENLABS_AGENT_ALEX` / `_DANIEL` | optional |
| `VITE_SUPERVISOR_URL` | defaults to `/api` on the combined server; set to `http://localhost:8000` for the standalone Databricks supervisor |

The dev server proxies `/api/*` to the combined backend on `:8000`; start it with
`npm start` at the repo root when using the default configuration.

## Running the demo

1. Open the combined app (`:8000`) or the frontend dev server (`:5173`/`:5174`).
2. Pick **Emma** → **Guided** → **Start session**.
3. Talk by **voice** or **type** in text mode. The orb scores each therapist turn
   as it arrives. **End session** to see the evaluation.

## How it works

- **Patient** — ElevenLabs Conversational AI (real-time WebRTC or signed text session).
  A configured Databricks model can supply text patient replies when voice isn’t available.
- **Supervisor** — FastAPI (`/api/analyze`, `/api/evaluate`) uses Microsoft-Decision-1
  to score how the trainee’s words land. Live feedback follows the latest therapist turn,
  and debrief quotes are copied from the transcript. The Databricks provider interface
  (`app/providers/`) remains available for direct inference or Agent Bricks.
- **Persistence** — session transcripts + evaluations in the browser's `localStorage`.

## Secrets

**`.env` files are gitignored.** Provider keys stay on the backend. The browser only
gets public agent IDs or short-lived ElevenLabs credentials.

## Tests and Databricks Apps

Run `npm test` at the repo root for the API and `npm run test:e2e --prefix XI-Coach`
for Playwright. Run `npx playwright install chromium --only-shell` from `XI-Coach`
before the first browser test. Set `PSYCHE_LIVE_E2E=1` to include the live provider
tests; set `PSYCHE_MIC_FIXTURE` to a PCM WAV with about 30 seconds of leading silence
to test spoken transcription.

For Databricks Apps, use the tracked repo root as source and attach the secret
resources referenced in [`app.yaml`](app.yaml).
