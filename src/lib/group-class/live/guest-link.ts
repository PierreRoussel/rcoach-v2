/**
 * Lien personnel d'un invité : `/live/<séance>#i=<jeton>`. Le jeton reste après `#`, donc absent
 * des journaux des serveurs, puis dans ce navigateur : recharger la page ne fait pas sortir du cours.
 */
const KEY = 'rcoach_live_guest'
const MAX = 10
const TOKEN = /^[A-Za-z0-9_-]{16,100}$/

type Entry = { session: string; token: string }

function read(): Entry[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    return Array.isArray(value)
      ? value.filter((item): item is Entry => typeof item?.session === 'string' && TOKEN.test(item?.token))
      : []
  } catch {
    return []
  }
}

function write(entries: Entry[]) {
  try {
    if (entries.length > 0) localStorage.setItem(KEY, JSON.stringify(entries.slice(0, MAX)))
    else localStorage.removeItem(KEY)
  } catch {
    // Stockage bloqué : le lien de l'email reste utilisable.
  }
}

export const guestTokenFromHash = (hash: string): string | null => {
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('i')
  return token && TOKEN.test(token) ? token : null
}

export const readGuestToken = (sessionId: string): string | null =>
  read().find((entry) => entry.session === sessionId)?.token ?? null

export function saveGuestToken(sessionId: string, token: string) {
  write([{ session: sessionId, token }, ...read().filter((entry) => entry.session !== sessionId)])
}

export function forgetGuestToken(sessionId: string) {
  write(read().filter((entry) => entry.session !== sessionId))
}
