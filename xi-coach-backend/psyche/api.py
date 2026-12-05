from contextlib import asynccontextmanager
from typing import Annotated

import httpx
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .coaching import CaseId, Evaluation, LiveAnalysis, Transcript, analyze_live, evaluate
from .providers import ROOT, Mode, ProviderError, Providers, Settings
from .scenarios import SCENARIOS, Scenario, random_scenario


class ConversationRequest(BaseModel):
    scenario_id: CaseId
    mode: Mode = "voice"


def get_scenario(scenario_id: str) -> Scenario:
    scenario = SCENARIOS.get(scenario_id)
    if scenario is None:
        raise HTTPException(404, "This practice case doesn’t exist. Start a new case.")
    return scenario


def get_providers(request: Request) -> Providers:
    return request.state.providers


ProviderDependency = Annotated[Providers, Depends(get_providers)]


def create_app(
    settings: Settings | None = None, *, transport: httpx.AsyncBaseTransport | None = None
) -> FastAPI:
    settings = settings or Settings.from_env()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        async with httpx.AsyncClient(timeout=httpx.Timeout(12, connect=4), transport=transport) as client:
            yield {"providers": Providers(settings, client)}

    app = FastAPI(title="Psyche practice API", lifespan=lifespan)

    @app.exception_handler(ProviderError)
    async def provider_error(_request: Request, error: ProviderError) -> JSONResponse:
        return JSONResponse({"detail": str(error)}, status_code=error.status)

    @app.get("/health")
    async def health():
        return {
            "status": "ok",
            "elevenlabs_configured": bool(settings.elevenlabs_api_key and settings.elevenlabs_agent_id),
            "openrouter_configured": bool(settings.openrouter_api_key),
        }

    @app.get("/api/scenario")
    async def scenario(response: Response, exclude: str | None = None):
        case = random_scenario(exclude)
        response.headers["Cache-Control"] = "no-store"
        return {**case.model_dump(), "briefing": case.briefing}

    @app.post("/api/conversation")
    async def conversation(
        body: ConversationRequest, response: Response, providers: ProviderDependency
    ):
        case = get_scenario(body.scenario_id)
        field, credential = await providers.conversation_credential(body.mode)
        response.headers["Cache-Control"] = "no-store"
        return {
            "connection_type": "webrtc" if body.mode == "voice" else "websocket",
            field: credential,
            "dynamic_variables": case.voice_variables(),
        }

    @app.post("/api/analyze")
    async def analyze(body: Transcript, providers: ProviderDependency) -> LiveAnalysis:
        case = get_scenario(body.scenario_id)
        if not any(turn.role == "therapist" for turn in body.turns):
            raise HTTPException(422, "Make a therapist turn before requesting guidance.")
        return await analyze_live(providers, case, body.turns)

    @app.post("/api/evaluate")
    async def debrief(body: Transcript, providers: ProviderDependency) -> Evaluation:
        return await evaluate(providers, get_scenario(body.scenario_id), body.turns)

    frontend = ROOT / "XI-Coach" / "dist"
    if frontend.is_dir():
        app.mount("/", StaticFiles(directory=frontend, html=True), name="studio")

    return app


app = create_app()
