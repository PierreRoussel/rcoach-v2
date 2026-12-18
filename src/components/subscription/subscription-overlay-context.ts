import { createContext, useContext } from 'react'

export type OverlayKind = 'expired' | 'j2' | 'j5' | null

export const SubscriptionOverlayContext = createContext<OverlayKind>(null)

export function useSubscriptionOverlay(): OverlayKind {
  return useContext(SubscriptionOverlayContext)
}
