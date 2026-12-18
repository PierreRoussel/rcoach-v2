import { Navigate } from '@tanstack/react-router'

export type SectionHome = '/' | '/app' | '/coach'

export function createSectionNotFoundRedirect(to: SectionHome) {
  return function SectionNotFoundRedirect() {
    return <Navigate to={to} replace />
  }
}
