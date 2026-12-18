/**
 * Onboarding coach (web) — logique pure : options, étapes, validation, règles de
 * sélection, prochaines étapes, brouillon local et mapping vers `coach_profiles`.
 * Les libellés FR vivent ici ; la base ne stocke que les clés (check constraints).
 */

import type { CoachHelpSlug } from '@/lib/help/help-meta'

export const SPECIALTIES = [
  { id: 'prep', label: 'Préparation physique' },
  { id: 'force', label: 'Musculation / force' },
  { id: 'recompo', label: 'Perte de poids / recomposition' },
  { id: 'running', label: 'Running / endurance' },
  { id: 'hiit', label: 'CrossTraining / HIIT' },
  { id: 'sante', label: 'Remise en forme / santé' },
  { id: 'reath', label: 'Rééducation / réathlétisation' },
  { id: 'club', label: 'Sport collectif / club' },
  { id: 'autre', label: 'Autre' },
] as const
export type SpecialtyId = (typeof SPECIALTIES)[number]['id']
export const MAX_SPECIALTIES = 3

export const COACH_TYPES = [
  { id: 'indep', label: 'Coach indépendant(e)', hint: 'Vous gérez vos propres clients' },
  { id: 'salle', label: 'Coach en salle / studio', hint: 'Rattaché(e) à une salle ou un studio' },
  { id: 'prep', label: 'Préparateur(trice) physique', hint: 'Club, athlètes, équipes' },
  { id: 'sante', label: 'Kiné / professionnel de santé', hint: 'Suivi en lien avec le soin' },
  { id: 'lance', label: 'Je me lance', hint: 'Premiers clients ou en formation' },
] as const
export type CoachTypeId = (typeof COACH_TYPES)[number]['id']

/** Choix unique côté UI ; stocké en `delivery_modes text[]` (« Les deux » = les 2 valeurs). */
export const DELIVERY_FORMATS = [
  { id: 'presentiel', label: 'Présentiel' },
  { id: 'distance', label: 'À distance' },
  { id: 'both', label: 'Les deux' },
] as const
export type DeliveryFormat = (typeof DELIVERY_FORMATS)[number]['id']
export type DeliveryMode = 'presentiel' | 'distance'

export const CLIENT_RANGES = [
  { id: '0', label: '0 · je démarre' },
  { id: '1-5', label: '1–5' },
  { id: '6-15', label: '6–15' },
  { id: '16-40', label: '16–40' },
  { id: '40+', label: '40+' },
] as const
export type ClientRange = (typeof CLIENT_RANGES)[number]['id']

export const CURRENT_TOOLS = [
  { id: 'excel', label: 'Excel / Sheets' },
  { id: 'whatsapp', label: 'WhatsApp / SMS' },
  { id: 'app', label: 'Une autre app' },
  { id: 'papier', label: 'Papier' },
  { id: 'rien', label: 'Rien' },
] as const
export type ToolId = (typeof CURRENT_TOOLS)[number]['id']
/** « Rien » exclut les autres outils (et inversement). */
export const EXCLUSIVE_TOOL: ToolId = 'rien'

export const ACQUISITION_CHANNELS = [
  { id: 'bao', label: 'Bouche-à-oreille' },
  { id: 'client', label: 'Un de mes clients utilise RCoach' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'google', label: 'Recherche Google' },
  { id: 'blog', label: 'Article / blog' },
  { id: 'salon', label: 'Salon / événement' },
  { id: 'autre', label: 'Autre' },
] as const
export type ChannelId = (typeof ACQUISITION_CHANNELS)[number]['id']

export const TEXT_MAX = 80

/* ---------- Étapes ---------- */

export const ONBOARDING_STEPS = [
  'bienvenue',
  'identite',
  'metier',
  'profil',
  'activite',
  'source',
  'fin',
] as const
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number]
export const OPTIONAL_STEPS = ['profil', 'activite', 'source'] as const
export type OptionalStep = (typeof OPTIONAL_STEPS)[number]
/** Étapes numérotées « Étape x sur 5 » (ni bienvenue ni fin). */
export const NUMBERED_STEP_COUNT = 5

