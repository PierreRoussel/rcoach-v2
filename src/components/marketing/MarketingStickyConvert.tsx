import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import { PlayStoreLink } from '@/components/marketing/PlayStoreLink'
import { Button } from '@/components/ui/button'
import { useAuthEntrySearch } from '@/hooks/useAuthEntrySearch'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { cn } from '@/lib/utils'

/**
 * Barre fixe mobile : garde le CTA visible après le fold pour convertir.
 */
export function MarketingStickyConvert() {
  const { isAuthenticated } = useAuth()
  const [visible, setVisible] = useState(false)
  const authSearch = useAuthEntrySearch()

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 420)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  if (isAuthenticated) {
    return null
  }

  return (
    <div
      className={cn(
        'marketing-sticky-convert md:hidden',
        'transition-[transform,opacity] duration-300',
        visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-full opacity-0',
      )}
      // Masquée : hors de l'arbre d'accessibilité et du parcours clavier (pas de lien
      // focalisable sous aria-hidden).
      inert={!visible}
    >
      <div className="mx-auto flex max-w-lg gap-2">
        <Button variant="pill" className="h-12 min-w-0 flex-1 text-sm" asChild>
          <Link to="/auth/register" search={authSearch}>Commencer gratuit</Link>
        </Button>
        <PlayStoreLink className="h-12 min-w-0 flex-1 px-3" />
      </div>
    </div>
  )
}
