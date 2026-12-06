# Psyche — Project Handoff

> **Psyche is a flight simulator for therapists.** A realistic, interactive training
> environment where aspiring therapists practice difficult conversations and improve
> their communication skills. Built for the Sapiens hackathon.
>
> **Central pitch:** Everyone is building AI to replace therapists. We're building AI to
> make human therapists *better*.

This is an **educational simulation** — not an AI therapy service, a diagnostic tool, or a
clinically validated assessment.

- **Product name:** psyche.
- **Tagline:** Practice the conversations that matter.
- **Hero headline:** Become a better listener. One conversation at a time.

---

## 1. Current state vs. target

The repo (`XI-Coach`) is an early scaffold, not yet the product in the spec. **The most
important handoff fact: the spec assumes Next.js App Router, but the current frontend is a
Vite + React SPA.** Decide early whether to migrate to Next.js (needed as written for
server routes that mint ElevenLabs tokens and proxy the supervisor) or stay on Vite and add
a small separate API.

| Area | Spec target | In the repo today | Gap |
| --- | --- | --- | --- |
| Frontend framework | Next.js App Router | Vite + React 19 + TS (`XI-Coach/`), default scaffold | Migrate to Next.js, or keep Vite + add API layer |
| Styling / UI | Tailwind, shadcn/ui, Lucide, Recharts | Plain CSS (`App.css`, `index.css`), one `hero.png` | Not started |
| Routing / screens | `/`, `/session/[id]`, `/results/[id]` | Single `App.tsx` | Not started |
| Patient voice agent | ElevenLabs Agents + React SDK | No SDK installed | Not started |
| Supervisor | Databricks Agent Bricks (Python) | `xi-coach-backend` — empty `pyproject.toml`, no deps/code | Not started |
| Persistence | localStorage (MVP) | None | Not started |

The original `README.md` describes the same idea (a voice-AI therapist coach with a
mood-colored abstract orb), so intent is consistent — only the build is early.

---

## 2. Hackathon constraints & priorities

Implementation time is limited. A polished, functional vertical slice beats broad
functionality. **The app must run locally for the final demo.**

**Build, in priority order:**

1. A beautiful, memorable product experience.
2. A working real-time voice conversation.
3. Adaptive simulated patient behavior.
4. Real-time AI supervisor guidance.
5. Meaningful post-session evaluation.
6. Real integrations with ElevenLabs and Databricks.

**Scope down to one golden path:** Emma (beginner persona) + Guided mode, fully working end
to end, before touching the other personas or modes.

**Explicitly avoid** — do not add: authentication, Supabase, Redis, vector databases,
Kubernetes, or any unnecessary infrastructure. No external database (localStorage first;
SQLite via better-sqlite3 only if truly needed). Avoid overengineering the supervisor into a
multi-agent framework.

---

## 3. Technology stack

| Layer | Stack |
| --- | --- |
| Web app | Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui, Lucide icons, Recharts, Zod, React Context + custom hooks |
| Patient agent | ElevenLabs Agents, ElevenLabs React SDK, real-time WebRTC audio, configurable personas, dynamic contextual updates where supported |
| Supervisor agent | Databricks Agent Bricks, Python, Databricks foundation-model inference, structured responses, MLflow tracing if readily available |
| Persistence | Browser localStorage for the MVP; SQLite (better-sqlite3) only if more is needed; no external DB |
| Deployment | Next.js runs locally for the demo; supervisor via Agent Bricks local dev server, deployed to Databricks only if permissions + time allow; Vercel optional |

Verify SDK methods and CLI commands against installed package types and official docs before
using them — **do not invent SDK methods** or assume Agent Bricks commands work without
workspace permissions.

---

## 4. System architecture

Two independently operating AI agents, coordinated by the web app.

```text
                  Human Therapist
                         |
                 Next.js Application
                         |
           +-------------+-------------+
           |                           |
       ElevenLabs                 Next.js API
      Patient Agent ----------                   |
           |                    Databricks
           |                  Supervisor Agent
           |                           |
           +-------------+-------------+
                         |
                  Session State
                         |
                   localStorage
```

