import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'

import { retryGroupClass } from '@/hooks/useCoachGroupClasses'
import type { ProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import { joinLive, liveApi, sweepLive, videoCalls } from '@/lib/group-class/live/api'
import { LiveConnectionManager, type LiveView } from '@/lib/group-class/live/connection'
import type { LiveAction, LiveConnection, LiveState } from '@/lib/group-class/live/types'
import { useAuth } from '@/lib/nhost/AuthProvider'

const OPENING: LiveView = { remote: new Map(), sending: {}, network: 'good' }
const LIVE_MS = 3_000
const LOBBY_MS = 10_000
const OVER_MS = 60_000

/** Actions après lesquelles il reste des flux à couper chez le prestataire. */
const CUTS = new Set<LiveAction['action']>(['remove', 'end', 'fallback', 'leave', 'camera', 'mic', 'block_coach'])

export type LiveSnapshot = LiveState & {
  /** Heure du serveur moins heure de l'appareil, en ms : un téléphone mal réglé affiche le bon chrono. */
  offset: number
  program: ProgramTemplateSnapshot | null
}

type Room = { connectionId: string; manager: LiveConnectionManager }

function pollEvery(state: LiveSnapshot | undefined, connected: boolean): number {
  if (state?.gate === 'ended' || state?.gate === 'cancelled') return OVER_MS
  return connected || state?.gate === 'pending' || state?.role === 'coach' ? LIVE_MS : LOBBY_MS
}

/** État d'un live, relu toutes les 3 secondes pendant le cours, et vidéo de cet appareil. */
export function useLiveRoom(sessionId: string, guestToken: string | null) {
  const { nhost, user, isLoading } = useAuth()
  const queryClient = useQueryClient()
  const [room, setRoom] = useState<Room | null>(null)
  const [view, setView] = useState<LiveView>(OPENING)
  /** Pourquoi cet appareil est sorti du cours sans l'avoir demandé. */
  const [lost, setLost] = useState<LiveConnection | null>(null)
  const roomRef = useRef<Room | null>(null)
  const programRef = useRef<ProgramTemplateSnapshot | null>(null)

  const query = useQuery({
    queryKey: ['group-classes', 'live', sessionId, user?.id ?? null, guestToken, room?.connectionId ?? null],
    enabled: !isLoading,
    retry: retryGroupClass,
    networkMode: 'always',
    // Jamais d'ancien état : en sortant du cours, la page reviendrait un instant à la salle d'attente.
    staleTime: 0,
    gcTime: 0,
    refetchInterval: ({ state }) => pollEvery(state.data, room !== null),
    // Le coach peut changer d'onglet pour sa musique : il reste dans le cours.
    refetchIntervalInBackground: room !== null,
    placeholderData: (previous: LiveSnapshot | undefined) => previous,
    queryFn: async (): Promise<LiveSnapshot> => {
      const sentAt = Date.now()
      const state = await liveApi.state(nhost, {
        sessionId,
        guestToken,
        connectionId: room?.connectionId ?? null,
        report: room?.manager.report() ?? {},
      })
      // Ouvert ailleurs, retiré, terminé : la vidéo de cet appareil s'arrête aussitôt.
      if (room && state.connection !== 'ok' && roomRef.current === room) {
        room.manager.close()
        roomRef.current = null
        setRoom(null)
        setView(OPENING)
        setLost(state.connection)
      }
      if (state.program !== undefined) programRef.current = state.program
      return {
        ...state,
        program: programRef.current,
        offset: Date.parse(state.server_now) - (sentAt + Date.now()) / 2,
      }
    },
  })
  const { refetch } = query

  const act = useCallback(
    async (action: LiveAction) => {
      await liveApi.act(nhost, { sessionId, guestToken, ...action })
      if (CUTS.has(action.action)) void sweepLive(nhost, sessionId)
      await refetch()
    },
    [nhost, sessionId, guestToken, refetch],
  )

  const join = useCallback(
    async (options: { coach: boolean; acceptRules?: boolean }) => {
      const joined = await joinLive(nhost, { sessionId, guestToken, acceptRules: options.acceptRules ?? false })
      roomRef.current?.manager.close()
      const next: Room = {
        connectionId: joined.connection_id,
        manager: new LiveConnectionManager({
          calls: videoCalls(nhost, { sessionId, guestToken, connectionId: joined.connection_id }),
          iceServers: joined.ice_servers,
          coach: options.coach,
          onChange: setView,
        }),
      }
      roomRef.current = next
      setView(OPENING)
      setLost(null)
      setRoom(next)
    },
    [nhost, sessionId, guestToken],
  )

  const leave = useCallback(async () => {
    const connectionId = roomRef.current?.connectionId
    roomRef.current?.manager.close()
    roomRef.current = null
    setRoom(null)
    setView(OPENING)
    if (connectionId) {
      await liveApi
        .act(nhost, { sessionId, guestToken, action: 'leave', input: { connection_id: connectionId } })
        .catch(() => undefined)
      void sweepLive(nhost, sessionId)
    }
    await queryClient.invalidateQueries({ queryKey: ['group-classes'] })
  }, [nhost, sessionId, guestToken, queryClient])

  // Quitter la page ferme tout de suite la vidéo ; la base oublie l'appareil au bout de 15 s.
  useEffect(
    () => () => {
      const current = roomRef.current
      roomRef.current = null
      if (!current) return
      current.manager.close()
      void liveApi
        .act(nhost, {
          sessionId,
          guestToken,
          action: 'leave',
          input: { connection_id: current.connectionId },
        })
        .catch(() => undefined)
    },
    [nhost, sessionId, guestToken],
  )

  return {
    state: query.data,
    error: query.error,
    /** La dernière lecture a échoué, l'écran garde ce qu'il sait. */
    offline: query.isError || query.failureCount > 1,
    retry: () => void refetch(),
    manager: room?.manager ?? null,
    connected: room !== null,
    view,
    join,
    leave,
    lost,
    act,
  }
}

export type LiveRoom = ReturnType<typeof useLiveRoom>