export function isOptionalStep(step: OnboardingStep): step is OptionalStep {
  return (OPTIONAL_STEPS as readonly string[]).includes(step)
}

/** Numéro affiché (1..5) ou `null` pour bienvenue / fin (pas de progression). */
export function stepNumber(step: OnboardingStep): number | null {
  const index = ONBOARDING_STEPS.indexOf(step)
  if (index <= 0 || index >= ONBOARDING_STEPS.length - 1) return null
  return index
}

/** Segments remplis dans la barre de progression (0..5). */
export function progressFilled(step: OnboardingStep): number {
  const index = ONBOARDING_STEPS.indexOf(step)
  return Math.max(0, Math.min(NUMBERED_STEP_COUNT, index))
}

export function stepAt(index: number): OnboardingStep {
  const clamped = Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, index))
  return ONBOARDING_STEPS[clamped]!
}

export function nextStep(step: OnboardingStep): OnboardingStep | null {
  const index = ONBOARDING_STEPS.indexOf(step)
  return index < ONBOARDING_STEPS.length - 1 ? ONBOARDING_STEPS[index + 1]! : null
}

export function previousStep(step: OnboardingStep): OnboardingStep | null {
  const index = ONBOARDING_STEPS.indexOf(step)
  return index > 0 ? ONBOARDING_STEPS[index - 1]! : null
}

export function primaryLabel(step: OnboardingStep): string {
  if (step === 'bienvenue') return 'Commencer'
  if (step === 'source') return 'Terminer'
  if (step === 'fin') return 'Ouvrir mon dashboard'
  return 'Continuer'
}

/* ---------- Réponses ---------- */

export type OnboardingAnswers = {
  displayName: string
  businessName: string
  specialties: SpecialtyId[]
  specialtyOther: string
  coachType: CoachTypeId | null
  deliveryFormat: DeliveryFormat | null
  monthlyClients: ClientRange | null
  tools: ToolId[]
  channel: ChannelId | null
  channelOther: string
  skippedSteps: OptionalStep[]
}

export function emptyAnswers(displayName = ''): OnboardingAnswers {
  return {
    displayName,
    businessName: '',
    specialties: [],
    specialtyOther: '',
    coachType: null,
    deliveryFormat: null,
    monthlyClients: null,
    tools: [],
    channel: null,
    channelOther: '',
    skippedSteps: [],
  }
}

/* ---------- Validation (étapes obligatoires) ---------- */

export const DISPLAY_NAME_REQUIRED = 'Indiquez le nom que verront vos clients.'
export const SPECIALTY_REQUIRED = 'Choisissez au moins une spécialité pour continuer.'
export const SPECIALTY_MAX = '3 choix maximum — retirez-en un pour en ajouter un autre.'

export function validateStep(step: OnboardingStep, answers: OnboardingAnswers): string | null {
  if (step === 'identite' && !answers.displayName.trim()) return DISPLAY_NAME_REQUIRED
  if (step === 'metier' && answers.specialties.length === 0) return SPECIALTY_REQUIRED
  return null
}

/** Première étape non valide (reprise / finalisation). */
export function firstInvalidStep(answers: OnboardingAnswers): OnboardingStep | null {
  for (const step of ONBOARDING_STEPS) {
    if (validateStep(step, answers)) return step
  }
  return null
}

/* ---------- Règles de sélection ---------- */

export type ToggleResult<T> = { value: T[]; error: string | null }

export function toggleSpecialty(current: SpecialtyId[], id: SpecialtyId): ToggleResult<SpecialtyId> {
  if (current.includes(id)) return { value: current.filter((x) => x !== id), error: null }
  if (current.length >= MAX_SPECIALTIES) return { value: current, error: SPECIALTY_MAX }
  return { value: [...current, id], error: null }
}

export function toggleTool(current: ToolId[], id: ToolId): ToolId[] {
  if (current.includes(id)) return current.filter((x) => x !== id)
  if (id === EXCLUSIVE_TOOL) return [EXCLUSIVE_TOOL]
  return [...current.filter((x) => x !== EXCLUSIVE_TOOL), id]
}

