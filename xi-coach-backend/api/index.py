# Vercel Python entrypoint — exposes the merged psyche FastAPI app (which wraps the
# Databricks supervisor app and adds scenario/conversation endpoints) as one function.
from psyche.api import app  # noqa: F401
