import type { SessionRecord } from '@/types'

const KEY = 'psyche.sessions'

export function listSessions(): SessionRecord[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as SessionRecord[]
  } catch {
    return []
  }
}

export function getSession(id: string): SessionRecord | undefined {
  return listSessions().find((s) => s.id === id)
}

export function saveSession(rec: SessionRecord): void {
  const all = listSessions().filter((s) => s.id !== rec.id)
  all.unshift(rec)
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    // ignore quota / private-mode errors — persistence is best-effort
  }
}

export function newSessionId(): string {
  return `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}
