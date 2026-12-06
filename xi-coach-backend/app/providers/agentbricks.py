"""Agent Bricks provider (placeholder).

Once you build the supervisor agent in the Databricks Agent Bricks workspace UI and
deploy it to a Model Serving endpoint, this provider will call that endpoint and map
its response into our schema. It is intentionally NOT implemented with invented SDK
calls — wire it up against the real endpoint contract your workspace gives you.

Setup sketch (verify against your workspace — do not assume):
  1. In Databricks, open Agent Bricks and create an agent (give it the Operation A /
     Operation B instructions from app/prompts.py as its system behaviour).
  2. Deploy it; note the serving endpoint name.
  3. Set SUPERVISOR_BACKEND=agentbricks and AGENTBRICKS_ENDPOINT=<that name> in .env.
  4. Implement analyze()/evaluate() below to POST to
     {host}/serving-endpoints/{endpoint}/invocations and validate the result with
     LiveAnalysis / FinalEvaluation.
"""

from __future__ import annotations

from app.schema import (
    FinalEvaluation,
    FinalEvaluationRequest,
    LiveAnalysis,
    LiveAnalysisRequest,
)


class AgentBricksProvider:
    name = "agentbricks"

    def __init__(self, host: str, token: str, endpoint: str):
        self.host = host
        self.token = token
        self.endpoint = endpoint

    def analyze(self, req: LiveAnalysisRequest) -> LiveAnalysis:
        raise NotImplementedError(
            "Agent Bricks provider not wired yet — see app/providers/agentbricks.py. "
            "Use SUPERVISOR_BACKEND=databricks-fm until the agent endpoint exists."
        )

    def evaluate(self, req: FinalEvaluationRequest) -> FinalEvaluation:
        raise NotImplementedError(
            "Agent Bricks provider not wired yet — see app/providers/agentbricks.py."
        )
