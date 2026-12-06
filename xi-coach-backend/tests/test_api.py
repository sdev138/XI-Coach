import json

import httpx
import pytest
from fastapi.testclient import TestClient

from psyche.api import create_app
from psyche.providers import Settings


TRANSCRIPT = [
    {"id": 1, "role": "patient", "text": "I haven't managed a full night of sleep this week."},
    {"id": 2, "role": "therapist", "text": "It sounds exhausting to never feel off the clock."},
    {"id": 3, "role": "patient", "text": "Yes, even when I'm home I think I should be working."},
    {"id": 4, "role": "therapist", "text": "Maybe you just need to turn off your notifications."},
]
SESSION = {"scenario_id": "after-hours", "turns": TRANSCRIPT}


@pytest.fixture
def client_factory():
    def create_client(upstream, settings=None):
        return TestClient(
            create_app(
                settings or Settings("eleven-secret", "agent_emma", "router-secret"),
                transport=httpx.MockTransport(upstream),
            )
        )

    return create_client


def no_upstream(request):
    pytest.fail(f"Unexpected upstream request to {request.url}")


def test_new_case_has_a_public_briefing_and_can_exclude_the_last_case(client_factory):
    with client_factory(no_upstream) as client:
        first = client.get("/api/scenario").json()
        next_case = client.get("/api/scenario", params={"exclude": first["id"]}).json()

    assert first["id"] != next_case["id"]
    assert first["patient"] == "Emma"
    assert first["current_mood"]
    assert first["usual_mood"]
    assert first["history"]
    assert "How would you" in first["briefing"]
    assert "self-worth" not in json.dumps(first).lower()


@pytest.mark.parametrize(
    ("mode", "path", "upstream_field", "client_field", "connection_type"),
    [
        ("voice", "/v1/convai/conversation/token", "token", "conversation_token", "webrtc"),
        ("text", "/v1/convai/conversation/get-signed-url", "signed_url", "signed_url", "websocket"),
    ],
)
def test_voice_credentials_are_ephemeral_and_tied_to_the_configured_agent(
    client_factory, mode, path, upstream_field, client_field, connection_type
):
    def upstream(request):
        assert request.url.host == "api.elevenlabs.io"
        assert request.url.path == path
        assert request.url.params["agent_id"] == "agent_emma"
        assert request.headers["xi-api-key"] == "eleven-secret"
        return httpx.Response(200, json={upstream_field: "short-lived-credential"})

    with client_factory(upstream) as client:
        response = client.post("/api/conversation", json={"scenario_id": "after-hours", "mode": mode})

    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert response.json()["connection_type"] == connection_type
    assert response.json()[client_field] == "short-lived-credential"
    assert "Emma" in response.json()["dynamic_variables"]["scenario_intro"]
    assert "eleven-secret" not in response.text


def test_live_signal_uses_the_latest_therapist_turn_and_accepts_zero(client_factory):
    def upstream(request):
        assert request.url == "https://openrouter.ai/api/alpha/decisions"
        assert request.headers["authorization"] == "Bearer router-secret"
        payload = json.loads(request.content)
        assert payload["model"] == "microsoft/microsoft-decision-1"
        assert payload["state"]["therapist_turn_id"] == 4
        assert payload["state"]["transcript"][-1] == TRANSCRIPT[-1]
        assert payload["questions"]["connection"]["type"] == "noul"
        return httpx.Response(
            200,
            json={"answers": {
                "connection": {"type": "noul", "noul": 0},
                "focus": {"type": "choice", "choice": "pacing"},
            }},
        )

    with client_factory(upstream) as client:
        response = client.post("/api/analyze", json=SESSION)

    assert response.status_code == 200
    assert response.json()["score"] == 0
    assert response.json()["turn_id"] == 4
    assert "guarded" in response.json()["patient_instruction"]
    assert response.json()["guidance"]["example"]


def test_refused_signal_is_not_a_score(client_factory):
    def upstream(_request):
        return httpx.Response(200, json={"answers": {"connection": {"type": "refusal"}}})

    with client_factory(upstream) as client:
        response = client.post("/api/analyze", json=SESSION)

    assert response.status_code == 502
    assert "score" not in response.json()


