import { useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { normalizeProposedFoodName } from '@/lib/nutrition/parse-portion-grams'
import { describeActionError } from '@/lib/ui/query-error'
import { focusOnOpen } from '@/lib/ui/initial-focus'

type FoodRenameProposalDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentName: string
  onConfirm: (proposedName: string) => Promise<void>
  isPending?: boolean
}

export function FoodRenameProposalDialog({
  open,
  onOpenChange,
  currentName,
  onConfirm,
  isPending = false,
}: FoodRenameProposalDialogProps) {
  const nameInputRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(currentName)
  const [error, setError] = useState<string | null>(null)

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setName(currentName)
      setError(null)
    }
    onOpenChange(nextOpen)
  }

  async function handleConfirm() {
    const normalized = normalizeProposedFoodName(name)
    if (!normalized) {
      setError('Indiquez un nom proposé.')
      return
    }

    if (normalized === normalizeProposedFoodName(currentName)) {
      setError('Le nom proposé est identique au nom actuel.')
      return
    }

    setError(null)
    try {
      await onConfirm(normalized)
      handleOpenChange(false)
    } catch (confirmError) {
      setError(
        describeActionError(confirmError, 'Impossible d’envoyer la proposition.'),
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent onOpenAutoFocus={focusOnOpen(nameInputRef)} className="rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-display font-black">Proposer un renommage</DialogTitle>
          <DialogDescription>
            Votre proposition sera examinée par un coach avant d’être appliquée au produit.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="proposedFoodName">Nouveau nom</Label>
          <Input
            id="proposedFoodName"
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                void handleConfirm()
              }
            }}
            ref={nameInputRef}
          />
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <DialogFooter className="flex-col gap-2 sm:flex-col sm:justify-stretch">
          <Button
            variant="pill"
            onClick={() => void handleConfirm()}
            disabled={isPending}
          >
            {isPending ? 'Envoi…' : 'Envoyer la proposition'}
          </Button>
          <Button variant="soft" onClick={() => handleOpenChange(false)}>
            Annuler
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
