import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { formatClock } from '@/lib/activity/format'

/** Le chiffre qu'on lit en plein effort. */
export function BigNumber({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="text-center">
      <p className="text-[clamp(72px,27vw,108px)] font-bold leading-none tracking-[-0.045em]">{value}</p>
      <p className="mt-2 text-base font-semibold text-text2">{label}</p>
    </div>
  )
}

export function LiveDuration({ seconds }: { seconds: number }) {
  return <BigNumber value={formatClock(seconds)} label="Durée" />
}

export function LiveActionButton({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <Button
      type="button"
      variant="pill"
      className="h-[76px] rounded-[38px] px-3 text-lg"
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

export function RecapCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-[20px] bg-surface p-5">
      <h2 className="text-base font-bold">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  )
}
