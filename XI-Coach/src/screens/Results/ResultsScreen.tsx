import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
} from 'recharts'
import { ArrowLeft, Clock, Calendar, Sparkles, Quote, Lightbulb } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { getSession, saveSession } from '@/lib/session'
import { getPatient } from '@/data/patients'
import { requestEvaluation } from '@/lib/supervisor'
import { cn } from '@/lib/cn'
import type { FinalEvaluation, SessionRecord, TranscriptMoment } from '@/types'

const SAGE = '#6b9080'

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  if (minutes === 0) return `${seconds} s`
  return `${minutes} min ${seconds.toString().padStart(2, '0')} s`
}

function formatDate(epochMs: number): string {
  return new Date(epochMs).toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

const MODE_LABEL: Record<SessionRecord['mode'], string> = {
  guided: 'Guided',
  practice: 'Practice',
  assessment: 'Assessment',
}

/** Shared page shell so every state sits in the same calm, centered layout. */
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-ivory px-6 py-12">
      <div className="mx-auto max-w-5xl">{children}</div>
    </div>
  )
}

function CenteredCard({
  title,
  body,
  children,
}: {
  title: string
  body: string
  children?: React.ReactNode
}) {
  return (
    <Shell>
      <Card className="mx-auto max-w-xl p-10 text-center">
        <h1 className="font-serif text-3xl text-charcoal">{title}</h1>
        <p className="mt-3 text-muted">{body}</p>
        {children ? <div className="mt-8 flex justify-center gap-3">{children}</div> : null}
      </Card>
    </Shell>
  )
}

