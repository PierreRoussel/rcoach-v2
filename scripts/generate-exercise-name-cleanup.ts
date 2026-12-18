/**
 * Génère la migration « noms d'exercices sans équipement » et ses redirections SEO
 * à partir du catalogue public (lecture seule, transaction READ ONLY).
 *
 *   npm run generate:exercise-name-cleanup            # écrit up.sql + bloc de public/_redirects
 *   npm run generate:exercise-name-cleanup -- --dry   # rapport seul
 *
 * Les corrections manuelles sont dans OVERRIDES (clé = nom anglais actuel).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

import { resolvePostgresConfig } from './lib/postgres-config.mjs'
import {
  newVisibleHomonyms,
  publicCatalogPaths,
  planCatalogRedirects,
  planExerciseNameCleanup,
  planTrackingFreezes,
  type CatalogSlugRow,
  type CleanupEntry,
  type CleanupOverride,
  type CleanupSourceRow,
  type TrackingFreeze,
} from '../src/lib/workout/exercise-catalog-cleanup'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
export const MIGRATION_DIR = join(ROOT, 'nhost/migrations/default/1766220000000_exercise_names_without_equipment')
const REDIRECTS_FILE = join(ROOT, 'public/_redirects')
const BLOCK_START = '# >>> exercise-names-without-equipment (généré par scripts/generate-exercise-name-cleanup.ts)'
const BLOCK_END = '# <<< exercise-names-without-equipment'

const OVERRIDES: Record<string, CleanupOverride> = {
  // Fiches restées en espagnol (contenu corrigé à l'étape 2c du modèle SQL).
  'Jalon caballero unialteral (Dumbbell)': {
    name: 'Half-Kneeling Single-Arm Pulldown',
    nameFr: 'Tirage vertical unilatéral à genou',
    equipment: 'cable',
  },
  'Remo alto polea alta (Barbell)': {
    name: 'Supported Single-Arm High Cable Row',
    nameFr: 'Tirage unilatéral à la poulie haute en appui',
    equipment: 'cable',
    muscleGroup: 'back',
  },
  'Remo maquina agarre estrecho': {
    name: 'Close-Grip Machine Row',
    nameFr: 'Rowing à la machine prise serrée',
    equipment: 'machine',
  },
  'Remo maquina agarre estrecho supino': {
    name: 'Close-Grip Underhand Machine Row',
    nameFr: 'Rowing à la machine prise serrée en supination',
    equipment: 'machine',
  },
  // --- Smith machine / multi press : le jeton reste, seule la redite entre parenthèses part.
  'Incline Smith Press (Machine)': { name: 'Incline Smith Press', nameFr: 'Développé incliné à la Smith machine' },
  'SMITH MACHINE SLIGHT INCLINE PRESS': { name: 'Smith Machine Slight Incline Press' },
  'Smith Machine Split Squat (Barbell)': { name: 'Smith Machine Split Squat', nameFr: 'Split squat à la Smith machine' },
  'Smith Press (Machine)': { keep: true, name: 'Smith Machine Shoulder Press', nameFr: 'Développé épaules à la Smith machine' },
  'Shoulder Press, on Multi Press': { mergeInto: 'Smith Press (Machine)', equipment: 'machine' },
  'Upright Row, on Multi Press': { name: 'Smith Machine Upright Row', nameFr: 'Tirage menton à la Smith machine', equipment: 'machine' },

  // --- Noms que le jeton rend illisibles, ou dont il fait partie (mouvement à part entière).
  'Toes to bar': { nameFr: 'Pointes de pieds à la barre' },
  'Triceps on Machine': { name: 'Triceps on Machine', nameFr: 'Triceps à la machine' },
  'Cable Crunch': { keep: true, name: 'Cable Crunch', nameFr: 'Crunch à la poulie' },
  'Crunches With Cable': { mergeInto: 'Cable Crunch' },
  '3008 Abdominal Crunch': { nameFr: 'Crunch abdominal à la machine' },
  'Rotary Torso Machine': { nameFr: 'Rotation du buste à la machine' },
  'Cable Cross-over': { nameFr: 'Écarté à la poulie vis-à-vis' },
  'Cable Shrug-In': { nameFr: 'Shrug-in' },
  'Cable Rear-Delt Fly (single arm)': { name: 'Single-Arm Rear-Delt Fly', nameFr: 'Oiseau unilatéral' },
  'Banded Clamshell (Band)': { name: 'Banded Clamshell', nameFr: "Coquille à l'élastique" },
  'Leg curl with elastic (Band)': { nameFr: "Leg curl à l'élastique" },
  'Lat Pull DB (Dumbbell)': { name: 'Bent-Over Pullover', nameFr: 'Pull-over buste penché' },
  'Dumbbell Hex Press': { nameFr: 'Hex press' },
  'Dumbell Tate Press (Dumbbell)': { name: 'Tate Press' },
  'One Arm Overhead Cable Tricep Extension (Band)': {
    name: 'One-Arm Overhead Triceps Extension',
    nameFr: 'Extension des triceps au-dessus de la tête à un bras',
  },
  'Side lateral raise - Back (Cable)': { nameFr: 'Élévation latérale derrière le corps' },
  'Side lateral raise - Front (Cable)': { nameFr: 'Élévation latérale devant le corps' },
  'SEATED CABLE MID TRAP SHRUG': { name: 'Seated Mid-Trap Shrug' },
  'LYING DUMBBELL ROW SS SEATED SHRUG': { name: 'Lying Row + Seated Shrug' },
  'Dumbbells on Scott Machine': { mergeInto: 'Preacher Curls (Barbell)' },
  'Preacher Curls (Barbell)': { keep: true, name: 'Preacher Curl', nameFr: 'Curl au pupitre' },
  'Rowing with TRX band': { keep: true, name: 'TRX Row', nameFr: 'Rowing au TRX' },
  'Face pulls with yellow/green band': { mergeInto: 'Face Pull (Cable)' },
  'Facepull': { mergeInto: 'Face Pull (Cable)' },
  'Overhead Cable Tricep Extension': { nameFr: 'Extension des triceps au-dessus de la tête' },
  'Reverse-grip barbell curl (Dumbbell)': { nameFr: 'Curl en prise inversée' },
  'Seated Dumbbell Calf Raise': { nameFr: 'Élévation des mollets assis' },
  'Barbell Row (Overhand)': { nameFr: 'Rowing en pronation' },
  'Barbell Row (Underhand)': { nameFr: 'Rowing en supination' },
  'Pec deck rear delt fly (Machine)': { nameFr: 'Oiseau au pec deck' },
  'Pec Deck (Machine)': { mergeInto: 'Butterfly' },
  'Butterfly': { equipment: 'machine' },
  'Calf Raise (Machine)': { mergeInto: 'Standing Calf Raises' },
  'Standing Calf Raises': { keep: true, name: 'Calf Raise', nameFr: 'Extension des mollets' },
  'Seated V-Grip Row (Band)': { mergeInto: 'Seated Cable Row' },
  'Seated Row': { keep: true, name: 'Seated Row', nameFr: 'Rowing assis', equipment: 'cable' },
  'Incline Bench Press - Dumbbell': { equipment: 'barbell' },
  'Kettlebell Goblet Squat': { equipment: 'dumbbell' },
  'Barbell Ab Rollout': { mergeInto: 'Ab wheel' },
  // « Rowing Machine » donnerait la clé « rowing » à l'import : « Rowing barre » tomberait sur le rameur.
  'Rowing (Machine)': { name: 'Indoor Rower', nameFr: 'Rameur' },
  // Variantes à la poulie : un nom nu passerait devant le dictionnaire d'import (« incline chest press »).
  'Cable Chest Press - Incline': { name: 'Cable Chest Press - Incline', nameFr: 'Développé pectoraux à la poulie - incliné' },
  'Cable Chest Press - Decline': { name: 'Cable Chest Press - Decline', nameFr: 'Développé poitrine à la poulie, en décliné' },
  // Équipement par défaut d'un nom lu sans équipement (« front squat », « lunge ») : le classique.
  'Front Squat (Barbell)': { keep: true, name: 'Front Squat', nameFr: 'Squat avant' },
  'Decline Bench Press (Barbell)': { keep: true, name: 'Decline Bench Press', nameFr: 'Développé couché décliné' },
  'Snatch (Barbell)': { keep: true, name: 'Snatch', nameFr: 'Arraché' },
  'Glute Kickback (Machine)': { keep: true, name: 'Glute Kickback', nameFr: 'Kickback fessier' },
  'rubber band glute kickback': { mergeInto: 'Glute Kickback (Machine)' },
  'Lunge (Dumbbell)': { equipment: 'bodyweight' },
  'Barbell Step Back Lunge': { name: 'Reverse Lunge', nameFr: 'Fente arrière', equipment: 'bodyweight' },
  'Kettlebell Around the World': { name: 'Around the World', nameFr: 'Around the world' },
  'Kettlebell Halo': { name: 'Halo', nameFr: 'Halo' },
  'Fly With Dumbbells, Decline Bench (Dumbbell)': { name: 'Decline Fly' },
  'Lateral Rows on Cable, One Armed': { name: 'One-Arm Lateral Row' },
  'Exercise Band Dorsiflexion': { name: 'Ankle Dorsiflexion' },
  'Exercise Band Plantarflexion': { name: 'Ankle Plantarflexion' },
  'Bodyweight lunge HD': { nameFr: 'Fente HD' },
  'Bodyweight Squat HD': { nameFr: 'Squat HD' },

  // --- Mouvements différents malgré un nom proche : jamais fusionnés.
  'Barbell Hack Squats': { standalone: true, name: 'Barbell Hack Squat', nameFr: 'Hack squat à la barre' },
  'Hack Squats': { keep: true, name: 'Hack Squat', nameFr: 'Hack squat', equipment: 'machine' },
  'Bodyweight Biceps Curl': { standalone: true, name: 'Bodyweight Biceps Curl', nameFr: 'Curl biceps au poids du corps' },
  'Pull Ups on Machine': { mergeInto: 'Assisted Pull-Up (Band)' },

  // --- Familles : fiche gardée, mode de suivi et fusions que le nom seul ne révèle pas.
  'Bicep Curl (Dumbbell)': { keep: true, name: 'Bicep Curl', nameFr: 'Curl biceps' },
  'Kettlebell Curl': { mergeInto: 'Bicep Curl (Dumbbell)' },
  'Dumbbell Curl': { mergeInto: 'Bicep Curl (Dumbbell)' },
  'Cable Curls': { mergeInto: 'Bicep Curl (Dumbbell)', equipment: 'cable' },
  'Curl with kettlebell two hands': { mergeInto: 'Bicep Curl (Dumbbell)' },
  'Box Jump': { keep: true, name: 'Box Jump', nameFr: 'Box jump' },
  'Concentration Curl': { equipment: 'dumbbell' },
  'Crunches': { keep: true, name: 'Crunches', nameFr: 'Crunchs', equipment: 'bodyweight' },
  'Weighted Crunch (Dumbbell)': { mergeInto: 'Crunch (Weighted)' },
  'Good Morning': { trackingMode: 'auto', equipment: 'barbell' },
  'Single-arm cable row': { keep: true, name: 'Single-Arm Row', nameFr: 'Tirage à un bras', equipment: 'cable', trackingMode: 'auto' },
  'Hanging Leg Raise': { keep: true, name: 'Hanging Leg Raise', nameFr: 'Relevé de jambes suspendu' },
  'Leg raises pull up bar': { mergeInto: 'Hanging Leg Raise' },
  'Military Press mit SZ-Bar': { mergeInto: 'Overhead Press' },
  'Row (Barbell)': { mergeInto: 'Bent Over Row' },
  'Bent Over Rowing (Barbell)': { mergeInto: 'Bent Over Row' },
  'Press De Banca Con Mancuernas (Dumbbell)': { mergeInto: 'Bench Press (Barbell)' },
  'Benchpress Dumbbells (Dumbbell)': { mergeInto: 'Bench Press (Barbell)' },
  'Bench Press Narrow Grip (Barbell)': { name: 'Close-Grip Bench Press', nameFr: 'Développé couché prise serrée' },
  'Dumbbell close grip bench press': { mergeInto: 'Bench Press Narrow Grip (Barbell)' },
  'Close Grip Bench Press (Barbell)': { mergeInto: 'Bench Press Narrow Grip (Barbell)' },
  'Incline Chest Press DB (Dumbbell)': { mergeInto: 'Incline Bench Press - Dumbbell' },
  'Incline Dumbbell Press': { mergeInto: 'Incline Bench Press - Dumbbell' },
  'Press Inclinado Con Mancuernas (Dumbbell)': { mergeInto: 'Incline Bench Press - Dumbbell' },
  'Supino inclinado': { mergeInto: 'Incline Bench Press - Dumbbell' },
  'Arnold Shoulder Press (Dumbbell)': { mergeInto: 'Arnold Press (Dumbbell)' },
  'DB UCV (Dumbbell)': { mergeInto: 'DB Upper Chest Variation (Dumbbell)' },
  'Barbell Romanian Deadlift (RDL)': { name: 'Romanian Deadlift', nameFr: 'Soulevé de terre roumain' },
  'Dumbbell Romanian Deadlift': { mergeInto: 'Barbell Romanian Deadlift (RDL)' },
  'Dumbbell Rear Lunge': { mergeInto: 'Barbell Step Back Lunge' },
  'Reverse lunges': { mergeInto: 'Barbell Step Back Lunge' },
  'Dumbbell Lunges Walking': { keep: true, name: 'Walking Lunges', nameFr: 'Fentes marchées' },
  'Walking Lunges (Band)': { mergeInto: 'Dumbbell Lunges Walking' },
  'Barbell Lunges Walking': { mergeInto: 'Dumbbell Lunges Walking' },
  // Quadriceps d'abord, fessiers en second, comme la fiche qu'elle absorbe : le volume par muscle ne bouge pas.
  'Bulgarian Squat with Dumbbells (Dumbbell)': { name: 'Bulgarian Split Squat', nameFr: 'Squat bulgare', muscleGroup: 'legs' },
  'Bulgarian Split Squat (Dumbbell)': { mergeInto: 'Bulgarian Squat with Dumbbells (Dumbbell)' },
  'Kettlebell One Legged Deadlift (Dumbbell)': { mergeInto: 'Single-Leg Deadlift with Dumbbell' },
  'Dumbbell farmer\'s carry': { keep: true, name: "Farmer's Carry", nameFr: 'Marche du fermier' },
  'Farmer Walk (Dumbbell)': { mergeInto: 'Dumbbell farmer\'s carry' },
  '2 Handed Kettlebell Swing': { mergeInto: 'Kettlebell Swing' },
  'Shoulder External Rotation with Dumbbell': { keep: true, name: 'Shoulder External Rotation', nameFr: "Rotation externe de l'épaule" },
  'Cable External Rotation': { mergeInto: 'Shoulder External Rotation with Dumbbell' },
  'Hammer Curls (Dumbbell)': { keep: true, name: 'Hammer Curl', nameFr: 'Curl marteau' },
  'Hammercurls on Cable': { mergeInto: 'Hammer Curls (Dumbbell)' },
  'Reverse Curl (Barbell)': { keep: true, name: 'Reverse Curl', nameFr: 'Curl en pronation' },
  'Reverse Bar Curl (Barbell)': { mergeInto: 'Reverse Curl (Barbell)' },
  'Overhand Cable Curl': { mergeInto: 'Reverse Curl (Barbell)' },
  'Lateral Raise (Dumbbell)': { keep: true, name: 'Lateral Raise', nameFr: 'Élévations latérales' },
  'Machine Side Lateral Raises': { mergeInto: 'Lateral Raise (Dumbbell)' },
  'Side Lateral Raise (Cable)': { mergeInto: 'Lateral Raise (Dumbbell)' },
  'Cable Lateral Raises (Single Arm)': { keep: true, name: 'Single-Arm Lateral Raise', nameFr: 'Élévation latérale unilatérale' },
  'Elevación lateral polea': { mergeInto: 'Cable Lateral Raises (Single Arm)' },
  'Reverse Fly (Dumbbell)': { keep: true, name: 'Reverse Fly', nameFr: 'Oiseau' },
  'Reverse Cable Flye': { mergeInto: 'Reverse Fly (Dumbbell)' },
  'Chest Fly (Dumbbell)': { keep: true, name: 'Chest Fly', nameFr: 'Écarté' },
  'Fly With Dumbbells (Dumbbell)': { mergeInto: 'Chest Fly (Dumbbell)' },
  'Cable Fly': { mergeInto: 'Chest Fly (Dumbbell)' },
  'Fly With Cable': { mergeInto: 'Chest Fly (Dumbbell)' },
  'Triceps Overhead (Dumbbell)': { mergeInto: 'Overhead Triceps Extension (Barbell)' },
  'Triceps Extensions on Cable With Bar': { mergeInto: 'Tricep Pushdown on Cable' },
  'Straight Bar Cable Front Raise (Barbell)': { mergeInto: 'Front Raise (Cable)' },
  'Straight-Arm Pulldown (Cable)': { keep: true, name: 'Straight-Arm Pulldown', nameFr: 'Tirage bras tendus' },
  'Straight-arm Pull Down (bar Attachment)': { mergeInto: 'Straight-Arm Pulldown (Cable)' },
  'Sumo Deadlift': { equipment: 'barbell' },
  'Wrist curl, dumbbells (Dumbbell)': { keep: true, name: 'Wrist Curl', nameFr: 'Curl des poignets' },
  'Curl De Muñeca Con Barra (Barbell)': { mergeInto: 'Wrist curl, dumbbells (Dumbbell)' },
  'Lat Pulldown (Cable)': { keep: true, name: 'Lat Pulldown', nameFr: 'Tirage vertical' },
  'Lat Pull Down': { mergeInto: 'Lat Pulldown (Cable)' },
  'Wide-grip lat pulldown (Cable)': { keep: true, name: 'Wide-Grip Lat Pulldown', nameFr: 'Tirage vertical prise large' },
  'Wide-grip Pulldown (Cable)': { mergeInto: 'Wide-grip lat pulldown (Cable)' },
  'Front pull wide (Barbell)': { mergeInto: 'Wide-grip lat pulldown (Cable)' },
  'Jalón al pecho con agarre ancho': { mergeInto: 'Wide-grip lat pulldown (Cable)' },
  'Close-grip lat pulldown (Cable)': { keep: true, name: 'Close-Grip Lat Pulldown', nameFr: 'Tirage vertical prise serrée' },
  'Close-grip Lat Pull Down': { mergeInto: 'Close-grip lat pulldown (Cable)' },
  'Front Pull narrow (Barbell)': { mergeInto: 'Close-grip lat pulldown (Cable)' },
  'Flat Machine Press': { mergeInto: 'Machine Chest Press' },
}

type DbRow = CleanupSourceRow & CatalogSlugRow & { used: number; tracking_mode: string | null }

/** Équipements admis + ceux trouvés sur les lignes : clés de la table de gel du suivi. */
const LINE_EQUIPMENTS = ['barbell', 'dumbbell', 'cable', 'machine', 'bodyweight', 'kettlebell', 'band', 'other', '']

