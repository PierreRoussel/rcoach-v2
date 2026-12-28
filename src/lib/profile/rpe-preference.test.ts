import { MutationObserver, onlineManager, QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { profileQueryKey } from '@/lib/auth/guard-profile'
import type { Profile } from '@/lib/graphql/operations'
import { rpePreferenceMutation } from '@/lib/profile/rpe-preference'

const key = profileQueryKey('user')

function setup(save: (enabled: boolean) => Promise<unknown>) {
  const client = new QueryClient()
  client.setQueryData(key, { id: 'p', rpe_enabled: false } as Profile)
  const observer = new MutationObserver(client, rpePreferenceMutation(client, 'user', save))
  return { client, observer, shown: () => client.getQueryData<Profile>(key)?.rpe_enabled }
}

afterEach(() => onlineManager.setOnline(true))

describe('rpePreferenceMutation', () => {
  it('affiche le choix sans attendre la réponse', async () => {
    let finish = () => {}
    const save = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
    const { observer, shown } = setup(save)
    const done = observer.mutate(true)
    await vi.waitFor(() => expect(shown()).toBe(true))
    await vi.waitFor(() => expect(save).toHaveBeenCalled())
    finish()
    await done
    expect(shown()).toBe(true)
  })

  it('revient à l’ancien réglage si l’enregistrement est refusé', async () => {
    const { observer, shown } = setup(() => Promise.reject(new Error('refus')))
    await expect(observer.mutate(true)).rejects.toThrow('refus')
    expect(shown()).toBe(false)
  })

  it('hors ligne : le choix s’applique tout de suite et part au retour du réseau', async () => {
    const save = vi.fn(() => Promise.resolve())
    const { client, observer, shown } = setup(save)
    onlineManager.setOnline(false)
    const done = observer.mutate(true)
    await vi.waitFor(() => expect(shown()).toBe(true))
    expect(save).not.toHaveBeenCalled()
    onlineManager.setOnline(true)
    await client.resumePausedMutations()
    await done
    expect(save).toHaveBeenCalledOnce()
  })

  it('deux appuis rapprochés : le dernier choix reste affiché même si le premier échoue', async () => {
    const save = vi.fn((enabled: boolean) =>
      enabled ? Promise.reject(new Error('refus')) : Promise.resolve(),
    )
    const { observer, shown } = setup(save)
    const first = observer.mutate(true).catch(() => undefined)
    const second = observer.mutate(false)
    await Promise.all([first, second])
    expect(save.mock.calls.map(([enabled]) => enabled)).toEqual([true, false])
    expect(shown()).toBe(false)
  })
})
