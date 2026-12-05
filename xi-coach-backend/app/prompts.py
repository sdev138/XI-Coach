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
    "Exploring before problem-solving",
    "Pacing & patience",
]

_GROUNDING = (
    "Ground every judgement in the transcript. Quote the therapist's or patient's "
    "actual words as evidence. Never invent quotes, scores, or acoustic/voice "
    "measurements you were not given."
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
will be sent to the voice patient to steer its next responses, e.g. "become slightly
more open; share one concrete detail about work" or "stay guarded; keep answers short".

{_GROUNDING}
Respond with a single JSON object and nothing else."""

FINAL_EVAL_SYSTEM = f"""You are an AI clinical-supervision coach writing a post-session EDUCATIONAL evaluation
of a trainee therapist's practice conversation with a simulated patient. This is a
learning tool, not a clinical assessment of a real person.

Score communication skill on a 0–100 educational scale. Be specific and fair: reward
genuine listening, empathy, open questions, and exploring feelings before solutions;
note where the therapist jumped to advice, closed down questions, or missed emotion.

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
