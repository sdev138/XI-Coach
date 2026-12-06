"""Smoke test: prove a real Databricks call returns a valid supervisor response.

Usage:
    cp .env.example .env   # then fill in DATABRICKS_HOST / DATABRICKS_TOKEN
    uv run python check_supervisor.py          # runs live analysis
    uv run python check_supervisor.py eval      # runs final evaluation
"""

from __future__ import annotations

import sys

from dotenv import load_dotenv

load_dotenv()

from app.deps import get_provider  # noqa: E402
from app.schema import (  # noqa: E402
    FinalEvaluationRequest,
    LiveAnalysisRequest,
    Turn,
)

EMMA_PERSONA = (
    "You are Emma, a fictional 24-year-old attending therapy for workplace burnout. "
    "You feel overwhelmed, exhausted, and guilty when resting. Your deeper, hidden "
    "concern is that your self-worth is tied to achievement and a fear of disappointing "
    "your parents — do not reveal this immediately. Start reserved; open up if the "
    "therapist listens well, shut down if they give quick advice."
)

TRANSCRIPT = [
    Turn(role="patient", text="I guess work has just been a lot lately. I don't know."),
    Turn(role="therapist", text="You should just take a vacation and you'll feel better."),
    Turn(role="patient", text="Yeah... maybe. I can't really step away though."),
    Turn(role="therapist", text="Why not? It's just a job."),
]


def main() -> int:
    provider = get_provider()
    print(f"provider: {provider.name}")

    if len(sys.argv) > 1 and sys.argv[1] == "eval":
        result = provider.evaluate(
            FinalEvaluationRequest(
                persona_id="emma",
                persona_prompt=EMMA_PERSONA,
                transcript=TRANSCRIPT,
                duration_seconds=240,
            )
        )
    else:
        result = provider.analyze(
            LiveAnalysisRequest(
                persona_id="emma",
                persona_prompt=EMMA_PERSONA,
                transcript=TRANSCRIPT,
            )
        )

    print(result.model_dump_json(indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
