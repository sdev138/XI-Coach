"""Adapt the studio's supervisor contract to the existing Decision-1 scoring."""

from fastapi import HTTPException
from pydantic import ValidationError

from app.schema import (
    CoachingHint,
    FinalEvaluation,
    FinalEvaluationRequest,
    LiveAnalysis,
    LiveAnalysisRequest,
    PatientState,
    SkillScore,
    TrainingMode,
    TranscriptMoment,
    Turn as StudioTurn,
)

from .coaching import CaseId, Turn, analyze_live, evaluate
from .providers import Providers
from .scenarios import SCENARIOS


class StudioAnalysisRequest(LiveAnalysisRequest):
    scenario_id: CaseId | None = None


class StudioEvaluationRequest(FinalEvaluationRequest):
    scenario_id: CaseId | None = None


class StudioEvaluation(FinalEvaluation):
    overall_score: int | None = None
    reviewed_turns: int | None = None


def context_for(request: StudioAnalysisRequest | StudioEvaluationRequest) -> str:
    if request.scenario_id is None:
        return request.persona_prompt
    scenario = SCENARIOS.get(request.scenario_id)
    if scenario is None:
        raise HTTPException(404, "This practice case doesn’t exist. Start a new case.")
    return scenario.briefing


def numbered_turns(transcript: list[StudioTurn], limit: int) -> list[Turn]:
    start = max(0, len(transcript) - limit)
    try:
        return [
            Turn(id=index, role=turn.role, text=turn.text)
            for index, turn in enumerate(transcript[start:], start + 1)
        ]
    except ValidationError:
        raise HTTPException(422, "The transcript contains an invalid turn.") from None


async def analyze_studio(providers: Providers, request: StudioAnalysisRequest) -> LiveAnalysis:
    turns = numbered_turns(request.transcript, 160)
    therapist = next((turn for turn in reversed(turns) if turn.role == "therapist"), None)
    if therapist is None:
        raise HTTPException(422, "Make a therapist turn before requesting guidance.")
    result = await analyze_live(providers, context_for(request), turns)
    openness = result.score
    mood = "guarded" if openness < 0.34 else "tentative" if openness < 0.67 else "engaged"
    rapport = openness
    if request.patient_state is not None:
        rapport = 0.7 * request.patient_state.rapport + 0.3 * openness
    guide = result.guidance if request.training_mode != TrainingMode.assessment else None
    return LiveAnalysis(
        patient_state=PatientState(openness=openness, rapport=rapport, mood=mood),
        patient_instruction=result.patient_instruction,
        learning_opportunity=guide.title if guide else None,
        hint=CoachingHint(
            level1_nudge=guide.nudge,
            level2_reasoning=guide.reasoning,
            level3_example=guide.example,
        ) if guide else None,
        evidence=[therapist.text] if guide else [],
    )


async def evaluate_studio(providers: Providers, request: StudioEvaluationRequest) -> StudioEvaluation:
    result = await evaluate(providers, context_for(request), numbered_turns(request.transcript, 160))
    practice = result.practice
    return StudioEvaluation(
        overall_score=round(result.overall_score * 100) if result.overall_score is not None else None,
        reviewed_turns=result.reviewed_turns,
        summary=f"The review considered {result.reviewed_turns} of {len(request.transcript)} transcript turns.",
        skill_scores=[
            SkillScore(skill=skill.capitalize(), score=round(score * 100), rationale="")
            for skill, score in result.skills.items()
        ],
        strengths=[TranscriptMoment(
            quote=result.strength.excerpt, comment="The review identified this as a supportive response.",
        )] if result.strength else [],
        missed_opportunities=[TranscriptMoment(
            quote=result.opportunity.excerpt,
            comment="Revisit how you might respond at this moment.",
            suggested_alternative=practice.example if practice else None,
        )] if result.opportunity else [],
        recommended_exercises=[practice.exercise] if practice else [],
    )
