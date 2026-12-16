import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { DEVIATION_REASONS, type DeviationReason } from '@/lib/workout/prescription-deviation'

/** Séance coach : raison du remplacement en un tap (visible par le coach). */
export function DeviationReasonDialog({
  open,
  onSelect,
  onSkip,
}: {
  open: boolean
  onSelect: (reason: DeviationReason) => void
  onSkip: () => void
}) {
  return (
    <Drawer open={open} onOpenChange={(next) => !next && onSkip()}>
      <DrawerContent>
        <DrawerHeader className="text-left">
          <DrawerTitle>Pourquoi ce remplacement ?</DrawerTitle>
          <DrawerDescription>
            Votre coach verra l’écart. Son programme n’est pas modifié.
          </DrawerDescription>
        </DrawerHeader>
        <div className="grid gap-2 px-4 pb-6" data-testid="deviation-reasons">
          {DEVIATION_REASONS.map((reason) => (
            <Button
              key={reason.value}
              type="button"
              variant="soft"
              className="justify-start"
              onClick={() => onSelect(reason.value)}
            >
              {reason.label}
            </Button>
          ))}
          <Button type="button" variant="ghost" onClick={onSkip}>
            Passer
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
