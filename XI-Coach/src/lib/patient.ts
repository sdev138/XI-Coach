import type { Turn } from '@/types'
import { SUPERVISOR_API } from './supervisor'

export interface Scenario {
  id: string
  briefing: string
  voice_available: boolean
}

type ConversationAccess = { dynamic_variables: Record<string, string> } & (
  | { connection_type: 'webrtc'; conversation_token: string }
  | { connection_type: 'websocket'; signed_url: string }
)

export async function requestScenario(signal: AbortSignal): Promise<Scenario> {
  const res = await fetch('/api/scenario', { signal })
  if (!res.ok) throw new Error('No server-managed case available.')
  return res.json()
}

export async function requestConversation(
  scenarioId: string, mode: 'voice' | 'text', signal: AbortSignal,
): Promise<ConversationAccess> {
  const res = await fetch('/api/conversation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scenario_id: scenarioId, mode }),
    signal,
  })
  if (!res.ok) throw new Error('No server-managed conversation available.')
  return res.json()
}

// Text-mode patient reply (fallback when ElevenLabs isn't configured).
export async function requestPatientReply(input: {
  personaId: string
  personaPrompt: string
  transcript: Turn[]
  instruction?: string | null
}): Promise<string> {
  const res = await fetch(`${SUPERVISOR_API}/patient/reply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      persona_id: input.personaId,
      persona_prompt: input.personaPrompt,
      transcript: input.transcript,
      instruction: input.instruction ?? null,
    }),
  })
  if (!res.ok) throw new Error(`patient reply failed: ${res.status} ${await res.text()}`)
  const data = (await res.json()) as { text: string }
  return data.text
}
