"""Application-level supervisor schema.

Every provider (direct Foundation Model API, Agent Bricks, ...) must return these
exact shapes, so the frontend never needs to know which backend is live.
"""

from __future__ import annotations

from enum import Enum

from pydantic import BaseModel, Field


class TrainingMode(str, Enum):
    guided = "guided"
    practice = "practice"
    assessment = "assessment"


class Turn(BaseModel):
    role: str = Field(description='"therapist" or "patient"')
    text: str


class PatientState(BaseModel):
    """The simulated patient's internal state, updated each analysis pass."""

    openness: float = Field(ge=0, le=1, description="0 = fully guarded, 1 = fully open")
    rapport: float = Field(ge=0, le=1, description="0 = no trust, 1 = strong trust")
    mood: str = Field(description="short label, e.g. 'guarded', 'tentative', 'engaged'")
    notes: str = Field(default="", description="one line on why the state is where it is")


class CoachingHint(BaseModel):
    """Progressive guidance — reveal one level at a time, deepest only on request."""

    level1_nudge: str = Field(description="a subtle question that prompts reflection")
    level2_reasoning: str = Field(description="more specific reasoning guidance")
    level3_example: str = Field(description="an example response, shown only when requested")


# ---- Operation A: live analysis -------------------------------------------------


class LiveAnalysisRequest(BaseModel):
    persona_id: str
    persona_prompt: str = Field(description="the patient's full persona, incl. hidden concern")
    transcript: list[Turn]
    patient_state: PatientState | None = None
    training_mode: TrainingMode = TrainingMode.guided
    previous_hints: list[str] = Field(default_factory=list)
    last_turn_index: int = -1


class LiveAnalysis(BaseModel):
    patient_state: PatientState
    patient_instruction: str = Field(
        description="behavioral instruction to push to the ElevenLabs patient agent"
    )
    learning_opportunity: str | None = Field(
        default=None, description="what the therapist could do better right now, if anything"
    )
    hint: CoachingHint | None = Field(
        default=None, description="coaching hint; omitted in assessment mode"
    )
    evidence: list[str] = Field(
        default_factory=list, description="verbatim transcript quotes grounding this analysis"
    )


# ---- Operation B: final evaluation ----------------------------------------------


class SkillScore(BaseModel):
    skill: str
    score: int = Field(ge=0, le=100)
    rationale: str


class TranscriptMoment(BaseModel):
    quote: str = Field(description="a verbatim excerpt from the transcript")
    comment: str
    suggested_alternative: str | None = None


class FinalEvaluationRequest(BaseModel):
    persona_id: str
    persona_prompt: str
    transcript: list[Turn]
    training_mode: TrainingMode = TrainingMode.guided
    coaching_history: list[str] = Field(default_factory=list)
    duration_seconds: int = 0


class FinalEvaluation(BaseModel):
    overall_score: int = Field(ge=0, le=100, description="educational communication score")
    summary: str
    skill_scores: list[SkillScore]
    strengths: list[TranscriptMoment]
    missed_opportunities: list[TranscriptMoment]
    recommended_exercises: list[str]


# ---- Text-mode patient reply (fallback when ElevenLabs voice is not configured) ----


class PatientReplyRequest(BaseModel):
    persona_id: str
    persona_prompt: str
    transcript: list[Turn]
    instruction: str | None = Field(
        default=None, description="optional behavioural nudge from the supervisor"
    )


class PatientReply(BaseModel):
    text: str
