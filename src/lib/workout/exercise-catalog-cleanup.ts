/**
 * Plan de nettoyage du catalogue public : noms sans jeton d'équipement
 * (« Bicep Curl (Dumbbell) » → « Bicep Curl », « Curl biceps (Haltères) » → « Curl biceps »)
 * et fusion des fiches qui désignent alors le même mouvement.
 * Sert au script `generate:exercise-name-cleanup`, qui en tire la migration SQL et les redirections SEO.
 */
import { stripCatalogEquipment } from '@/lib/workout/exercise-catalog-name-strip'
import { exerciseCatalogPath, assignUniqueExerciseSlugs } from '@/lib/seo/exercise-slugs'
import { getExerciseTrackingKind } from '@/lib/workout/exercise-tracking'

export type CleanupSourceRow = {
  id: string
  name: string
  name_fr: string | null
  equipment: string | null
  created_at: string
  demo_file_id: string | null
  has_cues: boolean
  has_desc_fr: boolean
  has_desc_en: boolean
  wger_exercise_id: number | null
  /** Lignes de séance, modèle, programme et prescription qui pointent la fiche. */
  used?: number
  /** Longueur cumulée des descriptions FR + EN (départage des fiches gardées). */
  desc_length?: number
}

/** Équipements admis par `exercises.equipment_options`. */
export type CatalogEquipment =
  | 'barbell'
  | 'dumbbell'
  | 'cable'
  | 'machine'
  | 'bodyweight'
  | 'kettlebell'
  | 'band'
  | 'other'

/** Correction manuelle d'une fiche, clé = nom anglais actuel. */
export type CleanupOverride = {
  name?: string
  nameFr?: string | null
  equipment?: CatalogEquipment
  /** Mode de suivi par défaut corrigé (fiche gardée ou renommée). */
  trackingMode?: 'auto' | 'weighted' | 'bodyweight' | 'timed' | 'cardio' | 'loaded_timed'
  /** Groupe musculaire corrigé (fiche gardée ou renommée) : change le chemin SEO. */
  muscleGroup?: string
  /** Rejoint la famille de cette fiche (nom anglais actuel), même si les noms diffèrent. */
  mergeInto?: string
  /** Fiche gardée de sa famille, quel que soit le départage. */
  keep?: boolean
  /** Reste seule : jamais fusionnée avec une fiche au nom proche. */
  standalone?: boolean
}

export type CleanupEntry = {
  oldName: string
  newName: string
  newNameFr: string | null
  /** Équipement par défaut corrigé (null : inchangé). */
  equipment: CatalogEquipment | null
  /** Mode de suivi par défaut corrigé (null : inchangé). */
  trackingMode: CleanupOverride['trackingMode'] | null
  /** Groupe musculaire corrigé (absent : inchangé). */
  muscleGroup?: string
  /** Nom actuel de la fiche qui absorbe celle-ci (null : fiche conservée). */
  mergeInto: string | null
}

/**
 * La colonne d'équipement ne connaît ni Smith machine ni trap bar : ces jetons
 * restent dans le nom (sinon « Smith Machine Squat » se fondrait dans « Squat »).
 */
const UNREPRESENTABLE_EQUIPMENT_RE = /smith|multi ?press|trap[- ]?bar|hex[- ]?bar|barre (guid|hexagonale|trap)/i

export function cleanCatalogNames(
  row: Pick<CleanupSourceRow, 'name' | 'name_fr'>,
  override?: CleanupOverride,
): { name: string; nameFr: string | null } {
  const keep = UNREPRESENTABLE_EQUIPMENT_RE.test(row.name) || UNREPRESENTABLE_EQUIPMENT_RE.test(row.name_fr ?? '')
  const name = keep ? row.name : stripCatalogEquipment(row.name).name || row.name
  const nameFr = row.name_fr == null || keep ? row.name_fr : stripCatalogEquipment(row.name_fr).name || row.name_fr
  return {
    name: override?.name ?? name,
    nameFr: override && 'nameFr' in override ? (override.nameFr ?? null) : nameFr,
  }
}

/** Clé de famille : casse, accents, ponctuation et pluriel en -s ignorés. */
export function cleanupFamilyKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map((word) => (word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word))
    .join(' ')
}

/**
 * Fiche gardée : la plus utilisée (moins d'id à remapper, groupe musculaire et suivi
 * déjà vus par les utilisateurs), puis vidéo, consignes, descriptions, wger, ancienneté.
 */
export function compareSurvivors(a: CleanupSourceRow, b: CleanupSourceRow): number {
  const score = (row: CleanupSourceRow) =>
    (row.demo_file_id ? 8 : 0) + (row.has_cues ? 4 : 0) + (row.has_desc_fr ? 2 : 0) + (row.has_desc_en ? 1 : 0)
  return (
    (b.used ?? 0) - (a.used ?? 0) ||
    score(b) - score(a) ||
    (b.desc_length ?? 0) - (a.desc_length ?? 0) ||
    Number(a.wger_exercise_id == null) - Number(b.wger_exercise_id == null) ||
    a.created_at.localeCompare(b.created_at) ||
    a.name.localeCompare(b.name)
  )
}

