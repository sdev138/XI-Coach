"""Psyche supervisor API.

Run locally:  uv run uvicorn app.main:app --reload --port 8000
"""

from __future__ import annotations

import os

from dotenv import load_dotenv

load_dotenv()  # load .env before anything reads the environment

import httpx  # noqa: E402
from fastapi import FastAPI, HTTPException  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402

from app.deps import get_provider  # noqa: E402
from app.schema import (  # noqa: E402
    FinalEvaluation,
    FinalEvaluationRequest,
    LiveAnalysis,
    LiveAnalysisRequest,
    PatientReply,
    PatientReplyRequest,
)

app = FastAPI(title="Psyche Supervisor", version="0.1.0")

_origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "backend": os.getenv("SUPERVISOR_BACKEND", "databricks-fm"),
        "model": os.getenv("SUPERVISOR_MODEL", ""),
    }


@app.get("/elevenlabs/token")
def elevenlabs_token(agent_id: str) -> dict:
    """Mint a short-lived conversation token for a (private) ElevenLabs agent.

    The browser never sees the API key — it calls this route, gets a token, and
    passes it to the ElevenLabs React SDK. For a public agent you can skip this and
    connect with the agent id directly.
    """
    api_key = os.getenv("ELEVENLABS_API_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="ELEVENLABS_API_KEY not set")

    # Only mint tokens for our own configured persona agents — never an arbitrary
    # agent_id, which would let any caller spend this account's conversation credits.
    allowed = {a.strip() for a in os.getenv("ELEVENLABS_ALLOWED_AGENTS", "").split(",") if a.strip()}
    if not allowed or agent_id not in allowed:
        raise HTTPException(status_code=403, detail="agent_id is not allowlisted")

    try:
        r = httpx.get(
            "https://api.elevenlabs.io/v1/convai/conversation/token",
            params={"agent_id": agent_id},
            headers={"xi-api-key": api_key},
            timeout=15,
        )
    except httpx.HTTPError as e:
        raise HTTPException(status_code=502, detail=f"elevenlabs request failed: {e}")
    if r.status_code != 200:
        raise HTTPException(status_code=502, detail=f"elevenlabs token failed: {r.text}")
    return r.json()


@app.post("/analyze", response_model=LiveAnalysis)
def analyze(req: LiveAnalysisRequest) -> LiveAnalysis:
    try:
        return get_provider().analyze(req)
    except NotImplementedError as e:
        raise HTTPException(status_code=501, detail=str(e))
    except Exception as e:  # keep the demo honest: surface the real error
        raise HTTPException(status_code=502, detail=f"supervisor analyze failed: {e}")


@app.post("/evaluate", response_model=FinalEvaluation)
def evaluate(req: FinalEvaluationRequest) -> FinalEvaluation:
    try:
        return get_provider().evaluate(req)
    except NotImplementedError as e:
        raise HTTPException(status_code=501, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"supervisor evaluate failed: {e}")


@app.post("/patient/reply", response_model=PatientReply)
def patient_reply_route(req: PatientReplyRequest) -> PatientReply:
    """Text-mode patient turn — used only when ElevenLabs voice isn't configured."""
    from app.patient import patient_reply

    try:
        return PatientReply(text=patient_reply(req))
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"patient reply failed: {e}")
