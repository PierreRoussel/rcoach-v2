import { create } from 'zustand'

import type { Track } from '@/lib/activity/gps/track'

/** État du signal, en mémoire seulement : la distance, elle, est dans la séance. */
export const useGpsStore = create<{
  track: Track | null
  /** Change à chaque lecture : `track` est modifié sur place. */
  revision: number
  /** Le téléphone a refusé de démarrer le suivi. */
  failed: boolean
}>(() => ({ track: null, revision: 0, failed: false }))
