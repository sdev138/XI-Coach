import type { Turn } from './api'

export function Transcript({ turns, live = false }: { turns: Turn[]; live?: boolean }) {
  return (
    <section className="panel">
      <h3>Transcript</h3>
      {turns.length === 0 ? <p className="muted">The conversation will appear here.</p> : (
        <ol className="transcript" aria-label="Transcript" aria-live={live ? 'polite' : undefined}>
          {turns.map((turn) => (
            <li key={turn.id}>
              <strong>{turn.role === 'patient' ? 'Emma' : 'You'}</strong>
              <p>{turn.text}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
