# Vercel Python entrypoint — exposes the FastAPI ASGI app as a single serverless function.
# All routes are rewritten here by vercel.json.
from app.main import app  # noqa: F401
