import { Check } from 'lucide-react'
import { useEffect, useMemo, type CSSProperties } from 'react'

import { Button } from '@/components/ui/button'
import { addDays, parseDateKey, toDateKey } from '@/lib/nutrition/dates'
import { cn } from '@/lib/utils'

type NutritionStreakCelebrationOverlayProps = {
  open: boolean
  streak: number
  milestoneMessage: string | null
  onClose: () => void
}

type ConfettiPiece = {
  width: number
  height: number
  radius: number
  tone: 'accent-fill' | 'sage' | 'accent-ui' | 'text3'
  dx: string
  dy: string
  r: string
  delay: string
}

const CONFETTI: ConfettiPiece[] = [
  { width: 8, height: 14, radius: 3, tone: 'accent-fill', dx: '-54px', dy: '78px', r: '-203deg', delay: '0.21s' },
  { width: 9, height: 9, radius: 5, tone: 'sage', dx: '130px', dy: '58px', r: '-221deg', delay: '0.02s' },
  { width: 10, height: 6, radius: 3, tone: 'accent-ui', dx: '-112px', dy: '37px', r: '-210deg', delay: '0.21s' },
  { width: 8, height: 14, radius: 3, tone: 'text3', dx: '91px', dy: '60px', r: '55deg', delay: '0.15s' },
  { width: 9, height: 9, radius: 5, tone: 'accent-fill', dx: '121px', dy: '15px', r: '-92deg', delay: '0.10s' },
  { width: 9, height: 9, radius: 5, tone: 'sage', dx: '-150px', dy: '-55px', r: '-188deg', delay: '0.15s' },
  { width: 8, height: 14, radius: 3, tone: 'accent-ui', dx: '-89px', dy: '-116px', r: '48deg', delay: '0.01s' },
  { width: 10, height: 6, radius: 3, tone: 'text3', dx: '44px', dy: '122px', r: '157deg', delay: '0.08s' },
  { width: 6, height: 12, radius: 3, tone: 'accent-fill', dx: '-125px', dy: '-87px', r: '-113deg', delay: '0.20s' },
  { width: 6, height: 12, radius: 3, tone: 'sage', dx: '-40px', dy: '-130px', r: '28deg', delay: '0.12s' },
  { width: 8, height: 14, radius: 3, tone: 'accent-ui', dx: '-80px', dy: '89px', r: '-180deg', delay: '0.13s' },
  { width: 10, height: 6, radius: 3, tone: 'text3', dx: '69px', dy: '86px', r: '-25deg', delay: '0.01s' },
  { width: 6, height: 12, radius: 3, tone: 'accent-fill', dx: '-84px', dy: '-154px', r: '-66deg', delay: '0.17s' },
  { width: 10, height: 6, radius: 3, tone: 'sage', dx: '-129px', dy: '-98px', r: '-205deg', delay: '0.21s' },
  { width: 8, height: 14, radius: 3, tone: 'accent-ui', dx: '139px', dy: '-65px', r: '-209deg', delay: '0.18s' },
  { width: 10, height: 6, radius: 3, tone: 'text3', dx: '-57px', dy: '110px', r: '-95deg', delay: '0.18s' },
  { width: 10, height: 6, radius: 3, tone: 'accent-fill', dx: '104px', dy: '-100px', r: '-59deg', delay: '0.04s' },
  { width: 6, height: 12, radius: 3, tone: 'sage', dx: '85px', dy: '49px', r: '-174deg', delay: '0.18s' },
]

const TONE_CLASS: Record<ConfettiPiece['tone'], string> = {
  'accent-fill': 'bg-accent-fill',
  sage: 'bg-sage',
  'accent-ui': 'bg-accent-ui',
  text3: 'bg-text3',
}

const WEEK_DAYS = [
  { label: 'L', name: 'Lundi' },
  { label: 'M', name: 'Mardi' },
  { label: 'M', name: 'Mercredi' },
  { label: 'J', name: 'Jeudi' },
  { label: 'V', name: 'Vendredi' },
  { label: 'S', name: 'Samedi' },
  { label: 'D', name: 'Dimanche' },
] as const

const TWINKLES = [
  { left: '67%', top: '28%', size: 26, delay: '0s' },
  { left: '29%', top: '46%', size: 18, delay: '0.7s' },
  { left: '73%', top: '50%', size: 14, delay: '1.2s' },
  { left: '24%', top: '30%', size: 12, delay: '0.4s' },
] as const

function mondayOfWeek(dateKey: string) {
  const date = parseDateKey(dateKey)
  const day = date.getDay()
  const mondayOffset = day === 0 ? -6 : 1 - day
  return addDays(dateKey, mondayOffset)
}

function buildWeekDayStates(streak: number, todayKey: string) {
  const monday = mondayOfWeek(todayKey)
  const streakStart = addDays(todayKey, 1 - Math.max(streak, 1))
  const fillWholeWeek = streak >= 7

  return WEEK_DAYS.map((day, index) => {
    const dateKey = addDays(monday, index)
    const validated =
      fillWholeWeek || (dateKey <= todayKey && dateKey >= streakStart)
    return {
      ...day,
      dateKey,
      validated,
      ariaLabel: `${day.name}, ${validated ? 'validé' : 'à venir'}`,
    }
  })
}

