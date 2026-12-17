import { describe, expect, it } from 'vitest'

import { SessionImportError } from './request.ts'
import { reserveSessionImport, type ImportReservationDeps } from './reservation.ts'

function fakeDb(isPremium = false) {
  const rows: { id: string; status: string }[] = []
  const deps: ImportReservationDeps = {
    readIsPremium: async () => isPremium,
    // Comptage + insertion sans await intermédiaire : équivalent du verrou SQL.
    reserve: async (_userId, _source, _since, limit) => {
      const used = rows.filter((row) => row.status === 'success' || row.status === 'pending').length
      if (used >= limit) return null
      const id = `r${rows.length + 1}`
      rows.push({ id, status: 'pending' })
      return id
    },
    countUsed: async () => rows.filter((row) => row.status === 'success' || row.status === 'pending').length,
    now: () => new Date('2026-12-16T10:00:00Z'),
  }
  return { rows, deps }
}

describe('reserveSessionImport', () => {
  it('deux requêtes concurrentes au dernier crédit : une seule passe', async () => {
    const { deps, rows } = fakeDb(false)
    const results = await Promise.allSettled([
      reserveSessionImport(deps, 'u1', 'text'),
      reserveSessionImport(deps, 'u1', 'text'),
    ])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((result) => result.status === 'rejected') as PromiseRejectedResult
    expect(rejected.reason).toBeInstanceOf(SessionImportError)
    expect((rejected.reason as SessionImportError).statusCode).toBe(429)
    expect(rows).toHaveLength(1)
  })

  it('renvoie le quota avant import et libère le crédit si la réservation échoue', async () => {
    const { deps, rows } = fakeDb(true)
    const reservation = await reserveSessionImport(deps, 'u1', 'image')
    expect(reservation.quota.used).toBe(0)
    rows[0].status = 'error'
    const next = await reserveSessionImport(deps, 'u1', 'image')
    expect(next.quota.used).toBe(0)
  })
})
