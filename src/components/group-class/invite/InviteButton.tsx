import { Sparkles } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'

import { Button } from '@/components/ui/button'
import type { ClassInvite } from '@/lib/group-class/invite'

const InviteDrawer = lazy(() =>
  import('@/components/group-class/invite/InviteDrawer').then((module) => ({ default: module.InviteDrawer })),
)

export function InviteButton({ invite, className }: { invite: ClassInvite; className?: string }) {
  const [open, setOpen] = useState(false)
  /** Monté au premier appui, puis gardé pour l'animation de fermeture. */
  const [mounted, setMounted] = useState(false)
  return (
    <>
      <Button
        variant="tonal"
        className={className}
        onClick={() => {
          setMounted(true)
          setOpen(true)
        }}
      >
        <Sparkles className="size-[18px]" aria-hidden />
        {invite.from === 'coach' ? 'Créer une invitation' : 'Inviter des amis'}
      </Button>
      {mounted ? (
        <Suspense fallback={null}>
          <InviteDrawer invite={invite} open={open} onOpenChange={setOpen} />
        </Suspense>
      ) : null}
    </>
  )
}
