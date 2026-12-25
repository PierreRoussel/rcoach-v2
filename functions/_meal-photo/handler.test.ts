import { describe, expect, it, vi } from 'vitest'

import { mealPhotoMaxCost } from './analyze.ts'
import { usageCostMicroUsd } from './cost.ts'
import { handleMealPhoto, PhotoModelError, type MealPhotoDeps, type PhotoUsage } from './handler.ts'

/** En-tête JPEG minimal : SOI + SOF0 avec les dimensions. */
function jpeg(width = 1024, height = 768) {
  const bytes = [0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0]
  return Buffer.from(bytes).toString('base64')
}

const item = {
  label: 'riz', brand: null, foodKey: 'riz_blanc', searchQuery: 'riz blanc cuit', quantity: 180, unit: 'g',
  gramsSource: 'visual', portion: null, gramsEstimate: 180, confidence: 0.7, kcal100Estimate: null, estimatedKcal: null,
}
const tokens = { input_tokens: 1200, cache_creation_input_tokens: 2300, cache_read_input_tokens: 0, output_tokens: 1500 }
const headers = { authorization: 'Bearer x' }

function setup(overrides: Partial<MealPhotoDeps> = {}, usage: Partial<PhotoUsage> = {}) {
  const calls: string[] = []
  const deps = {
    model: 'claude-haiku-5-5',
    budgetMicroUsd: 10_000_000,
    isEnabled: () => true,
    readUserId: async () => 'user-1',
    allowCall: vi.fn(async () => true),
    readIsPremium: async () => false,
    readUsage: vi.fn(async () => ({ used: 1, attempts: 1, spentMicroUsd: 0, ...usage })),
    maxCost: mealPhotoMaxCost,
    reserve: vi.fn(async () => {
      calls.push('reserve')
      return 'r1' as string | null
    }),
    finalize: vi.fn(async () => {
      calls.push('finalize')
    }),
    analyze: vi.fn(async () => {
      calls.push('analyze')
      return { raw: JSON.stringify({ items: [item] }), stopReason: 'end_turn', usage: tokens }
    }),
    now: () => new Date('2026-12-22T10:00:00Z'),
    ...overrides,
  } satisfies MealPhotoDeps
  return { deps, calls, run: (body: unknown = { image: jpeg() }) => handleMealPhoto(deps, { headers, body }) }
}

describe('handleMealPhoto — succès', () => {
  it('réserve, appelle l’IA, puis enregistre le coût réel', async () => {
    const { deps, calls, run } = setup()
    const result = await run()
    expect(result.status).toBe(200)
    expect(result.body).toMatchObject({
      items: [{ foodKey: 'riz_blanc', gramsSource: 'visual' }],
      quota: { isPremium: false, period: 'lifetime', limit: 3, used: 1, remaining: 2, resetsAt: null },
    })
    expect(calls).toEqual(['reserve', 'analyze', 'finalize'])
    expect(deps.finalize).toHaveBeenCalledWith('r1', expect.objectContaining({ status: 'success', costMicroUsd: usageCostMicroUsd('claude-haiku-5-5', tokens) }))
  })

  it('aucun aliment : 200, quota utilisateur non consommé, coût compté', async () => {
    const { deps, run } = setup({
      analyze: async () => ({ raw: '{"items":[]}', stopReason: 'end_turn', usage: tokens }),
    })
    const result = await run()
    expect(result.body).toMatchObject({ items: [], quota: { used: 0, remaining: 3 } })
    expect(deps.finalize).toHaveBeenCalledWith('r1', expect.objectContaining({ status: 'empty', costMicroUsd: expect.any(Number) }))
  })

  it('Premium : fenêtre du mois UTC et limites Premium', async () => {
    const { deps, run } = setup({ readIsPremium: async () => true })
    const result = await run()
    expect(deps.reserve).toHaveBeenCalledWith(
      expect.objectContaining({ since: '2026-12-01T00:00:00.000Z', limit: 60, attemptLimit: 120, budget: 10_000_000 }),
    )
    expect(result.body.quota).toMatchObject({ period: 'month', resetsAt: '2027-01-01T00:00:00.000Z' })
  })

  it('un poids « exact » n’est accepté qu’avec une note de l’utilisateur', async () => {
    const analyze = async () => ({
      raw: JSON.stringify({ items: [{ ...item, gramsSource: 'explicit' }] }), stopReason: 'end_turn', usage: tokens,
    })
    const { run } = setup({ analyze })
    expect((await run()).body.items).toMatchObject([{ gramsSource: 'visual' }])
    expect((await run({ image: jpeg(), note: '180 g de riz' })).body.items).toMatchObject([{ gramsSource: 'explicit' }])
  })
})

