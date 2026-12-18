import { cn } from '@/lib/utils'

/**
 * Fond cliquable d'un overlay plein écran maison (`role="dialog"`) : ferme l'overlay au
 * clic ou au toucher hors du contenu. Bouton dédié plutôt qu'un `onClick` sur le
 * conteneur (le contenu n'a plus à stopper la propagation).
 *
 * Hors tabulation et masqué aux lecteurs d'écran : au clavier et en lecture vocale, on
 * ferme par Échap ou par le bouton explicite de l'overlay. À placer en premier enfant
 * du conteneur, le contenu en `relative` par-dessus.
 */
export function OverlayBackdropButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      onClick={onClick}
      className={cn('absolute inset-0 cursor-default', className)}
    />
  )
}
