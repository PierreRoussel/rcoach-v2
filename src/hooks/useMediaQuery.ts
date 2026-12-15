import { useCallback, useSyncExternalStore } from 'react'

/** Tailwind default breakpoints (min-width), for components that must swap structure. */
export const BREAKPOINT_QUERIES = {
  md: '(min-width: 768px)',
  lg: '(min-width: 1024px)',
} as const

/**
 * Subscribe to a CSS media query. Prefer Tailwind classes for styling; use this
 * only when the rendered component changes (Dialog ↔ Drawer, inline ↔ sheet).
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query)
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    },
    [query],
  )

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  )
}
