import { useConversation } from '@elevenlabs/react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { errorMessage, formatDuration, studioApi } from './api'
import type { LiveAnalysis, Scenario, SessionMode, SessionRecord, Turn } from './api'
import { Transcript } from './Transcript'

const scoreFormat = new Intl.NumberFormat('en', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

type CapturedTurn = Turn & { eventId?: number; responseId?: string }

export function Practice({
  scenario,
  drawingCase,
  onAnother,
  onEnd,
}: {
  scenario: Scenario
  drawingCase: boolean
  onAnother: () => void
  onEnd: (record: SessionRecord) => void
}) {
  const [turns, setTurns] = useState<CapturedTurn[]>([])
  const [mode, setMode] = useState<SessionMode>('voice')
  const [starting, setStarting] = useState(false)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [duration, setDuration] = useState(0)
  const [voiceError, setVoiceError] = useState('')
  const [analysis, setAnalysis] = useState<LiveAnalysis | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisError, setAnalysisError] = useState('')
  const [hintLevel, setHintLevel] = useState(1)
  const transcript = useRef<CapturedTurn[]>([])
  const nextTurnId = useRef(1)
  const accepting = useRef(false)
  const startRequest = useRef<AbortController | null>(null)
  const analysisRequest = useRef<AbortController | null>(null)

  const conversation = useConversation({
    onConnect: () => {
      accepting.current = true
      setStartedAt(Date.now())
      setStarting(false)
    },
    onDisconnect: ({ reason }) => {
      accepting.current = false
      setStarting(false)
      if (reason !== 'user') setVoiceError('The patient disconnected. Review the conversation you captured.')
    },
    onError: (_message, error) => {
      setStarting(false)
      setVoiceError(error?.name === 'NotAllowedError'
        ? 'Allow microphone access in the browser, or start text practice.'
        : 'Couldn’t connect to the patient. Retry the connection or use text practice.')
    },
    onMessage: ({ role, event_id, response_id, message }) => {
      if (!accepting.current || (mode === 'text' && role === 'user')) return
      appendTurn(role === 'user' ? 'therapist' : 'patient', message, event_id, response_id)
    },
    onAgentResponseCorrection: ({ event_id, response_id, corrected_agent_response }) => {
      if (!accepting.current) return
      transcript.current = transcript.current.flatMap((turn) => {
        const corrected = turn.role === 'patient' && (response_id
          ? turn.responseId === response_id : turn.eventId === event_id)
        if (!corrected) return [turn]
        return corrected_agent_response.trim() ? [{ ...turn, text: corrected_agent_response.trim() }] : []
      })
      setTurns(transcript.current)
    },
  })
  const connected = conversation.status === 'connected'
  const status = starting ? 'Connecting…'
    : !connected ? 'Disconnected'
    : mode === 'text' ? 'Text session'
    : conversation.isSpeaking ? 'Emma is speaking'
    : conversation.isMuted ? 'Microphone muted' : 'Emma is listening'

  useEffect(() => {
    if (!connected || startedAt === null) return
    const interval = window.setInterval(() => {
      setDuration(Math.floor((Date.now() - startedAt) / 1000))
    }, 1000)
    const preventUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', preventUnload)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('beforeunload', preventUnload)
    }
  }, [connected, startedAt])

  useEffect(() => () => {
    startRequest.current?.abort()
    analysisRequest.current?.abort()
  }, [])

  function appendTurn(role: Turn['role'], message: string, eventId?: number, responseId?: string) {
    const text = message.trim()
    if (!text || responseId && transcript.current.some((turn) => turn.responseId === responseId)) return
    const turn = { id: nextTurnId.current++, role, text, eventId, responseId }
    transcript.current = [...transcript.current, turn]
    setTurns(transcript.current)
    if (role === 'therapist') void analyzeTurn()
  }

  async function analyzeTurn() {
    const recent = transcript.current.slice(-10)
    const latest = recent.findLast((turn) => turn.role === 'therapist')
    if (!latest) return

    analysisRequest.current?.abort()
    const request = new AbortController()
    analysisRequest.current = request
    setAnalyzing(true)
    setAnalysisError('')
    try {
      const result = await studioApi.analyze({ scenario_id: scenario.id, turns: recent }, request.signal)
      if (request.signal.aborted || result.turn_id !== latest.id) return
      setAnalysis(result)
      setHintLevel(1)
      if (accepting.current) conversation.sendContextualUpdate(result.patient_instruction)
    } catch (error) {
      if (!request.signal.aborted) {
        setAnalysisError(errorMessage(error, 'Coaching is unavailable. Request guidance to retry.'))
      }
    } finally {
      if (!request.signal.aborted) setAnalyzing(false)
    }
  }

  async function start(nextMode: SessionMode) {
    if (starting || startRequest.current) return
    if (nextMode === 'voice' && !navigator.mediaDevices?.getUserMedia) {
      setVoiceError('Open the studio on localhost or HTTPS to use your microphone, or start text practice.')
      return
    }
    const request = new AbortController()
    startRequest.current = request
    setMode(nextMode)
    setStarting(true)
    setVoiceError('')
    try {
      const access = await studioApi.conversation(scenario.id, nextMode, request.signal)
      if (request.signal.aborted) return
      const options = { dynamicVariables: access.dynamic_variables, stripAudioTags: true }
      if (access.connection_type === 'webrtc') {
        conversation.startSession({
          ...options,
          connectionType: 'webrtc',
          conversationToken: access.conversation_token,
        })
      } else {
        conversation.startSession({
          ...options,
          connectionType: 'websocket',
          signedUrl: access.signed_url,
          textOnly: true,
          overrides: { conversation: { textOnly: true } },
        })
      }
    } catch (error) {
      if (!request.signal.aborted) {
        setStarting(false)
        setVoiceError(errorMessage(error, 'Couldn’t reach the studio. Try again.'))
      }
    } finally {
      startRequest.current = null
    }
  }

  function sendResponse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!connected) return
    const form = event.currentTarget
    const response = new FormData(form).get('response')?.toString().trim()
    if (!response) return
    conversation.sendUserMessage(response)
    appendTurn('therapist', response)
    form.reset()
  }

  function end() {
    accepting.current = false
    analysisRequest.current?.abort()
    conversation.endSession()
    const elapsed = connected && startedAt !== null
      ? Math.floor((Date.now() - startedAt) / 1000) : duration
    onEnd({
      scenario_id: scenario.id,
      title: scenario.title,
      duration: elapsed,
      turns: transcript.current.map(({ id, role, text }) => ({ id, role, text })),
      evaluation: null,
    })
  }

  const latestTherapist = turns.findLast((turn) => turn.role === 'therapist')
  const currentAnalysis = analysis?.turn_id === latestTherapist?.id ? analysis : null
  const guiding = currentAnalysis?.guidance
  const score = currentAnalysis?.score
  const orbColor = score === undefined ? undefined : `hsl(${16 + score * 142} 40% 57%)`

  return (
    <>
      <section className="panel briefing">
        <p className="eyebrow">Case briefing · Beginner</p>
        <h2>{scenario.title}</h2>
        <p>{scenario.briefing}</p>
        {startedAt === null && (
          <div className="controls">
            <button type="button" disabled={starting || drawingCase} onClick={() => void start('voice')}>
              Start voice practice
            </button>
            <button className="secondary" type="button" disabled={starting || drawingCase}
              onClick={() => void start('text')}>Start text practice</button>
            <button className="secondary" type="button" disabled={starting || drawingCase}
              onClick={onAnother}>Draw another case</button>
          </div>
        )}
        {starting && <p role="status">Connecting to Emma…</p>}
        {voiceError && <p className="error" role="status">{voiceError}</p>}
      </section>

      {startedAt !== null && (
        <div className="session-grid">
          <div className="stack">
            <section className="room">
              <p className="eyebrow">Live practice</p>
              <div className="orb" aria-hidden="true" data-speaking={connected && conversation.isSpeaking}
                style={{ backgroundColor: orbColor }} />
              <p><span role="status">{status}</span> <span aria-hidden="true">·</span> <time>{formatDuration(duration)}</time></p>
              <div className="controls">
                {connected && mode === 'voice' && (
                  <button type="button" className="secondary"
                    onClick={() => conversation.setMuted(!conversation.isMuted)}>
                    {conversation.isMuted ? 'Unmute microphone' : 'Mute microphone'}
                  </button>
                )}
                <button type="button" onClick={end}>End and debrief</button>
              </div>
            </section>
            {connected && mode === 'text' && (
              <form className="panel response-form" onSubmit={sendResponse}>
                <label htmlFor="response">Your response</label>
                <div className="controls">
                  <input id="response" name="response" autoComplete="off" maxLength={2000} required />
                  <button type="submit">Send</button>
                </div>
              </form>
            )}
            <Transcript turns={turns} live />
          </div>

          <section className="panel guidance">
            <p className="eyebrow">Private · Guided mode</p>
            <h3>Supervisor guidance</h3>
            <p className="signal">
              Connection score <output aria-label="Connection score">
                {score === undefined ? '—' : scoreFormat.format(score)}
              </output>
            </p>
            <p className="muted">Estimate of how heard Emma feels, based on your words.</p>
            <div aria-live="polite">
              {analyzing && <p>Reading your latest response…</p>}
              {analysisError && <p className="error">{analysisError}</p>}
              {guiding ? (
                <>
                  <h4>{guiding.title}</h4>
                  <p>{guiding.nudge}</p>
                  {hintLevel >= 2 && <p>{guiding.reasoning}</p>}
                  {hintLevel >= 3 && <><strong>Example response</strong><blockquote>{guiding.example}</blockquote></>}
                </>
              ) : !analyzing && !analysisError && (
                <p>{currentAnalysis ? 'No coaching hint is available for this response.' : 'Guidance appears after you respond to Emma.'}</p>
              )}
            </div>
            <div className="controls">
              <button type="button" className="secondary" disabled={!latestTherapist || analyzing}
                onClick={() => void analyzeTurn()}>Request guidance</button>
              {guiding && hintLevel < 3 && (
                <button type="button" className="secondary" onClick={() => setHintLevel(hintLevel + 1)}>
                  {hintLevel === 1 ? 'Reveal more' : 'Show an example'}
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  )
}
