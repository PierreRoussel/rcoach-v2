import { useRouterState } from '@tanstack/react-router'
import { useEffect, useRef, type RefObject } from 'react'

import { shouldFocusMainAfterNavigation } from '@/lib/ui/route-focus'

/**
 * Après un changement de page (pathname), place le focus sur le titre `h1` de la page,
 * à défaut sur `<main>`, sans défiler : le lecteur d'écran annonce la nouvelle page et
 * la touche Tab repart du contenu plutôt que de la navigation (WCAG 2.4.3).
 * Ne fait rien au premier rendu ni si la page a déjà placé le focus.
 */
export function useFocusMainOnNavigation(mainRef: RefObject<HTMLElement | null>) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const previousPathname = useRef(pathname)

  useEffect(() => {
    if (previousPathname.current === pathname) {
      return
    }
    previousPathname.current = pathname

    // Laisse la page (lazy, autoFocus, PageMeta) se monter avant de décider.
    const timer = window.setTimeout(() => {
      const main = mainRef.current
      if (!main) {
        return
      }
      const active = document.activeElement
      const activeInOverlay =
        active instanceof Element && active.closest('[role="dialog"], [role="alertdialog"]') != null
      if (
        !shouldFocusMainAfterNavigation({
          activeElement: active,
          main,
          body: document.body,
          activeInOverlay,
        })
      ) {
        return
      }
      const heading = main.querySelector<HTMLElement>('h1')
      const target = heading ?? main
      if (!target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1')
      }
      target.focus({ preventScroll: true })
    }, 120)

    return () => window.clearTimeout(timer)
  }, [mainRef, pathname])
}
