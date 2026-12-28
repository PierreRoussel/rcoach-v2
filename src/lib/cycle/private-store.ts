/**
 * Données privées du téléphone : forme du jour et suivi du cycle. Jamais envoyées au serveur.
 * Base séparée de `rcoach-v2` : `clearLocalUserData` ne l'efface pas (session expirée, déconnexion).
 */
import Dexie, { type EntityTable } from 'dexie'
import { toast } from 'sonner'
import { create } from 'zustand'

import type { CycleRange, GapAnswers } from '@/lib/cycle/cycle'

export type Feeling = 'good' | 'ok' | 'low'
export type Period = { start: string; end: string | null }

export type PrivateData = {
  feelingDate: string | null
  feeling: Feeling | null
  feelingHidden: boolean
  /** Séances démarrées de suite sans répondre : la question s'efface d'elle-même. */
  feelingIgnored: number
  active: boolean
  /** Date de l'accord donné sur ce téléphone. */
  consentAt: string | null
  discoveryDismissed: boolean
  estimateEnabled: boolean
  showElsewhere: boolean
  heavy: boolean
  paused: boolean
  pausedOn: string | null
  periods: Period[]
  /** Durée de ses cycles telle qu'elle la déclare. */
  declared: CycleRange | null
  /** « Je ne sais pas » : la question ne revient pas d'elle-même. */
  declareSkipped: boolean
  /** « Je ne sais plus » à la première date. */
  firstDateSkipped: boolean
  gapAnswers: GapAnswers
  symptoms: Record<string, string[]>
  lastExport: string | null
  copySuggested: boolean
  /** Début de règles pour lequel le message des 90 jours a été lu. */
  adviceSeenFor: string | null
  /** Règles longues : elle a répondu qu'elles continuent. */
  longPeriodFor: string | null
  /** Dernier affichage du conseil « règles longues ou abondantes » (une fois par trimestre). */
  longPeriodAdviceOn: string | null
  ironHiddenOn: string | null
  /** « Tout effacer » demandé hors ligne pour les mentions « séance allégée ». */
  eraseMarkersPending: boolean
}

export const INITIAL_PRIVATE_DATA: PrivateData = {
  feelingDate: null, feeling: null, feelingHidden: false, feelingIgnored: 0,
  active: false, consentAt: null, discoveryDismissed: false,
  estimateEnabled: true, showElsewhere: true, heavy: false, paused: false, pausedOn: null,
  periods: [], declared: null, declareSkipped: false, firstDateSkipped: false, gapAnswers: {}, symptoms: {},
  lastExport: null, copySuggested: false, adviceSeenFor: null,
  longPeriodFor: null, longPeriodAdviceOn: null, ironHiddenOn: null, eraseMarkersPending: false,
}

type PrivateRecord = { userId: string; version: 1; data: Partial<PrivateData> }

class PrivateDB extends Dexie {
  records!: EntityTable<PrivateRecord, 'userId'>
  constructor() {
    super('rcoach-private')
    this.version(1).stores({ records: 'userId' })
  }
}

const privateDb = new PrivateDB()

/** `ready` : les données du compte connecté sont lues ; avant, rien ne doit s'afficher. */
export const usePrivateStore = create<PrivateData & { ready: boolean }>()(() => ({
  ...INITIAL_PRIVATE_DATA,
  ready: false,
}))

let owner: string | null = null
let loading: Promise<void> = Promise.resolve()

const NOT_SAVED = 'Impossible d’enregistrer sur ce téléphone. Vérifiez l’espace libre ou quittez la navigation privée.'

async function load(userId: string) {
  const record = await privateDb.records.get(userId).catch(() => undefined)
  // Un autre compte s'est connecté pendant la lecture : ne rien montrer.
  if (owner !== userId) return
  usePrivateStore.setState({ ...INITIAL_PRIVATE_DATA, ...record?.data, ready: true })
}

/** Compte connecté (AuthProvider). Sans session, la mémoire est vidée ; le téléphone garde les données. */
export function setPrivateDataOwner(userId: string | null) {
  if (userId === owner) return
  owner = userId
  usePrivateStore.setState({ ...INITIAL_PRIVATE_DATA, ready: false })
  if (userId) loading = load(userId)
}

/** Modifie les données du compte connecté, à l'écran puis sur le téléphone. */
export async function setPrivate(patch: Partial<PrivateData>): Promise<boolean> {
  const userId = owner
  if (!userId) return false
  await loading
  if (owner !== userId) return false
  usePrivateStore.setState(patch)
  try {
    await privateDb.transaction('rw', privateDb.records, async () => {
      const current = await privateDb.records.get(userId)
      await privateDb.records.put({ userId, version: 1, data: { ...current?.data, ...patch } })
    })
    return true
  } catch {
    toast.error(NOT_SAVED)
    return false
  }
}

/** Supprime les données privées d'un compte. Renvoie `false` si le téléphone a refusé. */
export async function clearPrivateData(userId: string): Promise<boolean> {
  try {
    await privateDb.records.delete(userId)
  } catch {
    toast.error('Impossible d’effacer les données de ce téléphone. Réessayez.')
    return false
  }
  if (owner === userId) usePrivateStore.setState({ ...INITIAL_PRIVATE_DATA })
  return true
}

/** « Tout effacer » : le suivi et la forme disparaissent, les deux choix d'affichage restent. */
export async function eraseCycle(eraseMarkersPending = false): Promise<boolean> {
  const userId = owner
  if (!userId) return false
  const { feelingHidden } = usePrivateStore.getState()
  if (!(await clearPrivateData(userId))) return false
  return setPrivate({ discoveryDismissed: true, feelingHidden, eraseMarkersPending })
}

export async function readPrivateData(userId: string): Promise<Partial<PrivateData> | null> {
  return (await privateDb.records.get(userId).catch(() => undefined))?.data ?? null
}

/** Autre onglet : on relit ce qu'il a écrit en revenant sur celui-ci. */
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && owner) loading = load(owner)
  })
}
