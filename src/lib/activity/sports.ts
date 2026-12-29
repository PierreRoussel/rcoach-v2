import type { ActivityFormat } from '@/lib/activity/types'

export type SportIconKey =
  | 'run' | 'walk' | 'bike' | 'swim' | 'water' | 'snow' | 'mountain' | 'timer' | 'flower'
  | 'person' | 'music' | 'ball' | 'racket' | 'combat' | 'activity'

export type Sport = {
  /** Enregistré en base : ne jamais renommer une clé. */
  key: string
  label: string
  format: ActivityFormat
  icon: SportIconKey
  /** Autres mots tapés pour le trouver. */
  aliases?: string
}

/** Les premiers sont proposés d'emblée. */
export const SPORTS: readonly Sport[] = [
  { key: 'running', label: 'Course', format: 'distance', icon: 'run', aliases: 'running footing jogging courir' },
  { key: 'crossfit', label: 'Cross-training', format: 'wod', icon: 'timer', aliases: 'crossfit wod amrap for time' },
  { key: 'pilates', label: 'Pilates', format: 'class', icon: 'person', aliases: 'reformer' },
  { key: 'cycling', label: 'Vélo', format: 'distance', icon: 'bike', aliases: 'cyclisme vtt route bike' },
  { key: 'swimming', label: 'Natation', format: 'distance', icon: 'swim', aliases: 'piscine nage' },
  { key: 'yoga', label: 'Yoga', format: 'class', icon: 'flower', aliases: 'vinyasa yin hatha' },
  { key: 'padel', label: 'Padel', format: 'match', icon: 'racket' },
  { key: 'football', label: 'Football', format: 'match', icon: 'ball', aliases: 'foot futsal five' },
  { key: 'walking', label: 'Marche', format: 'distance', icon: 'walk', aliases: 'marcher balade' },
  { key: 'hiking', label: 'Randonnée', format: 'distance', icon: 'mountain', aliases: 'trek rando' },
  { key: 'tennis', label: 'Tennis', format: 'match', icon: 'racket' },
  { key: 'hiit', label: 'HIIT', format: 'wod', icon: 'timer', aliases: 'tabata circuit interval cardio' },
  { key: 'trail', label: 'Trail', format: 'distance', icon: 'mountain' },
  { key: 'treadmill', label: 'Tapis de course', format: 'distance', icon: 'run' },
  { key: 'indoor_cycling', label: 'Vélo d’appartement', format: 'distance', icon: 'bike', aliases: 'home trainer spinning rpm' },
  { key: 'rowing', label: 'Rameur', format: 'distance', icon: 'water', aliases: 'aviron ergometre' },
  { key: 'elliptical', label: 'Vélo elliptique', format: 'distance', icon: 'activity' },
  { key: 'kayak', label: 'Kayak et paddle', format: 'distance', icon: 'water', aliases: 'canoe sup' },
  { key: 'skating', label: 'Roller et patin', format: 'distance', icon: 'activity' },
  { key: 'cross_country_ski', label: 'Ski de fond', format: 'distance', icon: 'snow', aliases: 'nordique' },
  { key: 'hyrox', label: 'Hyrox', format: 'wod', icon: 'timer' },
  { key: 'circuit', label: 'Circuit training', format: 'wod', icon: 'timer', aliases: 'bootcamp' },
  { key: 'jump_rope', label: 'Corde à sauter', format: 'wod', icon: 'timer' },
  { key: 'stretching', label: 'Étirements', format: 'class', icon: 'person', aliases: 'souplesse mobilite stretching' },
  { key: 'barre', label: 'Barre au sol', format: 'class', icon: 'person' },
  { key: 'dance', label: 'Danse', format: 'class', icon: 'music', aliases: 'zumba salsa' },
  { key: 'step', label: 'Step et fitness', format: 'class', icon: 'music', aliases: 'cours collectif cardio body' },
  { key: 'aqua', label: 'Aquagym', format: 'class', icon: 'swim', aliases: 'aquabike' },
  { key: 'badminton', label: 'Badminton', format: 'match', icon: 'racket' },
  { key: 'squash', label: 'Squash', format: 'match', icon: 'racket' },
  { key: 'table_tennis', label: 'Tennis de table', format: 'match', icon: 'racket', aliases: 'ping pong' },
  { key: 'basketball', label: 'Basket', format: 'match', icon: 'ball' },
  { key: 'volleyball', label: 'Volley', format: 'match', icon: 'ball', aliases: 'beach' },
  { key: 'handball', label: 'Handball', format: 'match', icon: 'ball' },
  { key: 'rugby', label: 'Rugby', format: 'match', icon: 'ball' },
  { key: 'boxing', label: 'Boxe', format: 'match', icon: 'combat', aliases: 'muay thai kick' },
  { key: 'martial_arts', label: 'Arts martiaux', format: 'match', icon: 'combat', aliases: 'judo karate jjb mma lutte' },
  { key: 'climbing', label: 'Escalade', format: 'free', icon: 'mountain', aliases: 'bloc grimpe' },
  { key: 'skiing', label: 'Ski et snowboard', format: 'free', icon: 'snow' },
  { key: 'surfing', label: 'Surf', format: 'free', icon: 'water', aliases: 'windsurf kitesurf' },
  { key: 'golf', label: 'Golf', format: 'free', icon: 'activity' },
  { key: 'horse_riding', label: 'Équitation', format: 'free', icon: 'activity', aliases: 'cheval' },
]

export const OTHER_SPORT: Sport = { key: 'other', label: 'Autre sport', format: 'free', icon: 'activity' }

export const SUGGESTED_SPORTS = 8
/** Même borne que `workout_activities.sport_label`. */
export const MAX_SPORT_LABEL = 60

export function findSport(key: string): Sport {
  return SPORTS.find((sport) => sport.key === key) ?? OTHER_SPORT
}

/** Sport d'une adresse ; `name` nomme un sport absent de la liste. */
export function sportFromSearch(key: string, name?: string): Sport {
  const sport = findSport(key)
  return sport.key === OTHER_SPORT.key && name ? { ...sport, label: name.slice(0, MAX_SPORT_LABEL) } : sport
}

/** Sports pratiqués récemment d'abord, puis l'ordre du catalogue. */
export function sortSportsByRecent(recentKeys: readonly string[]): Sport[] {
  const rank = (sport: Sport) => {
    const index = recentKeys.indexOf(sport.key)
    return index === -1 ? recentKeys.length : index
  }
  return [...SPORTS].sort((left, right) => rank(left) - rank(right))
}

function normalizeSearchText(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}

export function searchSports(query: string, sports: readonly Sport[] = SPORTS): Sport[] {
  const words = normalizeSearchText(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return [...sports]
  return sports.filter((sport) => {
    const text = normalizeSearchText(`${sport.label} ${sport.aliases ?? ''}`)
    return words.every((word) => text.includes(word))
  })
}
