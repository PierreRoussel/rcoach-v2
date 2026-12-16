import { create } from 'zustand'

/**
 * P2-08 — confirmation in-app (AlertDialog du design system) appelable hors React :
 * `requestConfirm(...)` renvoie une promesse résolue par <GlobalConfirmDialog />.
 */
export type ConfirmRequest = {
  title: string
  description: string
  confirmLabel: string
  cancelLabel: string
  destructive: boolean
}

type ConfirmState = {
  request: ConfirmRequest | null
  resolve: ((value: boolean) => void) | null
  open: (request: ConfirmRequest) => Promise<boolean>
  settle: (value: boolean) => void
}

export const useConfirmStore = create<ConfirmState>((set, get) => ({
  request: null,
  resolve: null,
  open: (request) =>
    new Promise<boolean>((resolve) => {
      // Une demande en attente est refusée si une nouvelle arrive.
      get().resolve?.(false)
      set({ request, resolve })
    }),
  settle: (value) => {
    const { resolve } = get()
    set({ request: null, resolve: null })
    resolve?.(value)
  },
}))

export function requestConfirm(request: Partial<ConfirmRequest> & { description: string }) {
  return useConfirmStore.getState().open({
    title: request.title ?? 'Confirmer',
    description: request.description,
    confirmLabel: request.confirmLabel ?? 'Confirmer',
    cancelLabel: request.cancelLabel ?? 'Annuler',
    destructive: request.destructive ?? false,
  })
}
