import { describe, expect, it, vi } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'

import { fetchAllPages } from '@/lib/legal/data-export/fetch-export-data'
import { dataExportErrorMessage } from '@/lib/legal/data-export/run-data-export'
import { zipExportFiles } from '@/lib/legal/data-export/zip-export'
import * as operations from '@/lib/graphql/operations'

describe('fetchAllPages', () => {
  it('enchaîne les pages jusqu’à une page incomplète', async () => {
    const source = Array.from({ length: 5 }, (_, index) => index)
    const fetchPage = vi.fn(async (limit: number, offset: number) =>
      source.slice(offset, offset + limit),
    )
    await expect(fetchAllPages(fetchPage, 2)).resolves.toEqual([0, 1, 2, 3, 4])
    expect(fetchPage.mock.calls).toEqual([
      [2, 0],
      [2, 2],
      [2, 4],
    ])
  })

  it('fait une requête de plus quand la dernière page est pleine', async () => {
    const fetchPage = vi.fn(async (_limit: number, offset: number) => (offset === 0 ? [1, 2] : []))
    await expect(fetchAllPages(fetchPage, 2)).resolves.toEqual([1, 2])
    expect(fetchPage).toHaveBeenCalledTimes(2)
  })
})

describe('requêtes d’export', () => {
  it('filtrent toutes sur l’utilisateur appelant (pas les données des athlètes ou amis)', () => {
    const exportQueries = Object.entries(operations).filter(([name]) =>
      name.startsWith('EXPORT_MY_'),
    )
    expect(exportQueries.length).toBeGreaterThanOrEqual(12)
    for (const [name, query] of exportQueries) {
      expect(query, name).toMatch(/\$userId: uuid!/)
      expect(query, name).toMatch(/_eq: \$userId/)
      if (name !== 'EXPORT_MY_SINGLETONS') {
        expect(query, name).toMatch(/limit: \$limit/)
        expect(query, name).toMatch(/offset: \$offset/)
      }
    }
  })
})

describe('zipExportFiles', () => {
  it('produit une archive ZIP qui restitue les fichiers en UTF-8', async () => {
    const bytes = await zipExportFiles(
      [
        { path: 'a.json', content: '{"nom":"Élodie"}' },
        { path: 'b.csv', content: 'Repas;Aliment\r\nDîner;Crème\r\n' },
      ],
      new Date('2026-12-18T09:10:00.000Z'),
    )
    const files = unzipSync(bytes)
    expect(Object.keys(files)).toEqual(['a.json', 'b.csv'])
    expect(strFromU8(files['b.csv'] as Uint8Array)).toContain('Dîner;Crème')
  })
})

describe('dataExportErrorMessage', () => {
  it('traduit les erreurs réseau et de session', () => {
    expect(dataExportErrorMessage(new TypeError('Failed to fetch'))).toMatch(/réseau/)
    expect(dataExportErrorMessage(new Error('JWTExpired'))).toMatch(/session a expiré/)
    expect(dataExportErrorMessage(new Error('field x not found'))).toMatch(/Réessayez/)
  })
})