function FlameIcon({ className }: { className?: string }) {
  return (
    <svg
      className={cn('cele-flame', className)}
      width="44"
      height="44"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
    >
      <path d="M12.6 2.2c.3 3-1.2 4.6-2.7 6.2C8.4 10 7 11.7 7 14.3 7 17.6 9.2 20 12 20s5-2.3 5-5.3c0-1.5-.6-2.7-1.4-3.7-.3 1-1 1.7-1.9 2 .5-3.6-.2-7.9-1.1-10.8z" />
    </svg>
  )
}

function Twinkle({
  size,
  className,
  style,
}: {
  size: number
  className?: string
  style?: CSSProperties
}) {
  return (
    <svg
      className={cn('cele-twinkle pointer-events-none absolute text-accent-ui', className)}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
      style={style}
    >
      <path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z" />
    </svg>
  )
}

export function NutritionStreakCelebrationOverlay({
  open,
  streak,
  milestoneMessage,
  onClose,
}: NutritionStreakCelebrationOverlayProps) {
  const todayKey = toDateKey(new Date())
  const weekDays = useMemo(() => buildWeekDayStates(streak, todayKey), [streak, todayKey])

  useEffect(() => {
    if (!open) {
      return
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) {
    return null
  }

  const title = streak > 1 ? 'jours de suite' : 'jour de suite'
  const message =
    milestoneMessage ??
    'Continuez à logger vos repas chaque jour pour maintenir votre série.'

  return (
    <div
      className="fixed inset-0 z-[60] bg-bg text-foreground"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nutrition-streak-celebration-title"
    >
      <div className="relative mx-auto flex h-full w-full max-w-lg flex-col px-5 pb-8 pt-10">
        <div className="relative mx-auto mt-[12%] flex size-[152px] items-center justify-center">
          <div className="pointer-events-none absolute left-1/2 top-1/2 size-0">
            {CONFETTI.map((piece, index) => (
              <span
                key={index}
                className={cn('cele-burst absolute', TONE_CLASS[piece.tone])}
                style={{
                  width: piece.width,
                  height: piece.height,
                  borderRadius: piece.radius,
                  left: -piece.width / 2,
                  top: -piece.height / 2,
                  ['--dx' as string]: piece.dx,
                  ['--dy' as string]: piece.dy,
                  ['--r' as string]: piece.r,
                  animationDelay: piece.delay,
                }}
                aria-hidden
              />
            ))}
          </div>

          <span
            className="pointer-events-none absolute inset-0 rounded-full border-[1.5px] border-dashed border-accent-ui"
            aria-hidden
          />
          <span
            className="cele-pulse pointer-events-none absolute inset-4 rounded-full border-2 border-accent-ui"
            aria-hidden
          />

          <div className="cele-pop relative flex size-[120px] items-center justify-center rounded-full bg-surface2">
            <div className="flex size-[92px] items-center justify-center rounded-full bg-surface text-accent-ui">
              <FlameIcon />
            </div>
          </div>

          {TWINKLES.map((twinkle, index) => (
            <Twinkle
              key={index}
              size={twinkle.size}
              style={{
                left: twinkle.left,
                top: twinkle.top,
                animationDelay: twinkle.delay,
              }}
            />
          ))}
        </div>

        <h1
          id="nutrition-streak-celebration-title"
          className="cele-rise mt-10 text-center font-bold"
          style={{ animationDelay: '0.15s' }}
        >
          <span className="block text-[96px] leading-none tracking-[-0.03em] text-brand-accent tabular-nums">
            {streak}
          </span>
          <span className="mt-1 block text-xl font-bold text-foreground">{title}</span>
        </h1>

        <p
          className="cele-rise mx-auto mt-6 max-w-[280px] text-center text-sm leading-[1.45] text-text2"
          style={{ animationDelay: '0.3s' }}
        >
          {message}
        </p>

        <ul
          className="cele-rise mt-8 flex list-none justify-between px-4"
          aria-label="Cette semaine"
          style={{ animationDelay: '0.45s' }}
        >
          {weekDays.map((day) => (
            <li key={day.dateKey} className="flex flex-col items-center gap-1.5">
              <span
                role="img"
                aria-label={day.ariaLabel}
                className={cn(
                  'flex size-9 items-center justify-center rounded-full text-cta-fg',
                  day.validated ? 'bg-accent-fill' : 'bg-surface2',
                )}
              >
                {day.validated ? (
                  <Check className="size-[18px]" strokeWidth={2.75} aria-hidden />
                ) : null}
              </span>
              <span className="text-xs font-semibold text-text2" aria-hidden>
                {day.label}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-auto pt-8">
          <Button type="button" variant="pill" onClick={onClose}>
            Continuer
          </Button>
        </div>
      </div>
    </div>
  )
}
