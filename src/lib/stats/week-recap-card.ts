/**
 * Carte « Votre semaine est prête » de l'accueil (SPEC-ATH-025) : semaine dernière, du lundi au
 * mercredi, jusqu'à ce qu'on l'ouvre ou la ferme. Une seule valeur par compte : le lundi concerné.
 */
import { addDays } from 'date-fns'

import { toDateKey } from '@/lib/nutrition/dates'
import { resolveRecapWeek, type RecapWeek } from '@/lib/stats/recap-week'

type SeenStorage = Pick<Storage, 'getItem' | 'setItem'>

const seenKey = (userId: string) => `rcoach:week-recap-seen:${userId}`

/** Semaine à proposer ; null du jeudi au dimanche, déjà vue, ou stockage indisponible. */
export function resolveWeekRecapCard(
  now: Date,
  userId: string,
  getStorage: () => SeenStorage = () => window.localStorage,
): RecapWeek | null {
  if (now.getDay() < 1 || now.getDay() > 3) return null
  const week = resolveRecapWeek(toDateKey(addDays(now, -7)), now)
  try {
    return getStorage().getItem(seenKey(userId)) === week.startKey ? null : week
  } catch {
    // Impossible de mémoriser la fermeture : la carte reviendrait à chaque visite.
    return null
  }
}

export function markWeekRecapSeen(
  week: RecapWeek,
  userId: string,
  getStorage: () => SeenStorage = () => window.localStorage,
) {
  try {
    getStorage().setItem(seenKey(userId), week.startKey)
  } catch {
    // Stockage plein ou refusé : la carte est quand même masquée jusqu'au prochain chargement.
  }
}
