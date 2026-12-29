import { toast } from 'sonner'

import { shareClassLink } from '@/lib/group-class/share'
import { groupClassUrl } from '@/lib/group-class/urls'

export function useShareClassLink() {
  return async (title: string, token: string, sessionId?: string) => {
    try {
      const outcome = await shareClassLink(title, groupClassUrl(token, sessionId))
      if (outcome === 'copied') toast('Lien copié.')
    } catch {
      toast.error('Le partage n’a pas abouti. Copiez le lien à la main.')
    }
  }
}
