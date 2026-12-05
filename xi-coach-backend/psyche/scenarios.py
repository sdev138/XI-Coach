from random import choice

from pydantic import BaseModel


class Scenario(BaseModel):
    id: str
    patient: str = "Emma"
    age: int = 24
    title: str
    background: str
    history: str
    current_mood: str
    usual_mood: str
    opening: str

    @property
    def briefing(self) -> str:
        return (
            f"You’re meeting {self.patient}, {self.age}. {self.background} {self.history} "
            f"Today she feels {self.current_mood}; usually she’s {self.usual_mood}. "
            "How would you begin the conversation?"
        )

    def voice_variables(self) -> dict[str, str]:
        return {
            "scenario_context": f"{self.title}. {self.briefing}",
            "scenario_intro": f"Here’s your case briefing. {self.briefing}\n\n"
            f"Emma: {self.opening}",
        }


SCENARIOS = {
    scenario.id: scenario
    for scenario in (
        Scenario(
            id="after-hours",
            title="Work follows me home",
            background="Emma works at a small design studio and checks work messages late into the night.",
            history="She has been sleeping poorly for six weeks and has never been to therapy before.",
            current_mood="exhausted and tense",
            usual_mood="organized and eager to help",
            opening="I’m tired all the time, but the second I stop working I feel like I’m falling behind.",
        ),
        Scenario(
            id="new-role",
            title="I still have to prove myself",
            background="Emma recently became a team lead and takes on extra work rather than delegating.",
            history="She noticed recurring tension headaches after the promotion. This is her first counseling appointment.",
            current_mood="on edge and self-critical",
            usual_mood="upbeat and conscientious",
            opening="Everyone said I should be excited about getting promoted. Mostly I’m worried they picked the wrong person.",
        ),
        Scenario(
            id="sunday-night",
            title="Sundays don’t feel like days off",
            background="Emma coordinates events at a nonprofit and spends her weekends preparing for the next week.",
            history="Her appetite has been lower on busy weeks, and she has started declining social plans to rest.",
            current_mood="flat and overwhelmed",
            usual_mood="sociable and dependable",
            opening="I used to look forward to weekends. Now I just count the hours until I have to be back at work.",
        ),
    )
}


def random_scenario(exclude: str | None) -> Scenario:
    return choice([scenario for scenario in SCENARIOS.values() if scenario.id != exclude])
