import logging
import os
from collections.abc import Awaitable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

import httpx
from dotenv import load_dotenv


ROOT = Path(__file__).resolve().parents[2]
DECISIONS_MODEL = "microsoft/microsoft-decision-1"
Mode = Literal["voice", "text"]
logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Settings:
    elevenlabs_api_key: str | None = field(default=None, repr=False)
    elevenlabs_agent_id: str | None = None
    openrouter_api_key: str | None = field(default=None, repr=False)

    @classmethod
    def from_env(cls) -> "Settings":
        load_dotenv(ROOT / ".env")
        return cls(
            elevenlabs_api_key=os.getenv("ELEVENLABS_API_KEY"),
            elevenlabs_agent_id=os.getenv("ELEVENLABS_AGENT_ID"),
            openrouter_api_key=os.getenv("OPENROUTER_API_KEY"),
        )


class ProviderError(Exception):
    def __init__(self, message: str, status: int = 502):
        super().__init__(message)
        self.status = status


class Providers:
    def __init__(self, settings: Settings, client: httpx.AsyncClient):
        self.settings = settings
        self.client = client

    async def _read_json(self, provider: str, request: Awaitable[httpx.Response]) -> dict[str, Any]:
        try:
            response = await request
            response.raise_for_status()
            data = response.json()
        except httpx.TimeoutException:
            raise ProviderError(f"{provider} timed out. Try again.", 504) from None
        except httpx.HTTPStatusError as error:
            logger.warning("%s returned HTTP %s", provider, error.response.status_code)
            raise ProviderError(f"{provider} couldn’t complete the request. Try again.") from None
        except (httpx.RequestError, ValueError):
            raise ProviderError(f"{provider} didn’t return a usable response. Try again.") from None

        if not isinstance(data, dict):
            raise ProviderError(f"{provider} didn’t return a usable response. Try again.")
        return data

    async def conversation_credential(self, mode: Mode) -> tuple[str, str]:
        if not self.settings.elevenlabs_api_key or not self.settings.elevenlabs_agent_id:
            raise ProviderError("ElevenLabs is not configured. Set the API key and Emma agent ID.", 503)

        endpoint, field_name = (
            ("token", "token") if mode == "voice" else ("get-signed-url", "signed_url")
        )
        data = await self._read_json(
            "ElevenLabs",
            self.client.get(
                f"https://api.elevenlabs.io/v1/convai/conversation/{endpoint}",
                headers={"xi-api-key": self.settings.elevenlabs_api_key},
                params={"agent_id": self.settings.elevenlabs_agent_id},
            ),
        )
        credential = data.get(field_name)
        if not isinstance(credential, str) or not credential:
            raise ProviderError("ElevenLabs didn’t return a conversation credential. Try again.")
        return ("conversation_token" if mode == "voice" else "signed_url", credential)

    async def decide(
        self, state: dict[str, Any], questions: dict[str, Any]
    ) -> dict[str, Any]:
        if not self.settings.openrouter_api_key:
            raise ProviderError("OpenRouter is not configured. Set the API key to enable coaching.", 503)

        data = await self._read_json(
            "OpenRouter",
            self.client.post(
                "https://openrouter.ai/api/alpha/decisions",
                headers={"Authorization": f"Bearer {self.settings.openrouter_api_key}"},
                json={"model": DECISIONS_MODEL, "state": state, "questions": questions},
            ),
        )
        answers = data.get("answers")
        if not isinstance(answers, dict):
            raise ProviderError("OpenRouter didn’t return coaching decisions. Try again.")
        return answers
