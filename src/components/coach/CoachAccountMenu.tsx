import { CircleHelp, LogOut, Menu } from 'lucide-react'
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
import { COACH_HELP_PATH } from '@/lib/help/help-meta'

type CoachAccountMenuProps = {
  name: string | null
  onSignOut: () => void
}

/** Mobile : menu du compte coach (aide, déconnexion), absent de la barre du bas. */
export function CoachAccountMenu({ name, onSignOut }: CoachAccountMenuProps) {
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
