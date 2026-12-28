import { beforeEach, describe, expect, it, vi } from 'vitest'

const rows = vi.hoisted(() => new Map<string, unknown>())
const broken = vi.hoisted(() => ({ value: false }))
const toastError = vi.hoisted(() => vi.fn())

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: toastError }) }))
// `clearLocalUserData` ne connaît que la base de l'app.
const appTable = vi.hoisted(() => ({ clear: async () => undefined, delete: async () => undefined }))
vi.mock('@/lib/db/dexie', () => ({
  db: { activeDraft: appTable, importDrafts: appTable, nutritionDayCache: appTable, foodsCache: appTable },
}))
vi.mock('dexie', () => ({
  default: class {
    // Comme Dexie : les tables n'existent qu'après `stores()`.
    records: unknown
    private table = {
      get: async (id: string) => rows.get(id),
      put: async (row: { userId: string }) => {
        if (broken.value) throw new Error('QuotaExceededError')
        rows.set(row.userId, structuredClone(row))
      },
      delete: async (id: string) => void rows.delete(id),
    }
    version() {
      return { stores: () => void (this.records = this.table) }
    }
    transaction(_mode: string, _table: unknown, run: () => Promise<void>) {
      return run()
    }
  },
}))

import { clearLocalUserData } from '@/lib/auth/sign-out'
import {
  clearPrivateData, eraseCycle, readPrivateData, setPrivate, setPrivateDataOwner, usePrivateStore,
} from '@/lib/cycle/private-store'

const period = { start: '2026-12-01', end: null }
const settle = () => new Promise((resolve) => setTimeout(resolve))

beforeEach(async () => {
  rows.clear()
  broken.value = false
  toastError.mockClear()
  setPrivateDataOwner(null)
  setPrivateDataOwner('ana')
  await settle()
})

describe('données privées du téléphone', () => {
  it('un second compte ne voit rien du premier, qui retrouve tout', async () => {
    await setPrivate({ active: true, periods: [period] })
    setPrivateDataOwner('bob')
    await settle()
    expect(usePrivateStore.getState()).toMatchObject({ ready: true, active: false, periods: [] })
    setPrivateDataOwner('ana')
    expect(usePrivateStore.getState().ready).toBe(false)
    await settle()
    expect(usePrivateStore.getState()).toMatchObject({ active: true, periods: [period] })
  })

  it('une session expirée vide la mémoire, pas le téléphone', async () => {
    await setPrivate({ active: true })
    setPrivateDataOwner(null)
    await clearLocalUserData({ queryClient: { clear: vi.fn() }, storage: null, localStore: null })
    expect(usePrivateStore.getState().active).toBe(false)
    expect(await setPrivate({ active: true })).toBe(false)
    expect(await readPrivateData('ana')).toMatchObject({ active: true })
  })

  it('« Tout effacer » ne garde que les choix d’affichage', async () => {
    await setPrivate({ active: true, periods: [period], symptoms: { '2026-12-01': ['Crampes'] }, feelingHidden: true })
    await eraseCycle()
    expect(await readPrivateData('ana')).toEqual({ discoveryDismissed: true, feelingHidden: true, eraseMarkersPending: false })
    expect(usePrivateStore.getState()).toMatchObject({ active: false, periods: [], symptoms: {} })
  })

  it('la suppression ne touche que le compte demandé', async () => {
    await setPrivate({ active: true })
    await clearPrivateData('bob')
    expect(await readPrivateData('ana')).not.toBeNull()
  })

  it('prévient si le téléphone refuse l’écriture', async () => {
    broken.value = true
    expect(await setPrivate({ active: true })).toBe(false)
    expect(toastError).toHaveBeenCalledOnce()
  })
})
