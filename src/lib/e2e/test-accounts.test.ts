import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  readEnvCoachTestAccount,
  readLocalCoachTestAccount,
  readLocalTestAccount,
} from '../../../e2e/helpers/auth'

const VARIABLES = ['RCOACH_E2E_EMAIL', 'RCOACH_E2E_PASSWORD', 'RCOACH_E2E_COACH_EMAIL', 'RCOACH_E2E_COACH_PASSWORD']
const athlete = { RCOACH_E2E_EMAIL: 'athlete@example.com', RCOACH_E2E_PASSWORD: 'a' }
const coach = { RCOACH_E2E_COACH_EMAIL: ' coach@example.com ', RCOACH_E2E_COACH_PASSWORD: 'c' }

describe('comptes de test e2e', () => {
  let cwd = ''

  beforeEach(() => {
    for (const name of VARIABLES) vi.stubEnv(name, '')
    cwd = mkdtempSync(path.join(tmpdir(), 'rcoach-e2e-'))
    mkdirSync(path.join(cwd, '.local'))
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    rmSync(cwd, { recursive: true, force: true })
  })

  const writeAccountFile = (rows: string[]) =>
    writeFileSync(path.join(cwd, '.local', 'test-account.md'), rows.map((row) => `| ${row} |`).join('\n'))

  it('variables coach, sinon le compte commun, sinon rien', () => {
    expect(readEnvCoachTestAccount({ ...athlete, ...coach })).toEqual({ email: 'coach@example.com', password: 'c' })
    expect(readEnvCoachTestAccount(athlete)).toEqual({ email: 'athlete@example.com', password: 'a' })
    expect(readEnvCoachTestAccount({})).toBeNull()
  })

  it('couple coach incomplet : jamais mélangé avec l’autre compte', () => {
    expect(readEnvCoachTestAccount({ ...athlete, RCOACH_E2E_COACH_EMAIL: 'coach@example.com' })).toEqual({
      email: 'athlete@example.com',
      password: 'a',
    })
  })

  it('l’environnement passe avant le fichier local', () => {
    writeAccountFile(['Email | f@example.com', 'Mot de passe | f'])
    vi.stubEnv('RCOACH_E2E_EMAIL', athlete.RCOACH_E2E_EMAIL)
    vi.stubEnv('RCOACH_E2E_PASSWORD', athlete.RCOACH_E2E_PASSWORD)
    expect(readLocalCoachTestAccount(cwd)?.email).toBe('athlete@example.com')
  })

  it('fichier local : lignes coach, sinon le compte athlète ; absent : null', () => {
    expect(readLocalCoachTestAccount(cwd)).toBeNull()
    writeAccountFile(['Email | f@example.com', 'Mot de passe | f'])
    expect(readLocalCoachTestAccount(cwd)).toEqual({ email: 'f@example.com', password: 'f' })
    writeAccountFile(['Email | f@example.com', 'Mot de passe | f', 'Email coach | k@example.com', 'Mot de passe coach | k'])
    expect(readLocalCoachTestAccount(cwd)).toEqual({ email: 'k@example.com', password: 'k' })
    expect(readLocalTestAccount(cwd)).toEqual({ email: 'f@example.com', password: 'f' })
  })
})
