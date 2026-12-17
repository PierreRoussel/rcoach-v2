/** P1-13 — message lisible quand le serveur refuse de toucher une séance déjà réalisée. */
export const DONE_PROGRAM_SESSION_MESSAGE =
  'Cette séance a déjà été réalisée par l’athlète : elle ne peut plus être supprimée ni modifiée.'

export function isDoneProgramSessionError(error: unknown) {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  return message.includes('program_session_done')
}

export function toProgramSessionError(error: unknown) {
  return isDoneProgramSessionError(error)
    ? new Error(DONE_PROGRAM_SESSION_MESSAGE)
    : error instanceof Error
      ? error
      : new Error('Action impossible.')
}
