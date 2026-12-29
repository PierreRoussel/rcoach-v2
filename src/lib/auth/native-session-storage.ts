import { Capacitor } from '@capacitor/core'
import {
  DEFAULT_SESSION_KEY,
  type SessionStorageBackend,
  type StoredSession,
} from '@nhost/nhost-js/session'

/**
 * Nhost's SessionStorageBackend API is synchronous, but Android may reclaim
 * WebView localStorage. Mirror the session into Capacitor Preferences
 * (SharedPreferences) and keep the most recent copy on cold start.
 *
 * @see https://capacitorjs.com/docs/apis/preferences
 */
function readLocalSession(storageKey: string): StoredSession | null {
  if (typeof window === 'undefined') {
    return null
  }

  try {
    const raw = window.localStorage.getItem(storageKey)
    return raw ? (JSON.parse(raw) as StoredSession) : null
  } catch {
    try {
      window.localStorage.removeItem(storageKey)
    } catch {
      // Ignore cleanup errors.
    }
    return null
  }
}

/** @returns false si le stockage du navigateur est indisponible. */
function writeLocalSession(storageKey: string, value: StoredSession): boolean {
  if (typeof window === 'undefined') {
    return false
  }

  try {
    window.localStorage.setItem(storageKey, JSON.stringify(value))
    return true
  } catch {
    // Continue with native mirror if browser storage is blocked.
    return false
  }
}

function clearLocalSession(storageKey: string): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.localStorage.removeItem(storageKey)
  } catch {
    // Ignore cleanup errors.
  }
}

async function readNativeSession(storageKey: string): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) {
    return null
  }

  try {
    const { Preferences } = await import('@capacitor/preferences')
    const stored = await Preferences.get({ key: storageKey })
    return stored.value
  } catch {
    return null
  }
}

async function writeNativeSession(
  storageKey: string,
  value: string,
): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    return
  }

  try {
    const { Preferences } = await import('@capacitor/preferences')
    await Preferences.set({ key: storageKey, value })
  } catch {
    // Native persistence is best-effort.
  }
}

async function clearNativeSession(storageKey: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    return
  }

  try {
    const { Preferences } = await import('@capacitor/preferences')
    await Preferences.remove({ key: storageKey })
  } catch {
    // Ignore cleanup errors.
  }
}

function isUsableSession(
  session: StoredSession | null | undefined,
): session is StoredSession {
  return Boolean(session?.accessToken && session.refreshToken)
}

/**
 * Chaque renouvellement révoque le refresh token précédent : seule la copie la plus récente
 * est valable. À expiration égale, les Preferences priment (écrites sur disque sans délai).
 */
function isNativeCopyCurrent(native: StoredSession, local: StoredSession): boolean {
  return (native.decodedToken?.exp ?? 0) >= (local.decodedToken?.exp ?? 0)
}

export class RcoachSessionStorage implements SessionStorageBackend {
  private memory: StoredSession | null
  private readonly storageKey: string
  /**
   * Natif : faux tant que les Preferences n'ont pas été lues. Le localStorage du WebView peut
   * contenir un refresh token déjà révoqué : une requête partie avec lui recevrait un 401 et
   * le SDK effacerait les deux copies de la session.
   */
  private settled: boolean
  /** Faux si localStorage refuse l'écriture (bloqué, plein) : la mémoire fait foi. */
  private localReadable = true

  constructor(options?: { storageKey?: string }) {
    this.storageKey = options?.storageKey ?? DEFAULT_SESSION_KEY
    this.memory = readLocalSession(this.storageKey)
    this.settled = !Capacitor.isNativePlatform()
  }

  get(): StoredSession | null {
    if (!this.settled) {
      return null
    }
    if (!Capacitor.isNativePlatform() && this.localReadable) {
      // Web : localStorage est partagé entre onglets. Garder une copie en mémoire ferait
      // renvoyer le refresh token révoqué par le renouvellement d'un autre onglet.
      return readLocalSession(this.storageKey)
    }
    return this.memory
  }

  set(value: StoredSession): void {
    this.settled = true
    this.memory = value
    this.localReadable = writeLocalSession(this.storageKey, value)
    void writeNativeSession(this.storageKey, JSON.stringify(value))
  }

  remove(): void {
    this.settled = true
    this.memory = null
    clearLocalSession(this.storageKey)
    void clearNativeSession(this.storageKey)
  }

  /**
   * Garde la plus récente des deux copies (localStorage du WebView, Preferences) et
   * réaligne l'autre. Le WebView écrit sur disque en différé : si Android tue l'app juste
   * après un renouvellement, son localStorage revient avec l'ancien refresh token.
   * @returns true when memory was restored from native storage
   */
  async hydrateFromNative(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) {
      return false
    }

    const nativeRaw = await readNativeSession(this.storageKey)
    if (this.settled) {
      // Connexion ou déconnexion pendant la lecture : elle prime.
      return false
    }
    this.settled = true

    let nativeSession: StoredSession | null = null
    try {
      nativeSession = nativeRaw ? (JSON.parse(nativeRaw) as StoredSession) : null
    } catch {
      // Copie illisible : remplacée ou effacée ci-dessous.
    }

    if (
      isUsableSession(nativeSession) &&
      (!isUsableSession(this.memory) || isNativeCopyCurrent(nativeSession, this.memory))
    ) {
      this.memory = nativeSession
      writeLocalSession(this.storageKey, nativeSession)
      return true
    }

    if (this.memory) {
      await writeNativeSession(this.storageKey, JSON.stringify(this.memory))
    } else if (nativeRaw) {
      await clearNativeSession(this.storageKey)
    }

    return false
  }
}

export const nhostSessionStorage = new RcoachSessionStorage()
