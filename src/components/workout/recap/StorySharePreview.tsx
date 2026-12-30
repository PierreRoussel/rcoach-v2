import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

type StoryTabsProps<Value extends string> = {
  label: string
  value: Value
  options: ReadonlyArray<{ value: Value; label: string; disabled?: boolean }>
  onChange: (value: Value) => void
}

/** Sélecteur de variante d'une story (deux à quatre). */
export function StoryTabs<Value extends string>({
  label,
  value,
  options,
  onChange,
}: StoryTabsProps<Value>) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        'grid w-full max-w-sm shrink-0 gap-1 rounded-full bg-surface2 p-1',
        options.length > 3 ? 'grid-cols-4' : options.length === 3 ? 'grid-cols-3' : 'grid-cols-2',
      )}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          disabled={option.disabled}
          data-testid={`share-story-${option.value}`}
          className={cn(
            'h-11 rounded-full text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
            value === option.value ? 'bg-surface text-foreground' : 'text-text2',
          )}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/**
 * Aperçu entier de la story 360×640 (`shrink-0` : sinon le tiroir l'écrasait et la
 * tronquait), réduit selon la hauteur d'écran pour tenir avec les actions.
 */
export function StoryPreview({ children }: { children: ReactNode }) {
  return (
    <div
      className="shrink-0 overflow-hidden rounded-2xl [--story-scale:0.8] [@media(max-height:779px)]:[--story-scale:0.6] [@media(min-height:780px)_and_(max-height:899px)]:[--story-scale:0.675]"
      style={{
        width: 'calc(360px * var(--story-scale))',
        height: 'calc(640px * var(--story-scale))',
      }}
    >
      <div className="origin-top-left" style={{ transform: 'scale(var(--story-scale))' }}>
        {children}
      </div>
    </div>
  )
}
