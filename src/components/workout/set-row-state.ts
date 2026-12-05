import { cn } from '@/lib/utils'

/** État visuel d'une ligne de série (maquette Séance : fait / actif / à faire). */
export type SetRowState = 'done' | 'active' | 'todo'

const focusOutline =
  'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus focus-visible:ring-0'

/** Classes communes aux champs inline d'une ligne de série (Input, trigger reps, trigger RPE). */
export function inlineSetFieldClass(state: SetRowState) {
  return cn(
    'h-11 w-full min-w-0 rounded-xl px-0 text-center font-data text-base tabular-nums shadow-none transition-colors',
    'disabled:cursor-default disabled:opacity-100',
    focusOutline,
    state === 'active'
      ? 'border-[1.5px] border-brand-accent bg-surface2 font-bold text-foreground'
      : cn(
          'border-0 bg-transparent font-semibold',
          state === 'done' ? 'text-text2' : 'text-text3',
        ),
  )
}
