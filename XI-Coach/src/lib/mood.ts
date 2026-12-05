// The mood orb's color interpolates between terracotta (guarded) and sage (open).

const TERRACOTTA = '#c68b72'
const SAGE = '#6b9080'

function hexToRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function mix(a: string, b: string, t: number): string {
  const A = hexToRgb(a)
  const B = hexToRgb(b)
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t))
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`
}

/** openness 0..1 → a color from terracotta (guarded) to sage (open). */
export function moodColor(openness: number): string {
  const t = Math.max(0, Math.min(1, openness))
  return mix(TERRACOTTA, SAGE, t)
}

export function moodLabel(openness: number): string {
  if (openness < 0.34) return 'Guarded'
  if (openness < 0.67) return 'Tentative'
  return 'Engaged'
}
