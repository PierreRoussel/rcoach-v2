import { describe, expect, it } from 'vitest'

import { DONE_PROGRAM_SESSION_MESSAGE, toProgramSessionError } from './program-session-errors'

describe('toProgramSessionError (P1-13)', () => {
  it('traduit le refus serveur', () => {
    expect(
      toProgramSessionError(new Error('database query error: program_session_done: séance déjà réalisée')).message,
    ).toBe(DONE_PROGRAM_SESSION_MESSAGE)
  })
  it('laisse passer les autres erreurs', () => {
    expect(toProgramSessionError(new Error('réseau')).message).toBe('réseau')
  })
})
