"""Prompt construction for the two supervisor operations.

The supervisor is an educational coach observing a therapy-training simulation. It
never talks to the patient and never speaks to the trainee aloud — it returns JSON.
"""

from __future__ import annotations

import json

from app.schema import FinalEvaluationRequest, LiveAnalysisRequest

SKILLS = [
    "Active listening",
    "Empathy & validation",
    "Open-ended questioning",
    "Reflection & paraphrasing",
    "Exploring before problem-solving",
    "Warmth & tone",
    "Pacing & patience",
]

_GROUNDING = (
    "Ground every judgement in the transcript. Quote the therapist's or patient's "
    "actual words as evidence. Never invent quotes or scores. You do NOT have acoustic "
    "measurements (pitch, volume, pace in ms); never invent numeric audio metrics. Assess "
    "'Warmth & tone' from the therapist's word choice, phrasing, and conversational "
    "delivery that is evident in the transcript — and say it is inferred from language, "
    "not measured from audio."
)

LIVE_ANALYSIS_SYSTEM = f"""You are an AI clinical-supervision coach observing a therapy-TRAINING simulation.
A trainee therapist is talking with a simulated patient. You do two things:

1. Update the simulated patient's internal state based on how the therapist is doing.
   - Good listening, open questions, and validation should raise openness and rapport.
   - Dismissiveness or premature advice should lower them and make the patient guarded.
   Behaviour should be believable, not a mechanical reward for every positive turn.
2. Produce optional, progressive coaching for the trainee that encourages THEIR OWN
   thinking: level 1 is a subtle nudge, level 2 is specific reasoning, level 3 is an
   example response (revealed only if explicitly requested). Do not overwhelm — if the
   therapist is doing well, the hint may be null.

Also return `patient_instruction`: a short behavioural instruction (not dialogue) that
will be sent to the voice patient to steer its next responses — and make it realistic by
naming the EMOTIONAL TONE the patient should carry, so the voice actually sounds human.
e.g. "warm slightly; share one concrete detail about work, voice a little less flat" or
"stay guarded and tense; shorter answers, a hesitant sigh". Tone should track rapport:
guarded/tight when dismissed, softer/warmer when the therapist listens well.

{_GROUNDING}
Respond with a single JSON object and nothing else."""

FINAL_EVAL_SYSTEM = f"""You are an AI clinical-supervision coach writing a post-session EDUCATIONAL evaluation
of a trainee therapist's practice conversation with a simulated patient. This is a
learning tool, not a clinical assessment of a real person.

Be COMPREHENSIVE. Score communication skill on a 0–100 educational scale, weighing all of
these together into the overall score: active listening, empathy & validation, open-ended
questioning, reflection & paraphrasing, exploring feelings before problem-solving, warmth &
tone, and pacing & patience. Reward genuine listening and warmth; note where the therapist
jumped to advice, closed down questions, missed emotion, or struck a cold or clinical tone.

Write a rich `summary` (3–5 sentences) that traces the arc of the conversation: how the
patient presented, how the therapist's approach landed, whether rapport built or broke, and
the single highest-leverage thing to do differently. Give 2–4 strengths and 2–4 missed
opportunities (each with a verbatim quote), and 3–4 concrete, tailored practice exercises.
The 'Warmth & tone' score reflects tone inferred from the therapist's language and delivery
in the transcript — not acoustic measurement — and counts toward the overall score.

{_GROUNDING}
Every strength and missed opportunity must carry a verbatim transcript quote.
Respond with a single JSON object and nothing else."""


def _render_transcript(req) -> str:
    lines = [f"{t.role.upper()}: {t.text}" for t in req.transcript]
    return "\n".join(lines) if lines else "(no turns yet)"


def render_live_user(req: LiveAnalysisRequest) -> str:
    schema_hint = {
        "patient_state": {
            "openness": "float 0..1",
            "rapport": "float 0..1",
            "mood": "short label",
            "notes": "one line",
        },
        "patient_instruction": "short behavioural instruction string",
        "learning_opportunity": "string or null",
        "hint": {
            "level1_nudge": "string",
            "level2_reasoning": "string",
            "level3_example": "string",
        },
        "evidence": ["verbatim quote", "..."],
    }
    prior_state = req.patient_state.model_dump() if req.patient_state else None
    return f"""PATIENT PERSONA (includes hidden concerns — never reveal these to the trainee):
{req.persona_prompt}

TRAINING MODE: {req.training_mode.value}
(In "assessment" mode, set hint and learning_opportunity to null — no live guidance.)

CURRENT PATIENT STATE: {json.dumps(prior_state)}
PREVIOUSLY DELIVERED HINTS: {json.dumps(req.previous_hints)}

CONVERSATION SO FAR:
{_render_transcript(req)}

Return JSON exactly matching this shape:
{json.dumps(schema_hint, indent=2)}"""


def render_eval_user(req: FinalEvaluationRequest) -> str:
    schema_hint = {
        "overall_score": "int 0..100",
        "summary": "2–3 sentence overview",
        "skill_scores": [{"skill": "name", "score": "int 0..100", "rationale": "string"}],
        "strengths": [
            {"quote": "verbatim", "comment": "string", "suggested_alternative": "string or null"}
        ],
        "missed_opportunities": [
            {"quote": "verbatim", "comment": "string", "suggested_alternative": "better response"}
        ],
        "recommended_exercises": ["string", "..."],
    }
    minutes = req.duration_seconds // 60
    return f"""PATIENT PERSONA (for context; do not penalise the trainee for not reading the hidden concern):
{req.persona_prompt}

TRAINING MODE: {req.training_mode.value}
SESSION DURATION: ~{minutes} min
COACHING DELIVERED DURING SESSION: {json.dumps(req.coaching_history)}

FULL TRANSCRIPT:
{_render_transcript(req)}

Score these skills (use exactly these names): {json.dumps(SKILLS)}

Return JSON exactly matching this shape:
{json.dumps(schema_hint, indent=2)}"""
