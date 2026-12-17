import { useMemo } from 'react'

import { ProfileAvatarLink } from '@/components/profile/ProfileAvatarLink'

function getFirstName(displayName: string | null | undefined): string {
  if (!displayName?.trim()) {
    return 'athlète'
  }

  const trimmed = displayName.trim()
  const spaceIndex = trimmed.indexOf(' ')
  return spaceIndex === -1 ? trimmed : trimmed.slice(0, spaceIndex)
}

type AthleteGreetingHeaderProps = {
  displayName?: string | null
  avatarUrl?: string | null
  isPremium?: boolean
  /** Sous-titre fixe maquette (Séances / Planning). */
  subtitle?: string
}

/** En-tête avatar + « Salut {prénom} » — maquettes SéancesCatalogue / Calendrier. */
export function AthleteGreetingHeader({
  displayName,
  avatarUrl,
  isPremium = false,
  subtitle = 'Tes stats te remercient déjà.',
}: AthleteGreetingHeaderProps) {
  const firstName = useMemo(() => getFirstName(displayName), [displayName])

  return (
    <div className="flex items-center gap-3">
      <ProfileAvatarLink
        displayName={displayName?.trim() || 'athlète'}
        avatarUrl={avatarUrl}
        isPremium={isPremium}
        size="lg"
      />
      <div className="min-w-0 flex-1">
        <div className="truncate text-base font-bold">Salut {firstName}</div>
        <div className="truncate text-[13px] text-text2">{subtitle}</div>
      </div>
    </div>
  )
}
