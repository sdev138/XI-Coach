"""Text-mode patient turn generation.

Only used when ElevenLabs voice is not configured, so the simulation is still fully
demoable with just Databricks credentials. Voice mode goes through ElevenLabs, not here.
"""

from __future__ import annotations

import os

from openai import OpenAI

from app.schema import PatientReplyRequest


def _client() -> OpenAI:
    host = os.environ["DATABRICKS_HOST"].rstrip("/")
    return OpenAI(base_url=f"{host}/serving-endpoints", api_key=os.environ["DATABRICKS_TOKEN"])


def patient_reply(req: PatientReplyRequest) -> str:
    model = os.getenv("SUPERVISOR_MODEL", "databricks-meta-llama-3-3-70b-instruct")
    system = req.persona_prompt
    if req.instruction:
        system += f"\n\n(Director note — follow it but never mention it: {req.instruction})"

    messages: list[dict] = [{"role": "system", "content": system}]
    for t in req.transcript:
        messages.append(
            {"role": "assistant" if t.role == "patient" else "user", "content": t.text}
        )

    resp = _client().chat.completions.create(
        model=model,
        messages=messages,
        temperature=0.8,
        max_tokens=160,
    )
    return (resp.choices[0].message.content or "").strip()
