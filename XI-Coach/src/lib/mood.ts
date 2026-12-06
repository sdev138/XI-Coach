// The mood orb's color maps the patient's openness to a vivid, on-brand scale.
// A straight terracotta→sage blend goes through a muddy grey at the midpoint, so we
// use three stops with a warm ochre pivot: guarded (clay) → tentative (ochre) → open (sage).

type RGB = [number, number, number]

const STOPS: [number, RGB][] = [
  [0.0, [197, 92, 66]], // guarded — saturated clay / terracotta
  [0.5, [206, 166, 80]], // tentative — warm ochre / gold
  [1.0, [91, 158, 118]], // open — clear sage green
]

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x))
}

/** openness 0..1 → a vivid color: terracotta (guarded) → ochre → sage (open). */
export function moodColor(openness: number): string {
  const t = clamp01(openness)
  for (let i = 0; i < STOPS.length - 1; i++) {
    const [t0, c0] = STOPS[i]
    const [t1, c1] = STOPS[i + 1]
    if (t <= t1) {
      const f = (t - t0) / (t1 - t0)
      const c = c0.map((v, k) => Math.round(v + (c1[k] - v) * f))
      return `rgb(${c[0]} ${c[1]} ${c[2]})`
    }
  }
  const [r, g, b] = STOPS[STOPS.length - 1][1]
  return `rgb(${r} ${g} ${b})`
}

export function moodLabel(openness: number): string {
  if (openness < 0.34) return 'Guarded'
  if (openness < 0.67) return 'Tentative'
  return 'Engaged'
}
