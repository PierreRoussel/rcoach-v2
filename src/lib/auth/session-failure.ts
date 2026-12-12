/** Auth/session failures that should redirect to login instead of the route error UI. */
export function isAuthSessionFailure(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase()

  return (
    message.includes('session expirée') ||
    message.includes('reconnectez-vous') ||
    message.includes('unauthorized') ||
    message.includes('not authenticated') ||
    message.includes('invalid-refresh-token') ||
    message.includes('invalid refresh token') ||
    message.includes('jwt expired') ||
    message.includes('could not verify jwt') ||
    message.includes('malformed jwt') ||
    message.includes('access denied')
  )
}
