import fs from 'node:fs'
import path from 'node:path'

const MIGRATION = path.join(
  process.cwd(),
  'nhost/migrations/default/1766250000000_catalog_sessions_content/up.sql',
)

type SeedSet = { r?: number; rm?: number; t?: number; rest: number; rpe?: number; k?: string }
type SeedLine = {
  e: string
  eq: string
  m: string
  ss?: number
  g?: number
  reps?: number
  note?: string
  sets: SeedSet[]
}
type SeedSession = {
  slug: string
  cat: string
  title: string
  tag: string
  desc: string
  level: string
  dur: number
  gear: string[]
  zone: string
  goals: string[]
  sort: number
  rest: number
  feat?: boolean
  emom?: number
  lines: SeedLine[]
}

/** Lignes GraphQL du catalogue telles que la migration de contenu les crée (noms anglais). */
export function readSeededCatalogRows() {
  const sql = fs.readFileSync(MIGRATION, 'utf8')
  const sessions = JSON.parse(sql.split('$seances$')[1]) as SeedSession[]

  return sessions.map((session) => ({
    id: session.slug,
    slug: session.slug,
    title_fr: session.title,
    tagline_fr: session.tag,
    description_fr: session.desc,
    level: session.level,
    duration_minutes: session.dur,
    goal_tags: session.goals,
    sort_order: session.sort,
    source_workout_template_id: `src-${session.slug}`,
    category_slug: session.cat,
    equipment: session.gear,
    focus_area: session.zone,
    cover_file_id: null,
    is_featured: session.feat ?? false,
    is_premium: false,
    published_at: '2026-12-27T00:00:00Z',
    source_workout_template: {
      id: `src-${session.slug}`,
      name: session.title,
      default_rest_seconds: session.rest,
      session_mode: session.emom ? 'emom' : 'circuit',
      emom_interval_seconds: session.emom ? 60 : null,
      emom_total_minutes: session.emom ?? null,
      workout_template_exercises: session.lines.map((line, index) => ({
        id: `${session.slug}-${index}`,
        sort_order: index,
        exercise_id: `ex-${line.e}`,
        superset_id: line.ss ?? null,
        default_rest_seconds: line.sets.find((set) => set.k !== 'warmup')?.rest ?? session.rest,
        target_reps: line.reps ?? null,
        target_weight_kg: null,
        emom_group_id: line.g ?? null,
        equipment: line.eq,
        tracking_mode: line.m,
        notes: line.note ?? null,
        exercise: {
          id: `ex-${line.e}`,
          name: line.e,
          name_fr: null,
          muscle_group: 'legs',
          secondary_muscle_groups: [],
          equipment: line.eq,
        },
        workout_template_sets: line.sets.map((set, setIndex) => ({
          set_index: setIndex,
          weight_kg: null,
          reps: set.r ?? null,
          reps_max: set.rm ?? null,
          target_rpe: set.rpe ?? null,
          rest_seconds: set.rest,
          set_type: set.k ?? 'normal',
          duration_seconds: set.t ?? null,
        })),
      })),
    },
  }))
}
