import { useMutation } from '@tanstack/react-query'
import {
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Eye,
  Hand,
  Link2,
  Mic,
  MicOff,
  Music,
  Pause,
  PhoneOff,
  Play,
  SkipForward,
  SwitchCamera,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { toast } from 'sonner'

import { ClassSheet } from '@/components/group-class/ClassSheet'
import { PersonAvatar, SwitchRow } from '@/components/group-class/class-ui'
import { EntryRequests } from '@/components/group-class/live/EntryRequests'
import { FallbackSheet } from '@/components/group-class/live/FallbackSheet'
import { InviteSheet } from '@/components/group-class/live/InviteSheet'
import {
  LiveAudio,
  LiveBadge,
  LiveControl,
  LiveVideo,
  MomentPanel,
  MomentProgress,
  OVERLAY,
  playBlockedAudio,
} from '@/components/group-class/live/live-ui'
import { mediaProblemText } from '@/components/group-class/live/media-problem'
import { PeoplePanel } from '@/components/group-class/live/PeoplePanel'
import { PersonSheet } from '@/components/group-class/live/PersonSheet'
import { Button } from '@/components/ui/button'
import { DisplayExerciseName } from '@/components/workout/DisplayExerciseName'
import { Pill, useForcedDark } from '@/design-system'
import { useLiveMoment } from '@/hooks/useLiveMoment'
import type { LiveRoom, LiveSnapshot } from '@/hooks/useLiveRoom'
import type { LocalMedia } from '@/hooks/useLocalMedia'
import { BREAKPOINT_QUERIES, useMediaQuery } from '@/hooks/useMediaQuery'
import { useScreenWakeLock } from '@/hooks/useScreenWakeLock'
import { describeCoachError } from '@/lib/group-class/errors'
import { plural } from '@/lib/group-class/labels'
import type { RemoteTarget } from '@/lib/group-class/live/api'
import { tileQuality } from '@/lib/group-class/live/media'
import { clockLabel, type LiveMoment, type LiveStep } from '@/lib/group-class/live/steps'
import type { LiveAction, LivePerson } from '@/lib/group-class/live/types'
import { cn } from '@/lib/utils'

const PER_PAGE = { desktop: 12, mobile: 6 }

const columnsFor = (tiles: number) =>
  tiles <= 1 ? 'grid-cols-1' : tiles <= 4 ? 'grid-cols-2' : tiles <= 6 ? 'grid-cols-2 lg:grid-cols-3' : 'grid-cols-2 lg:grid-cols-4'

/** Le cours, vu du coach : tout le monde, le programme, et une seule barre de commandes. */
export function CoachRoom({ room, state, media }: { room: LiveRoom; state: LiveSnapshot; media: LocalMedia }) {
  useForcedDark(true)
  useScreenWakeLock(true)
  const isDesktop = useMediaQuery(BREAKPOINT_QUERIES.lg)
  const { steps, moment, elapsed } = useLiveMoment(state)
  const [page, setPage] = useState(0)
  const [sheet, setSheet] = useState<'people' | 'more' | 'invite' | 'end' | 'fallback' | null>(null)
  const [personId, setPersonId] = useState<string | null>(null)
  const [soundBlocked, setSoundBlocked] = useState(false)
  const onBlocked = useCallback(() => setSoundBlocked(true), [])
  const { manager, view } = room

  const act = useMutation({
    mutationFn: (action: LiveAction) => room.act(action),
    onError: (error) => toast.error(describeCoachError(error)),
  })
  const run = act.mutate

  const present = useMemo(
    () =>
      (state.people ?? [])
        .filter((person) => person.connection_id)
        // Une main levée passe devant, même si la personne était sur une autre page.
        .sort((a, b) => Number(b.hand_at !== null) - Number(a.hand_at !== null)),
    [state.people],
  )
  const perPage = isDesktop ? PER_PAGE.desktop : PER_PAGE.mobile
  const pages = Math.max(1, Math.ceil(present.length / perPage))
  const current = Math.min(page, pages - 1)
  const tiles = present.slice(current * perPage, (current + 1) * perPage)

  // Seules les vignettes affichées sont reçues ; les micros ouverts, toujours.
  const wantedKey = JSON.stringify([
    ...present.flatMap(({ connection_id, mic, mic_open }) =>
      mic && mic_open ? [{ connection_id, kind: 'mic', track: mic }] : [],
    ),
    ...tiles.flatMap(({ connection_id, camera, camera_blocked }) =>
      camera && !camera_blocked ? [{ connection_id, kind: 'camera', track: camera, rid: tileQuality(tiles.length) }] : [],
    ),
  ])
  useEffect(() => manager?.receive(JSON.parse(wantedKey) as RemoteTarget[]), [manager, wantedKey])

  const person = present.find((item) => item.booking_id === personId)
  const muted = media.mic === null || media.muted

  function toggleMic() {
    if (!media.mic) {
      media.setMuted(false)
      void media.turnOn('mic')
    } else media.setMuted(!media.muted)
  }
  const toggleCamera = () => (media.camera ? media.turnOff('camera') : void media.turnOn('camera'))
  const flip = () =>
    void media.change({ facing: media.settings.facing === 'user' ? 'environment' : 'user', cameraId: '' })

  const program = moment ? (
    <Program moment={moment} steps={steps} state={state} pending={act.isPending} onAct={run} full={isDesktop} />
  ) : null
  const people = (
    <PeoplePanel
      people={present}
      pending={act.isPending}
      onOpenMic={(booking_id) => run({ action: 'mic', input: { booking_id, open: true } })}
      onMuteAll={() => {
        for (const item of present) {
          if (item.mic_open) run({ action: 'mic', input: { booking_id: item.booking_id, open: false } })
        }
      }}
      onSelect={setPersonId}
      onClose={isDesktop ? () => setSheet(null) : undefined}
    />
  )
  const selfView = (
    <div className="overflow-hidden rounded-2xl bg-surface2">
      {media.camera ? (
        <div className="aspect-video">
          <LiveVideo
            track={media.camera}
            mirrored={media.settings.facing === 'user'}
            label="Ce que vos participants voient"
          />
        </div>
      ) : (
        <p className="flex aspect-video items-center justify-center px-4 text-center text-sm text-text2">
          Votre caméra est coupée. Vos participants vous entendent.
        </p>
      )}
    </div>
  )

  const alert = room.offline ? (
    <Alert icon={WifiOff}>Connexion perdue. RCoach vous reconnecte, le chrono continue.</Alert>
  ) : media.interrupted.length > 0 ? (
    <Alert
      icon={VideoOff}
      action={
        <Button size="sm" onClick={() => void reopen(media)}>
          Rallumer
        </Button>
      }
    >
      Caméra et micro coupés pendant que vous étiez ailleurs.
    </Alert>
  ) : media.problem ? (
    <Alert
      icon={media.problem.kind === 'camera' ? VideoOff : MicOff}
      action={
        <Button size="sm" variant="tonal" onClick={media.clearProblem}>
          OK
        </Button>
      }
    >
      {mediaProblemText(media.problem.kind, media.problem.problem, true)}
    </Alert>
  ) : soundBlocked ? (
    <Alert
      icon={MicOff}
      action={
        <Button
          size="sm"
          onClick={() => {
            playBlockedAudio()
            setSoundBlocked(false)
          }}
        >
          Activer le son
        </Button>
      }
    >
      Le navigateur a coupé le son de vos participants.
    </Alert>
  ) : null

  return (
    <main className="fixed inset-0 z-40 flex h-dvh flex-col bg-background pt-[env(safe-area-inset-top)] text-foreground">
      <header className="flex min-h-16 items-center justify-between gap-3 px-4 py-2 lg:border-b lg:border-line lg:px-5">
        <div className="min-w-0">
          <h1 className="truncate text-base leading-tight font-bold">{state.session.title}</h1>
          <p className="text-[13px] text-text2">{plural(present.length, 'présent')}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {view.network === 'weak' ? (
            <Pill className="bg-soft-peach text-soft-peach-fg">
              <Wifi className="size-3.5" aria-hidden />
              Connexion faible
            </Pill>
          ) : (
            <Pill tone="secondary" className="hidden lg:inline-flex">
              <Wifi className="size-3.5" aria-hidden />
              Bonne connexion
            </Pill>
          )}
          <LiveBadge>
            <span className="sr-only">En direct depuis </span>
            {clockLabel(elapsed)}
          </LiveBadge>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <section
          className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 px-4 pb-2.5 lg:p-4"
          aria-label="Participants"
        >
          {alert}
          {tiles.length > 0 ? (
            <ul className={cn('grid min-h-0 flex-1 auto-rows-fr gap-2.5', columnsFor(tiles.length))}>
              {tiles.map((item) => (
                <Tile
                  key={item.booking_id}
                  person={item}
                  track={item.camera && !item.camera_blocked ? view.remote.get(item.camera) : undefined}
                  onSelect={() => setPersonId(item.booking_id)}
                />
              ))}
            </ul>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
              <Users className="size-9 text-accent-ui" strokeWidth={1.5} aria-hidden />
              <p className="text-base font-semibold">Personne n’est encore entré</p>
              <Button variant="tonal" onClick={() => setSheet('invite')}>
                <UserPlus className="size-[18px]" aria-hidden />
                Inviter
              </Button>
            </div>
          )}
          <div className="flex min-h-11 items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-[13px] text-text2">
              <Eye className="size-4 shrink-0" aria-hidden />
              <span>
                Vous seul voyez les participants.
                <span className="hidden lg:inline"> Entre eux, ils ne se voient pas.</span>
              </span>
            </p>
            {pages > 1 ? (
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="text-[13px] text-text2 tabular-nums">
                  {current * perPage + 1} à {Math.min(present.length, (current + 1) * perPage)} sur {present.length}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="bg-surface2"
                  aria-label="Page précédente"
                  disabled={current === 0}
                  onClick={() => setPage(current - 1)}
                >
                  <ChevronLeft className="size-5" aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="bg-surface2"
                  aria-label="Page suivante"
                  disabled={current === pages - 1}
                  onClick={() => setPage(current + 1)}
                >
                  <ChevronRight className="size-5" aria-hidden />
                </Button>
              </div>
            ) : null}
          </div>
          {isDesktop ? (
            <EntryRequests
              room={room}
              state={state}
              className="absolute top-4 right-4 w-[340px] border border-line-strong"
            />
          ) : state.requests?.length ? (
            <EntryRequests room={room} state={state} className="border border-line-strong" />
          ) : (
            program
          )}
        </section>
        {isDesktop ? (
          <aside className="flex w-[330px] shrink-0 flex-col gap-4 overflow-y-auto border-l border-line bg-surface p-4">
            {sheet === 'people' ? people : program}
            <div className="mt-auto flex flex-col gap-2">
              <p className="text-[13px] text-text2">Ce que vos participants voient</p>
              {selfView}
            </div>
          </aside>
        ) : null}
      </div>

      <div
        role="toolbar"
        aria-label="Commandes du live"
        className="flex items-center justify-around gap-1 border-t border-line px-2 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:justify-start lg:gap-4 lg:px-5"
      >
        <LiveControl
          icon={muted ? MicOff : Mic}
          label={muted ? 'Micro coupé' : isDesktop ? 'Micro ouvert' : 'Micro'}
          aria-pressed={!muted}
          disabled={media.pending === 'mic'}
          onClick={toggleMic}
        />
        <LiveControl
          icon={media.camera ? Video : VideoOff}
          label={isDesktop ? (media.camera ? 'Caméra active' : 'Caméra coupée') : 'Caméra'}
          aria-pressed={media.camera !== null}
          disabled={media.pending === 'camera'}
          onClick={toggleCamera}
        />
        {isDesktop ? (
          <LiveControl
            icon={Music}
            label="Mode musique"
            tone={media.settings.music ? 'on' : 'default'}
            aria-pressed={media.settings.music}
            onClick={() => void media.change({ music: !media.settings.music })}
          />
        ) : null}
        <LiveControl
          icon={Users}
          label={isDesktop ? plural(present.length, 'présent') : 'Présents'}
          className="lg:ml-auto"
          aria-pressed={sheet === 'people'}
          onClick={() => setSheet(sheet === 'people' ? null : 'people')}
        />
        {isDesktop ? <LiveControl icon={UserPlus} label="Inviter" onClick={() => setSheet('invite')} /> : null}
        <LiveControl icon={Ellipsis} label="Plus" onClick={() => setSheet('more')} />
        <LiveControl icon={PhoneOff} label="Terminer" tone="end" onClick={() => setSheet('end')} />
      </div>

      {present.map(({ mic, mic_open, booking_id }) => {
        const track = mic && mic_open ? view.remote.get(mic) : undefined
        return track ? <LiveAudio key={booking_id} track={track} onBlocked={onBlocked} /> : null
      })}

      {sheet === 'people' && !isDesktop ? (
        <ClassSheet open onOpenChange={(open) => !open && setSheet(null)} title={plural(present.length, 'présent')}>
          {people}
          <Button variant="tonal" onClick={() => setSheet(null)}>
            Revenir au cours
          </Button>
        </ClassSheet>
      ) : null}
      {sheet === 'more' ? (
        <ClassSheet open onOpenChange={(open) => !open && setSheet(null)} title="Réglages du live">
          {isDesktop ? null : selfView}
          <SwitchRow
            id="room-music"
            label="Mode musique"
            hint="Garde le son de votre musique intact."
            checked={media.settings.music}
            onChange={(music) => void media.change({ music })}
          />
          <Button variant="tonal" disabled={!media.camera} onClick={flip}>
            <SwitchCamera className="size-[18px]" aria-hidden />
            Changer de caméra
          </Button>
          <Button variant="tonal" onClick={() => setSheet('invite')}>
            <UserPlus className="size-[18px]" aria-hidden />
            Inviter quelqu’un
          </Button>
          <Button variant="tonal" onClick={() => setSheet('fallback')}>
            <Link2 className="size-[18px]" aria-hidden />
            Utiliser un lien de secours
          </Button>
          <Button variant="ghost" onClick={() => setSheet(null)}>
            Fermer
          </Button>
        </ClassSheet>
      ) : null}
      {sheet === 'invite' ? (
        <InviteSheet
          state={state}
          pending={act.isPending}
          onArrivals={(open) => run({ action: 'arrivals', input: { open } })}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === 'fallback' ? (
        <FallbackSheet
          room={room}
          onClose={() => setSheet(null)}
          onError={(error) => toast.error(describeCoachError(error))}
        />
      ) : null}
      {sheet === 'end' ? (
        <ClassSheet
          open
          onOpenChange={(open) => !open && setSheet(null)}
          title="Terminer pour tout le monde ?"
          description={`${
            present.length > 1
              ? `Les ${present.length} personnes sortent du live.`
              : present.length === 1
                ? 'La personne présente sort du live.'
                : 'Le live se ferme.'
          } Les présences sont notées seules, vous pourrez les corriger.`}
        >
          <Button variant="pill" disabled={act.isPending} onClick={() => run({ action: 'end' })}>
            {act.isPending ? 'Fermeture…' : 'Terminer le cours'}
          </Button>
          <Button variant="tonal" onClick={() => setSheet(null)}>
            Continuer
          </Button>
        </ClassSheet>
      ) : null}
      {person ? (
        <PersonSheet
          key={person.booking_id}
          room={room}
          person={person}
          pending={act.isPending}
          onAct={run}
          onClose={() => setPersonId(null)}
        />
      ) : null}
    </main>
  )
}

async function reopen(media: LocalMedia) {
  for (const kind of media.interrupted) await media.turnOn(kind)
}

function Alert({
  icon: Icon,
  action,
  children,
}: {
  icon: typeof WifiOff
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <div role="status" className="flex items-center gap-3 rounded-[12px] bg-soft-peach px-4 py-2.5 text-sm">
      <Icon className="size-5 shrink-0 text-flame" aria-hidden />
      <p className="min-w-0 flex-1">{children}</p>
      {action}
    </div>
  )
}

function Tile({
  person,
  track,
  onSelect,
}: {
  person: LivePerson
  track: MediaStreamTrack | undefined
  onSelect: () => void
}) {
  const hand = person.hand_at !== null
  return (
    <li className="min-h-0">
      <button
        type="button"
        onClick={onSelect}
        aria-label={`${person.name}${person.guest ? ', invité' : ''}${hand ? ', main levée' : ''}. Actions`}
        className={cn(
          'relative flex size-full items-center justify-center overflow-hidden rounded-[18px] bg-surface2 outline-none focus-visible:outline-3 focus-visible:outline-focus',
          hand && 'ring-2 ring-accent-ui',
        )}
      >
        {track ? (
          <LiveVideo track={track} label={person.name} className="absolute inset-0" />
        ) : (
          <PersonAvatar name={person.name} className="size-14 bg-surface text-lg" />
        )}
        {hand ? (
          <span className="absolute top-2 left-2 flex items-center gap-1 rounded-[12px] bg-cta px-2 py-1 text-[13px] font-bold text-cta-fg">
            <Hand className="size-3.5" aria-hidden />
            Main levée
          </span>
        ) : null}
        <span
          className={cn(OVERLAY, 'absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] items-center gap-1.5 px-2 py-1 text-[13px] font-bold')}
        >
          {person.mic ? <Mic className="size-3.5 shrink-0 text-sage" aria-hidden /> : null}
          <span className="truncate">{person.name}</span>
          {track ? null : <VideoOff className="size-3.5 shrink-0" aria-hidden />}
          {person.guest ? <span className="shrink-0 text-brand-accent">Invité</span> : null}
        </span>
      </button>
    </li>
  )
}

function Program({
  moment,
  steps,
  state,
  pending,
  onAct,
  full,
}: {
  moment: LiveMoment
  steps: LiveStep[]
  state: LiveSnapshot
  pending: boolean
  onAct: (action: LiveAction) => void
  full: boolean
}) {
  const done = moment.state === 'done'
  return (
    <section className="flex flex-col gap-3" aria-label="Programme">
      {full ? (
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-bold">Programme</h2>
          <span className="text-[13px] text-text2">
            {done ? 'Terminé' : `Étape ${moment.index + 1} sur ${steps.length}`}
          </span>
        </div>
      ) : null}
      <div className={cn('flex flex-col gap-3 rounded-2xl p-3.5', full ? 'bg-surface2' : 'bg-surface')}>
        <MomentPanel moment={moment} />
        <MomentProgress moment={moment} />
        {full ? null : <StepButtons moment={moment} state={state} pending={pending} onAct={onAct} />}
      </div>
      {full ? (
        <>
          <StepButtons moment={moment} state={state} pending={pending} onAct={onAct} />
          <ol>
            {steps.map((step, index) => {
              const active = index === moment.index
              return (
                <li key={index} className="border-t border-line first:border-t-0">
                  <button
                    type="button"
                    aria-current={active ? 'step' : undefined}
                    disabled={pending || active}
                    onClick={() => onAct({ action: 'step', input: { index } })}
                    className={cn(
                      'flex min-h-11 w-full items-center gap-2.5 rounded-xl text-left text-sm outline-none focus-visible:outline-3 focus-visible:outline-focus',
                      active ? 'font-bold' : 'text-text2',
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        'size-2 shrink-0 rounded-full border border-accent-ui',
                        active && 'bg-accent-ui',
                        index < moment.index && 'border-sage bg-sage',
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      {step.exerciseId ? (
                        <DisplayExerciseName name={step.name} exerciseId={step.exerciseId} />
                      ) : (
                        step.name
                      )}
                    </span>
                    <span className="shrink-0 text-[13px] font-normal text-text2">
                      {index < moment.index ? 'Fait' : step.detail}
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </>
      ) : null}
    </section>
  )
}

function StepButtons({
  moment,
  state,
  pending,
  onAct,
}: {
  moment: LiveMoment
  state: LiveSnapshot
  pending: boolean
  onAct: (action: LiveAction) => void
}) {
  if (moment.state === 'done') return null
  const paused = Boolean(state.step?.paused_at)
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <Button
        variant="tonal"
        size="sm"
        disabled={pending}
        onClick={() => onAct({ action: 'pause', input: { paused: !paused } })}
      >
        {paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
        {paused ? 'Reprendre' : 'Pause'}
      </Button>
      <Button size="sm" disabled={pending} onClick={() => onAct({ action: 'step', input: { index: moment.index + 1 } })}>
        <SkipForward className="size-4" aria-hidden />
        Suivant
      </Button>
    </div>
  )
}