function MomentList({
  moments,
  accent,
}: {
  moments: TranscriptMoment[]
  accent: 'sage' | 'terracotta'
}) {
  if (moments.length === 0) {
    return <p className="text-sm text-muted">Nothing noted here.</p>
  }
  const border = accent === 'sage' ? 'border-sage' : 'border-terracotta'
  return (
    <ul className="space-y-6">
      {moments.map((m, i) => (
        <li key={i}>
          <blockquote className={cn('border-l-2 pl-4', border)}>
            <p className="flex gap-2 font-serif text-lg italic leading-relaxed text-charcoal">
              <Quote className="mt-1 h-4 w-4 shrink-0 text-muted" aria-hidden />
              <span>{m.quote}</span>
            </p>
          </blockquote>
          <p className="mt-3 pl-4 text-sm leading-relaxed text-muted">{m.comment}</p>
          {m.suggested_alternative ? (
            <p className="mt-2 pl-4 text-sm leading-relaxed text-charcoal">
              <span className="font-medium text-sage">Try instead: </span>
              {m.suggested_alternative}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  )
}

function Dashboard({
  record,
  evaluation,
  onRestart,
}: {
  record: SessionRecord
  evaluation: FinalEvaluation
  onRestart: () => void
}) {
  const scoreData = evaluation.overall_score === null
    ? [] : [{ name: 'score', value: evaluation.overall_score, fill: SAGE }]
  const radarData = evaluation.skill_scores.map((s) => ({ skill: s.skill, score: s.score }))

  return (
    <Shell>
      {/* Header */}
      <header className="mb-10">
        <p className="text-xs uppercase tracking-[0.2em] text-sage">Session review</p>
        <h1 className="mt-2 font-serif text-4xl text-charcoal">{record.patientName}</h1>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted">
          <span className="rounded-full border border-line px-3 py-1 text-charcoal">
            {MODE_LABEL[record.mode]} mode
          </span>
          <span className="flex items-center gap-1.5">
            <Clock className="h-4 w-4" aria-hidden />
            {formatDuration(record.durationSeconds)}
          </span>
          <span className="flex items-center gap-1.5">
            <Calendar className="h-4 w-4" aria-hidden />
            {formatDate(record.startedAt)}
          </span>
        </div>
      </header>

      {/* Overall score + summary */}
      <Card className="mb-8 grid gap-8 p-8 md:grid-cols-[220px_1fr] md:items-center">
        <div className="relative mx-auto h-[200px] w-[200px]">
          <ResponsiveContainer width="100%" height="100%">
            <RadialBarChart
              innerRadius="78%"
              outerRadius="100%"
              startAngle={90}
              endAngle={-270}
              data={scoreData}
            >
              <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
              <RadialBar background={{ fill: '#e7e3da' }} dataKey="value" cornerRadius={999} />
            </RadialBarChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-serif text-5xl text-charcoal">{evaluation.overall_score ?? '—'}</span>
            <span className="text-xs uppercase tracking-widest text-muted">out of 100</span>
          </div>
        </div>
        <div>
          <h2 className="font-serif text-2xl text-charcoal">Overall</h2>
          <p className="mt-3 leading-relaxed text-muted">{evaluation.summary}</p>
        </div>
      </Card>

      {/* Skill breakdown */}
      <Card className="mb-8 p-8">
        <h2 className="font-serif text-2xl text-charcoal">Skill breakdown</h2>
        <div className="mt-6 h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarData} outerRadius="72%">
              <PolarGrid stroke="#e7e3da" />
              <PolarAngleAxis
                dataKey="skill"
                tick={{ fill: '#78837d', fontSize: 12 }}
              />
              <Radar
                dataKey="score"
                stroke={SAGE}
                fill={SAGE}
                fillOpacity={0.35}
                dot
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
        <ul className="mt-6 space-y-4 border-t border-line pt-6">
          {evaluation.skill_scores.map((s, i) => (
            <li key={i} className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-4">
              <div className="flex items-baseline gap-2 sm:w-56 sm:shrink-0">
                <span className="font-medium text-charcoal">{s.skill}</span>
                <span className="text-sm text-sage">{s.score}</span>
              </div>
              <p className="text-sm leading-relaxed text-muted">{s.rationale}</p>
            </li>
          ))}
        </ul>
      </Card>

      {/* Strengths */}
      <Card className="mb-8 p-8">
        <h2 className="flex items-center gap-2 font-serif text-2xl text-charcoal">
          <Sparkles className="h-5 w-5 text-sage" aria-hidden />
          Strengths
        </h2>
        <div className="mt-6">
          <MomentList moments={evaluation.strengths} accent="sage" />
        </div>
      </Card>

      {/* Missed opportunities */}
      <Card className="mb-8 p-8">
        <h2 className="font-serif text-2xl text-charcoal">Missed opportunities</h2>
        <div className="mt-6">
          <MomentList moments={evaluation.missed_opportunities} accent="terracotta" />
        </div>
      </Card>

      {/* Recommended exercises */}
      {evaluation.recommended_exercises.length > 0 ? (
        <Card className="mb-8 p-8">
          <h2 className="flex items-center gap-2 font-serif text-2xl text-charcoal">
            <Lightbulb className="h-5 w-5 text-terracotta" aria-hidden />
            Recommended exercises
          </h2>
          <ul className="mt-6 space-y-3">
            {evaluation.recommended_exercises.map((ex, i) => (
              <li key={i} className="flex gap-3 leading-relaxed text-charcoal">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sage" aria-hidden />
                <span>{ex}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card className="mb-8 p-8">
        <details>
          <summary className="cursor-pointer font-serif text-2xl text-charcoal">Session transcript</summary>
          <ol className="mt-5 space-y-3">
            {record.transcript.map((turn, index) => (
              <li key={index} className="whitespace-pre-wrap wrap-break-word text-sm text-charcoal">
                <strong>{turn.role === 'patient' ? record.patientName : 'You'}: </strong>{turn.text}
              </li>
            ))}
          </ol>
        </details>
      </Card>

      <div className="flex justify-center pt-2 pb-6">
        <Button size="lg" onClick={onRestart}>
          Start another session
        </Button>
      </div>
    </Shell>
  )
}

export default function ResultsScreen() {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const record = getSession(sessionId ?? '')

  const [evaluation, setEvaluation] = useState<FinalEvaluation | null>(
    record?.evaluation ?? null,
  )
  const [error, setError] = useState(false)

  const runEvaluation = useCallback(() => {
    if (!record) return
    requestEvaluation({
      personaId: record.patientId,
      personaPrompt: getPatient(record.patientId)?.personaPrompt ?? '',
      scenarioId: record.scenarioId,
      transcript: record.transcript,
      mode: record.mode,
      coachingHistory: record.coachingHistory,
      durationSeconds: record.durationSeconds,
    })
      .then((result) => {
        saveSession({ ...record, evaluation: result })
        setEvaluation(result)
      })
      .catch(() => setError(true))
  }, [record])

  const hasTherapistTurn = record?.transcript.some((turn) => turn.role === 'therapist') ?? false
  const needsEvaluation = !!record && !record.evaluation && hasTherapistTurn

  useEffect(() => {
    if (needsEvaluation) runEvaluation()
    // Run once on mount for this record.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!record) {
    return (
      <CenteredCard
        title="Session not found"
        body="We couldn't find that session. It may have been cleared from this device."
      >
        <Button onClick={() => navigate('/')}>
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Back home
        </Button>
      </CenteredCard>
    )
  }

  if (evaluation) {
    return <Dashboard record={record} evaluation={evaluation} onRestart={() => navigate('/')} />
  }

  if (!hasTherapistTurn) {
    return (
      <CenteredCard
        title="Nothing to evaluate yet"
        body="This session doesn't have a conversation to review. Start a session and the evaluation will appear here."
      >
        <Button onClick={() => navigate('/')}>Start a session</Button>
      </CenteredCard>
    )
  }

  if (error) {
    return (
      <CenteredCard
        title="Evaluation didn't complete"
        body="Something went wrong while reviewing your session. Your transcript is safe — you can try again."
      >
        <Button variant="secondary" onClick={() => navigate('/')}>
          Back home
        </Button>
        <Button onClick={() => {
          setError(false)
          runEvaluation()
        }}>Retry</Button>
      </CenteredCard>
    )
  }

  // Loading (also the initial render before the effect kicks off).
  return (
    <Shell>
      <Card className="mx-auto max-w-xl p-12 text-center">
        <div className="mx-auto mb-6 h-10 w-10 animate-spin rounded-full border-2 border-line border-t-sage" />
        <h1 className="font-serif text-3xl text-charcoal">Reviewing your session…</h1>
        <p className="mt-3 text-muted">
          Reading the transcript and gathering evidence. This usually takes a few moments.
        </p>
      </Card>
    </Shell>
  )
}