/** Choix unique désélectionnable (re-clic = aucun choix). */
export function toggleSingle<T extends string>(current: T | null, id: T): T | null {
  return current === id ? null : id
}

export function deliveryModesFromFormat(format: DeliveryFormat | null): DeliveryMode[] {
  if (format === 'both') return ['presentiel', 'distance']
  if (format) return [format]
  return []
}

export function formatFromDeliveryModes(modes: readonly string[] | null | undefined): DeliveryFormat | null {
  const hasP = modes?.includes('presentiel') ?? false
  const hasD = modes?.includes('distance') ?? false
  if (hasP && hasD) return 'both'
  if (hasP) return 'presentiel'
  if (hasD) return 'distance'
  return null
}

export function markSkipped(answers: OnboardingAnswers, step: OptionalStep): OnboardingAnswers {
  if (answers.skippedSteps.includes(step)) return answers
  return { ...answers, skippedSteps: [...answers.skippedSteps, step] }
}

export function unmarkSkipped(answers: OnboardingAnswers, step: OptionalStep): OnboardingAnswers {
  if (!answers.skippedSteps.includes(step)) return answers
  return { ...answers, skippedSteps: answers.skippedSteps.filter((s) => s !== step) }
}

/* ---------- Prochaines étapes (fin + dashboard) ---------- */

export type NextStepId = 'invite' | 'template' | 'program' | 'assign' | 'profile'
/** Étape d'une liste « Premiers pas » (coach et athlète, cf. `NextStepsList`). */
export type NextStep<Id extends string = string> = {
  id: Id
  title: string
  description: string
  /** Raison contextuelle affichée en puce (ex. « Muscu / HIIT »). */
  why: string | null
  to: string
  /** Paramètres de recherche de la destination (ex. date du journal). */
  search?: Record<string, unknown>
  /** Étape déjà accomplie : coche au lieu du numéro. */
  done?: boolean
  /** Article d'aide coach lié (`/help/coach/<slug>`). */
  helpSlug?: CoachHelpSlug
}

export const TEMPLATE_SPECIALTIES: readonly SpecialtyId[] = ['force', 'hiit', 'prep']
const PROGRAM_RANGES: readonly ClientRange[] = ['6-15', '16-40', '40+']

function templateWhy(specialties: readonly SpecialtyId[]): string {
  const short: Record<string, string> = { force: 'Muscu', hiit: 'HIIT', prep: 'Prépa' }
  return TEMPLATE_SPECIALTIES.filter((s) => specialties.includes(s))
    .map((s) => short[s])
    .join(' / ')
}

/**
 * Toujours 3 étapes : inviter en premier, contextuelles, puis compléments.
 * Une étape d'assignation de programme est toujours présente (« program » ou « assign ») :
 * c'est le premier moment de valeur pour le coach.
 */
export function nextStepsFor(
  answers: Pick<OnboardingAnswers, 'specialties' | 'monthlyClients'>,
): NextStep<NextStepId>[] {
  const out: NextStep<NextStepId>[] = [
    {
      id: 'invite',
      title: 'Inviter un premier client',
      description: 'Par email ou avec un code d’invitation : il vous rejoint en 1 minute.',
      why: null,
      to: '/coach/clients',
      helpSlug: 'inviter-clients',
    },
  ]
  if (answers.specialties.some((s) => TEMPLATE_SPECIALTIES.includes(s))) {
    out.push({
      id: 'template',
      title: 'Créer un modèle de séance',
      description: 'Réutilisable pour tous vos clients.',
      why: templateWhy(answers.specialties),
      to: '/coach/programs',
      search: { tab: 'modeles' },
      helpSlug: 'modeles-seance',
    })
  }
  if (answers.monthlyClients && PROGRAM_RANGES.includes(answers.monthlyClients)) {
    out.push({
      id: 'program',
      title: 'Construire un programme',
      description: 'Plusieurs semaines, assignable en un clic.',
      why: `${answers.monthlyClients} clients`,
      to: '/coach/programs/new',
      helpSlug: 'programmes',
    })
  }
  const fillers: NextStep<NextStepId>[] = []
  if (!out.some((step) => step.id === 'program')) {
    fillers.push({
      id: 'assign',
      title: 'Assigner un programme à un client',
      description: 'Ses séances apparaissent dans son app, vous suivez sa progression.',
      why: null,
      to: '/coach/programs/new',
      helpSlug: 'programmes',
    })
  }
  fillers.push({
    id: 'profile',
    title: 'Personnaliser votre profil pro',
    description: 'Ce que vos clients verront de vous.',
    why: null,
    // Seul éditeur du profil pro (réglages) ; `/coach/bienvenue` redirige une fois l'onboarding fini.
    to: '/app/profile/coach-pro',
  })
  for (const filler of fillers) {
    if (out.length >= 3) break
    out.push(filler)
  }
  return out.slice(0, 3)
}

