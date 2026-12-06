# Psyche

Psyche is a fictional, guided conversation rehearsal for trainee therapists. Work through an Emma case by voice or text, see an estimate of how your latest response landed, and review feedback tied to your transcript.

## Run locally

Use Node.js 22.12+, Python 3.11+, and [uv](https://docs.astral.sh/uv/).

1. Set `ELEVENLABS_API_KEY` and `OPENROUTER_API_KEY` in the repository-root `.env` (see [`.env.example`](.env.example)). The keys stay on the server.
2. If `ELEVENLABS_AGENT_ID` is empty, create the private Emma agent once with the ElevenLabs CLI:

   ```sh
   node --env-file=.env xi-coach-backend/elevenlabs/provision.mjs
   ```

   The script saves the ID to `.env`. If you're using a previously provisioned agent, use the settings in [`emma.json`](xi-coach-backend/elevenlabs/emma.json).

3. Build and start the local studio:

   ```sh
   npm run build
   npm start
   ```

   Open [localhost:8000](http://localhost:8000). Draw a case, choose voice or text, then end the session to open the debrief. The browser keeps the most recent practice session. For frontend development, run `npm run dev --prefix XI-Coach` alongside `npm start`.

## Backend

FastAPI serves the studio and the API. `GET /docs` shows the OpenAPI interface.

- `GET /api/scenario` draws an Emma case. Pass `exclude` to draw a different case.
- `POST /api/conversation` issues a short-lived ElevenLabs WebRTC token or a signed text-session URL.
- `POST /api/analyze` asks OpenRouter’s Decisions API for a 0–1 connection score and a coaching focus on the latest therapist turn. The client sends the suggested change in demeanor to the patient agent.
- `POST /api/evaluate` scores communication skills and selects evidence by transcript turn ID. The API copies excerpts from the supplied turns and leaves unavailable scores blank. Long sessions use the most recent complete turns that fit the model; the debrief displays how many turns it reviewed and keeps the full transcript.

## Tests

```sh
npm test
npm exec --prefix XI-Coach -- playwright install chromium --only-shell
npm run test:e2e --prefix XI-Coach
PSYCHE_LIVE_E2E=1 npm run test:e2e --prefix XI-Coach
```

The live browser suite uses the configured providers. It exercises the case briefing, real text conversation, progressive coaching, debrief, and WebRTC microphone controls. Set `PSYCHE_MIC_FIXTURE` to an absolute PCM WAV path with about 30 seconds of leading silence to test speech transcription and scoring as well.

## Databricks Apps

Use the tracked repository root as the app source. [`app.yaml`](app.yaml) starts FastAPI on the managed port and checks `/health`; the build script compiles the Vite studio into `XI-Coach/dist`. Attach three secret resources with keys `elevenlabs-api-key`, `elevenlabs-agent-id`, and `openrouter-api-key`, and use the values from your local `.env`. The app needs outbound HTTPS to ElevenLabs and OpenRouter. Use fictional information in the rehearsal.
