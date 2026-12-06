// Shared types. The *_snake_case nested shapes mirror the FastAPI supervisor schema
// (xi-coach-backend/app/schema.py) exactly, so API responses need no remapping.

export type Role = 'therapist' | 'patient'
export type TrainingMode = 'guided' | 'practice' | 'assessment'
export type Difficulty = 'Beginner' | 'Intermediate' | 'Advanced'

export interface Turn {
  role: Role
  text: string
}

export interface Patient {
  id: string
  name: string
  age: number
  difficulty: Difficulty
  personality: string
  /** Shown to the trainee before the session. */
  presentingConcern: string
  /** NEVER shown in the UI — only sent to the backend/ElevenLabs as part of personaPrompt. */
  hiddenConcern: string
  /** One-line description for the selection card. */
  blurb: string
  /** Full persona prompt (includes the hidden concern) sent to the supervisor. */
  personaPrompt: string
  /** ElevenLabs agent id for this patient, from env; undefined if not configured. */
  elevenLabsAgentId?: string
  accent: 'sage' | 'terracotta'
}

// ---- Supervisor response shapes (match app/schema.py) ----

export interface PatientState {
  openness: number // 0..1
  rapport: number // 0..1
  mood: string
  notes: string
}

export interface CoachingHint {
  level1_nudge: string
  level2_reasoning: string
  level3_example: string
}

export interface LiveAnalysis {
  patient_state: PatientState
  patient_instruction: string
  learning_opportunity: string | null
  hint: CoachingHint | null
  evidence: string[]
}

export interface SkillScore {
  skill: string
  score: number // 0..100
  rationale: string
}

export interface TranscriptMoment {
  quote: string
  comment: string
  suggested_alternative: string | null
}

export interface FinalEvaluation {
  overall_score: number | null // 0..100 when the transcript provides enough evidence
  reviewed_turns?: number | null
  summary: string
  skill_scores: SkillScore[]
  strengths: TranscriptMoment[]
  missed_opportunities: TranscriptMoment[]
  recommended_exercises: string[]
}

// ---- Local session persistence ----

export interface SessionRecord {
  id: string
  patientId: string
  patientName: string
  scenarioId?: string
  mode: TrainingMode
  startedAt: number
  endedAt: number | null
  durationSeconds: number
  transcript: Turn[]
  coachingHistory: string[]
  evaluation: FinalEvaluation | null
}
