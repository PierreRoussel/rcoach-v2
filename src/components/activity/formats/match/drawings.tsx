import { playMatch, type Side } from '@/components/activity/formats/match/rules'
import type { ReadMatch } from '@/components/activity/formats/match/logic'

const US = 'var(--sport)'
const THEM = 'var(--line-strong)'
const SET_GAP = 1.2

/** Nos jeux en haut, les leurs en bas, un blanc entre les sets. */
function Bars({ units }: { units: ReadonlyArray<{ side: Side; set: number }> }) {
  const step = 100 / Math.max(units.length + (units.at(-1)?.set ?? 0) * SET_GAP, 10)
  return units.map(({ side, set }, index) => (
    <rect
      key={index}
      x={(index + set * SET_GAP) * step}
      y={side === 'us' ? 0 : 16}
      width={step * 0.78}
      height="14"
      rx={Math.min(1.6, step * 0.3)}
      fill={side === 'us' ? US : THEM}
    />
  ))
}

/** Écart de points : au-dessus de la ligne, nous menons. */
function Lead({ units }: { units: ReadonlyArray<{ side: Side; set: number }> }) {
  const sets: number[][] = []
  for (const { side, set } of units) {
    const leads = (sets[set] ??= [0])
    leads.push(leads.at(-1)! + (side === 'us' ? 1 : -1))
  }
  const gap = 3
  const step = (100 - gap * (sets.length - 1)) / units.length
  const top = Math.max(4, ...sets.flat().map(Math.abs))
  let offset = 0
  return sets.map((leads, index) => {
    const start = offset
    const width = (leads.length - 1) * step
    offset += width + gap
    const area = (sign: 1 | -1) =>
      `M${start} 15` +
      leads.map((lead, point) => `L${(start + point * step).toFixed(2)} ${(15 - (sign * Math.max(0, sign * lead) * 14) / top).toFixed(2)}`).join('') +
      `L${(start + width).toFixed(2)} 15Z`
    return (
      <g key={index}>
        <path d={area(1)} fill={US} />
        <path d={area(-1)} fill={THEM} />
        <path d={`M${start} 15h${width}`} stroke="var(--line)" strokeWidth="0.5" />
      </g>
    )
  })
}

export function RoundColumns({ heights, slots = heights.length }: { heights: readonly number[]; slots?: number }) {
  const step = 100 / slots
  return heights.map((height, index) => (
    <g key={index}>
      <rect x={index * step} width={step * 0.86} height="30" rx="2" fill="currentColor" opacity="0.16" />
      {height > 0 ? (
        <rect x={index * step} y={30 * (1 - height)} width={step * 0.86} height={30 * height} rx={Math.min(2, 15 * height)} fill="var(--round, var(--sport))" />
      ) : null}
    </g>
  ))
}

/** Sans point compté, un film neutre. */
const PLAIN = [...'uttuuttutuut'].map((letter) => ({ side: letter === 'u' ? ('us' as const) : ('them' as const), set: 0 }))

/** Le film du match, de la vignette d'historique au récap. */
export function MatchFilm({ match }: { match: ReadMatch }) {
  const { rules, points, rounds, roundSeconds, sets } = match
  let drawing
  if (rules.kind === 'rounds') {
    const longest = Math.max(rules.work, ...roundSeconds)
    const heights = Array.from({ length: Math.min(30, rounds || 6) }, (_, index) => (roundSeconds[index] ?? longest) / longest)
    drawing = <RoundColumns heights={heights} slots={Math.max(6, heights.length)} />
  } else if (points.length > 0) {
    const units =
      rules.kind === 'goals' ? points.map((side) => ({ side, set: 0 })) : playMatch(rules, points).units
    drawing = rules.kind === 'rally' ? <Lead units={units} /> : <Bars units={units} />
  } else if (sets.length > 0) {
    // Saisi après coup : l'ordre des jeux est inconnu, on montre le poids de chaque set.
    drawing = <SetWeights sets={sets} />
  } else {
    drawing = <Bars units={PLAIN} />
  }
  return (
    <svg viewBox="0 0 100 30" className="block w-full" aria-hidden>
      {drawing}
    </svg>
  )
}

function SetWeights({ sets }: { sets: ReadMatch['sets'] }) {
  const top = Math.max(1, ...sets.flatMap(({ us, them }) => [us, them]))
  const step = 100 / Math.max(sets.length, 3)
  return sets.map(({ us, them }, index) => (
    <g key={index}>
      <rect x={index * step} y={30 - (30 * us) / top} width={step * 0.38} height={(30 * us) / top} rx="1.6" fill={US} />
      <rect x={(index + 0.42) * step} y={30 - (30 * them) / top} width={step * 0.38} height={(30 * them) / top} rx="1.6" fill={THEM} />
    </g>
  ))
}