/* ---------- Libellés ---------- */

export function labelOf<T extends { id: string; label: string }>(
  list: readonly T[],
  id: string | null | undefined,
): string | null {
  return list.find((item) => item.id === id)?.label ?? null
}

export function specialtyLabels(answers: Pick<OnboardingAnswers, 'specialties' | 'specialtyOther'>) {
  return answers.specialties.map((id) =>
    id === 'autre' && answers.specialtyOther.trim()
      ? answers.specialtyOther.trim()
      : (labelOf(SPECIALTIES, id) ?? id),
  )
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return parts
    .slice(0, 2)
    .map((w) => w[0]!)
    .join('')
    .toUpperCase()
}

export function firstNameOf(displayName: string | null | undefined): string {
  return displayName?.trim().split(/\s+/)[0] ?? ''
}

/* ---------- Mapping base ---------- */

export type CoachProfileRow = {
  user_id?: string
  display_name_pro: string | null
  business_name: string | null
  specialties: string[] | null
  specialty_other: string | null
  coach_type: string | null
  delivery_modes: string[] | null
  monthly_clients_range: string | null
  current_tools: string[] | null
  acquisition_channel: string | null
  acquisition_other: string | null
  onboarding_completed_at: string | null
  onboarding_skipped_steps: string[] | null
  updated_at?: string | null
}

const clean = (value: string) => {
  const trimmed = value.trim().slice(0, TEXT_MAX)
  return trimmed ? trimmed : null
}

const pick = <T extends string>(list: readonly { id: T }[], value: unknown): T | null =>
  list.find((item) => item.id === value)?.id ?? null

const pickMany = <T extends string>(list: readonly { id: T }[], values: unknown): T[] =>
  Array.isArray(values) ? list.filter((item) => values.includes(item.id)).map((i) => i.id) : []

/** Réponses → colonnes `coach_profiles` (respecte les check constraints). */
export function answersToRow(
  answers: OnboardingAnswers,
): Omit<CoachProfileRow, 'onboarding_completed_at' | 'user_id' | 'updated_at'> {
  const specialties = answers.specialties.slice(0, MAX_SPECIALTIES)
  const tools = answers.tools.includes(EXCLUSIVE_TOOL) ? [EXCLUSIVE_TOOL] : answers.tools
  return {
    display_name_pro: clean(answers.displayName),
    business_name: clean(answers.businessName),
    specialties,
    specialty_other: specialties.includes('autre') ? clean(answers.specialtyOther) : null,
    coach_type: answers.coachType,
    delivery_modes: deliveryModesFromFormat(answers.deliveryFormat),
    monthly_clients_range: answers.monthlyClients,
    current_tools: tools,
    acquisition_channel: answers.channel,
    acquisition_other: answers.channel === 'autre' ? clean(answers.channelOther) : null,
    onboarding_skipped_steps: answers.skippedSteps,
  }
}