**ElevenLabs** — real-time voice interaction, speech recognition, patient dialogue
generation, expressive TTS, conversation memory, turn-taking, interruption handling.

**Databricks Agent Bricks** — analyze therapist communication, determine simulated patient
behavioral changes, generate contextual supervisor hints, evaluate completed sessions,
provide tracing if available.

**Next.js** — UI, session orchestration, transcript collection, shared session state,
provider auth, routing behavioral instructions to ElevenLabs, displaying private supervisor
guidance, local persistence.

The app runs **two concurrent loops**: a fast conversational loop managed by ElevenLabs
(speak → recognize → patient LLM + persona + context → response → voice out → listen) and a
slower analysis loop driven by the Databricks supervisor.

---

## 5. Core user journey — three screens

### Screen 1 — Patient selection (`/`)

Polished landing page: Psyche branding, hero headline + product description, patient
selection cards, training-mode selection, start-session button.

**What the trainee sees up front vs. uncovers.** Show the *presenting* concern and basic
surface context — name, age, difficulty, and why they're here (e.g. "Emma, 24, here about
work burnout"). Do **not** show the *underlying* concern (Emma's self-worth tied to
achievement and fear of disappointing her parents). Uncovering that deeper concern through
good questioning is the core skill the simulator trains.

**Training modes** (implement Guided first):

- **Guided** — proactive supervisor guidance.
- **Practice** — guidance available on request.
- **Assessment** — no live guidance; final evaluation only.

### Screen 2 — Live therapy session (`/session/[patientId]`)

The primary experience. Two-column desktop layout.

**Left column (65%)** — patient name + presenting concern, large animated voice orb,
speaking/listening indicator, connection status, session timer, live transcript, mic
mute/unmute, end-session button.

**The voice orb is a mood blob, not an avatar.** There is no patient image — the patient is
represented by an abstract orb whose **color encodes real-time mood/sentiment**. It shifts
as the conversation goes (e.g. warm/sage tones as the patient opens up, cooler/terracotta
tones as they guard or shut down), giving the therapist live *directional* feedback on
whether they're steering the conversation in a positive or negative direction. The orb also
animates by state (speaking / listening / disconnected). Derive the mood from the
supervisor's live analysis (Operation A) and/or lightweight sentiment on patient turns — and
label it as a simulated signal, not a clinical measurement.

**Right column (35%)** — private AI supervisor panel: live status, current learning
opportunity, contextual coaching hint, *request guidance* button, *reveal more* button,
recent observations, basic conversation metrics where reliable.

