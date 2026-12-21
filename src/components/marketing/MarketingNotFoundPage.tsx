import { MarketingShell } from '@/components/marketing/MarketingShell'
import { NotFoundContent } from '@/components/marketing/NotFoundContent'

/**
 * 404 du site public avec son en-tête. Le `notFoundComponent` d'une route
 * remplace le composant de cette route : celui de `_marketing` doit donc
 * reposer lui-même le shell.
 */
export function MarketingNotFoundPage() {
  return (
    <MarketingShell>
      <NotFoundContent />
    </MarketingShell>
  )
}