async function loadCatalog(): Promise<{ rows: DbRow[]; lineEquipments: string[]; existingLines: Set<string> }> {
  const client = new pg.Client(resolvePostgresConfig({}))
  await client.connect()
  try {
    await client.query('BEGIN READ ONLY')
    const { rows } = await client.query<DbRow>(`
      SELECT e.id, e.name, e.name_fr, e.equipment, e.muscle_group, e.content_status,
        e.created_at::text AS created_at, e.demo_file_id, e.wger_exercise_id, e.tracking_mode,
        coalesce(length(trim(e.description_fr)), 0) + coalesce(length(trim(e.description_en)), 0) AS desc_length,
        (e.coaching_cues IS NOT NULL AND e.coaching_cues::text NOT IN ('null', '[]', '{}')) AS has_cues,
        (coalesce(length(trim(e.description_fr)), 0) > 0) AS has_desc_fr,
        (coalesce(length(trim(e.description_en)), 0) > 0) AS has_desc_en,
        (SELECT count(*)::int FROM (
          SELECT 1 FROM public.workout_exercises w WHERE w.exercise_id = e.id
          UNION ALL SELECT 1 FROM public.workout_template_exercises t WHERE t.exercise_id = e.id
          UNION ALL SELECT 1 FROM public.program_exercises p WHERE p.exercise_id = e.id
          UNION ALL SELECT 1 FROM public.coach_prescription_exercises c WHERE c.exercise_id = e.id
        ) u) AS used
      FROM public.exercises e
      WHERE e.is_public
      ORDER BY e.name`)
    const equipments = await client.query<{ equipment: string }>(`
      SELECT DISTINCT coalesce(equipment, '') AS equipment FROM (
        SELECT equipment FROM public.workout_exercises
        UNION SELECT equipment FROM public.workout_template_exercises
        UNION SELECT equipment FROM public.program_exercises
      ) lines`)
    const pairs = await client.query<{ name: string; equipment: string }>(`
      SELECT DISTINCT e.name, coalesce(l.equipment, '') AS equipment
      FROM (
        SELECT exercise_id, equipment FROM public.workout_exercises
        UNION ALL SELECT exercise_id, equipment FROM public.workout_template_exercises
        UNION ALL SELECT exercise_id, equipment FROM public.program_exercises
      ) l
      JOIN public.exercises e ON e.id = l.exercise_id AND e.is_public`)
    await client.query('ROLLBACK')
    const existingLines = new Set(pairs.rows.map((row) => `${row.name}\u0000${row.equipment}`))
    const lineEquipments = [...new Set([...LINE_EQUIPMENTS, ...equipments.rows.map((row) => row.equipment)])]
    return { rows, lineEquipments, existingLines }
  } finally {
    await client.end()
  }
}

