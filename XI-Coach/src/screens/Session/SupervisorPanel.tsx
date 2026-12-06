import { Activity, Lightbulb, Quote, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { moodColor, moodLabel } from '@/lib/mood'
import { cn } from '@/lib/cn'
import type { LiveAnalysis, PatientState, TrainingMode } from '@/types'

interface SupervisorPanelProps {
  mode: TrainingMode
  analyzing: boolean
  analysis: LiveAnalysis | null
  patientState: PatientState
  observations: string[]
  hintLevel: 1 | 2 | 3
  onReveal: (level: 2 | 3) => void
  onRequestGuidance: () => void
  error: string | null
}

function Meter({ label, value }: { label: string; value: number }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100)
  return (
    <div>
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-muted">{label}</span>
        <span className="font-medium text-charcoal tabular-nums">{pct}%</span>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-line">
        <div
          className="h-full rounded-full bg-sage transition-all duration-700 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

export function SupervisorPanel({
  mode,
  analyzing,
  analysis,
  patientState,
  observations,
  hintLevel,
  onReveal,
  onRequestGuidance,
  error,
}: SupervisorPanelProps) {
  const isAssessment = mode === 'assessment'
  const hint = analysis?.hint ?? null

  return (
    <aside className="flex h-full flex-col gap-5 rounded-2xl border border-line bg-card p-6 shadow-soft">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-sage/10 text-sage">
            <Sparkles size={18} />
          </span>
          <div>
            <h2 className="font-serif text-lg leading-tight text-charcoal">AI Supervisor</h2>
            <p className="text-xs text-muted">Private to you</p>
          </div>
        </div>
        <span
          className={cn(
            'flex items-center gap-1.5 text-xs',
            analyzing ? 'text-sage' : 'text-muted',
          )}
        >
          <Activity size={14} className={analyzing ? 'animate-pulse' : ''} />
          {analyzing ? 'Analyzing' : 'Idle'}
        </span>
      </header>

      {isAssessment ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-line bg-ivory/60 p-6 text-center">
          <p className="font-serif text-base text-charcoal">Assessment mode</p>
          <p className="mt-2 max-w-xs text-sm text-muted">
            Live coaching is hidden. Trust your instincts — you'll receive a full evaluation
            when the session ends.
          </p>
        </div>
      ) : (
        <>
          {error && (
            <p className="rounded-xl bg-terracotta/10 px-3.5 py-2.5 text-xs text-terracotta">
              {error}
            </p>
          )}

          {/* Learning opportunity */}
          {analysis?.learning_opportunity && (
            <div className="rounded-xl bg-ivory px-4 py-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                Learning opportunity
              </p>
              <p className="mt-1 text-sm leading-relaxed text-charcoal">
                {analysis.learning_opportunity}
              </p>
            </div>
          )}

          {/* Progressive coaching */}
          <div className="rounded-xl border border-line bg-ivory/50 p-4">
            <div className="flex items-center gap-2 text-sage">
              <Lightbulb size={16} />
              <span className="text-[11px] font-medium uppercase tracking-wide">Coaching</span>
            </div>
            {hint ? (
              <div className="mt-2 space-y-3">
                <p className="text-sm leading-relaxed text-charcoal">{hint.level1_nudge}</p>

                {hintLevel >= 2 && hint.level2_reasoning && (
                  <p className="border-l-2 border-sage/40 pl-3 text-sm leading-relaxed text-muted">
                    {hint.level2_reasoning}
                  </p>
                )}
                {hintLevel >= 3 && hint.level3_example && (
                  <div className="rounded-lg bg-sage/8 px-3 py-2">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-sage">
                      Try phrasing it like
                    </p>
                    <p className="mt-1 text-sm italic leading-relaxed text-charcoal">
                      "{hint.level3_example}"
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {hintLevel < 2 && hint.level2_reasoning && (
                    <Button variant="secondary" size="sm" onClick={() => onReveal(2)}>
                      Reveal more
                    </Button>
                  )}
                  {hintLevel < 3 && hint.level3_example && (
                    <Button variant="ghost" size="sm" onClick={() => onReveal(3)}>
                      Show an example
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm leading-relaxed text-muted">
                You're doing well — keep exploring.
              </p>
            )}
          </div>

          <Button
            variant="secondary"
            size="sm"
            className="self-start"
            onClick={onRequestGuidance}
            disabled={analyzing}
          >
            Request guidance
          </Button>

          {/* Recent observations */}
          {observations.length > 0 && (
            <div>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-muted">
                Recent observations
              </p>
              <ul className="space-y-2">
                {observations.map((obs, i) => (
                  <li key={i} className="flex gap-2 text-xs leading-relaxed text-muted">
                    <Quote size={13} className="mt-0.5 shrink-0 text-sage/60" />
                    <span>{obs}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Metrics */}
          <div className="mt-auto space-y-3 border-t border-line pt-4">
            <Meter label="Openness" value={patientState.openness} />
            <Meter label="Rapport" value={patientState.rapport} />
            <div className="flex items-center gap-2 pt-0.5 text-xs text-muted">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: moodColor(patientState.openness) }}
              />
              <span className="capitalize text-charcoal">
                {patientState.mood || moodLabel(patientState.openness)}
              </span>
            </div>
          </div>
        </>
      )}
    </aside>
  )
}