export function rowToAnswers(row: CoachProfileRow, fallbackName = ''): OnboardingAnswers {
  return {
    displayName: row.display_name_pro ?? fallbackName,
    businessName: row.business_name ?? '',
    specialties: pickMany(SPECIALTIES, row.specialties).slice(0, MAX_SPECIALTIES),
    specialtyOther: row.specialty_other ?? '',
    coachType: pick(COACH_TYPES, row.coach_type),
    deliveryFormat: formatFromDeliveryModes(row.delivery_modes),
    monthlyClients: pick(CLIENT_RANGES, row.monthly_clients_range),
    tools: pickMany(CURRENT_TOOLS, row.current_tools),
    channel: pick(ACQUISITION_CHANNELS, row.acquisition_channel),
    channelOther: row.acquisition_other ?? '',
    skippedSteps: pickMany(
      OPTIONAL_STEPS.map((id) => ({ id })),
      row.onboarding_skipped_steps,
    ),
  }
}

/* ---------- Brouillon local ---------- */

export const DRAFT_VERSION = 1
export type OnboardingDraft = {
  v: typeof DRAFT_VERSION
  userId: string
  step: OnboardingStep
  answers: OnboardingAnswers
  startedAt: number
}

export function draftKey(userId: string) {
  return `rcoach_coach_onboarding_${userId}`
}

/** Parse tolérant : toute valeur inattendue est ignorée (jamais d'exception). */
export function parseDraft(raw: string | null, userId: string): OnboardingDraft | null {
  if (!raw) return null
  try {
    const data = JSON.parse(raw) as Partial<OnboardingDraft> & { answers?: Record<string, unknown> }
    if (data?.v !== DRAFT_VERSION || data.userId !== userId || !data.answers) return null
    const a = data.answers
    const answers: OnboardingAnswers = {
      displayName: typeof a.displayName === 'string' ? a.displayName : '',
      businessName: typeof a.businessName === 'string' ? a.businessName : '',
      specialties: pickMany(SPECIALTIES, a.specialties).slice(0, MAX_SPECIALTIES),
      specialtyOther: typeof a.specialtyOther === 'string' ? a.specialtyOther : '',
      coachType: pick(COACH_TYPES, a.coachType),
      deliveryFormat: pick(DELIVERY_FORMATS, a.deliveryFormat),
      monthlyClients: pick(CLIENT_RANGES, a.monthlyClients),
      tools: pickMany(CURRENT_TOOLS, a.tools),
      channel: pick(ACQUISITION_CHANNELS, a.channel),
      channelOther: typeof a.channelOther === 'string' ? a.channelOther : '',
      skippedSteps: pickMany(
        OPTIONAL_STEPS.map((id) => ({ id })),
        a.skippedSteps,
      ),
    }
    const step = (ONBOARDING_STEPS as readonly string[]).includes(data.step as string)
      ? (data.step as OnboardingStep)
      : 'bienvenue'
    return {
      v: DRAFT_VERSION,
      userId,
      step,
      answers,
      startedAt: typeof data.startedAt === 'number' ? data.startedAt : Date.now(),
    }
  } catch {
    return null
  }
}

/**
 * Étape de reprise : jamais au-delà de la première étape obligatoire invalide
 * (ex. brouillon serveur sans métier → on reprend sur « métier »).
 */
export function resumeStep(saved: OnboardingStep, answers: OnboardingAnswers): OnboardingStep {
  const savedIndex = ONBOARDING_STEPS.indexOf(saved)
  const invalid = firstInvalidStep(answers)
  if (invalid && ONBOARDING_STEPS.indexOf(invalid) < savedIndex) return invalid
  return saved
}

/** Étape serveur déduite des réponses quand aucun brouillon local n'existe. */
export function inferStepFromRow(row: CoachProfileRow | null): OnboardingStep {
  if (!row) return 'bienvenue'
  const answers = rowToAnswers(row)
  if (!answers.displayName.trim()) return 'identite'
  if (!answers.specialties.length) return 'metier'
  const skipped = new Set(answers.skippedSteps)
  if (!answers.coachType && !answers.deliveryFormat && !skipped.has('profil')) return 'profil'
  if (!answers.monthlyClients && !answers.tools.length && !skipped.has('activite')) return 'activite'
  return 'source'
}

