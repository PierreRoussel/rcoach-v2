import type { ComponentProps, SyntheticEvent } from 'react'

function stopPropagation(event: SyntheticEvent) {
  event.stopPropagation()
}

/**
 * Frontière d'événements : les clics et touches des enfants (y compris menus et
 * dialogues portalisés, qui remontent l'arbre React) n'atteignent pas un ancêtre
 * cliquable (carte, ligne de liste, carrousel).
 *
 * Ce n'est pas un contrôle : `role="presentation"` est le cas prévu par jsx-a11y
 * (`no-static-element-interactions`) pour un conteneur qui intercepte des événements
 * remontés de ses enfants interactifs.
 */
export function EventBoundary(props: Omit<ComponentProps<'div'>, 'onClick' | 'onKeyDown' | 'role'>) {
  return <div role="presentation" {...props} onClick={stopPropagation} onKeyDown={stopPropagation} />
}
