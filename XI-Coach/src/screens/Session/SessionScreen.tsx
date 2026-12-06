import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Mic, MicOff, Minus, PhoneOff, Radio, Send, TrendingDown, TrendingUp } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { VoiceOrb, type OrbStatus } from '@/components/VoiceOrb'
import { moodColor, moodLabel } from '@/lib/mood'
import { getPatient } from '@/data/patients'
import { requestAnalysis } from '@/lib/supervisor'
import { requestPatientReply, requestScenario, type Scenario } from '@/lib/patient'
import { saveSession, newSessionId } from '@/lib/session'
import { cn } from '@/lib/cn'
import type {
  LiveAnalysis,
  Patient,
  PatientState,
  Role,
  SessionRecord,
  TrainingMode,
  Turn,
} from '@/types'
import { SupervisorPanel } from './SupervisorPanel'
import { VoiceSession, type VoiceControls } from './VoiceSession'

const DEFAULT_STATE: PatientState = {
  openness: 0.35,
  rapport: 0.3,
  mood: 'reserved',
  notes: '',
}

function fmtTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

/** A short, actionable steer tied to the patient's mood color + its direction of travel. */
function moodCue(openness: number, trend: 'up' | 'down' | 'flat'): string {
  if (trend === 'down') return 'Pulling back — slow down and reflect what they just said before asking more.'
  if (openness < 0.34) return 'Guarded — lead with warmth and validation; hold off on advice.'
  if (trend === 'up') return 'Opening up — stay with this feeling and gently invite a little more.'
  if (openness >= 0.67) return 'Open and engaged — you can explore the harder questions now.'
  return 'Tentative — keep reflecting and asking open questions to build trust.'
}

export default function SessionScreen() {
  const { patientId } = useParams()
  const [params] = useSearchParams()
  const patient = getPatient(patientId)
  if (!patient) return <Navigate to="/" replace />

  const raw = params.get('mode')
  const mode: TrainingMode =
    raw === 'practice' || raw === 'assessment' ? raw : 'guided'

  return <SessionSetup patient={patient} mode={mode} key={`${patient.id}:${mode}`} />
}

function SessionSetup({ patient, mode }: { patient: Patient; mode: TrainingMode }) {
  const useServerCase = patient.id === 'emma' && !patient.elevenLabsAgentId
  const [scenario, setScenario] = useState<Scenario | null | undefined>()

  useEffect(() => {
    if (!useServerCase) return
    const request = new AbortController()
    void requestScenario(request.signal).then((result) => {
      if (!request.signal.aborted) setScenario(result)
    }).catch(() => {
      if (!request.signal.aborted) setScenario(null)
    })
    return () => request.abort()
  }, [useServerCase])

  if (useServerCase && scenario === undefined) {
    return <p role="status" className="p-8 text-center text-muted">Preparing your case…</p>
  }
  return <Session patient={patient} mode={mode} scenario={scenario ?? null} />
}

