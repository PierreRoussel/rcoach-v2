import { SOCIAL_PROOF, socialProofItems, type SocialProofFigures } from '@/content/marketing/social-proof'
import { cn } from '@/lib/utils'

type SocialProofProps = {
  figures?: SocialProofFigures
  className?: string
}

/**
 * Bandeau de preuve sociale (note Google Play, utilisateurs). Rien n'est rendu
 * tant que les chiffres réels ne sont pas renseignés dans `SOCIAL_PROOF`.
 */
export function SocialProof({ figures = SOCIAL_PROOF, className }: SocialProofProps) {
  const items = socialProofItems(figures)
  if (items.length === 0) {
    return null
  }

  return (
    <ul
      className={cn('flex flex-wrap gap-x-6 gap-y-2 text-base text-text2', className)}
      aria-label="Ils utilisent RCoach"
      data-testid="social-proof"
    >
      {items.map((item) => (
        <li key={item.id}>
          <strong className="font-bold tabular-nums text-foreground">{item.value}</strong>{' '}
          {item.label}
        </li>
      ))}
    </ul>
  )
}
