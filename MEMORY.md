# Project memory

---

## 2026-12-05 — Main frontend integration

- The landing, session, and results screens from `origin/main` are the primary app. The combined server accepts both the studio's supervisor payload and the original practice API payload.
- Microsoft-Decision-1 scores completed therapist turns for the floating orb. The orb uses deep clay for guarded, ochre for tentative, and bright sage for engaged. The Databricks supervisor is available as an alternate provider.
- A configured `ELEVENLABS_AGENT_ID` in the root `.env` supplies the server-managed Emma case. Client-side agent IDs remain available for explicit persona overrides.

---

## 2026-12-05 — Psyche prototype

- Backend lives in `xi-coach-backend/psyche`; the existing Vite project is a thin practice and browser test workflow. Build with `npm run build`, start with `npm start`, and run API tests with `npm test` at the repository root.
- `xi-coach-backend/elevenlabs/emma.json` is the private patient-agent configuration. `provision.mjs` uses the ElevenLabs CLI and adds the agent ID to the ignored root `.env`; the original agent was not modified.
- OpenRouter uses `microsoft/microsoft-decision-1` through `/api/alpha/decisions`. It returns typed judgments. Debrief excerpts come from the matching transcript turn IDs.
- Long debriefs report how many complete turns fit the model context and keep the full transcript visible. Live guidance only displays for its own turn, and a late debrief cannot replace a newer saved session.
- Databricks deployment is configured in `app.yaml` for the repository root. A Databricks workspace sign-in and three secret resources are needed for a hosted deployment.

---

## 2026-12-05

- ElevenLabs CLI onboarding created a local `.env` at the repository root. The root `.gitignore` excludes it.
- The frontend already declares `@elevenlabs/react`. Further integration depends on whether the user wants SDK-only setup or a specific feature.
