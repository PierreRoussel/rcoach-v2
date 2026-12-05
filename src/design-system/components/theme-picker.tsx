import { Check, Crown } from 'lucide-react'
import { Link } from '@tanstack/react-router'

import { Button } from '@/components/ui/button'
import {
  accents,
  accentIds,
  isPremiumAccent,
  type AccentId,
} from '@/design-system/accents'
import { useTheme } from '@/design-system/theme-provider'
import { useEntitlement } from '@/hooks/useSubscription'
import { cn } from '@/lib/utils'

export function ThemePicker() {
  const { accentId, setAccentId } = useTheme()
  const { entitled: hasPremiumThemes } = useEntitlement('premium_themes')

  function handleSelect(next: AccentId) {
    if (isPremiumAccent(next) && !hasPremiumThemes) {
      return
    }
    setAccentId(next)
  }

  const lockedPremium = !hasPremiumThemes

  return (
    <div className="space-y-3">
      <div
        className="grid grid-cols-3 gap-2"
        role="listbox"
        aria-label="Couleur primaire"
      >
        {accentIds.map((id) => {
          const accent = accents[id]
          const isSelected = accentId === id
          const isLocked = isPremiumAccent(id) && !hasPremiumThemes

          return (
            <button
              key={id}
              type="button"
              role="option"
              aria-selected={isSelected}
              aria-label={`${accent.label}${isLocked ? ' (Premium)' : ''}`}
              disabled={isLocked}
              onClick={() => handleSelect(id)}
              className={cn(
                'relative flex flex-col items-center gap-2 rounded-2xl bg-surface2 p-3 text-center transition-transform duration-120',
                'active:scale-[0.97] motion-reduce:active:scale-100',
                'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus',
                isSelected && 'ring-2 ring-brand-accent ring-offset-2 ring-offset-bg',
                isLocked && 'opacity-70',
              )}
            >
              {isLocked ? (
                <span className="absolute right-2 top-2 text-text2" aria-hidden>
                  <Crown className="size-3.5" />
                </span>
              ) : null}
              <span
                className="flex size-10 items-center justify-center rounded-full"
                style={{ backgroundColor: accent.preview }}
                aria-hidden
              >
                {isSelected ? (
                  <Check className="size-4 text-cta-fg" strokeWidth={2.5} />
                ) : null}
              </span>
              <span className="text-xs font-bold text-foreground">{accent.label}</span>
            </button>
          )
        })}
      </div>

      {lockedPremium ? (
        <Button variant="soft" className="w-full" asChild>
          <Link to="/app/premium">
            <Crown className="size-4" aria-hidden />
            Débloquer les couleurs Premium
          </Link>
        </Button>
      ) : null}
    </div>
  )
}

export type { AccentId }
