import { Minus, Plus } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'

import type { FieldsProps, LiveProps, RecapProps, SetupProps } from '@/components/activity/formats/contract'
import { MatchFilm, RoundColumns } from '@/components/activity/formats/match/drawings'
import {
  BOUT_TYPES,
  draftMine,
  draftRounds,
  draftRules,
  draftTaps,
  EXTRA,
  isCorrected,
  matchFields,
  matchFieldsError,
  matchForm,
  MAX_NAME,
  MAX_SETS,
  MINE,
  POINT,
  readMatch,
  RESULT_LABELS,
  resultText,
  scoreText,
  SKIP,
  sumTaps,
  type MatchResult,
  type Mine,
} from '@/components/activity/formats/match/logic'
import {
  longestStreak,
  playMatch,
  rallyTargets,
  readRules,
  ROUND_LIMITS,
  type GoalsRules,
  type RallyRules,
  type RoundsRules,
  type SetsRules,
  type Side,
} from '@/components/activity/formats/match/rules'
import { LiveActionButton, RecapCard } from '@/components/activity/parts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatClock } from '@/lib/activity/format'
import { activityMarks } from '@/lib/activity/session'
import { countLabel } from '@/lib/i18n/plural'
import { cn } from '@/lib/utils'
import { playRestCompleteBeep, playRestCountdownBeep } from '@/lib/workout/rest-timer-audio'
import { vibrate } from '@/lib/workout/timer-haptics'

const FOCUS = 'outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus'
const PRESS = 'transition-transform active:scale-[0.97] motion-reduce:active:scale-100'

/* ---------------------------------------------------------------- Préparer */

