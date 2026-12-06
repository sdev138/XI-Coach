"""The provider contract. Any supervisor backend implements this."""

from __future__ import annotations

from typing import Protocol

from app.schema import (
    FinalEvaluation,
    FinalEvaluationRequest,
    LiveAnalysis,
    LiveAnalysisRequest,
)


class SupervisorProvider(Protocol):
    name: str

    def analyze(self, req: LiveAnalysisRequest) -> LiveAnalysis:
        """Operation A — live analysis of the conversation so far."""
        ...

    def evaluate(self, req: FinalEvaluationRequest) -> FinalEvaluation:
        """Operation B — final, evidence-grounded session evaluation."""
        ...