function sqlText(value: string | null): string {
  return value == null ? 'NULL' : `'${value.replace(/'/g, "''")}'`
}

export function renderMigration(
  entries: readonly CleanupEntry[],
  freezes: readonly TrackingFreeze[],
  oldTracking: ReadonlyMap<string, string | null>,
): string {
  const values = entries
    .map(
      (entry) =>
        `  (${sqlText(entry.oldName)}, ${sqlText(entry.newName)}, ${sqlText(entry.newNameFr)}, ${sqlText(entry.equipment)}, ${sqlText(entry.trackingMode)}, ${sqlText(entry.mergeInto)}, ${sqlText(oldTracking.get(entry.oldName) ?? null)}, ${sqlText(entry.muscleGroup ?? null)})`,
    )
    .join(',\n')
  const freezeValues = freezes.length
    ? freezes.map((freeze) => `  (${sqlText(freeze.oldName)}, ${sqlText(freeze.equipment)}, ${sqlText(freeze.kind)})`).join(',\n')
    : `  (NULL, NULL, NULL)`
  const template = readFileSync(join(ROOT, 'scripts/lib/exercise-name-cleanup.template.sql'), 'utf8').replace(/\r\n/g, '\n')
  return template.replace('-- @@CLEANUP_VALUES@@', values).replace('-- @@TRACKING_FREEZE_VALUES@@', freezeValues)
}

