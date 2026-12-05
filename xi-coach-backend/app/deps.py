"""Provider selection. The frontend never sees which backend is active."""

from __future__ import annotations

import os
from functools import lru_cache

from app.providers.base import SupervisorProvider


@lru_cache(maxsize=1)
def get_provider() -> SupervisorProvider:
    backend = os.getenv("SUPERVISOR_BACKEND", "databricks-fm").strip()
    host = os.getenv("DATABRICKS_HOST", "")
    token = os.getenv("DATABRICKS_TOKEN", "")

    if backend == "databricks-fm":
        from app.providers.databricks_fm import DatabricksFMProvider

        model = os.getenv("SUPERVISOR_MODEL", "databricks-meta-llama-3-3-70b-instruct")
        return DatabricksFMProvider(host=host, token=token, model=model)

    if backend == "agentbricks":
        from app.providers.agentbricks import AgentBricksProvider

        endpoint = os.getenv("AGENTBRICKS_ENDPOINT", "")
        return AgentBricksProvider(host=host, token=token, endpoint=endpoint)

    raise ValueError(f"Unknown SUPERVISOR_BACKEND: {backend!r}")
