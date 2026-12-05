import { useMemo } from 'react'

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
  /** Sous-titre fixe maquette (Séances / Planning). */
  subtitle?: string
}

/** En-tête avatar + « Salut {prénom} » — maquettes SéancesCatalogue / Calendrier. */
export function AthleteGreetingHeader({
  displayName,
  subtitle = 'Tes stats te remercient déjà.',
}: AthleteGreetingHeaderProps) {
  const firstName = useMemo(() => getFirstName(displayName), [displayName])
  const initial = useMemo(
    () => getFirstName(displayName).charAt(0).toUpperCase(),
    [displayName],
  )

  return (
    <div className="flex items-center gap-3">
      <div
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface2 text-base font-bold text-brand-accent"
        aria-hidden
      >
        {initial}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-base font-bold">Salut {firstName}</div>
        <div className="truncate text-[13px] text-text2">{subtitle}</div>
      </div>
    </div>
  )
}