export function planExerciseNameCleanup(
  rows: readonly CleanupSourceRow[],
  overrides: Readonly<Record<string, CleanupOverride>> = {},
): CleanupEntry[] {
  const cleaned = rows.map((row) => ({ row, ...cleanCatalogNames(row, overrides[row.name]) }))

  const byName = new Map(cleaned.map((item) => [item.row.name, item]))
  const familyOf = (item: (typeof cleaned)[number], seen = new Set<string>()): string => {
    const override = overrides[item.row.name]
    if (override?.standalone) {
      return `standalone:${item.row.name}`
    }
    const target = override?.mergeInto ? byName.get(override.mergeInto) : undefined
    if (override?.mergeInto && !target) {
      throw new Error(`mergeInto inconnu pour « ${item.row.name} » : « ${override.mergeInto} »`)
    }
    if (target && !seen.has(target.row.name)) {
      seen.add(item.row.name)
      return familyOf(target, seen)
    }
    return cleanupFamilyKey(item.name)
  }

  const families = new Map<string, typeof cleaned>()
  for (const item of cleaned) {
    const key = familyOf(item)
    families.set(key, [...(families.get(key) ?? []), item])
  }

  const entries: CleanupEntry[] = []
  for (const members of families.values()) {
    const ordered = [...members].sort(
      (a, b) =>
        Number(Boolean(overrides[b.row.name]?.keep)) - Number(Boolean(overrides[a.row.name]?.keep)) ||
        compareSurvivors(a.row, b.row),
    )
    const survivor = ordered[0]!
    const familyNameFr = survivor.nameFr ?? ordered.find((item) => item.nameFr)?.nameFr ?? null

    for (const item of ordered) {
      const isSurvivor = item === survivor
      const newName = survivor.name
      const newNameFr = ordered.length > 1 ? familyNameFr : item.nameFr
      const equipment = overrides[item.row.name]?.equipment ?? null
      const trackingMode = isSurvivor ? (overrides[item.row.name]?.trackingMode ?? null) : null
      const muscleGroup = isSurvivor ? overrides[item.row.name]?.muscleGroup : undefined
      const unchanged =
        isSurvivor &&
        newName === item.row.name &&
        newNameFr === item.row.name_fr &&
        equipment == null &&
        trackingMode == null &&
        muscleGroup == null
      if (unchanged) {
        continue
      }
      entries.push({
        oldName: item.row.name,
        newName,
        newNameFr,
        equipment,
        trackingMode,
        ...(muscleGroup ? { muscleGroup } : {}),
        mergeInto: isSurvivor ? null : survivor.row.name,
      })
    }
  }

  return entries.sort((a, b) => a.oldName.localeCompare(b.oldName))
}

export type CatalogSlugRow = {
  id: string
  name: string
  name_fr: string | null
  muscle_group: string
  content_status: string
}

/** Fiches publiées et leur chemin, dans l'ordre de la RPC `list_public_exercises`. */
export function publicCatalogPaths(rows: readonly CatalogSlugRow[]): Map<string, string> {
  const sortKey = (row: CatalogSlugRow) => (row.name_fr?.trim() || row.name).toLowerCase()
  const listed = rows
    .filter((row) => row.content_status === 'ready' || row.content_status === 'partial')
    .sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0))
  return new Map(
    assignUniqueExerciseSlugs(listed).map((row) => [row.id, exerciseCatalogPath(row, row.catalogSlug)]),
  )
}

/**
 * Redirections 301 ancienne fiche → nouvelle : chemin changé par le renommage,
 * ou fiche fusionnée vers celle qui l'absorbe.
 */
export function planCatalogRedirects(
  before: readonly CatalogSlugRow[],
  entries: readonly CleanupEntry[],
): Array<{ from: string; to: string }> {
  const byName = new Map(entries.map((entry) => [entry.oldName, entry]))
  const idByName = new Map(before.map((row) => [row.name, row.id]))
  const after = before
    .filter((row) => !byName.get(row.name)?.mergeInto)
    .map((row) => {
      const entry = byName.get(row.name)
      return entry
        ? { ...row, name: entry.newName, name_fr: entry.newNameFr, muscle_group: entry.muscleGroup ?? row.muscle_group }
        : row
    })

  const oldPaths = publicCatalogPaths(before)
  const newPaths = publicCatalogPaths(after)
  // Un ancien chemin repris par une autre fiche reste une page : pas de redirection.
  const liveAfter = new Set(newPaths.values())
  const redirects: Array<{ from: string; to: string }> = []
  for (const row of before) {
    const from = oldPaths.get(row.id)
    const mergeInto = byName.get(row.name)?.mergeInto
    const targetId = mergeInto ? idByName.get(mergeInto) : row.id
    const to = targetId ? newPaths.get(targetId) : undefined
    if (from && to && from !== to && !liveAfter.has(from)) {
      redirects.push({ from, to })
    }
  }
  return redirects.sort((a, b) => a.from.localeCompare(b.from))
}

