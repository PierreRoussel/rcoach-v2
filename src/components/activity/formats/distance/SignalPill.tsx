import { cn } from '@/lib/utils'

const LABELS = {
  searching: 'Recherche du GPS',
  ready: 'GPS prêt',
  on: 'GPS',
  lost: 'Signal perdu',
  off: 'Localisation coupée',
  stopped: 'GPS arrêté',
} as const

export type SignalState = keyof typeof LABELS

export function SignalPill({ state, className }: { state: SignalState; className?: string }) {
  const good = state === 'ready' || state === 'on'
  return (
    <p
      role="status"
      className={cn('inline-flex w-fit items-center gap-2 rounded-2xl bg-surface2 px-3 py-1.5 text-sm font-semibold', className)}
    >
      <span
        aria-hidden
        className={cn('size-2 rounded-full', good ? 'bg-(--sport)' : 'border-2 border-(--sport)', state === 'searching' && 'animate-pulse motion-reduce:animate-none')}
      />
      {LABELS[state]}
    </p>
  )
}
