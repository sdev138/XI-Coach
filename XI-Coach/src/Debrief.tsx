import { useEffect, useState } from 'react'
import { errorMessage, formatDuration, saveSession, studioApi } from './api'
import type { SessionRecord } from './api'
import { Transcript } from './Transcript'

const percentage = new Intl.NumberFormat('en', { style: 'percent' })

export function Debrief({ record, onAnother, onSave }: {
  record: SessionRecord
  onAnother: () => void
  onSave: (record: SessionRecord) => void
}) {
  const [retry, setRetry] = useState(0)
  const [error, setError] = useState('')
  const hasResponse = record.turns.some((turn) => turn.role === 'therapist')
  const { evaluation } = record
  const reviewedTurns = evaluation?.reviewed_turns ?? record.turns.length

  useEffect(() => {
    if (evaluation || !hasResponse) return
    const request = new AbortController()
    void studioApi.evaluate({
      scenario_id: record.scenario_id,
      turns: record.turns,
    }, request.signal).then(async (result) => {
      if (request.signal.aborted) return
      const updated = { ...record, evaluation: result }
      await saveSession(updated, record)
      if (!request.signal.aborted) onSave(updated)
    }).catch((problem: unknown) => {
      if (!request.signal.aborted) setError(errorMessage(problem, 'Couldn’t load the debrief. Try again.'))
    })
    return () => request.abort()
  }, [record, evaluation, hasResponse, onSave, retry])

  return (
    <div className="stack">
      <section className="panel">
        <p className="eyebrow">Guided practice · {formatDuration(record.duration)}</p>
        <h2>Session debrief</h2>
        <p>{record.title}</p>
        {!hasResponse && <p>No therapist response was captured, so there’s no score for this session.</p>}
        {hasResponse && !evaluation && !error && <p role="status">Reviewing your conversation…</p>}
        {error && (
          <div>
            <p className="error" role="status">{error}</p>
            <button className="secondary" type="button" onClick={() => { setError(''); setRetry(retry + 1) }}>
              Retry debrief
            </button>
          </div>
        )}
        {evaluation && (
          <>
            {reviewedTurns < record.turns.length && (
              <p className="muted">This debrief reviewed {reviewedTurns} of {record.turns.length} turns. The full transcript appears below.</p>
            )}
            <p className="signal">
              Overall communication score <output aria-label="Overall communication score">
                {evaluation.overall_score === null ? '—' : percentage.format(evaluation.overall_score)}
              </output>
            </p>
            <div className="skills">
              {Object.entries(evaluation.skills).map(([skill, score]) => (
                <div key={skill}>
                  <label htmlFor={`skill-${skill}`}>{skill} · {percentage.format(score)}</label>
                  <meter id={`skill-${skill}`} min={0} max={1} value={score} />
                </div>
              ))}
            </div>
            {evaluation.strength && (
              <><h3>What helped Emma feel heard</h3><blockquote>{evaluation.strength.excerpt}</blockquote></>
            )}
            {evaluation.opportunity && (
              <><h3>A moment to revisit</h3><blockquote>{evaluation.opportunity.excerpt}</blockquote></>
            )}
            {evaluation.practice && (
              <>
                <h3>What to practice next</h3>
                <p>{evaluation.practice.exercise}</p>
                <p>Try: “{evaluation.practice.example}”</p>
              </>
            )}
          </>
        )}
        <button type="button" onClick={onAnother}>Start another session</button>
      </section>
      <Transcript turns={record.turns} />
    </div>
  )
}
