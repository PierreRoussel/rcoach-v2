import type { ComponentProps, ReactNode } from 'react'

import { SAFE_AREA_BOTTOM } from '@/lib/workout/fab-layout'
import { cn } from '@/lib/utils'

import './simple-view.css'

const R = 88

/** Panneau de chrono en couleur : vert au repos, orange à l'effort. */
export function TimerPanel({ tone, label, title, value, ratio, children }: { tone: 'rest' | 'work'; label: string; title: string; value: string; ratio: number; children: ReactNode }) {
  return (
    <div role="region" aria-label={label} className={cn('sticky bottom-0 z-20 rounded-t-[32px] px-5 pt-5', tone === 'rest' ? 'simple-rest' : 'simple-work')} style={{ paddingBottom: `calc(20px + ${SAFE_AREA_BOTTOM})` }}>
      <div className="simple-ring relative mx-auto">
        <svg viewBox="0 0 200 200" className="size-full -rotate-90" aria-hidden>
          <circle cx="100" cy="100" r={R} fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="12" />
          <circle
            cx="100" cy="100" r={R} fill="none" stroke="currentColor" strokeWidth="12" strokeLinecap="round"
            strokeDasharray={2 * Math.PI * R}
            strokeDashoffset={2 * Math.PI * R * (1 - Math.max(0, Math.min(1, ratio)))}
            className="simple-ring-progress transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <p className="simple-ring-value font-bold leading-none tracking-[-0.04em] tabular-nums">{value}</p>
          <p className="mt-1 text-sm font-semibold">{title}</p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-center gap-3">{children}</div>
    </div>
  )
}

export function PanelButton({ round, className, ...props }: ComponentProps<'button'> & { round?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        'flex h-14 items-center justify-center gap-2 rounded-full font-bold disabled:opacity-60',
        round ? 'simple-panel-round w-16 shrink-0 text-[15px] tabular-nums' : 'simple-panel-action flex-1 text-base',
        'transition-transform active:scale-[0.97] motion-reduce:active:scale-100 outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus', className,
      )}
      {...props}
    />
  )
}

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.max(0, seconds) % 60).padStart(2, '0')}`