function writeRedirects(redirects: Array<{ from: string; to: string }>) {
  const current = readFileSync(REDIRECTS_FILE, 'utf8').replace(/\r\n/g, '\n')
  const start = current.indexOf(BLOCK_START)
  const end = current.indexOf(BLOCK_END)
  const base = start >= 0 && end > start ? current.slice(0, start) + current.slice(end + BLOCK_END.length + 1) : current
  const lines = redirects.flatMap(({ from, to }) => [`${from} ${to} 301`, `${from}/ ${to} 301`])
  const block = [
    BLOCK_START,
    '# Fiches renommées ou fusionnées par la migration 1766220000000_exercise_names_without_equipment.',
    ...lines,
    BLOCK_END,
    '',
  ].join('\n')
  writeFileSync(REDIRECTS_FILE, `${base.trimEnd()}\n\n${block}`)
}

/** Les anciens chemins calculés doivent être ceux du site, sinon les redirections partent de nulle part. */
async function checkAgainstLiveSitemap(rows: CatalogSlugRow[]) {
  const response = await fetch('https://rcoach.fr/sitemap.xml')
  if (!response.ok) {
    console.log(`Sitemap en ligne indisponible (${response.status}) : contrôle sauté`)
    return
  }
  const xml = await response.text()
  const live = new Set(
    [...xml.matchAll(/<loc>https:\/\/rcoach\.fr(\/exercices\/[^/<]+\/[^<]+)<\/loc>/g)].map((match) => decodeURI(match[1]!)),
  )
  const computed = [...publicCatalogPaths(rows).values()]
  const unknown = computed.filter((path) => !live.has(path))
  console.log(`Sitemap en ligne : ${live.size} fiches, ${computed.length - unknown.length}/${computed.length} chemins actuels retrouvés`)
  if (unknown.length > 0) {
    console.log(`  absents du sitemap : ${unknown.slice(0, 10).join(', ')}${unknown.length > 10 ? '…' : ''}`)
  }
}

