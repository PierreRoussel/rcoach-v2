import { useRouterState } from '@tanstack/react-router'
import { useEffect, useRef, type RefObject } from 'react'

import { selectSettledPathname, shouldFocusMainAfterNavigation } from '@/lib/ui/route-focus'

const RETRY_MS = 120
/** ≈ 1,4 s : le temps qu'une page chargée à la demande affiche son h1. */
const MAX_ATTEMPTS = 12

/**
 * Après un changement de page (une fois la nouvelle page résolue), place le focus sur le titre `h1` de la page,
 * à défaut sur `<main>`, sans défiler : le lecteur d'écran annonce la nouvelle page et
 * la touche Tab repart du contenu plutôt que de la navigation (WCAG 2.4.3).
 * Ne fait rien au premier rendu ni si la page a déjà placé le focus.
 */
export function useFocusMainOnNavigation(mainRef: RefObject<HTMLElement | null>) {
  const pathname = useRouterState({ select: selectSettledPathname })
  const previousPathname = useRef(pathname)

  useEffect(() => {
    if (previousPathname.current === pathname) {
      return
    }
    previousPathname.current = pathname

    // Laisse la page (lazy, autoFocus, PageMeta) se monter avant de décider ; une page
    // chargée à la demande peut afficher son h1 plus tard : on réessaie un court moment.
    let attempts = 0
    let timer = 0

    const tryFocus = () => {
      attempts += 1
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
      if (!heading && attempts < MAX_ATTEMPTS) {
        timer = window.setTimeout(tryFocus, RETRY_MS)
        return
      }
      const target = heading ?? main
      if (!target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1')
      }
      target.focus({ preventScroll: true })
    }

    timer = window.setTimeout(tryFocus, RETRY_MS)
    return () => window.clearTimeout(timer)
  }, [mainRef, pathname])
}
