import type { ProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import { parseProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'

export type ProgramDurationPresetId = '1m' | '3m' | '6m' | 'custom'

export const PROGRAM_DURATION_PRESETS: Record<
  Exclude<ProgramDurationPresetId, 'custom'>,
  { label: string; weeks: number }
> = {
  '1m': { label: '1 mois', weeks: 4 },
  '3m': { label: '3 mois', weeks: 12 },
  '6m': { label: '6 mois', weeks: 26 },
}

export const WEEKDAY_LABELS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'] as const

/** Cap the two-pane builder so library + calendar stay readable on wide screens. */
export const PROGRAM_BUILDER_MAX_WIDTH_CLASS = 'mx-auto w-full max-w-[1800px]'

export type ProgramRecurrenceIntervalWeeks = 1 | 2

export type ProgramBuilderDragKind = 'template' | 'catalog'

export type ProgramTemplateDragData = {
  kind: 'template'
  templateId: string
}

export type ProgramCatalogDragData = {
  kind: 'catalog'
  slug: string
}

export type ProgramBuilderDragData = ProgramTemplateDragData | ProgramCatalogDragData

export function programTemplateDragId(templateId: string): string {
  return `program-template:${templateId}`
}

export function programCatalogDragId(slug: string): string {
  return `program-catalog:${slug}`
}

export function programDayDropId(dateKey: string): string {
  return `program-day:${dateKey}`
}

export function parseProgramDayDropId(id: string | number): string | null {
  const value = String(id)
  if (!value.startsWith('program-day:')) {
    return null
  }

  const dateKey = value.slice('program-day:'.length)
  return /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : null
}

export function parseProgramBuilderDragId(
  id: string | number,
): ProgramBuilderDragData | null {
  const value = String(id)
  if (value.startsWith('program-template:')) {
    const templateId = value.slice('program-template:'.length)
    return templateId ? { kind: 'template', templateId } : null
  }

  if (value.startsWith('program-catalog:')) {
    const slug = value.slice('program-catalog:'.length)
    return slug ? { kind: 'catalog', slug } : null
  }

  return null
}

/** First day of each calendar month covered by the program range (inclusive). */
export function programMonthStarts(
  startDateIso: string,
  durationWeeks: number,
): Date[] {
  const monday = programRangeMonday(startDateIso)
  if (!monday) {
    return []
  }

  const weeks = Math.max(1, durationWeeks)
  const end = new Date(monday)
  end.setDate(monday.getDate() + weeks * 7 - 1)
  end.setHours(12, 0, 0, 0)

  const months: Date[] = []
  const cursor = new Date(monday.getFullYear(), monday.getMonth(), 1, 12, 0, 0, 0)
  const lastMonth = new Date(end.getFullYear(), end.getMonth(), 1, 12, 0, 0, 0)

  while (cursor.getTime() <= lastMonth.getTime()) {
    months.push(new Date(cursor))
    cursor.setMonth(cursor.getMonth() + 1)
  }

  return months
}

/**
 * Mobile single-month view: keep the displayed month inside the program's months.
 * Returns the first day (noon) of the matching month, or the closest bound.
 */
export function clampProgramMonth(months: Date[], target: Date): Date {
  const first = months[0]
  const last = months[months.length - 1]
  if (!first || !last) {
    return new Date(target.getFullYear(), target.getMonth(), 1, 12, 0, 0, 0)
  }

  const key = target.getFullYear() * 12 + target.getMonth()
  const firstKey = first.getFullYear() * 12 + first.getMonth()
  const lastKey = last.getFullYear() * 12 + last.getMonth()

  if (key <= firstKey) {
    return new Date(first)
  }
  if (key >= lastKey) {
    return new Date(last)
  }

  return new Date(target.getFullYear(), target.getMonth(), 1, 12, 0, 0, 0)
}

/**
 * Expand an anchor day into weekly (or bi-weekly) slots until the program ends.
 * Does not invent DB columns — callers materialize `program_sessions` rows.
 */
export function expandRecurrenceSlots(options: {
  startDateIso: string
  durationWeeks: number
  anchorDate: Date
  intervalWeeks: ProgramRecurrenceIntervalWeeks
}): Array<{ weekIndex: number; dayOfWeek: number; date: Date }> {
  const anchorSlot = sessionSlotFromDate(options.startDateIso, options.anchorDate)
  if (
    !anchorSlot ||
    !isDateInProgramRange(
      options.startDateIso,
      options.durationWeeks,
      options.anchorDate,
    )
  ) {
    return []
  }

  const maxWeek = Math.max(1, options.durationWeeks)
  const slots: Array<{ weekIndex: number; dayOfWeek: number; date: Date }> = []

  for (
    let weekIndex = anchorSlot.weekIndex;
    weekIndex < maxWeek;
    weekIndex += options.intervalWeeks
  ) {
    const date = scheduledDateForSession(
      options.startDateIso,
      weekIndex,
      anchorSlot.dayOfWeek,
    )
    if (!date) {
      continue
    }

    slots.push({
      weekIndex,
      dayOfWeek: anchorSlot.dayOfWeek,
      date,
    })
  }

  return slots
}

export type ProgramExercisePreview = {
  name: string
  sets: number | null
}

export function buildTemplateExercisePreviews(
  exercises: Array<{
    exercise?: { name_fr?: string | null; name?: string | null } | null
    workout_template_sets?: Array<unknown> | null
  }>,
): ProgramExercisePreview[] {
  return exercises.map((exercise) => {
    const name =
      exercise.exercise?.name_fr?.trim() ||
      exercise.exercise?.name?.trim() ||
      'Exercice'
    const sets = exercise.workout_template_sets?.length ?? null
    return { name, sets: sets && sets > 0 ? sets : null }
  })
}

export function buildCatalogExercisePreviews(
  exercises: Array<{ name_fr: string }>,
): ProgramExercisePreview[] {
  return exercises.map((exercise) => ({
    name: exercise.name_fr.trim() || 'Exercice',
    sets: null,
  }))
}

export type ProgramSessionSlotInput = {
  weekIndex: number
  dayOfWeek: number
  workoutTemplateId: string
  sortOrder?: number
  templateSnapshot: ProgramTemplateSnapshot
  timeLocal?: string | null
}

export type ProgramSessionRecord = {
  id: string
  week_index: number
  day_of_week: number
  workout_template_id: string
  sort_order: number
  template_snapshot: unknown
  time_local?: string | null
}

export function resolveDurationWeeks(
  preset: ProgramDurationPresetId,
  customWeeks?: number,
): number {
  if (preset === 'custom') {
    // Champ vidé (NaN) : on retombe sur 4 semaines plutôt que de propager NaN.
    const weeks = customWeeks != null && Number.isFinite(customWeeks) ? customWeeks : 4
    return Math.min(52, Math.max(1, Math.round(weeks)))
  }
  return PROGRAM_DURATION_PRESETS[preset].weeks
}

export function sessionSnapshotFromRecord(
  session: ProgramSessionRecord,
): ProgramTemplateSnapshot | null {
  return parseProgramTemplateSnapshot(session.template_snapshot)
}

export function sessionTitle(
  session: ProgramSessionRecord,
  fallbackName?: string,
): string {
  const snapshot = sessionSnapshotFromRecord(session)
  return snapshot?.name ?? fallbackName ?? 'Séance prescrite'
}

export function scheduledDateForSession(
  startDateIso: string | null | undefined,
  weekIndex: number,
  dayOfWeek: number,
): Date | null {
  if (!startDateIso) {
    return null
  }

  const start = new Date(`${startDateIso}T12:00:00`)
  if (Number.isNaN(start.getTime())) {
    return null
  }

  const startMondayOffset = (start.getDay() + 6) % 7
  const date = new Date(start)
  date.setDate(
    start.getDate() - startMondayOffset + weekIndex * 7 + dayOfWeek,
  )
  return date
}

export function groupSessionsByWeek(
  sessions: ProgramSessionRecord[],
): Map<number, ProgramSessionRecord[]> {
  const map = new Map<number, ProgramSessionRecord[]>()
  for (const session of sessions) {
    const bucket = map.get(session.week_index) ?? []
    bucket.push(session)
    map.set(session.week_index, bucket)
  }

  for (const [week, list] of map) {
    list.sort(
      (a, b) =>
        a.day_of_week - b.day_of_week || a.sort_order - b.sort_order,
    )
    map.set(week, list)
  }

  return map
}

export type ProgramLibraryFilter = 'all' | 'program' | 'catalog'

export const PROGRAM_LIBRARY_FILTERS: Array<{
  id: ProgramLibraryFilter
  label: string
}> = [
  { id: 'all', label: 'Toutes' },
  { id: 'program', label: 'Programme' },
  { id: 'catalog', label: 'Catalogue RCoach' },
]

export type ProgramSessionColorToken =
  | 'sage'
  | 'accent'
  | 'brand'
  | 'carb'
  | 'prot'
  | 'fat'
  | 'flame'

export const PROGRAM_SESSION_COLOR_TOKENS = [
  'sage',
  'accent',
  'brand',
  'carb',
  'prot',
  'fat',
  'flame',
] as const satisfies readonly ProgramSessionColorToken[]

export const PROGRAM_SESSION_DOT_CLASS: Record<ProgramSessionColorToken, string> =
  {
    sage: 'size-2 rounded-full bg-sage',
    accent: 'size-2 rounded-full bg-accent-fill',
    brand: 'size-2 rounded-full bg-brand-accent',
    carb: 'size-2 rounded-full bg-carb',
    prot: 'size-2 rounded-full bg-prot',
    fat: 'size-2 rounded-full bg-fat',
    flame: 'size-2 rounded-full bg-flame',
  }

export type ProgramLibraryTemplate = {
  id: string
  name: string
}

export function programLibraryFilterLabel(
  filter: ProgramLibraryFilter,
  programName?: string | null,
): string {
  if (filter === 'program') {
    const trimmed = programName?.trim()
    return trimmed || 'Programme'
  }

  return PROGRAM_LIBRARY_FILTERS.find((item) => item.id === filter)?.label ?? filter
}

export function sessionColorToken(templateId: string): ProgramSessionColorToken {
  let hash = 0
  for (let index = 0; index < templateId.length; index += 1) {
    hash = (hash * 31 + templateId.charCodeAt(index)) >>> 0
  }

  return PROGRAM_SESSION_COLOR_TOKENS[hash % PROGRAM_SESSION_COLOR_TOKENS.length]!
}

export function programRangeMonday(startDateIso: string): Date | null {
  const start = new Date(`${startDateIso}T12:00:00`)
  if (Number.isNaN(start.getTime())) {
    return null
  }

  const mondayOffset = (start.getDay() + 6) % 7
  const monday = new Date(start)
  monday.setDate(start.getDate() - mondayOffset)
  monday.setHours(12, 0, 0, 0)
  return monday
}

export function sessionSlotFromDate(
  startDateIso: string,
  date: Date,
): { weekIndex: number; dayOfWeek: number } | null {
  const monday = programRangeMonday(startDateIso)
  if (!monday) {
    return null
  }

  const day = new Date(date)
  day.setHours(12, 0, 0, 0)
  const diffDays = Math.round((day.getTime() - monday.getTime()) / 86_400_000)
  if (diffDays < 0) {
    return null
  }

  return {
    weekIndex: Math.floor(diffDays / 7),
    dayOfWeek: diffDays % 7,
  }
}

export function isDateInProgramRange(
  startDateIso: string,
  durationWeeks: number,
  date: Date,
): boolean {
  const slot = sessionSlotFromDate(startDateIso, date)
  if (!slot) {
    return false
  }

  return slot.weekIndex < Math.max(1, durationWeeks)
}

export function formatProgramSessionTime(
  timeLocal: string | null | undefined,
): string | null {
  if (!timeLocal) {
    return null
  }

  const match = timeLocal.trim().match(/^(\d{1,2}):(\d{2})/)
  if (!match) {
    return null
  }

  return `${match[1]!.padStart(2, '0')}:${match[2]}`
}

export function toProgramSessionTimeInput(
  timeLocal: string | null | undefined,
): string {
  return formatProgramSessionTime(timeLocal) ?? ''
}

export function filterProgramLibraryTemplates<T extends ProgramLibraryTemplate>(
  templates: T[],
  filter: ProgramLibraryFilter,
  assignedTemplateIds: Iterable<string>,
): T[] {
  if (filter === 'catalog') {
    return []
  }

  if (filter === 'all') {
    return templates
  }

  const assigned = new Set(assignedTemplateIds)
  return templates.filter((template) => assigned.has(template.id))
}

export function sessionsOnDate(
  sessions: ProgramSessionRecord[],
  startDateIso: string | null | undefined,
  date: Date,
): ProgramSessionRecord[] {
  if (!startDateIso) {
    return []
  }

  const slot = sessionSlotFromDate(startDateIso, date)
  if (!slot) {
    return []
  }

  return sessions
    .filter(
      (session) =>
        session.week_index === slot.weekIndex &&
        session.day_of_week === slot.dayOfWeek,
    )
    .sort((a, b) => a.sort_order - b.sort_order)
}

export type ProgramCalendarDot = {
  token: ProgramSessionColorToken
  label: string
}

export function buildProgramSessionDots(
  sessions: ProgramSessionRecord[],
  startDateIso: string | null | undefined,
  titleForSession: (session: ProgramSessionRecord) => string = sessionTitle,
): Map<string, ProgramCalendarDot[]> {
  const dots = new Map<string, ProgramCalendarDot[]>()
  if (!startDateIso) {
    return dots
  }

  for (const session of sessions) {
    const date = scheduledDateForSession(
      startDateIso,
      session.week_index,
      session.day_of_week,
    )
    if (!date) {
      continue
    }

    const key = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-')
    const list = dots.get(key) ?? []
    if (list.length < 3) {
      list.push({
        token: sessionColorToken(session.workout_template_id),
        label: titleForSession(session),
      })
    }
    dots.set(key, list)
  }

  return dots
}
/** Last day (noon) covered by the program: Sunday of the last week. */
export function programEndDate(startDateIso: string, durationWeeks: number): Date | null {
  const monday = programRangeMonday(startDateIso)
  if (!monday) {
    return null
  }

  const end = new Date(monday)
  end.setDate(monday.getDate() + Math.max(1, durationWeeks) * 7 - 1)
  return end
}

export type ProgramDayRange = { start: Date; end: Date }

function atNoon(date: Date): Date {
  const next = new Date(date)
  next.setHours(12, 0, 0, 0)
  return next
}

/** Orders the two ends of a range (anchor may come after the shift-clicked day). */
export function normalizeDayRange(a: Date, b: Date): ProgramDayRange {
  const first = atNoon(a)
  const second = atNoon(b)
  return first.getTime() <= second.getTime()
    ? { start: first, end: second }
    : { start: second, end: first }
}

/** Every day of the range (inclusive), at noon. */
export function datesInDayRange(range: ProgramDayRange): Date[] {
  const { start, end } = normalizeDayRange(range.start, range.end)
  const days: Date[] = []
  const cursor = new Date(start)
  while (cursor.getTime() <= end.getTime()) {
    days.push(new Date(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }
  return days
}

export function isDateInDayRange(range: ProgramDayRange, date: Date): boolean {
  const { start, end } = normalizeDayRange(range.start, range.end)
  const time = atNoon(date).getTime()
  return time >= start.getTime() && time <= end.getTime()
}

/**
 * Recurrence bounded by an optional window (`from` / `until`, inclusive).
 * The weekday comes from `anchorDate`; the first occurrence is the first
 * matching day on or after `from` (defaults to the anchor), keeping the
 * N-week rhythm relative to that first occurrence.
 */
export function expandBoundedRecurrenceSlots(options: {
  startDateIso: string
  durationWeeks: number
  anchorDate: Date
  intervalWeeks: ProgramRecurrenceIntervalWeeks
  from?: Date | null
  until?: Date | null
}): Array<{ weekIndex: number; dayOfWeek: number; date: Date }> {
  const anchor = atNoon(options.anchorDate)
  const from = options.from ? atNoon(options.from) : anchor
  const programEnd = programEndDate(options.startDateIso, options.durationWeeks)
  if (!programEnd) {
    return []
  }
  const until =
    options.until && atNoon(options.until).getTime() < programEnd.getTime()
      ? atNoon(options.until)
      : programEnd

  const first = new Date(from)
  const shift = (anchor.getDay() - first.getDay() + 7) % 7
  first.setDate(first.getDate() + shift)

  const slots: Array<{ weekIndex: number; dayOfWeek: number; date: Date }> = []
  const cursor = new Date(first)
  while (cursor.getTime() <= until.getTime()) {
    if (isDateInProgramRange(options.startDateIso, options.durationWeeks, cursor)) {
      const slot = sessionSlotFromDate(options.startDateIso, cursor)
      if (slot) {
        slots.push({ ...slot, date: new Date(cursor) })
      }
    }
    cursor.setDate(cursor.getDate() + options.intervalWeeks * 7)
  }

  return slots
}

/** Inverse de `resolveDurationWeeks` : retrouve le préréglage d'une durée enregistrée. */
export function durationPresetFromWeeks(weeks: number): ProgramDurationPresetId {
  const match = (
    Object.keys(PROGRAM_DURATION_PRESETS) as Array<Exclude<ProgramDurationPresetId, 'custom'>>
  ).find((id) => PROGRAM_DURATION_PRESETS[id].weeks === weeks)
  return match ?? 'custom'
}

/**
 * Création de programme : les séances posées vivent en mémoire jusqu'à la publication.
 * Avertir avant de quitter la page (changer seulement la recherche, ex. `editTemplate`,
 * ne quitte pas la page).
 */
export function shouldWarnBeforeLeavingProgramDraft(options: {
  sessionCount: number
  published: boolean
  currentPathname: string
  nextPathname: string
}): boolean {
  if (options.published || options.sessionCount === 0) return false
  return options.currentPathname !== options.nextPathname
}

export function programDraftLeaveDescription(sessionCount: number): string {
  return sessionCount > 1
    ? `Les ${sessionCount} séances posées sur le calendrier seront perdues.`
    : 'La séance posée sur le calendrier sera perdue.'
}

/** Durée personnalisée saisie hors 1–52 semaines (ou vide) : la valeur sera ajustée. */
export function isCustomWeeksOutOfRange(raw: string): boolean {
  const weeks = Number.parseInt(raw, 10)
  return !Number.isFinite(weeks) || weeks < 1 || weeks > 52
}

/**
 * Date du jour au format `yyyy-MM-dd` en heure LOCALE : `toISOString()` donnerait la veille
 * entre minuit et 1–2 h en France (UTC+1/+2).
 */
export function localTodayIso(now = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
