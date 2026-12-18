import { cn } from '@/lib/utils'

/** Mention santé des estimations chiffrées (SPEC-LEGAL-004). */
export const ESTIMATE_NOTICE_TEXT = 'Estimation, ne remplace pas l’avis d’un professionnel de santé.'

/**
 * Mention « estimation » placée à côté d'un chiffre calculé (objectif calorique, masse
 * grasse, estimation IA d'un repas, projection de poids) : petite ligne `text3`, sans
 * carte ni icône, pour rester discrète.
 */
export function EstimateNotice({ className }: { className?: string }) {
  return (
    <p role="note" data-testid="estimate-notice" className={cn('text-xs text-text3', className)}>
      {ESTIMATE_NOTICE_TEXT}
    </p>
  )
}
