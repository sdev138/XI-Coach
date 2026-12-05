import type { Turn } from '@/types'

// Text-mode patient reply (fallback when ElevenLabs voice isn't configured).
const BASE = (import.meta.env.VITE_SUPERVISOR_URL as string | undefined) ?? '/api'

export async function requestPatientReply(input: {
  personaId: string
  personaPrompt: string
  transcript: Turn[]
  instruction?: string | null
}): Promise<string> {
  const res = await fetch(`${BASE}/patient/reply`, {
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
