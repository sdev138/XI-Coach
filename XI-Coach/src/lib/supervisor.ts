import type {
  FinalEvaluation,
  LiveAnalysis,
  PatientState,
  TrainingMode,
  Turn,
} from '@/types'

// Vite proxies /api/* to the FastAPI supervisor (see vite.config.ts).
export const SUPERVISOR_API = (import.meta.env.VITE_SUPERVISOR_URL as string | undefined) ?? '/api'

/** Operation A — live analysis of the conversation so far. */
export async function requestAnalysis(input: {
  personaId: string
  personaPrompt: string
  scenarioId?: string
  transcript: Turn[]
  patientState?: PatientState | null
  mode: TrainingMode
  previousHints?: string[]
}, signal?: AbortSignal): Promise<LiveAnalysis> {
  const res = await fetch(`${SUPERVISOR_API}/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      persona_id: input.personaId,
      persona_prompt: input.personaPrompt,
      scenario_id: input.scenarioId,
      transcript: input.transcript,
      patient_state: input.patientState ?? null,
      training_mode: input.mode,
      previous_hints: input.previousHints ?? [],
      last_turn_index: input.transcript.length - 1,
    }),
  })
  if (!res.ok) throw new Error(`analyze failed: ${res.status} ${await res.text()}`)
  return (await res.json()) as LiveAnalysis
}

/** Operation B — final, evidence-grounded session evaluation. */
export async function requestEvaluation(input: {
  personaId: string
  personaPrompt: string
  scenarioId?: string
  transcript: Turn[]
  mode: TrainingMode
  coachingHistory?: string[]
  durationSeconds: number
}): Promise<FinalEvaluation> {
  const res = await fetch(`${SUPERVISOR_API}/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      persona_id: input.personaId,
      persona_prompt: input.personaPrompt,
      scenario_id: input.scenarioId,
      transcript: input.transcript,
      training_mode: input.mode,
      coaching_history: input.coachingHistory ?? [],
      duration_seconds: input.durationSeconds,
    }),
  })
  if (!res.ok) throw new Error(`evaluate failed: ${res.status} ${await res.text()}`)
  return (await res.json()) as FinalEvaluation
}