function Choice<T extends string | number | null>({ title, hint, value, options, onChange }: {
  title: string
  hint?: string
  value: T
  options: ReadonlyArray<readonly [T, string]>
  onChange: (value: T) => void
}) {
  const id = useId()
  return (
    <section className="rounded-[20px] bg-surface p-5">
      <h2 id={id} className="text-base font-bold">
        {title}
      </h2>
      {hint ? <p className="mt-0.5 text-sm text-text2">{hint}</p> : null}
      <div role="group" aria-labelledby={id} className="mt-3 flex gap-1">
        {options.map(([option, label]) => (
          <button
            key={String(option)}
            type="button"
            aria-pressed={option === value}
            onClick={() => onChange(option)}
            className={cn(
              'min-h-11 min-w-0 flex-1 rounded-xl px-1.5 text-sm font-semibold',
              FOCUS,
              option === value ? 'bg-surface2 font-bold text-foreground' : 'text-text2',
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  )
}

function Step({ label, value, onLess, onMore }: { label: string; value: string; onLess?: () => void; onMore?: () => void }) {
  return (
    <div role="group" aria-label={`${label}, ${value}`} className="flex items-center justify-between gap-2 py-1.5">
      <span className="min-w-0 text-base">{label}</span>
      <div className="flex shrink-0 items-center gap-2">
        <Button type="button" variant="soft" size="icon" className="bg-surface2" aria-label={`${label}, moins`} disabled={!onLess} onClick={onLess}>
          <Minus className="size-5" />
        </Button>
        <span className="w-16 text-center text-xl font-bold" aria-live="polite">
          {value}
        </span>
        <Button type="button" variant="soft" size="icon" className="bg-surface2" aria-label={`${label}, plus`} disabled={!onMore} onClick={onMore}>
          <Plus className="size-5" />
        </Button>
      </div>
    </div>
  )
}

const restLabel = (seconds: number) => (seconds === 0 ? 'Aucun' : seconds < 60 ? `${seconds} s` : formatClock(seconds))

const DEUCE_HINTS = {
  advantage: 'Deux points d’écart, sans limite.',
  golden: 'Le point suivant gagne le jeu.',
  star: 'Deux avantages, puis un point décisif.',
} as const

function rallyHint({ cap, decider }: RallyRules): string {
  if (decider) return `Deux points d’écart, ${decider.at * 2 + 1}e set en ${decider.target}.`
  return cap ? `Deux points d’écart, ${cap} au plus.` : 'Deux points d’écart.'
}

export function Setup({ sportKey, setup, onChange }: SetupProps) {
  const rules = readRules(sportKey, setup)
  if (rules.kind === 'sets') {
    return (
      <>
        <Choice
          title="Un appui, c’est"
          hint={rules.by === 'game' ? 'Touche l’écran entre deux jeux.' : 'Pour quelqu’un qui suit depuis le bord.'}
          value={rules.by}
          options={[['game', 'Un jeu'], ['point', 'Un point']]}
          onChange={(by) => onChange({ by })}
        />
        {rules.by === 'point' ? (
          <Choice
            title="À 40 partout"
            hint={DEUCE_HINTS[rules.deuce]}
            value={rules.deuce}
            options={[['advantage', 'Avantage'], ['golden', 'Point en or'], ['star', 'Star point']]}
            onChange={(deuce) => onChange({ deuce })}
          />
        ) : null}
        <Choice
          title="À un set partout"
          value={rules.decider}
          options={[['set', 'Un vrai set'], ['tiebreak', 'Super tie-break']]}
          onChange={(decider) => onChange({ decider })}
        />
        <Choice
          title="Qui sert en premier ?"
          value={rules.serve}
          options={[['us', 'Nous'], ['them', 'Eux'], [null, 'Je passe']]}
          onChange={(serve) => onChange({ serve })}
        />
      </>
    )
  }
  if (rules.kind === 'rally') {
    return (
      <Choice
        title="Un set se gagne à"
        hint={rallyHint(rules)}
        value={rules.target}
        options={rallyTargets(sportKey).map((target) => [target, `${target} points`] as const)}
        onChange={(target) => onChange({ target })}
      />
    )
  }
  if (rules.kind === 'goals') return null

  const move = (key: 'work' | 'rest' | 'count', delta: number) => {
    const [min, max] = ROUND_LIMITS[key]
    const next = rules[key] + delta
    return next < min || next > max ? undefined : () => onChange({ [key]: next })
  }
  return (
    <>
      <section className="rounded-[20px] bg-surface px-5 py-3">
        <Step label="Rounds" value={String(rules.count)} onLess={move('count', -1)} onMore={move('count', 1)} />
        <Step label="Durée d’un round" value={formatClock(rules.work)} onLess={move('work', -30)} onMore={move('work', 30)} />
        <Step label="Repos" value={restLabel(rules.rest)} onLess={move('rest', -15)} onMore={move('rest', 15)} />
      </section>
      <p className="text-center text-sm text-text2">
        {formatClock(rules.count * rules.work + (rules.count - 1) * rules.rest)} en tout. Ça sonne 10 secondes avant la fin de chaque round.
      </p>
    </>
  )
}

/* ----------------------------------------------------------------- En direct */

const SIDES: ReadonlyArray<readonly [Side, string]> = [['us', 'Nous'], ['them', 'Eux']]
const halfClass = (side: Side) =>
  cn(
    'flex min-h-[132px] flex-1 flex-col items-center justify-center rounded-[28px] text-center disabled:opacity-60',
    side === 'us' ? 'bg-(--sport) text-bg' : 'bg-surface',
  )

/** Lu « Nous 4 Au service Ajouter un jeu » ; à l'écran, le chiffre passe devant. */
function SideScore({ label, value, action, children }: { label: string; value: string; action: string; children?: ReactNode }) {
  return (
    <>
      <span className="mt-1 text-base font-semibold">{label}</span>
      <span className="-order-1 text-[88px] font-bold leading-none tracking-[-0.04em]">{value}</span>
      {children}
      <span className="sr-only">{action}</span>
    </>
  )
}

/** Bande sous le score : toujours la même hauteur, pour que les deux moitiés ne bougent jamais. */
function HintLine({ children }: { children?: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-center gap-2 text-base font-semibold" aria-live="polite">
      {children}
    </div>
  )
}

function SetsLive({ draft, rules, seconds, disabled, mark }: LiveProps & { rules: SetsRules | RallyRules; disabled: boolean }) {
  const state = playMatch(rules, draftTaps(draft).map(({ side }) => side))
  const current = state.sets.at(-1)!
  const unit = rules.kind === 'sets' && rules.by === 'game' && !current.short ? 'jeu' : 'point'
  return (
    <>
      <div className="flex items-baseline justify-between gap-4 text-2xl font-bold">
        <p className="min-w-0 truncate" aria-label="Sets joués">
          {state.sets.length > 1
            ? state.sets.slice(-4, -1).map(({ us, them, tiebreak }) => `${us}-${them}${tiebreak === undefined ? '' : ` (${tiebreak})`}`).join('  ')
            : '1er set'}
        </p>
        <p className="shrink-0">{formatClock(seconds)}</p>
      </div>
      <div className="flex flex-1 flex-col gap-3 landscape:flex-row">
        {SIDES.map(([side, label]) => {
          const games = countLabel(current[side], 'jeu', 'jeux')
          const value = state.game ? state.game[side] : String(current[side])
          return (
            <button
              key={side}
              type="button"
              disabled={disabled}
              onClick={() => mark(POINT, side)}
              className={cn(halfClass(side), FOCUS, PRESS)}
            >
              <SideScore label={state.game ? `${label}, ${games}` : label} value={value} action={`Ajouter un ${unit}`}>
                <span className="mt-1 flex h-5 items-center gap-1.5 text-sm font-semibold">
                  {state.serving === side ? (
                    <>
                      <span className="size-2 rounded-full bg-current" aria-hidden />
                      Au service
                    </>
                  ) : null}
                </span>
              </SideScore>
            </button>
          )
        })}
      </div>
      <HintLine>
        {state.changeEnds ? 'Changez de côté' : current.short ? 'Super tie-break en 10 points' : null}
      </HintLine>
    </>
  )
}

function GoalsLive({ draft, rules, seconds, disabled, mark }: LiveProps & { rules: GoalsRules; disabled: boolean }) {
  const taps = draftTaps(draft)
  const score = sumTaps(taps)
  const last = taps.length - 1
  const mine = draftMine(draft).get(last)
  const several = rules.values.length > 1
  return (
    <>
      <p className="text-center text-[28px] font-bold leading-9">{formatClock(seconds)}</p>
      <div className="flex flex-1 flex-col gap-3 landscape:flex-row">
        {SIDES.map(([side, label]) =>
          several ? (
            <div key={side} className={cn(halfClass(side), 'min-h-0 justify-evenly gap-2 p-3')}>
              <p className="flex items-baseline gap-3 text-base font-semibold">
                {label}
                <span className="text-[clamp(44px,9vh,80px)] font-bold leading-none tracking-[-0.04em]">{score[side]}</span>
              </p>
              <div className="flex w-full gap-2">
                {rules.values.map((value) => (
                  <button
                    key={value}
                    type="button"
                    disabled={disabled}
                    aria-label={`${label}, ${score[side]}. Ajouter ${countLabel(value, 'point')}`}
                    onClick={() => mark(POINT, { side, value })}
                    className={cn(
                      'min-h-14 flex-1 rounded-[20px] text-xl font-bold',
                      side === 'us' ? 'bg-bg text-foreground' : 'bg-surface2',
                      FOCUS,
                      PRESS,
                    )}
                  >
                    +{value}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <button
              key={side}
              type="button"
              disabled={disabled}
              onClick={() => mark(POINT, side)}
              className={cn(halfClass(side), FOCUS, PRESS)}
            >
              <SideScore label={label} value={String(score[side])} action="Ajouter un but" />
            </button>
          ),
        )}
      </div>
      <HintLine>
        {taps[last]?.side === 'us'
          ? ([['goal', 'J’ai marqué'], ['assist', 'Ma passe']] as const).map(([what, label]) => (
              <button
                key={what}
                type="button"
                aria-pressed={mine === what}
                disabled={disabled}
                onClick={() => mark(MINE, { point: last, what: mine === what ? null : what })}
                className={cn(
                  'min-h-11 rounded-full px-5 text-sm font-semibold disabled:opacity-60',
                  FOCUS,
                  mine === what ? 'bg-(--sport) text-bg' : 'bg-surface',
                )}
              >
                {label}
              </button>
            ))
          : null}
      </HintLine>
    </>
  )
}

const LAST_SECONDS = 10

/** Un signal par changement, et un avant la fin ; rien au retour dans l'app. */
function useRoundSignals(key: string, warning: boolean, paused: boolean) {
  const previous = useRef({ key, warning })
  useEffect(() => {
    const before = previous.current
    previous.current = { key, warning }
    if (paused) return
    if (before.key !== key) {
      void playRestCompleteBeep()
      void vibrate([90, 45, 90])
    } else if (warning && !before.warning) {
      void playRestCountdownBeep(3)
      void vibrate(70)
    }
  }, [key, warning, paused])
}

function RoundsLive({ draft, rules, seconds, startsIn, paused }: LiveProps & { rules: RoundsRules }) {
  const state = draftRounds(draft, rules, seconds)
  const ready = startsIn > 0
  const working = state.phase === 'work' && !ready
  const lastSeconds = working && state.left <= LAST_SECONDS
  useRoundSignals(ready ? 'ready' : `${state.phase}${state.round}`, lastSeconds, paused)

  const title = ready || state.phase === 'prep' ? 'Prépare-toi' : state.phase === 'work' ? `Round ${state.round} sur ${state.total}` : state.phase === 'rest' ? 'Repos' : 'C’est fini'
  const next = ready
    ? `${countLabel(rules.count, 'round')} de ${formatClock(rules.work)}`
    : lastSeconds
      ? 'Dernières secondes'
      : state.phase === 'done'
        ? 'Termine, ou ajoute un round.'
        : working
          ? state.round < state.total
            ? rules.rest > 0 ? `Ensuite, ${restLabel(rules.rest)} de repos` : `Ensuite, round ${state.round + 1}`
            : 'Dernier round'
          : `Ensuite, round ${state.round}`
  const heights = Array.from({ length: state.total }, (_, index) =>
    index < state.finished.length ? 1 : working && index === state.round - 1 ? 1 - state.left / state.length : 0,
  )
  return (
    <div
      className={cn(
        'flex flex-1 flex-col items-center justify-evenly gap-4 rounded-[28px] p-5 text-center',
        working ? 'bg-(--sport) text-bg [--round:var(--bg)]' : 'bg-surface',
      )}
    >
      <p className="text-[28px] font-bold leading-tight" aria-live="polite">
        {title}
      </p>
      <div>
        <p className="text-[clamp(72px,25vw,100px)] font-bold leading-none tracking-[-0.045em]">
          {ready ? startsIn : state.phase === 'done' ? state.finished.length : formatClock(state.left)}
        </p>
        <p className="mt-3 text-base font-semibold">{next}</p>
      </div>
      <svg viewBox="0 0 100 30" className="block max-h-24 w-full" aria-hidden>
        <RoundColumns heights={heights} />
      </svg>
    </div>
  )
}

export function Live(props: LiveProps) {
  const rules = draftRules(props.draft)
  const disabled = props.paused || props.startsIn > 0
  if (rules.kind === 'rounds') return <RoundsLive {...props} rules={rules} />
  return rules.kind === 'goals' ? (
    <GoalsLive {...props} rules={rules} disabled={disabled} />
  ) : (
    <SetsLive {...props} rules={rules} disabled={disabled} />
  )
}

export function LiveAction({ draft, seconds, startsIn, paused, mark, undoMark }: LiveProps) {
  const rules = draftRules(draft)
  if (rules.kind === 'rounds') {
    const { phase } = draftRounds(draft, rules, seconds)
    const disabled = paused || startsIn > 0
    return phase === 'done' ? (
      <LiveActionButton disabled={disabled} onClick={() => mark(EXTRA)}>
        Encore un round
      </LiveActionButton>
    ) : (
      <LiveActionButton disabled={disabled} onClick={() => mark(SKIP)}>
        {phase === 'work' ? 'Finir ce round' : 'Reprendre'}
      </LiveActionButton>
    )
  }
  const last = draftTaps(draft).length - 1
  function undo() {
    // La part de l'athlète part avec le but qu'elle décrit.
    for (const { value } of activityMarks(draft.events, MINE)) {
      if ((value as { point?: unknown } | undefined)?.point === last) undoMark(MINE)
    }
    undoMark(POINT)
  }
  return (
    <Button
      type="button"
      variant="soft"
      className="h-[76px] w-full rounded-[38px] bg-surface text-lg font-bold"
      disabled={last < 0}
      onClick={undo}
    >
      Annuler
    </Button>
  )
}

/* ------------------------------------------------------------------ Terminer */

function NumberField({ label, value, onChange, hideLabel }: { label: string; value: string; onChange: (value: string) => void; hideLabel?: boolean }) {
  const id = useId()
  return (
    <div className="min-w-0 flex-1 space-y-1.5">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'block text-sm text-text2'}>
        {label}
      </label>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        maxLength={3}
        className="px-2 text-center"
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))}
      />
    </div>
  )
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId()
  return (
    <div className="min-w-0 flex-1 space-y-1.5">
      <label htmlFor={id} className="block text-sm text-text2">
        {label}
      </label>
      <Input id={id} autoComplete="off" maxLength={MAX_NAME} className="px-3" value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}

function Chips<T extends string>({ title, options, value, onChange }: {
  title: string
  options: Record<T, string>
  value: T | null
  onChange: (value: T | null) => void
}) {
  return (
    <fieldset>
      <legend className="text-base font-bold">
        {title} <span className="text-sm font-normal text-text2">(facultatif)</span>
      </legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {(Object.entries(options) as Array<[T, string]>).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === value}
            onClick={() => onChange(key === value ? null : key)}
            className={cn('min-h-11 rounded-full px-4 text-sm font-semibold', FOCUS, key === value ? 'bg-(--sport) text-bg' : 'bg-surface2')}
          >
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function Fields({ fields, onChange, sportKey, draft }: FieldsProps) {
  const context = { sportKey, draft }
  const rules = draft ? draftRules(draft) : readRules(sportKey, null)
  const input = matchFields(fields, context)
  const isSets = rules.kind === 'sets' || rules.kind === 'rally'
  const error = matchFieldsError(fields, context)
  const setCell = (row: number, cell: 0 | 1, value: string) =>
    onChange({ score: input.score.map((pair, index) => (index !== row ? pair : cell === 0 ? [value, pair[1]] : [pair[0], value])) })

  return (
    <div className="space-y-5">
      {rules.kind === 'rounds' ? (
        <>
          <div className="max-w-32">
            <NumberField label="Rounds" value={input.rounds} onChange={(rounds) => onChange({ rounds })} />
          </div>
          <Chips title="C’était" options={BOUT_TYPES} value={input.type} onChange={(type) => onChange({ type })} />
          {input.type === 'fight' ? (
            <Chips title="Résultat" options={RESULT_LABELS} value={input.result} onChange={(result) => onChange({ result })} />
          ) : null}
        </>
      ) : (
        <fieldset>
          <legend className="text-base font-bold">
            Score <span className="text-sm font-normal text-text2">(facultatif)</span>
          </legend>
          <div className="mt-2 grid grid-cols-[48px_minmax(0,1fr)_minmax(0,1fr)] gap-3 text-center text-sm text-text2" aria-hidden>
            <span />
            <span>Nous</span>
            <span>Eux</span>
          </div>
          <div className="mt-1 space-y-2">
            {input.score.map(([us, them], index) => {
              const name = isSets ? `Set ${index + 1}` : 'Final'
              return (
                <div key={index} className="grid grid-cols-[48px_minmax(0,1fr)_minmax(0,1fr)] items-center gap-3">
                  <span className="text-sm text-text2" aria-hidden>
                    {name}
                  </span>
                  <NumberField hideLabel label={`${name}, nous`} value={us} onChange={(value) => setCell(index, 0, value)} />
                  <NumberField hideLabel label={`${name}, eux`} value={them} onChange={(value) => setCell(index, 1, value)} />
                </div>
              )
            })}
          </div>
          {error ? (
            <p role="status" className="mt-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
          {isSets && input.score.length < MAX_SETS ? (
            <Button type="button" variant="soft" className="mt-3 w-full bg-surface2" onClick={() => onChange({ score: [...input.score, ['', '']] })}>
              Ajouter un set
            </Button>
          ) : null}
        </fieldset>
      )}

      {rules.kind === 'goals' ? (
        <fieldset>
          <legend className="text-base font-bold">
            Toi <span className="text-sm font-normal text-text2">(facultatif)</span>
          </legend>
          <div className="mt-2 flex gap-3">
            <NumberField label={mineLabel('goal', rules)} value={input.goals} onChange={(goals) => onChange({ goals })} />
            <NumberField label={mineLabel('assist', rules)} value={input.assists} onChange={(assists) => onChange({ assists })} />
          </div>
        </fieldset>
      ) : null}

      <div className="flex gap-3">
        <TextField label="Avec" value={input.partner} onChange={(partner) => onChange({ partner })} />
        <TextField label="Contre" value={input.against} onChange={(against) => onChange({ against })} />
      </div>
    </div>
  )
}

const mineLabel = (what: Mine, rules: GoalsRules) => (what === 'assist' ? 'Passes' : rules.values.length > 1 ? 'Points' : 'Buts')

/* --------------------------------------------------------------------- Récap */

export function Headline({ activity }: RecapProps) {
  const match = readMatch(activity)
  const score = scoreText(match)
  if (!score) {
    return (
      <div className="w-[200px]">
        <MatchFilm match={match} />
      </div>
    )
  }
  const line = [
    match.type ? BOUT_TYPES[match.type] : null,
    resultText(match),
    match.partner ? `avec ${match.partner}` : null,
    match.against ? `contre ${match.against}` : null,
  ].filter(Boolean)
  const long = score.length > 12
  return (
    <div className="w-full text-center">
      <p className={cn('font-bold leading-[1.05] tracking-[-0.03em] [text-wrap:balance]', long ? 'text-[40px]' : 'text-[60px]')}>{score}</p>
      {line.length > 0 ? <p className="mt-3 text-lg font-semibold [overflow-wrap:anywhere]">{line.join(' ')}</p> : null}
    </div>
  )
}

function Facts({ facts }: { facts: ReadonlyArray<readonly [string, string]> }) {
  if (facts.length === 0) return null
  return (
    <dl className="divide-y divide-line rounded-[20px] bg-surface px-5 py-2">
      {facts.map(([label, value]) => (
        <div key={label} className="flex min-h-11 items-center justify-between gap-4">
          <dt className="text-sm text-text2">{label}</dt>
          <dd className="font-bold">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

const FILM_CAPTIONS = {
  sets: 'En haut vos jeux, en bas les leurs.',
  rally: 'Au-dessus de la ligne, vous meniez.',
  goals: 'En haut vous marquez, en bas eux.',
} as const
const LETTERS: Record<MatchResult, string> = { win: 'V', loss: 'D', draw: 'N' }

export function Recap({ activity, previous }: RecapProps) {
  const match = readMatch(activity)
  const { rules, points } = match
  const facts: Array<readonly [string, string]> = []
  if (rules.kind === 'rounds') {
    const total = match.roundSeconds.reduce((sum, value) => sum + value, 0)
    if (total > 0) facts.push(['Temps de combat', formatClock(total)])
    if (match.roundSeconds.length > 1) facts.push(['Repos prévu', restLabel(rules.rest)])
  } else if (rules.kind === 'goals') {
    if (match.goals > 0) facts.push([`Tes ${mineLabel('goal', rules).toLowerCase()}`, String(match.goals)])
    if (match.assists > 0) facts.push(['Tes passes', String(match.assists)])
  } else if (points.length > 0) {
    const { units, breaks } = playMatch(rules, points)
    const sides = units.map(({ side }) => side)
    const streak = longestStreak(sides, 'us')
    facts.push(['Ta plus longue série', rules.kind === 'sets' ? countLabel(streak, 'jeu', 'jeux') : countLabel(streak, 'point')])
    if (breaks) facts.push(['Breaks', `${breaks.us} contre ${breaks.them}`])
    if (rules.kind === 'rally') {
      facts.push(['Points gagnés', `${Math.round((sides.filter((side) => side === 'us').length / sides.length) * 100)} %`])
    }
  }
  const form = matchForm(activity, previous)
  const wins = form.recent.filter((result) => result === 'win').length
  return (
    <>
      {rules.kind === 'rounds' ? (
        match.roundSeconds.length > 0 ? (
          <RecapCard title="Tes rounds">
            <MatchFilm match={match} />
          </RecapCard>
        ) : null
      ) : points.length > 0 ? (
        <RecapCard title="Le film du match">
          <MatchFilm match={match} />
          <p className="mt-3 text-sm text-text2">
            {FILM_CAPTIONS[rules.kind]}
            {isCorrected(match) ? ' Le score a été corrigé à la fin.' : ''}
          </p>
        </RecapCard>
      ) : null}
      <Facts facts={facts} />
      {form.recent.length > 1 ? (
        <RecapCard title={`${countLabel(wins, 'victoire')} sur tes ${form.recent.length} derniers matchs`}>
          <ol className="flex gap-2">
            {form.recent.map((result, index) => (
              <li
                key={index}
                className={cn('grid size-9 place-items-center rounded-full text-sm font-bold', result === 'win' ? 'bg-(--sport) text-bg' : 'bg-surface2')}
              >
                <span aria-hidden>{LETTERS[result]}</span>
                <span className="sr-only">{RESULT_LABELS[result]}</span>
              </li>
            ))}
          </ol>
          {form.against ? (
            <p className="mt-3 text-sm text-text2 [overflow-wrap:anywhere]">
              Contre {form.against.name} : {countLabel(form.against.wins, 'victoire')}, {countLabel(form.against.losses, 'défaite')}
            </p>
          ) : null}
        </RecapCard>
      ) : null}
    </>
  )
}
