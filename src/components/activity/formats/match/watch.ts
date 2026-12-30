import { draftRounds, draftRules, draftTaps, EXTRA, POINT, SKIP, sumTaps, undoPoint } from '@/components/activity/formats/match/logic'
import { isSide, playMatch, type Side } from '@/components/activity/formats/match/rules'
import type { WatchFormat } from '@/components/activity/watch'

const SIDES: ReadonlyArray<readonly [Side, string]> = [['us', 'Nous'], ['them', 'Eux']]
const PHASES = { prep: 'Prépare-toi', rest: 'Repos', done: 'C’est fini' } as const

export const matchWatch: WatchFormat = {
  view: ({ draft, seconds }) => {
    const rules = draftRules(draft)
    if (rules.kind === 'rounds') {
      const { phase, round, total, left } = draftRounds(draft, rules, seconds)
      return {
        label: phase === 'work' ? `Round ${round} sur ${total}` : PHASES[phase],
        detail: phase === 'rest' || phase === 'prep' ? `Ensuite, round ${round}` : undefined,
        countdownEnd: phase === 'done' ? undefined : seconds + left,
        actions: [
          phase === 'done'
            ? { id: EXTRA, label: 'Encore un round' }
            : { id: SKIP, label: phase === 'work' ? 'Finir ce round' : 'Reprendre le combat' },
        ],
      }
    }
    const taps = draftTaps(draft)
    const undo = taps.length > 0 ? [{ id: 'undo', label: 'Annuler le point' }] : []
    if (rules.kind === 'goals') {
      const score = sumTaps(taps)
      const several = rules.values.length > 1
      return {
        value: `${score.us} - ${score.them}`,
        label: 'Nous - Eux',
        // Par valeur : « Nous +2 » et « Eux +2 » restent côte à côte.
        actions: [
          ...rules.values.flatMap((value) =>
            SIDES.map(([side, label]) => ({ id: `${side}:${value}`, label: several ? `${label} +${value}` : label })),
          ),
          ...undo,
        ],
      }
    }
    const { sets, game, serving, changeEnds } = playMatch(rules, taps.map(({ side }) => side))
    const current = sets.at(-1)!
    const games = `${current.us} - ${current.them}`
    const played = sets.slice(-4, -1).map(({ us, them }) => `${us}-${them}`)
    return {
      value: game ? `${game.us} - ${game.them}` : games,
      label: game ? `Jeux ${games}` : 'Nous - Eux',
      detail:
        [
          changeEnds ? 'Changez de côté' : current.short ? 'Super tie-break' : '',
          serving ? (serving === 'us' ? 'À nous de servir' : 'À eux de servir') : '',
          played.length > 0 ? `Sets ${played.join(' ')}` : '',
        ]
          .filter(Boolean)
          .join(', ') || undefined,
      actions: [...SIDES.map(([side, label]) => ({ id: `${side}:1`, label })), ...undo],
    }
  },
  act: (id, { draft, seconds, mark, undoMark }) => {
    const rules = draftRules(draft)
    if (rules.kind === 'rounds') {
      const { phase } = draftRounds(draft, rules, seconds)
      if (id === (phase === 'done' ? EXTRA : SKIP)) mark(id)
      return
    }
    if (id === 'undo') return undoPoint(draft, undoMark)
    const [side, amount] = id.split(':')
    const value = Number(amount)
    if (!isSide(side)) return
    if (rules.kind !== 'goals') mark(POINT, side)
    else if (rules.values.includes(value)) mark(POINT, rules.values.length > 1 ? { side, value } : side)
  },
}