function Session({ patient, mode, scenario }: { patient: Patient; mode: TrainingMode; scenario: Scenario | null }) {
  const navigate = useNavigate()
  const scenarioId = scenario?.id
  const [managedFailed, setManagedFailed] = useState(false)
  const managesPatient = Boolean(scenario?.voice_available && !managedFailed)
  const hasVoice = Boolean(patient.elevenLabsAgentId || managesPatient)

  const [transcript, setTranscript] = useState<Turn[]>([])
  const [orbStatus, setOrbStatus] = useState<OrbStatus>('idle')
  const [inputMode, setInputMode] = useState<'voice' | 'text'>(hasVoice ? 'voice' : 'text')
  const [connection, setConnection] = useState(hasVoice ? 'connecting' : 'ready')
  const [muted, setMuted] = useState(false)
  const [elapsed, setElapsed] = useState(0)

  const [lastAnalysis, setLastAnalysis] = useState<{ turn: Turn; result: LiveAnalysis } | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [moodTrend, setMoodTrend] = useState<'up' | 'down' | 'flat'>('flat')
  const [hintLevel, setHintLevel] = useState<1 | 2 | 3>(1)
  const [previousHints, setPreviousHints] = useState<string[]>([])
  const [coachingHistory, setCoachingHistory] = useState<string[]>([])
  const [observations, setObservations] = useState<string[]>([])
  const [analysisError, setAnalysisError] = useState<string | null>(null)

  const [input, setInput] = useState('')
  const [textError, setTextError] = useState<string | null>(null)

  const [startedAt] = useState(Date.now)
  const analysisRequest = useRef<AbortController | null>(null)
  const lastAnalyzedRef = useRef<Turn | null>(null)
  const voiceControlsRef = useRef<VoiceControls | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  const latestTherapist = transcript.findLast((turn) => turn.role === 'therapist')
  const analysis = lastAnalysis?.turn === latestTherapist ? lastAnalysis?.result ?? null : null
  const patientState = analysis?.patient_state ?? DEFAULT_STATE
  const previousState = lastAnalysis?.result.patient_state ?? DEFAULT_STATE
  const thinking = orbStatus === 'thinking'
  const readyToType = !thinking && (!managesPatient || connection === 'connected')

  // Session timer.
  useEffect(() => {
    const id = setInterval(
      () => setElapsed(Math.floor((Date.now() - startedAt) / 1000)),
      1000,
    )
    return () => clearInterval(id)
  }, [startedAt])

  useEffect(() => () => analysisRequest.current?.abort(), [])

  // Auto-scroll transcript to newest.
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [transcript])

  const runAnalysis = useCallback(async () => {
    if (!latestTherapist) return
    analysisRequest.current?.abort()
    const request = new AbortController()
    analysisRequest.current = request
    setAnalyzing(true)
    setAnalysisError(null)
    try {
      const result = await requestAnalysis({
        personaId: patient.id,
        personaPrompt: patient.personaPrompt,
        scenarioId,
        transcript,
        patientState: previousState,
        mode,
        previousHints,
      }, request.signal)
      if (request.signal.aborted) return
      const delta = result.patient_state.openness - previousState.openness
      setMoodTrend(delta > 0.04 ? 'up' : delta < -0.04 ? 'down' : 'flat')
      setLastAnalysis({ turn: latestTherapist, result })
      setHintLevel(1)
      if (result.patient_instruction) voiceControlsRef.current?.adjust(result.patient_instruction)
      if (result.hint) {
        setPreviousHints((p) => [...p, result.hint!.level1_nudge])
        setCoachingHistory((h) => [...h, result.hint!.level1_nudge])
      }
      if (result.evidence?.length) {
        setObservations((prev) =>
          Array.from(new Set([...result.evidence, ...prev])).slice(0, 4),
        )
      }
    } catch {
      if (!request.signal.aborted) {
        setAnalysisError('Supervisor is unavailable right now. Request guidance to retry.')
      }
    } finally {
      if (!request.signal.aborted) setAnalyzing(false)
    }
  }, [latestTherapist, patient, scenarioId, transcript, previousState, mode, previousHints])

  // Score what the trainee just said, independently of the next patient reply.
  useEffect(() => {
    if (latestTherapist && latestTherapist !== lastAnalyzedRef.current) {
      lastAnalyzedRef.current = latestTherapist
      void runAnalysis()
    }
  }, [latestTherapist, runAnalysis])

  const addTurn = useCallback((role: Role, text: string) => {
    if (role === 'therapist') analysisRequest.current?.abort()
    setTranscript((prev) => [...prev, { role, text }])
  }, [])

  async function sendText(text: string) {
    const trimmed = text.trim()
    if (!trimmed || !readyToType) return
    const controls = voiceControlsRef.current
    if (managesPatient && !controls) return
    analysisRequest.current?.abort()
    const next: Turn[] = [...transcript, { role: 'therapist', text: trimmed }]
    setTranscript(next)
    setInput('')
    setTextError(null)
    setOrbStatus('thinking')
    try {
      if (managesPatient && controls) {
        controls.send(trimmed)
        return
      }
      const reply = await requestPatientReply({
        personaId: patient.id,
        personaPrompt: scenario ? `${patient.personaPrompt}\n${scenario.briefing}` : patient.personaPrompt,
        transcript: next,
        instruction: analysis?.patient_instruction,
      })
      setTranscript((prev) => [...prev, { role: 'patient', text: reply }])
      setOrbStatus('speaking')
      setTimeout(() => setOrbStatus('listening'), 1600)
    } catch {
      setOrbStatus('listening')
      setTextError('Could not reach the patient. Check the backend and try again.')
    }
  }

  function endSession() {
    analysisRequest.current?.abort()
    voiceControlsRef.current?.end()
    const record: SessionRecord = {
      id: newSessionId(),
      patientId: patient.id,
      patientName: patient.name,
      scenarioId: scenario?.id,
      mode,
      startedAt,
      endedAt: Date.now(),
      durationSeconds: elapsed,
      transcript,
      coachingHistory,
      evaluation: null,
    }
    saveSession(record)
    navigate(`/results/${record.id}`)
  }

  const switchToText = useCallback(() => {
    voiceControlsRef.current?.end()
    voiceControlsRef.current = null
    setInputMode('text')
    setConnection(managesPatient ? 'connecting' : 'ready')
    setOrbStatus(managesPatient ? 'thinking' : 'listening')
  }, [managesPatient])

  const handleVoiceFailure = useCallback(() => {
    if (inputMode === 'voice') {
      switchToText()
      return
    }
    voiceControlsRef.current = null
    setManagedFailed(true)
    setConnection('ready')
    setOrbStatus('listening')
    setTextError('Could not open the ElevenLabs text session. Try the text fallback or restart the session.')
  }, [inputMode, switchToText])

  const setVoiceControls = useCallback((controls: VoiceControls) => {
    voiceControlsRef.current = controls
  }, [])

  const isVoice = inputMode === 'voice'
  const orbColor = moodColor(patientState.openness)
  const trend = analysis ? moodTrend : 'flat'

  const connectionLabel =
    inputMode === 'text'
      ? 'Text session'
      : connection === 'connected'
        ? 'Voice connected'
        : connection === 'connecting'
          ? 'Connecting…'
          : 'Voice offline'

  const activityLabel =
    orbStatus === 'speaking'
      ? `${patient.name} is speaking`
      : orbStatus === 'thinking'
        ? `${patient.name} is reflecting`
        : orbStatus === 'disconnected'
          ? 'Disconnected'
          : 'Listening'

  return (
    <div className="min-h-screen bg-ivory">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 p-6 lg:grid-cols-[1.85fr_1fr] lg:p-8">
        {/* LEFT — the patient */}
        <section className="flex flex-col gap-5">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-serif text-3xl leading-tight text-charcoal">{patient.name}</h1>
              <p className="mt-1 max-w-md text-sm text-muted">{patient.presentingConcern}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-line bg-card px-3 py-1 text-xs text-muted">
                {patient.difficulty}
              </span>
              <span className="rounded-full border border-line bg-card px-3 py-1 text-xs capitalize text-muted">
                {mode}
              </span>
            </div>
          </div>

          {/* Orb + status */}
          <div className="flex flex-col items-center gap-5 py-6">
            <VoiceOrb status={orbStatus} openness={patientState.openness} size={280} />
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-center gap-2 text-sm">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: orbColor }}
                />
                <span className="font-medium text-charcoal">
                  {moodLabel(patientState.openness)}
                </span>
              </div>
              <p className="text-xs text-muted">{activityLabel}</p>
              {mode !== 'assessment' && (
                <p className="mt-1 flex max-w-[280px] items-start gap-1.5 text-left text-xs leading-relaxed text-muted">
                  {trend === 'up' ? (
                    <TrendingUp size={13} className="mt-0.5 shrink-0 text-sage" />
                  ) : trend === 'down' ? (
                    <TrendingDown size={13} className="mt-0.5 shrink-0 text-terracotta" />
                  ) : (
                    <Minus size={13} className="mt-0.5 shrink-0 text-muted" />
                  )}
                  <span>{moodCue(patientState.openness, trend)}</span>
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs text-muted">
              <span className="flex items-center gap-1.5">
                <Radio
                  size={13}
                  className={cn(
                    inputMode === 'text' || connection === 'connected'
                      ? 'text-sage'
                      : 'text-terracotta',
                  )}
                />
                {connectionLabel}
              </span>
              <span className="h-3 w-px bg-line" />
              <span className="tabular-nums">{fmtTime(elapsed)}</span>
            </div>
          </div>

          {/* Transcript */}
          <div
            ref={scrollRef}
            className="min-h-[200px] flex-1 space-y-3 overflow-y-auto rounded-2xl border border-line bg-card p-5 shadow-soft"
          >
            {transcript.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted">
                {isVoice
                  ? 'Say hello to begin the session.'
                  : 'Open the conversation with a warm, open-ended question.'}
              </p>
            ) : (
              transcript.map((turn, i) => (
                <div
                  key={i}
                  className={cn(
                    'flex',
                    turn.role === 'therapist' ? 'justify-end' : 'justify-start',
                  )}
                >
                  <div
                    className={cn(
                      'max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
                      turn.role === 'therapist'
                        ? 'bg-sage text-white'
                        : 'bg-ivory text-charcoal',
                    )}
                  >
                    {turn.text}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Composer / controls */}
          <div className="space-y-3">
            {textError && (
              <p className="rounded-xl bg-terracotta/10 px-3.5 py-2.5 text-xs text-terracotta">
                {textError}
              </p>
            )}

            {isVoice ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => setMuted((m) => !m)}
                    aria-pressed={muted}
                  >
                    {muted ? <MicOff size={16} /> : <Mic size={16} />}
                    {muted ? 'Unmute' : 'Mute'}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={switchToText}>
                    Switch to text
                  </Button>
                </div>
                <Button variant="danger" size="md" onClick={endSession}>
                  <PhoneOff size={16} />
                  End session
                </Button>
              </div>
            ) : (
              <>
                <form
                  className="flex items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void sendText(input)
                  }}
                >
                  <textarea
                    aria-label="Your response"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        void sendText(input)
                      }
                    }}
                    rows={1}
                    maxLength={2000}
                    placeholder={`Respond to ${patient.name}…`}
                    className="max-h-32 flex-1 resize-none rounded-xl border border-line bg-card px-4 py-3 text-sm text-charcoal shadow-soft outline-none transition-colors placeholder:text-muted focus:border-sage"
                  />
                  <Button type="submit" variant="primary" size="md" disabled={!readyToType || !input.trim()}>
                    <Send size={16} />
                    Send
                  </Button>
                </form>
                <div className="flex items-center justify-between">
                  {hasVoice ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        voiceControlsRef.current?.end()
                        voiceControlsRef.current = null
                        setInputMode('voice')
                        setConnection('connecting')
                        setOrbStatus('thinking')
                      }}
                    >
                      Switch to voice
                    </Button>
                  ) : (
                    <span />
                  )}
                  <Button variant="danger" size="md" onClick={endSession}>
                    <PhoneOff size={16} />
                    End session
                  </Button>
                </div>
              </>
            )}
          </div>
        </section>

        {/* RIGHT — the supervisor */}
        <SupervisorPanel
          mode={mode}
          analyzing={analyzing}
          analysis={analysis}
          patientState={patientState}
          observations={observations}
          hintLevel={hintLevel}
          onReveal={(level) => setHintLevel((prev) => (level > prev ? level : prev))}
          onRequestGuidance={() => void runAnalysis()}
          error={analysisError}
        />
      </div>

      {/* Voice engine (headless) */}
      {((isVoice && hasVoice) || managesPatient) && (
        <VoiceSession
          key={inputMode}
          agentId={patient.elevenLabsAgentId}
          scenarioId={managesPatient ? scenario?.id : undefined}
          mode={inputMode}
          muted={muted}
          onMutedChange={setMuted}
          onTurn={addTurn}
          onOrbStatus={setOrbStatus}
          onConnection={setConnection}
          onControls={setVoiceControls}
          onFail={handleVoiceFailure}
        />
      )}
    </div>
  )
}