/** Modes que les colonnes `tracking_mode` des lignes acceptent. */
const STORABLE_TRACKING = new Set(['weighted', 'bodyweight', 'timed', 'cardio', 'loaded_timed'])

export type TrackingSourceRow = Pick<CleanupSourceRow, 'name' | 'equipment'> & { tracking_mode: string | null }

export type TrackingFreeze = { oldName: string; equipment: string; kind: string }

function defaultLoserEquipment(row: TrackingSourceRow, entry: CleanupEntry): string | null {
  const own = row.equipment?.trim()
  return entry.equipment ?? (own && own !== 'other' ? own : null)
}

/**
 * Une ligne en `auto` prend le mode de suivi de sa fiche (puis la détection par nom et
 * équipement). Fusion ou renommage peuvent donc changer l'affichage de l'historique
 * (séries chargées vues en poids du corps). On fige sur ces lignes le mode qu'elles
 * affichaient, par fiche d'origine et par équipement de ligne.
 */
export function planTrackingFreezes(
  rows: readonly TrackingSourceRow[],
  entries: readonly CleanupEntry[],
  lineEquipments: readonly string[],
  /** Couples « nom\u0000équipement » présents sur des lignes : seuls bloquants s'ils sont non figeables. */
  existingLines?: ReadonlySet<string>,
): { freezes: TrackingFreeze[]; oldTracking: Map<string, string | null>; conflicts: string[] } {
  const byName = new Map(rows.map((row) => [row.name, row]))
  const entryByName = new Map(entries.map((entry) => [entry.oldName, entry]))
  const freezes: TrackingFreeze[] = []
  const oldTracking = new Map<string, string | null>()
  const conflicts: string[] = []

  const kindOf = (name: string, equipment: string | null, trackingMode: string | null) =>
    getExerciseTrackingKind({ name, equipment, tracking_mode: trackingMode })

  for (const entry of entries) {
    const row = byName.get(entry.oldName)
    if (!row) continue
    const survivorRow = entry.mergeInto ? byName.get(entry.mergeInto) : row
    if (!survivorRow) continue
    const survivorEntry = entryByName.get(survivorRow.name)
    const afterName = survivorEntry?.newName ?? survivorRow.name
    const afterTracking = survivorEntry?.trackingMode ?? survivorRow.tracking_mode
    const loserEquipment = entry.mergeInto ? defaultLoserEquipment(row, entry) : null

    for (const equipment of lineEquipments) {
      const lineAfter = loserEquipment && (equipment.trim() === '' || equipment === 'other') ? loserEquipment : equipment
      const before = kindOf(row.name, equipment, row.tracking_mode)
      const after = kindOf(afterName, lineAfter, afterTracking)
      if (before === after) continue
      if (!STORABLE_TRACKING.has(before)) {
        if (existingLines && !existingLines.has(`${row.name}\u0000${equipment}`)) continue
        conflicts.push(`${row.name} [${equipment}] : ${before} → ${after}, non figeable`)
        continue
      }
      freezes.push({ oldName: row.name, equipment, kind: before })
    }

    if (entry.mergeInto) {
      const own = row.equipment ?? 'other'
      const before = kindOf(row.name, own, row.tracking_mode)
      const after = kindOf(afterName, loserEquipment ?? own, afterTracking)
      const raw = row.tracking_mode && row.tracking_mode !== 'auto' ? row.tracking_mode : null
      oldTracking.set(row.name, before !== after && STORABLE_TRACKING.has(before) ? before : raw)
    }
  }

  return { freezes, oldTracking, conflicts }
}

export type HomonymRow = Pick<CleanupSourceRow, 'name' | 'name_fr'>

/** Nom affiché dans l'app et sur les pages SEO : français, sinon anglais. */
function visibleName(row: HomonymRow): string {
  return (row.name_fr?.trim() || row.name).toLocaleLowerCase('fr')
}

/**
 * Groupes de fiches publiques différentes affichées sous le même nom après le plan,
 * qui n'existaient pas avant (le plan les a créés ou agrandis).
 */
export function newVisibleHomonyms(rows: readonly HomonymRow[], entries: readonly CleanupEntry[]): string[][] {
  const byName = new Map(entries.map((entry) => [entry.oldName, entry]))
  const group = (list: HomonymRow[]) => {
    const groups = new Map<string, string[]>()
    for (const row of list) {
      const key = visibleName(row)
      groups.set(key, [...(groups.get(key) ?? []), row.name])
    }
    return groups
  }
  const before = group([...rows])
  const after = group(
    rows
      .filter((row) => !byName.get(row.name)?.mergeInto)
      .map((row) => {
        const entry = byName.get(row.name)
        return entry ? { name: row.name, name_fr: entry.newNameFr } : row
      }),
  )
  return [...after.entries()]
    .filter(([key, names]) => names.length > 1 && names.length > (before.get(key)?.length ?? 0))
    .map(([, names]) => names)
}
