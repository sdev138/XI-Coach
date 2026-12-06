export type Scenario = {
  id: string
  patient: string
  age: number
  title: string
  briefing: string
}

export type SessionMode = 'voice' | 'text'

export type Turn = {
  id: number
  role: 'patient' | 'therapist'
  text: string
}

type Focus = 'reflection' | 'validation' | 'curiosity' | 'pacing'

export type Guidance = {
  focus: Focus
  title: string
  nudge: string
  reasoning: string
  example: string
  exercise: string
}

export type LiveAnalysis = {
  turn_id: number
  score: number
  patient_instruction: string
  guidance: Guidance | null
}

type Evidence = { turn_id: number; excerpt: string }

export type Evaluation = {
  reviewed_turns?: number
  overall_score: number | null
  skills: Partial<Record<Focus, number>>
  strength: Evidence | null
  opportunity: Evidence | null
  practice: Guidance | null
}

export type SessionRecord = {
  scenario_id: string
  title: string
  duration: number
  turns: Turn[]
  evaluation: Evaluation | null
}

type Transcript = Pick<SessionRecord, 'scenario_id' | 'turns'>

type ConversationAccess = { dynamic_variables: Record<string, string> } & (
  | { connection_type: 'webrtc'; conversation_token: string }
  | { connection_type: 'websocket'; signed_url: string }
)

const recordKey = 'psyche:last-session:v1'
const maxSubmittedTurns = 160

export function readLastSession(): SessionRecord | null {
  try {
    const value = localStorage.getItem(recordKey)
    if (!value) return null
    const record: SessionRecord = JSON.parse(value)
    return typeof record?.scenario_id === 'string' && Array.isArray(record.turns) ? record : null
  } catch {
    return null
  }
}

export async function saveSession(record: SessionRecord, previous?: SessionRecord) {
  const store = () => {
    if (previous && localStorage.getItem(recordKey) !== JSON.stringify(previous)) return
    localStorage.setItem(recordKey, JSON.stringify(record))
  }
  try {
    if (navigator.locks) {
      await navigator.locks.request(recordKey, store)
    } else {
      store()
    }
  } catch {
    // The current debrief stays available if browser storage is disabled.
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, options)
  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    throw new Error(typeof problem?.detail === 'string'
      ? problem.detail : 'The studio request failed. Try again.')
  }
  return response.json()
}

function post<T>(path: string, body: object, signal?: AbortSignal): Promise<T> {
  return request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
}

export const studioApi = {
  scenario(exclude?: string) {
    const query = exclude ? `?exclude=${encodeURIComponent(exclude)}` : ''
    return request<Scenario>(`/api/scenario${query}`)
  },
  conversation(scenarioId: string, mode: SessionMode, signal: AbortSignal) {
    return post<ConversationAccess>('/api/conversation', { scenario_id: scenarioId, mode }, signal)
  },
  analyze(transcript: Transcript, signal: AbortSignal) {
    return post<LiveAnalysis>('/api/analyze', transcript, signal)
  },
  evaluate(transcript: Transcript, signal: AbortSignal) {
    return post<Evaluation>('/api/evaluate', {
      ...transcript,
      turns: transcript.turns.slice(-maxSubmittedTurns),
    }, signal)
  },
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.name !== 'TypeError' ? error.message : fallback
}

export function formatDuration(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
