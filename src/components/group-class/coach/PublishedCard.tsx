import { Link } from '@tanstack/react-router'
import { Check, Copy, ExternalLink, Share2 } from 'lucide-react'
import { useState } from 'react'

import { StatusHero } from '@/components/group-class/class-ui'
import { CoachInviteButton } from '@/components/group-class/coach/CoachInviteButton'
import { Button } from '@/components/ui/button'
import { useCoachGroupClass } from '@/hooks/useCoachGroupClasses'
import { useShareClassLink } from '@/hooks/useShareClassLink'
import { groupClassUrl, shortUrl } from '@/lib/group-class/urls'

export function PublishedCard({
  classId,
  title,
  token,
  summary,
  clientsOnly,
  guests,
}: {
  classId: string
  title: string
  token: string
  summary: string
  clientsOnly: boolean
  /** Live ouvert aux personnes sans compte. */
  guests: boolean
}) {
  const [copied, setCopied] = useState(false)
  const share = useShareClassLink()
  const url = groupClassUrl(token)
  // L'invitation porte sur la première date : elle apparaît dès que le cours publié est relu.
  const sessions = useCoachGroupClass(classId).data?.sessions ?? []
  const first = [...sessions].sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0]

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-[560px] flex-col gap-3.5 rounded-[20px] bg-surface p-5">
      <StatusHero icon={Check} title="Votre cours est publié">
        {summary}
      </StatusHero>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="class-link" className="text-sm font-semibold">
          Lien à partager
        </label>
        <div className="flex h-[52px] items-center rounded-2xl border border-line-strong pl-4">
          <input
            id="class-link"
            readOnly
            value={shortUrl(url)}
            onFocus={(event) => event.target.select()}
            className="min-w-0 flex-1 truncate bg-transparent text-base font-semibold outline-none"
          />
          <Button
            variant="ghost"
            size="icon"
            className="mr-1 bg-surface2"
            aria-label={copied ? 'Lien copié' : 'Copier le lien'}
            onClick={() => void copy()}
          >
            {copied ? <Check className="size-5" aria-hidden /> : <Copy className="size-5" aria-hidden />}
          </Button>
        </div>
        <p className="text-[13px] text-text2" role="status">
          {copied
            ? 'Lien copié.'
            : clientsOnly
              ? 'Seuls vos clients actifs peuvent réserver avec ce lien.'
              : guests
                ? 'Toute personne qui a ce lien peut réserver, sans compte à créer.'
                : 'Toute personne qui a ce lien peut réserver, avec un compte RCoach gratuit.'}
        </p>
      </div>
      <Button variant="pill" onClick={() => void share(title, token)}>
        <Share2 className="size-5" aria-hidden />
        Partager le lien
      </Button>
      {first ? <CoachInviteButton session={first} title={title} token={token} /> : null}
      <Button variant="tonal" asChild>
        <Link to="/cours/$token" params={{ token }}>
          <ExternalLink className="size-[18px]" aria-hidden />
          Voir la page publique
        </Link>
      </Button>
      <Button variant="ghost" asChild>
        <Link to="/coach/classes">Aller au calendrier</Link>
      </Button>
    </section>
  )
}
