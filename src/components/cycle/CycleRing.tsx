import { differenceInCalendarDays, parseISO } from 'date-fns'

import { isInPeriod, keyOf, useCycleView } from '@/lib/cycle/view'

/** Longueur de l'arc tant que la durée de ses cycles est inconnue ; seuls les jours écoulés sont alors dessinés. */
const UNKNOWN_SCALE = 35

/** Collier de perles : un point par jour, ouvert en bas, à la longueur de ses propres cycles, sans nom de phase. */
export function CycleRing() {
  const { day, periods, window, current } = useCycleView()
  const start = periods[0]?.start
  const from = window && start ? differenceInCalendarDays(parseISO(window.from), parseISO(start)) + 1 : null
  const to = window && start ? differenceInCalendarDays(parseISO(window.to), parseISO(start)) + 1 : null
  const count = Math.max(to ?? 0, day ?? 0)
  const scale = to ? count : Math.max(UNKNOWN_SCALE, count)
  // Les perles rétrécissent quand le cycle est long, pour ne jamais se toucher.
  const bead = Math.min(5, (0.34 * ((118 * 280 * Math.PI) / 180)) / (scale - 1))
  return (
    <div className="relative mx-auto w-full max-w-[280px]">
      <svg viewBox="0 0 280 262" className="block w-full" aria-hidden>
        {Array.from({ length: count }, (_, i) => {
          const n = i + 1
          const angle = ((130 + (280 * i) / (scale - 1)) * Math.PI) / 180
          const x = 140 + 118 * Math.cos(angle)
          const y = 140 + 118 * Math.sin(angle)
          const noted = start != null && n <= (day ?? 0) && isInPeriod(periods, keyOf(new Date(parseISO(start).getTime() + i * 86_400_000 + 43_200_000)))
          const estimated = from != null && to != null && n >= from && n <= to
          return (
            <g key={n}>
              {n === day ? <circle cx={x} cy={y} r={bead * 2.2} fill="none" stroke="var(--text)" strokeWidth="2" /> : null}
              <circle
                cx={x}
                cy={y}
                r={noted || n === day ? bead * 1.3 : bead}
                fill={noted ? 'var(--flame)' : estimated ? 'none' : n < (day ?? 0) ? 'var(--line-strong)' : 'var(--surface2)'}
                stroke={estimated ? 'var(--flame)' : 'none'}
                strokeWidth="1.5"
                strokeDasharray={estimated ? '2.4 2' : undefined}
              />
            </g>
          )
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pt-1 text-center">
        <span className="text-[13px] text-text2">{current ? 'Règles en cours' : 'Aujourd’hui'}</span>
        <span className="text-[40px] leading-tight font-bold tracking-[-0.02em]">{day ? `Jour ${day}` : '–'}</span>
        <span className="text-[13px] text-text2">du cycle</span>
      </div>
    </div>
  )
}
