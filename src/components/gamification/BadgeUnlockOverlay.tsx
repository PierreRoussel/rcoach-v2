import { useEffect, type CSSProperties } from 'react'

import { BadgeArt } from '@/components/gamification/BadgeArt'
import { BadgeUnlockStat } from '@/components/gamification/BadgeUnlockStat'
import { Button } from '@/components/ui/button'
import type { BadgeDefinition } from '@/lib/gamification/badges'
import { cn } from '@/lib/utils'

type BadgeUnlockOverlayProps = {
  badges: BadgeDefinition[]
  open: boolean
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
]

const TONE_CLASS: Record<ConfettiPiece['tone'], string> = {
  'accent-fill': 'bg-accent-fill',
  sage: 'bg-sage',
  'accent-ui': 'bg-accent-ui',
  text3: 'bg-text3',
}

const TWINKLES = [
  { left: '68%', top: '22%', size: 22, delay: '0s' },
  { left: '26%', top: '38%', size: 16, delay: '0.6s' },
  { left: '74%', top: '48%', size: 12, delay: '1.1s' },
] as const

function Twinkle({
  size,
  style,
}: {
  size: number
  style?: CSSProperties
}) {
  return (
    <svg
      className="cele-twinkle pointer-events-none absolute text-accent-ui"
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

export function BadgeUnlockOverlay({ badges, open, onClose }: BadgeUnlockOverlayProps) {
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

  if (!open || badges.length === 0) {
    return null
  }

  const primary = badges[0]
  const title =
    badges.length > 1
      ? `${badges.length} médailles débloquées`
      : primary.label

  return (
    <div
      className="fixed inset-0 z-[80] bg-bg text-foreground"
      role="dialog"
      aria-modal="true"
      aria-labelledby="badge-unlock-title"
      aria-describedby="badge-unlock-description"
    >
      <div className="relative mx-auto flex h-full w-full max-w-lg flex-col px-5 pb-8 pt-10">
        <div className="relative mx-auto mt-[10%] flex size-[152px] items-center justify-center">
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
            className="cele-pulse pointer-events-none absolute inset-2 rounded-full border-2 border-accent-ui"
            aria-hidden
          />

          <div className="cele-pop relative flex size-[120px] items-center justify-center rounded-full bg-surface2">
            <div className="flex size-[100px] items-center justify-center rounded-full bg-surface">
              <div
                role="img"
                aria-label={`Illustration de la médaille : ${primary.label}`}
                className="flex size-[84px] items-center justify-center overflow-hidden rounded-2xl border-[1.5px] border-dashed border-line-strong text-accent-ui"
              >
                <BadgeArt
                  badgeKey={primary.key}
                  icon={primary.icon}
                  imageClassName="size-[72px]"
                  iconClassName="size-11"
                />
              </div>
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

        <div
          className="cele-rise mt-10 text-center"
          style={{ animationDelay: '0.15s' }}
        >
          <p className="m-0 text-xs font-semibold tracking-[0.12em] text-brand-accent uppercase">
            Nouvelle médaille
          </p>
          <h1
            id="badge-unlock-title"
            className="m-0 mt-2 text-[36px] font-bold leading-[1.1] tracking-[-0.02em]"
          >
            {title}
          </h1>
        </div>

        <p
          id="badge-unlock-description"
          className="cele-rise mx-auto mt-4 max-w-[280px] text-center text-sm leading-[1.45] text-text2"
          style={{ animationDelay: '0.3s' }}
        >
          {primary.description}
        </p>

        <div
          className="cele-rise mt-5 flex justify-center"
          style={{ animationDelay: '0.4s' }}
        >
          <BadgeUnlockStat
            percent={primary.unlock_percent ?? 0}
            centered
            className="rounded-xl bg-surface2 px-2.5 py-1 text-xs font-semibold text-text2"
          />
        </div>

        {badges.length > 1 ? (
          <ul
            className="cele-rise mx-auto mt-5 w-full max-w-xs space-y-2"
            style={{ animationDelay: '0.45s' }}
          >
            {badges.slice(1, 5).map((badge) => (
              <li
                key={badge.key}
                className="flex items-center gap-3 rounded-[12px] bg-surface2 px-3 py-2 text-sm font-semibold"
              >
                <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface text-accent-ui">
                  <BadgeArt
                    badgeKey={badge.key}
                    icon={badge.icon}
                    imageClassName="size-9"
                    iconClassName="size-4"
                  />
                </span>
                <span className="min-w-0 truncate">{badge.label}</span>
              </li>
            ))}
            {badges.length > 5 ? (
              <li className="text-center text-xs text-text2">
                +{badges.length - 5} autre{badges.length - 5 > 1 ? 's' : ''}
              </li>
            ) : null}
          </ul>
        ) : null}

        <div className="mt-auto pt-8">
          <Button type="button" variant="pill" onClick={onClose}>
            Continuer
          </Button>
        </div>
      </div>
    </div>
  )
}
