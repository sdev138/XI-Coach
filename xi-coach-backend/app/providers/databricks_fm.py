"""Direct Databricks Foundation Model API provider.

Talks to a Databricks-served model through the OpenAI-compatible serving-endpoints
API (the officially supported client path). This is the demo-safe default: no agent
to deploy, just a model to call.
"""

from __future__ import annotations

import json

from openai import OpenAI

from app.prompts import (
    FINAL_EVAL_SYSTEM,
    LIVE_ANALYSIS_SYSTEM,
    render_eval_user,
    render_live_user,
)
from app.schema import (
    FinalEvaluation,
    FinalEvaluationRequest,
    LiveAnalysis,
    LiveAnalysisRequest,
)


class DatabricksFMProvider:
    name = "databricks-fm"

    def __init__(self, host: str, token: str, model: str):
        if not host or not token:
            raise ValueError("DATABRICKS_HOST and DATABRICKS_TOKEN are required")
        self.model = model
        self._client = OpenAI(
            base_url=f"{host.rstrip('/')}/serving-endpoints",
            api_key=token,
        )

    def _complete_json(self, system: str, user: str, max_tokens: int) -> dict:
        resp = self._client.chat.completions.create(
            model=self.model,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            temperature=0.2,
            max_tokens=max_tokens,
            response_format={"type": "json_object"},
        )
        content = resp.choices[0].message.content or "{}"
        return json.loads(content)

    def analyze(self, req: LiveAnalysisRequest) -> LiveAnalysis:
        data = self._complete_json(
            LIVE_ANALYSIS_SYSTEM, render_live_user(req), max_tokens=900
        )
        return LiveAnalysis.model_validate(data)

    def evaluate(self, req: FinalEvaluationRequest) -> FinalEvaluation:
        data = self._complete_json(
            FINAL_EVAL_SYSTEM, render_eval_user(req), max_tokens=1600
        )
        return FinalEvaluation.model_validate(data)
