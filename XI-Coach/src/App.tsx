import { ConversationProvider } from '@elevenlabs/react'
import { useState } from 'react'
import { errorMessage, readLastSession, saveSession, studioApi } from './api'
import type { Scenario, SessionRecord } from './api'
import { Debrief } from './Debrief'
import { Practice } from './Practice'
import './App.css'

export default function App() {
  const [scenario, setScenario] = useState<Scenario | null>(null)
  const [record, setRecord] = useState<SessionRecord | null>(null)
  const [last, setLast] = useState(readLastSession)
  const [drawing, setDrawing] = useState(false)
  const [error, setError] = useState('')

  async function drawCase(exclude?: string) {
    setDrawing(true)
    setError('')
    try {
      const next = await studioApi.scenario(exclude)
      setRecord(null)
      setScenario(next)
    } catch (problem) {
      setError(errorMessage(problem, 'Couldn’t load a case. Check that the local API is running and try again.'))
    } finally {
      setDrawing(false)
    }
  }

  function finish(session: SessionRecord) {
    void saveSession(session)
    setLast(session)
    setRecord(session)
  }

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header><span className="wordmark">psyche.</span><span>Practice studio</span></header>
      <main id="main">
        <p className="eyebrow">Fictional training simulation</p>
        <h1>Become a better listener.</h1>
        {!record && !scenario && <p className="subtitle">One conversation at a time. Practice with Emma and review how your responses land.</p>}
        {error && <p className="error" role="status">{error}</p>}
        {record ? (
          <Debrief record={record} onSave={setRecord}
            onAnother={() => { if (!drawing) void drawCase(record.scenario_id) }} />
        ) : scenario ? (
          <ConversationProvider key={scenario.id}>
            <Practice scenario={scenario} drawingCase={drawing}
              onAnother={() => void drawCase(scenario.id)} onEnd={finish} />
          </ConversationProvider>
        ) : (
          <div className="controls">
            <button type="button" disabled={drawing} onClick={() => void drawCase()}>
              {drawing ? 'Drawing a case…' : 'Draw a practice case'}
            </button>
            {last && <button type="button" className="secondary" disabled={drawing}
              onClick={() => setRecord(last)}>Review last session</button>}
          </div>
        )}
      </main>
      <footer>For education only. Use fictional information in your responses.</footer>
    </>
  )
}