async function main() {
  const dry = process.argv.includes('--dry')
  const { rows, lineEquipments, existingLines } = await loadCatalog()
  const entries = planExerciseNameCleanup(rows, OVERRIDES)
  const { freezes, oldTracking, conflicts } = planTrackingFreezes(rows, entries, lineEquipments, existingLines)
  const homonyms = newVisibleHomonyms(rows, entries)
  const byName = new Map(rows.map((row) => [row.name, row]))
  const redirects = planCatalogRedirects(rows, entries)
  await checkAgainstLiveSitemap(rows)

  const unknownOverrides = Object.keys(OVERRIDES).filter((name) => !byName.has(name))
  const merges = entries.filter((entry) => entry.mergeInto)
  const families = new Map<string, string[]>()
  for (const entry of merges) {
    families.set(entry.mergeInto!, [...(families.get(entry.mergeInto!) ?? []), entry.oldName])
  }

  console.log(`Fiches publiques : ${rows.length}`)
  console.log(`Renommées : ${entries.filter((entry) => !entry.mergeInto).length}`)
  console.log(`Fusionnées : ${merges.length} dans ${families.size} fiches (${merges.filter((entry) => byName.get(entry.oldName)!.used > 0).length} utilisées en séance/modèle/programme)`)
  console.log(`Redirections SEO : ${redirects.length}`)
  console.log(`Gels du mode de suivi : ${freezes.length} (fiche × équipement de ligne)`)
  if (process.argv.includes('--verbose')) {
    for (const freeze of freezes) console.log(`  gel ${freeze.oldName} [${freeze.equipment || '∅'}] → ${freeze.kind}`)
  }
  const blockers: string[] = []
  if (unknownOverrides.length > 0) blockers.push(`Corrections sans fiche : ${unknownOverrides.join(', ')}`)
  if (conflicts.length > 0) blockers.push(`Suivi non figeable :\n  ${conflicts.join('\n  ')}`)
  if (homonyms.length > 0) {
    blockers.push(`Nouveaux homonymes visibles (${homonyms.length}) :\n  ${homonyms.map((names) => names.join(' | ')).join('\n  ')}`)
  }
  for (const blocker of blockers) console.log(`\n✗ ${blocker}`)
  if (process.argv.includes('--verbose')) {
    console.log('\n## Renommages')
    for (const entry of entries.filter((item) => !item.mergeInto)) {
      const row = byName.get(entry.oldName)!
      console.log(`${row.name} → ${entry.newName}   |   ${row.name_fr ?? '∅'} → ${entry.newNameFr ?? '∅'}${entry.equipment ? `   [${row.equipment} → ${entry.equipment}]` : ''}`)
    }
    console.log('\n## Fusions')
    for (const [survivor, losers] of families) {
      const entry = entries.find((item) => item.oldName === survivor)
      const tag = (name: string) => {
        const row = byName.get(name)!
        return `${name} [${row.equipment}/${row.tracking_mode}/${row.muscle_group} u${row.used}]`
      }
      console.log(`${tag(survivor)} → ${entry?.newName ?? survivor} / ${entry?.newNameFr ?? byName.get(survivor)!.name_fr}${entry?.trackingMode ? ` {suivi ${entry.trackingMode}}` : ''}\n    ⟵  ${losers.map(tag).join(' · ')}`)
    }
  }

  if (dry) {
    return
  }
  if (blockers.length > 0) {
    console.log('\nRien écrit : corriger OVERRIDES puis relancer.')
    process.exitCode = 1
    return
  }
  mkdirSync(MIGRATION_DIR, { recursive: true })
  writeFileSync(join(MIGRATION_DIR, 'up.sql'), renderMigration(entries, freezes, oldTracking))
  writeRedirects(redirects)
  console.log(`\nÉcrit : ${join(MIGRATION_DIR, 'up.sql')} et public/_redirects`)
}

await main()
