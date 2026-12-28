import { Link } from '@tanstack/react-router'
import { CircleHelp, LogOut, Menu, UserRound } from 'lucide-react'
import { useState } from 'react'

import { StandaloneDocumentLink } from '@/components/legal/StandaloneDocumentLink'
import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { ThemeToggle } from '@/design-system'
import { COACH_HELP_PATH } from '@/lib/help/help-meta'

type CoachAccountMenuProps = {
  name: string | null
  /** Profil sportif du coach, ouvert comme une fiche client. */
  selfId: string | null
  onSignOut: () => void
}

/** Mobile : menu du compte coach (profil, thème, aide, déconnexion), absent de la barre du bas. */
export function CoachAccountMenu({ name, selfId, onSignOut }: CoachAccountMenuProps) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="rounded-xl"
        aria-label="Menu du compte"
        onClick={() => setOpen(true)}
      >
        <Menu className="size-5" />
      </Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="rounded-t-[28px] border-t-0 pb-safe">
          <DrawerHeader className="text-left">
            <DrawerTitle>Mon compte</DrawerTitle>
            <DrawerDescription>{name ? `Connecté en tant que ${name}.` : 'Espace coach.'}</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-2 px-4 pb-6">
            {selfId ? (
              <Button type="button" variant="tonal" className="w-full justify-start" asChild>
                <Link
                  to="/coach/clients/$athleteId"
                  params={{ athleteId: selfId }}
                  onClick={() => setOpen(false)}
                  data-testid="coach-menu-self"
                >
                  <UserRound className="size-4" aria-hidden />
                  Mon profil sportif
                </Link>
              </Button>
            ) : null}
            <div className="flex min-h-12 items-center justify-between rounded-3xl bg-surface2 pr-1 pl-4 text-sm font-semibold">
              Thème
              <ThemeToggle />
            </div>
            <Button type="button" variant="tonal" className="w-full justify-start" asChild>
              <StandaloneDocumentLink path={COACH_HELP_PATH} data-testid="coach-menu-help">
                <CircleHelp className="size-4" aria-hidden />
                Aide
              </StandaloneDocumentLink>
            </Button>
            <Button
              type="button"
              variant="tonal"
              className="w-full justify-start"
              onClick={() => {
                setOpen(false)
                onSignOut()
              }}
            >
              <LogOut className="size-4" />
              Déconnexion
            </Button>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  )
}
