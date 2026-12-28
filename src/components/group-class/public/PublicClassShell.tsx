import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { PersonAvatar } from '@/components/group-class/class-ui'
import { Button } from '@/components/ui/button'
import { BrandLogo } from '@/design-system'
import { useMyProfile } from '@/hooks/useProfile'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** Page ouverte par un lien partagé : hors de l'app, avec ou sans compte. */
export function PublicClassShell({
  returnTo,
  dock,
  children,
}: {
  returnTo: string
  dock?: ReactNode
  children: ReactNode
}) {
  const { isAuthenticated } = useAuth()
  const { data: profile } = useMyProfile()
  const name = profile?.display_name?.trim() || 'Mon compte'
  return (
    <div className="flex min-h-svh flex-col bg-background pt-[env(safe-area-inset-top)]">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 w-full max-w-[560px] items-center justify-between gap-3 px-5">
          <Link
            to={isAuthenticated ? '/app' : '/'}
            className="flex min-h-11 items-center gap-2 rounded-xl text-base font-bold outline-none focus-visible:outline-3 focus-visible:outline-focus"
          >
            <BrandLogo compact />
            <span aria-hidden>RCoach</span>
          </Link>
          {isAuthenticated ? (
            <Link
              to="/app/planning"
              search={{ filtre: 'cours' }}
              className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-full outline-none focus-visible:outline-3 focus-visible:outline-focus"
            >
              <span className="truncate text-[13px] text-text2">{name}</span>
              <span className="sr-only">, ouvrir mon planning</span>
              <PersonAvatar name={name} />
            </Link>
          ) : (
            <Button variant="tonal" size="sm" asChild>
              <Link to="/auth/login" search={{ returnTo }}>
                Se connecter
              </Link>
            </Button>
          )}
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col gap-4 px-5 py-5">{children}</main>
      {dock ? (
        <div className="sticky bottom-0 bg-background">
          <div className="mx-auto flex w-full max-w-[560px] flex-col gap-2.5 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {dock}
          </div>
        </div>
      ) : null}
    </div>
  )
}