describe('handleMealPhoto — refus avant tout appel payant', () => {
  it.each<[string, Partial<MealPhotoDeps>, Partial<PhotoUsage>, unknown, number, string | undefined]>([
    ['non connecté', { readUserId: async () => null }, {}, undefined, 401, undefined],
    ['limite par minute', { allowCall: async () => false }, {}, undefined, 429, 'rate_limited'],
    ['photo manquante', {}, {}, {}, 400, 'invalid'],
    ['pas un JPEG', {}, {}, { image: Buffer.from('bonjour').toString('base64') }, 400, 'invalid'],
    ['trop lourde', {}, {}, { image: 'A'.repeat(1.5 * 1024 * 1024 + 1) }, 413, 'invalid'],
    ['trop grande', {}, {}, { image: jpeg(4000, 3000) }, 413, 'invalid'],
    ['note trop longue', {}, {}, { image: jpeg(), note: 'a'.repeat(301) }, 400, 'invalid'],
    ['coupure manuelle', { isEnabled: () => false }, {}, undefined, 503, 'photo_disabled'],
    ['quota atteint', { reserve: async () => null }, { used: 3, attempts: 4 }, undefined, 429, 'photo_quota'],
    ['trop d’essais', { reserve: async () => null }, { used: 1, attempts: 10 }, undefined, 429, 'photo_attempts'],
    ['plafond global', { reserve: async () => null }, { used: 1, attempts: 2, spentMicroUsd: 9_999_000 }, undefined, 503, 'photo_budget'],
    ['base indisponible', { reserve: async () => { throw new Error('db') } }, {}, undefined, 503, 'unavailable'],
  ])('%s', async (_name, overrides, usage, body, status, code) => {
    const { deps, run } = setup(overrides, usage)
    const result = await run(body)
    expect(result.status).toBe(status)
    expect(result.body.code).toBe(code)
    expect(deps.analyze).not.toHaveBeenCalled()
    expect(deps.finalize).not.toHaveBeenCalled()
  })
})

describe('handleMealPhoto — échecs du modèle', () => {
  it('délai dépassé : le coût réservé est conservé', async () => {
    const { deps, run } = setup({ analyze: async () => { throw new PhotoModelError(503, true) } })
    expect(await run()).toMatchObject({ status: 503, body: { code: 'unavailable' } })
    const [, finalization] = vi.mocked(deps.finalize).mock.calls[0] as unknown as [string, Record<string, unknown>]
    expect(finalization.status).toBe('error')
    expect(finalization).not.toHaveProperty('costMicroUsd')
  })

  it('requête refusée par l’API : rien n’est facturé', async () => {
    const { deps, run } = setup({ analyze: async () => { throw new PhotoModelError(502, false) } })
    expect((await run()).status).toBe(502)
    expect(deps.finalize).toHaveBeenCalledWith('r1', expect.objectContaining({ status: 'error', costMicroUsd: 0 }))
  })

  it.each(['refusal', 'max_tokens', 'schema_enforcement_failed'])('arrêt « %s » : échec, coût réel compté', async (stopReason) => {
    const { deps, run } = setup({
      analyze: async () => ({ raw: JSON.stringify({ items: [item] }), stopReason, usage: tokens }),
    })
    expect(await run()).toMatchObject({ status: 502, body: { code: 'unavailable' } })
    expect(deps.finalize).toHaveBeenCalledWith('r1', expect.objectContaining({ status: 'error', costMicroUsd: expect.any(Number) }))
  })

  it('réponse illisible : 502', async () => {
    const { run } = setup({ analyze: async () => ({ raw: 'non', stopReason: 'end_turn', usage: tokens }) })
    expect((await run()).status).toBe(502)
  })
})

describe('lecture du quota', () => {
  it('ne réserve rien et a son propre compteur', async () => {
    const { deps, run } = setup()
    expect(await run({ action: 'quota' })).toMatchObject({ status: 200, body: { quota: { used: 1, remaining: 2 } } })
    expect(deps.allowCall).toHaveBeenCalledWith('user-1', 'quota')
    expect(deps.reserve).not.toHaveBeenCalled()
  })
})