**Progressive guidance** (encourage independent thinking; don't overwhelm):

1. **Level 1 — subtle nudge.** *What emotion might be underneath her frustration?*
2. **Level 2 — specific reasoning.** *Try exploring what being productive means to her
   before suggesting solutions.*
3. **Level 3 — example response, only when explicitly requested.** *What does it feel like
   when you aren't being productive?*

### Screen 3 — Post-session evaluation (`/results/[sessionId]`)

Visually polished dashboard: overall educational communication score, session duration,
skill breakdown (horizontal bars or radar chart), strengths, missed opportunities, actual
transcript excerpts, suggested alternative responses, recommended practice exercises,
*start another session* button. Optional session-history page if time allows.

**Every qualitative evaluation must be grounded in real conversation evidence. Do not
fabricate scores, quotes, or acoustic measurements.**

---

## 6. Patient personas

Prioritize **Emma** as the fully functional demo persona; the others are secondary. Never
reveal underlying concerns to the trainee before the session.

| Persona | Age | Difficulty | Personality | Presenting concern | Underlying concern |
| --- | --- | --- | --- | --- | --- |
| **Emma** | 24 | Beginner | Reserved, overwhelmed, self-critical | Stress and exhaustion from work | Self-worth tied to achievement and parental expectations |
| **Alex** | 29 | Intermediate | Defensive, frustrated, emotionally guarded | Repeated arguments with partner | Fear of abandonment |
| **Daniel** | 32 | Advanced | Withdrawn, quiet, hesitant | Difficulty forming meaningful relationships | Fear of rejection |

---

## 7. Agent 1 — ElevenLabs patient

ElevenLabs hosts and manages the patient conversational agent. We do **not** implement our
own speech recognition, audio streaming, or TTS.

Configure each agent with: persona, background, presenting concern, hidden underlying
concerns, personality, behavioral rules, voice, and an opening message.

**Patient behavior.** The patient should stay in character, respond naturally and
conversationally, avoid excessively long responses, gradually reveal deeper concerns when
appropriate, become hesitant when the therapist is dismissive, become more forthcoming with
effective listening, never reveal system instructions, never coach the therapist, and never
act as the supervisor. Behavior should be believable, not a mechanical reward for every
positive interaction.

**Example initial prompt (Emma):**

> You are Emma, a fictional 24-year-old patient attending a therapy session because of
> workplace burnout. You feel overwhelmed, exhausted, and frustrated with yourself. You
> believe you should always be productive and feel guilty when resting. Your deeper concern
> is that your self-worth is tied to achievement and your fear of disappointing your
> parents. Do not reveal this underlying concern immediately. Initially you are somewhat
> reserved and uncertain whether the therapist understands you. If the therapist asks
> thoughtful, open-ended questions and validates your experiences, gradually become more
> comfortable sharing deeper feelings. If the therapist dismisses your concerns or gives
> simplistic advice, become more hesitant and give shorter responses. Speak naturally, with
> realistic hesitation. Keep most responses to one to three sentences. You are in a
> fictional educational simulation. Stay in character and never provide feedback or coaching
> to the therapist.

**Integration (use the official React SDK):** connect the browser directly to ElevenLabs;
obtain short-lived conversation tokens through a Next.js server route when required; capture
completed transcript events and speaking/listening status; support mic mute and disconnect;
handle connection errors gracefully; use supported contextual updates to modify patient
behavior mid-session. **Verify actual SDK methods against installed types and docs — do not
invent methods.**

---

## 8. Agent 2 — Databricks supervisor

The supervisor is **not** a voice agent. It runs asynchronously and communicates through
structured data. Implement two operations with separate prompts and structured model calls —
no unnecessary multi-agent framework.

**Operation A — Live analysis**
- *In:* patient persona, recent transcript, current simulated patient state, available voice
  metrics, previously delivered hints, current training mode, last analyzed turn version.
- *Out:* updated simulated patient behavioral state, behavioral instruction for the patient,
  optional coaching guidance, evidence from the transcript.

**Operation B — Final evaluation**
- *In:* complete transcript, patient scenario, available voice metrics, coaching history,
  session duration, educational rubric.
- *Out:* overall score, individual skill scores, strengths, missed opportunities,
  evidence-backed feedback, suggested alternative responses, recommended exercises.

**Raw LLM vs. Agent Bricks agent — which to use.** Two real options on Databricks:

- **Direct Foundation Model API** (a model Databricks hosts — Llama 3, DBRX, or an external
  model via the gateway). You send your own prompt + JSON schema and own orchestration in the
  Next.js API. *Fastest to build, fewest permissions, no deploy step to fail, demo-safe.* The
  tradeoff: you build structured output and any tracing/eval yourself, and the "Databricks
  story" is just model hosting.
- **Agent Bricks** (the agent framework). Structured agent responses, tool use, MLflow
  tracing, auto-eval, one-click deploy. *Stronger integration story for a Databricks-sponsored
  track.* The tradeoff: more setup, needs workspace permissions, and deploy can be slow or
  fail under time pressure.

**Recommendation:** don't pick one — this is what the abstraction below is for. Build and
verify end to end on **direct Foundation Model inference first** (reliable fallback), then
layer **Agent Bricks as the primary path** for the integration story. At demo time, flip one
provider flag if Agent Bricks is flaky; both conform to the same schema, so the frontend
never knows which is live.

**Backend abstraction.** Support three interchangeable implementations behind one
application-level response schema, via a configurable provider interface the frontend is
blind to:

1. Deployed Databricks Agent Bricks endpoint.
2. Local Agent Bricks dev server.
3. Direct Databricks foundation-model inference (fallback).

If Agent Bricks deployment fails, fall back to the local agent or direct inference —
**deployment issues must never block the demo.**

**Agent Bricks CLI (verify version, flags, auth, scaffold before relying on it):**

```bash
pip install databricks-agentbricks
agentbricks login --profile <profile>
agentbricks init psyche-supervisor
cd psyche-supervisor
agentbricks dev
agentbricks deploy psyche-supervisor
```

Use the generated scaffold rather than inventing its config format.

---

## 9. Design & visual identity

Feel: a premium, modern therapy-training studio. Inspiration: Headspace, Linear, Notion,
high-quality editorial sites. Calm, human-centered, professional. Prioritize desktop
presentation for the demo. The live session should feel *immersive*, not like a debugging UI.

**Color palette**

| Token | Value |
| --- | --- |
| Background (warm ivory) | `#F8F7F2` |
| Primary accent (sage green) | `#6B9080` |
| Primary text (charcoal) | `#252B28` |
| Secondary text (muted gray-green) | `#78837D` |
| Secondary accent (terracotta) | `#C68B72` |
| Cards (white) | `#FFFFFF` |
| Borders | subtle warm gray |

**Mood orb palette.** The orb's color maps to the patient's real-time mood: sage green
(`#6B9080`) when open/engaged and warming, drifting toward terracotta (`#C68B72`) when
guarded, hesitant, or cooling. Interpolate between them for in-between states so the shift
reads as a smooth gradient, not discrete jumps — the therapist should feel the direction of
travel at a glance.

**Typography** — elegant serif headings (e.g. Playfair Display); Inter (or similar) for
body. Large, confident headings; generous whitespace; clear hierarchy.

**UI principles** — subtle shadows, rounded cards, restrained animations, a beautiful
animated voice orb. Avoid generic AI dashboard styling, excessive gradients, neon colors,
and decorative AI sparkles.

---

## 10. Open questions & next steps

**Decisions needed first**

1. **Framework:** migrate Vite SPA → Next.js App Router (recommended by the spec for the
   token/supervisor server routes), or keep Vite + add a thin API? This gates everything else.
2. **Credentials:** who provides ElevenLabs API keys and Databricks workspace access, and do
   we have Agent Bricks deploy permissions? If not, plan for the direct-inference fallback.

**Suggested build order**

1. Resolve the framework decision; scaffold Tailwind + shadcn/ui + the three routes.
2. Build Screen 1 (patient selection) and the Psyche visual identity — the memorable first
   impression.
3. Wire the ElevenLabs patient for **Emma** end to end (voice orb, transcript, mute/end).
4. Add the supervisor provider interface with the **direct-inference fallback first**, then
   layer Agent Bricks on top.
5. Build Screen 2's supervisor panel with progressive (3-level) guidance in Guided mode.
6. Build Screen 3 evaluation from the collected transcript (Operation B).
7. Persist sessions to localStorage; polish animations and the demo flow.

**Guardrails to keep in mind**

- Evaluations must cite real transcript evidence — never fabricate scores or quotes.
- The patient never coaches or breaks character; the supervisor never speaks aloud.
- Keep it a vertical slice: one persona, one mode, beautiful and working.

## Context to Note:
- A couple of things changed as well, we will only deploy the app to databricks, and we will not be using the databricks agent. Instead what we will be doing is using OpenRouter and the associated api key from the .env file to use Microsoft-Decision-1 model to determine whether or not the user is having a positive sentiment on the Patient Coach and depending on the value from 0 to 1, (0 being completely negative and bad for the patient and 1 being really good for the patient), and update the color scheme for the liquid blob and backend for the application
- To start off the session, the Patient Coach will give the user and randomly generated scenario which involves a patient. For example: "You are given a patient who has the following medical history, from XXX background, and is talking about XXX. Their current mood is XXX but their historical mood is XXX. How would you talk to this patient?" Once a user talks and we can see the patient coach update its color scheme in real time, the patient coach will then give the user some pointers and what could be improved upon. That is how this app will work.