/* ---------- Dashboard ---------- */

export function bannerDismissKey(userId: string) {
  return `rcoach_coach_profile_banner_dismissed_${userId}`
}

/** Bandeau « Complétez votre profil coach » : coach existant sans onboarding terminé. */
export function shouldShowCompletionBanner({
  loading,
  row,
  dismissed,
}: {
  loading: boolean
  row: Pick<CoachProfileRow, 'onboarding_completed_at'> | null | undefined
  dismissed: boolean
}): boolean {
  if (loading || dismissed) return false
  return !row?.onboarding_completed_at
}

/** « Plus que 2 étapes sur 3. » (sous-titre des listes « Premiers pas »). */
export function remainingStepsLabel(remaining: number, total: number): string {
  return `Plus que ${remaining} étape${remaining > 1 ? 's' : ''} sur ${total}.`
}

/** Avancement réel du coach, dérivé des données déjà chargées par le dashboard. */
export type CoachStartProgress = {
  /** Au moins un client actif ou une invitation envoyée. */
  invited: boolean
  hasTemplate: boolean
  /** Au moins un programme construit (brouillon ou assigné), hors modèles. */
  hasProgram?: boolean
  hasAssignedProgram: boolean
}

/** Prochaines étapes du dashboard (réponses connues, sinon défauts), avec l'état « fait ». */
export function dashboardNextSteps(
  row: CoachProfileRow | null | undefined,
  progress?: CoachStartProgress,
): NextStep<NextStepId>[] {
  const steps = nextStepsFor(row ? rowToAnswers(row) : emptyAnswers())
  if (!progress) return steps
  const done: Record<NextStepId, boolean> = {
    invite: progress.invited,
    template: progress.hasTemplate,
    // « Construire un programme » : fait dès le premier programme enregistré, même sans client.
    program: Boolean(progress.hasProgram) || progress.hasAssignedProgram,
    assign: progress.hasAssignedProgram,
    profile: Boolean(row?.onboarding_completed_at),
  }
  return steps.map((step) => ({ ...step, done: done[step.id] }))
}

type CoachProgramOwnership = {
  is_template: boolean
  athlete_id?: string | null
  coach_id?: string | null
}

/** Programme (non modèle) construit par ce coach pour un client ou en brouillon. */
function isCoachClientProgram(program: CoachProgramOwnership, coachId: string): boolean {
  return (
    !program.is_template &&
    program.athlete_id !== coachId &&
    (!program.coach_id || program.coach_id === coachId)
  )
}

/** Le coach a déjà construit un programme (brouillon sans client compris). */
export function hasBuiltClientProgram(
  programs: ReadonlyArray<CoachProgramOwnership>,
  coachId: string | null | undefined,
): boolean {
  if (!coachId) return false
  return programs.some((program) => isCoachClientProgram(program, coachId))
}

/** Un programme (non modèle) de ce coach est assigné à un autre compte que le sien. */
export function hasAssignedClientProgram(
  programs: ReadonlyArray<CoachProgramOwnership>,
  coachId: string | null | undefined,
): boolean {
  if (!coachId) return false
  return programs.some(
    (program) => Boolean(program.athlete_id) && isCoachClientProgram(program, coachId),
  )
}

/** Avancement « Pour bien démarrer » : étapes faites sur le total, pour la barre de progression. */
export function nextStepsProgress(steps: ReadonlyArray<Pick<NextStep, 'done'>>): {
  done: number
  total: number
  label: string
} {
  const done = steps.filter((step) => step.done).length
  const total = steps.length
  return {
    done,
    total,
    label: `${done} étape${done > 1 ? 's' : ''} faite${done > 1 ? 's' : ''} sur ${total}`,
  }
}

/** La carte « Pour bien démarrer » reste affichée jusqu'au premier programme assigné. */
export function shouldShowCoachNextSteps({
  loading,
  dismissed,
  hasAssignedProgram,
}: {
  loading: boolean
  dismissed: boolean
  hasAssignedProgram: boolean
}): boolean {
  return !loading && !dismissed && !hasAssignedProgram
}