@pytest.mark.parametrize(("score", "mood"), [(0, "guarded"), (1, "engaged")])
def test_main_frontend_gets_openrouter_score_as_patient_openness(client_factory, score, mood):
    def upstream(request):
        payload = json.loads(request.content)
        assert payload["model"] == "microsoft/microsoft-decision-1"
        assert payload["state"]["therapist_turn_id"] == 4
        assert payload["state"]["transcript"][-1]["text"] == TRANSCRIPT[-1]["text"]
        return httpx.Response(
            200,
            json={"answers": {"connection": {"type": "noul", "noul": score}}},
        )

    with client_factory(upstream) as client:
        response = client.post("/api/analyze", json={
            "persona_id": "emma",
            "scenario_id": "after-hours",
            "persona_prompt": "Emma is here because work feels overwhelming.",
            "transcript": [{"role": turn["role"], "text": turn["text"]} for turn in TRANSCRIPT],
            "training_mode": "guided",
        })

    assert response.status_code == 200
    assert response.json()["patient_state"]["openness"] == score
    assert response.json()["patient_state"]["mood"] == mood


def test_debrief_cites_real_therapist_turns_and_ignores_invalid_evidence(client_factory):
    def upstream(request):
        payload = json.loads(request.content)
        assert payload["state"]["transcript"] == TRANSCRIPT
        assert "turn_1" not in payload["questions"]["strength"]["criteria"]
        return httpx.Response(
            200,
            json={"answers": {
                "reflection": {"type": "noul", "noul": 0.8},
                "validation": {"type": "noul", "noul": 0.7},
                "curiosity": {"type": "noul", "noul": 0.5},
                "pacing": {"type": "noul", "noul": 0.4},
                "strength": {"type": "choice", "choice": "turn_2", "quote": "Invented quote"},
                "opportunity": {"type": "choice", "choice": "turn_1"},
            }},
        )

    with client_factory(upstream) as client:
        response = client.post("/api/evaluate", json=SESSION)

    assert response.status_code == 200
    assert response.json()["overall_score"] == 0.6
    assert response.json()["strength"] == {"turn_id": 2, "excerpt": TRANSCRIPT[1]["text"]}
    assert response.json()["opportunity"] is None
    assert response.json()["practice"]["focus"] == "pacing"


def test_debrief_with_no_therapist_turn_does_not_call_a_model(client_factory):
    with client_factory(no_upstream) as client:
        response = client.post("/api/evaluate", json={**SESSION, "turns": TRANSCRIPT[:1]})

    assert response.status_code == 200
    assert response.json()["overall_score"] is None
    assert response.json()["skills"] == {}


def test_long_debrief_reviews_recent_complete_turns_without_rejecting_the_session(client_factory):
    turns = [
        {"id": number, "role": "therapist", "text": f"{number:02} " + "a" * 1997}
        for number in range(1, 20)
    ]

    def upstream(request):
        payload = json.loads(request.content)
        assert payload["state"]["transcript"] == turns[-12:]
        assert "turn_1" not in payload["questions"]["strength"]["criteria"]
        return httpx.Response(
            200,
            json={"answers": {
                "reflection": {"type": "noul", "noul": 0.7},
                "strength": {"type": "choice", "choice": "turn_19"},
            }},
        )

    with client_factory(upstream) as client:
        response = client.post("/api/evaluate", json={**SESSION, "turns": turns})

    assert response.status_code == 200
    assert response.json()["reviewed_turns"] == 12
    assert response.json()["strength"] == {"turn_id": 19, "excerpt": turns[-1]["text"]}


def test_invalid_transcripts_and_unknown_cases_never_call_a_provider(client_factory):
    with client_factory(no_upstream) as client:
        duplicates = client.post("/api/analyze", json={**SESSION, "turns": TRANSCRIPT[:1] * 2})
        unknown_case = client.post("/api/conversation", json={"scenario_id": "unknown", "mode": "voice"})

    assert duplicates.status_code == 422
    assert unknown_case.status_code == 404


def test_provider_failure_is_actionable_without_leaking_upstream_content(client_factory):
    def upstream(_request):
        return httpx.Response(401, json={"error": {"message": "secret: router-secret"}})

    with client_factory(upstream) as client:
        response = client.post("/api/analyze", json=SESSION)

    assert response.status_code == 502
    assert "OpenRouter" in response.json()["detail"]
    assert "router-secret" not in response.text
