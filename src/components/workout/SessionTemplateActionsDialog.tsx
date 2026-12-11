import { Copy, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

type SessionTemplateActionsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  templateName: string
  onDuplicate: () => void
  onDelete: () => void
  isDuplicating?: boolean
}

export function SessionTemplateActionsDialog({
  open,
  onOpenChange,
  templateName,
  onDuplicate,
  onDelete,
  isDuplicating = false,
}: SessionTemplateActionsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-4 rounded-[20px] border-0 bg-surface p-5 shadow-none sm:max-w-sm">
        <DialogHeader className="gap-1 text-left">
          <DialogTitle className="text-base font-bold">Actions</DialogTitle>
          <DialogDescription className="text-sm text-text2">
            « {templateName} »
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            variant="soft"
            className="min-h-12 w-full justify-start text-sm font-bold"
            disabled={isDuplicating}
            onClick={onDuplicate}
          >
            <Copy className="size-4" aria-hidden />
            {isDuplicating ? 'Duplication...' : 'Dupliquer'}
          </Button>
          <Button
            type="button"
            variant="soft"
            className="min-h-12 w-full justify-start text-sm font-bold text-destructive"
            disabled={isDuplicating}
            onClick={onDelete}
          >
            <Trash2 className="size-4" aria-hidden />
            Supprimer
          </Button>
          <Button
            type="button"
            variant="soft"
            className="min-h-12 w-full text-sm font-bold"
            disabled={isDuplicating}
            onClick={() => onOpenChange(false)}
          >
            Annuler
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
