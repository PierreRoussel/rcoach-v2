import { Crown, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Pill } from '@/design-system'
import {
  consumePremiumHomeCelebrationPending,
  hasPremiumHomeCelebrationPending,
} from '@/lib/subscription/premium-home-celebration'
import { cn } from '@/lib/utils'

const VISIBLE_MS = 3400
const EXIT_MS = 500

export function PremiumHomeWelcomeAnimation() {
  const [phase, setPhase] = useState<'hidden' | 'visible' | 'exit'>(() =>
    typeof window !== 'undefined' && hasPremiumHomeCelebrationPending()
      ? 'visible'
      : 'hidden',
  )

  useEffect(() => {
    if (phase !== 'visible') {
      return
    }

    const exitTimer = window.setTimeout(() => setPhase('exit'), VISIBLE_MS)
    const hideTimer = window.setTimeout(() => {
      consumePremiumHomeCelebrationPending()
      setPhase('hidden')
    }, VISIBLE_MS + EXIT_MS)

    return () => {
      window.clearTimeout(exitTimer)
      window.clearTimeout(hideTimer)
    }
  }, [phase])

  if (phase === 'hidden') {
    return null
  }

  const isExiting = phase === 'exit'

  return (
    <div
      className={cn(
        'pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-5',
        'top-[max(4.75rem,calc(env(safe-area-inset-top)+3.5rem))]',
        'transition-[opacity,transform] duration-500 ease-out',
        phase === 'visible' && 'cele-rise opacity-100',
        isExiting && 'translate-y-[-8px] opacity-0',
      )}
      aria-live="polite"
      aria-label="Bienvenue en Premium"
    >
      <Pill
        tone="solid-primary"
        className={cn('gap-2 px-4 py-2 text-sm', phase === 'visible' && 'cele-pop')}
      >
        <Crown className="size-4" aria-hidden />
        <span className="font-bold">Bienvenue en Premium</span>
        <Sparkles className="size-4" aria-hidden />
      </Pill>
    </div>
  )
}
