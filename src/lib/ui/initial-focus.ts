type Focusable = { focus: (options?: FocusOptions) => void }

/**
 * Handler `onOpenAutoFocus` des modales Radix (dialog, drawer, sheet, plein écran) :
 * place le focus initial sur `target` (champ de saisie principal) au lieu du premier
 * élément focalisable. Remplace l'attribut `autoFocus` (règle `jsx-a11y/no-autofocus`) :
 * le focus n'est déplacé qu'à l'ouverture explicite d'une modale par l'utilisateur.
 * Sans cible montée, Radix garde son comportement par défaut.
 */
export function focusOnOpen(target: { readonly current: Focusable | null }) {
  return (event: Pick<Event, 'preventDefault'>) => {
    const element = target.current
    if (!element) {
      return
    }
    event.preventDefault()
    element.focus()
  }
}
