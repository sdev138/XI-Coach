import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, MessageCircle, Sparkle } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { VoiceOrb } from '@/components/VoiceOrb'
import { PATIENTS } from '@/data/patients'
import type { Difficulty, Patient, TrainingMode } from '@/types'
import { cn } from '@/lib/cn'

const DIFFICULTY_BADGE: Record<Difficulty, string> = {
  Beginner: 'bg-sage/10 text-sage',
  Intermediate: 'bg-terracotta/10 text-terracotta',
  Advanced: 'bg-charcoal/10 text-charcoal',
}

const MODES: { value: TrainingMode; label: string; description: string }[] = [
  { value: 'guided', label: 'Guided', description: 'Proactive supervisor guidance' },
  { value: 'practice', label: 'Practice', description: 'Guidance available on request' },
  { value: 'assessment', label: 'Assessment', description: 'No live guidance; evaluation only' },
]

export default function LandingScreen() {
  const navigate = useNavigate()
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null)
  const [mode, setMode] = useState<TrainingMode>('guided')

  const selectedPatient = PATIENTS.find((p) => p.id === selectedPatientId) ?? null

  function startSession() {
    if (!selectedPatient) return
    navigate(`/session/${selectedPatient.id}?mode=${mode}`)
  }

  return (
    <div className="min-h-screen bg-ivory text-charcoal">
      {/* Brand bar */}
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center gap-2.5 px-6 py-4">
          <VoiceOrb status="idle" openness={0.7} size={28} />
          <span className="font-serif text-xl tracking-tight">psyche.</span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6">
        {/* Hero */}
        <section className="grid items-center gap-12 py-16 md:grid-cols-[1.4fr_1fr] md:py-24">
          <div>
            <h1 className="font-serif text-5xl leading-[1.05] tracking-tight md:text-6xl">
              Become a better listener.
              <span className="block text-muted">One conversation at a time.</span>
            </h1>
            <p className="mt-6 font-serif text-xl text-charcoal/80">
              Practice the conversations that matter.
            </p>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted">
              An AI patient talks with you in real time while a private AI supervisor coaches you
              through the moment. When the session ends, you receive a personalized evaluation of
              how you listened, responded, and connected. This is an educational simulation for
              training — not real therapy.
            </p>
          </div>
          <div className="hidden justify-center md:flex">
            <VoiceOrb status="idle" openness={0.7} size={300} />
          </div>
        </section>

        {/* Choose a patient */}
        <section className="pb-16">
          <div className="mb-8">
            <h2 className="font-serif text-3xl tracking-tight">Choose a patient</h2>
            <p className="mt-2 text-muted">
              Each patient opens up differently. Listen closely — their deeper concern is yours to
              uncover.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {PATIENTS.map((patient) => (
              <PatientCard
                key={patient.id}
                patient={patient}
                selected={patient.id === selectedPatientId}
                onSelect={() => setSelectedPatientId(patient.id)}
              />
            ))}
          </div>
        </section>

        {/* Training mode */}
        <section className="pb-16">
          <div className="mb-8">
            <h2 className="font-serif text-3xl tracking-tight">Training mode</h2>
            <p className="mt-2 text-muted">Choose how much the supervisor helps during the session.</p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {MODES.map((m) => {
              const active = m.value === mode
              return (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => setMode(m.value)}
                  aria-pressed={active}
                  className={cn(
                    'rounded-2xl border bg-card p-5 text-left shadow-soft transition-all duration-200',
                    active
                      ? 'border-sage ring-2 ring-sage'
                      : 'border-line hover:border-sage/50',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-serif text-lg">{m.label}</span>
                    {active && <Check size={18} className="text-sage" />}
                  </div>
                  <p className="mt-1.5 text-sm text-muted">{m.description}</p>
                </button>
              )
            })}
          </div>
        </section>

        {/* Start */}
        <section className="flex flex-col items-center gap-3 border-t border-line py-14">
          <Button size="lg" onClick={startSession} disabled={!selectedPatient}>
            <MessageCircle size={18} />
            {selectedPatient ? `Start session with ${selectedPatient.name}` : 'Start session'}
          </Button>
          <p className="text-sm text-muted">
            {selectedPatient
              ? `${MODES.find((m) => m.value === mode)!.label} mode`
              : 'Select a patient to begin.'}
          </p>
        </section>
      </main>
    </div>
  )
}

interface PatientCardProps {
  patient: Patient
  selected: boolean
  onSelect: () => void
}

function PatientCard({ patient, selected, onSelect }: PatientCardProps) {
  const recommended = patient.id === 'emma'
  return (
    <Card
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect()
        }
      }}
      className={cn(
        'flex cursor-pointer flex-col p-6 transition-all duration-200',
        selected ? 'border-sage ring-2 ring-sage' : 'hover:border-sage/50',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-serif text-2xl leading-none tracking-tight">{patient.name}</h3>
          <p className="mt-1.5 text-sm text-muted">Age {patient.age}</p>
        </div>
        <span
          className={cn(
            'rounded-full px-2.5 py-1 text-xs font-medium',
            DIFFICULTY_BADGE[patient.difficulty],
          )}
        >
          {patient.difficulty}
        </span>
      </div>

      {recommended && (
        <span className="mt-3 inline-flex w-fit items-center gap-1 rounded-full bg-sage/10 px-2.5 py-1 text-xs font-medium text-sage">
          <Sparkle size={12} />
          Recommended
        </span>
      )}

      <p className="mt-4 text-sm font-medium text-charcoal/80">{patient.personality}</p>

      <div className="mt-4 border-t border-line pt-4">
        <p className="text-xs uppercase tracking-wide text-muted">Presenting concern</p>
        <p className="mt-1 text-sm text-charcoal">{patient.presentingConcern}</p>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-muted">{patient.blurb}</p>
    </Card>
  )
}
