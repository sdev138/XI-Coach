import type { CSSProperties } from 'react'
import { moodColor } from '@/lib/mood'

export type OrbStatus = 'idle' | 'listening' | 'speaking' | 'thinking' | 'disconnected'

interface VoiceOrbProps {
  status: OrbStatus
  /** 0..1 — the patient's current openness; drives the orb's color. */
  openness: number
  size?: number
}

const ANIM: Record<OrbStatus, string> = {
  idle: 'orb-idle',
  listening: 'orb-listen',
  speaking: 'orb-speak',
  thinking: 'orb-think',
  disconnected: 'orb-dead',
}

/**
 * The patient IS this orb — no avatar. Its color encodes real-time mood
 * (terracotta = guarded, sage = open) and it animates by conversation state.
 */
export function VoiceOrb({ status, openness, size = 260 }: VoiceOrbProps) {
  const color = status === 'disconnected' ? '#b9c0bb' : moodColor(openness)
  const style = {
    '--orb': color,
    width: size,
    height: size,
  } as CSSProperties
  return (
    <div className="orb-wrap" style={style}>
      <div className="orb-ring" />
      <div className={`orb ${ANIM[status]}`} />
    </div>
  )
}
