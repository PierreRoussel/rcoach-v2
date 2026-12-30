import { describe, expect, it, vi } from 'vitest'

import { refusals } from '../../../scripts/check-autonomous-merge.mjs'
import { deployOutcome, isRepairCommit, waitForDeploy } from '../../../scripts/watch-nhost-deploy.mjs'
import { decide, initialState, probeAll, tick } from '../../../workers/nhost-watch/watch.mjs'

const MINUTE = 60_000
const T0 = Date.UTC(2026, 11, 30, 12)
const down = [{ name: 'Fonctions', reason: 'HTTP 502' }]
const env = { CLAUDE_REPAIR_URL: 'https://claude.test/fire', CLAUDE_REPAIR_TOKEN: 'factice' }

/** Rejoue une suite de contrôles, un par minute : `true` = tout va bien. Renvoie les minutes de réveil. */
function replay(results: boolean[]) {
  let state = initialState()
  const wakes: number[] = []
  results.forEach((ok, minute) => {
    const now = T0 + minute * MINUTE
    const decision = decide(state, ok ? [] : down, now)
    state = decision.state
    if (decision.wake) {
      wakes.push(minute)
      state = { ...state, notified: true, wakes: [...state.wakes, now] }
    }
  })
  return wakes
}
const times = (count: number, ok: boolean) => Array.from({ length: count }, () => ok)

/** Faux réseau : Nhost en bon état sauf `broken`, et Claude qui répond `claude`. */
function network({ broken = '', claude = async () => new Response('{}') } = {}) {
  return vi.fn(async (input: string, _init?: RequestInit) => {
    if (input === env.CLAUDE_REPAIR_URL) return claude()
    if (broken && input.includes(broken)) return new Response('corps à ne pas transmettre', { status: 502 })
    if (input.includes('graphql')) return new Response('{"data":{"__typename":"query_root"}}')
    if (input.includes('functions')) return new Response('{"name":"rcoach"}')
    return new Response('ok')
  })
}

describe('surveillance Nhost', () => {
  it('réveille au 3e échec, une seule fois par panne', () => {
    expect(replay(times(300, false))).toEqual([2])
  })

  it('ignore une coupure de deux minutes', () => {
    expect(replay([true, false, false, true, false, false, true])).toEqual([])
  })

  it('signale une nouvelle panne après un vrai retour, au plus une par heure', () => {
    expect(replay([...times(10, false), ...times(90, true), ...times(10, false)])).toEqual([2, 102])
    expect(replay([...times(10, false), ...times(10, true), ...times(60, false)])).toEqual([2, 62])
  })

  it('plafonne à quatre réveils par jour quand le service va et vient', () => {
    const flapping = Array.from({ length: 12 }, () => [...times(60, false), ...times(60, true)]).flat()
    expect(replay(flapping.slice(0, 1440))).toHaveLength(4)
  })

  it('reconnaît le service en panne', async () => {
    expect(await probeAll(network())).toEqual([])
    expect(await probeAll(network({ broken: 'functions' }))).toEqual(down)
  })

  it('envoie le service et la raison, jamais le contenu reçu', async () => {
    const fetchImpl = network({ broken: 'functions' })
    const save = vi.fn(async () => {})
    const result = await tick({ state: { ...initialState(), failures: 2, since: T0 }, save, env, now: T0, fetchImpl })
    expect(result.state.notified).toBe(true)
    const [, init] = fetchImpl.mock.calls.find(([url]) => url === env.CLAUDE_REPAIR_URL)!
    expect(new Headers(init!.headers).get('Authorization')).toBe('Bearer factice')
    expect(init!.body).toContain('Fonctions (HTTP 502)')
    expect(init!.body).not.toContain('corps')
  })

  it('réessaie cinq minutes après un refus, pas après un délai dépassé', async () => {
    const run = (claude: () => Promise<Response>) =>
      tick({
        state: { ...initialState(), failures: 2, since: T0 },
        save: async () => {},
        env,
        now: T0,
        fetchImpl: network({ broken: 'auth', claude }),
      })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const refused = await run(async () => new Response('', { status: 500 }))
    expect(refused.state).toMatchObject({ notified: false, wakes: [], retryAt: T0 + 5 * MINUTE })
    expect(decide(refused.state, down, T0 + MINUTE).wake).toBe(false)
    expect(decide(refused.state, down, T0 + 5 * MINUTE).wake).toBe(true)

    const uncertain = await run(() => Promise.reject(new DOMException('trop long', 'TimeoutError')))
    expect(uncertain.state.notified).toBe(true)
  })
})

describe('échec de déploiement', () => {
  const run = { id: 1, name: 'Nhost', status: 'completed', conclusion: 'failure', details_url: 'u', app: { slug: 'nhost' } }

  it('lit le dernier résultat Nhost et ignore les homonymes', () => {
    expect(deployOutcome([run])).toMatchObject({ failed: true })
    expect(deployOutcome([run, { ...run, id: 2, conclusion: 'success' }])).toMatchObject({ failed: false })
    expect(deployOutcome([{ ...run, status: 'in_progress' }])).toBeNull()
    expect(deployOutcome([{ ...run, app: { slug: 'autre' } }])).toBeNull()
  })

  it('attend la fin malgré une erreur passagère de GitHub', async () => {
    const read = vi.fn().mockRejectedValueOnce(new Error('503')).mockResolvedValueOnce([]).mockResolvedValue([run])
    expect(await waitForDeploy(read, { delayMs: 0 })).toMatchObject({ failed: true })
    expect(await waitForDeploy(async () => [], { attempts: 2, delayMs: 0 })).toBeNull()
  })

  it('ne se relance pas sur son propre correctif', () => {
    expect(isRepairCommit('fix: x\n\nReparation-Auto: oui')).toBe(true)
    expect(isRepairCommit('docs: parler de Reparation-Auto: oui ici')).toBe(false)
  })
})

describe('merge autonome', () => {
  const change = (file: string, changedLines = ['+const a = 1'], before: string | null = 'a', after: string | null = 'b') => ({
    file,
    before,
    after,
    changedLines,
  })

  it('accepte une fonction ordinaire, un test et un commentaire de metadata', () => {
    expect(
      refusals([
        change('functions/_social/invite.ts'),
        change('functions/_billing/auth.test.ts'),
        change('docs/exploitation.md'),
        change('nhost/metadata/a.yaml', ['-  # note'], '- a: 1\n  # note', '- a: 1\n'),
      ]),
    ).toEqual([])
  })

  it.each([
    'nhost/migrations/default/1_x/up.sql',
    'nhost.toml',
    'nhost/metadata/a.yaml',
    'functions/_billing/stripe.ts',
    'functions/stripe-webhook/index.ts',
    'functions/auth-access-token/index.ts',
    'functions/_shared/x.ts',
    'package.json',
    '.github/workflows/ci.yml',
    'scripts/check-autonomous-merge.mjs',
    'src/main.tsx',
    'android/variables.gradle',
  ])('refuse %s', (file) => {
    expect(refusals([change('docs/a.md'), change(file)])).toHaveLength(1)
  })

  it('refuse un secret, un droit, une suppression et une PR vide', () => {
    expect(refusals([change('functions/_social/a.ts', ['+process.env.X'])])).toHaveLength(1)
    expect(refusals([change('functions/_social/a.ts', ["+'x-hasura-role': 'admin'"])])).toHaveLength(1)
    expect(refusals([change('functions/_social/a.ts', ['-a'], 'a', null)])).toHaveLength(1)
    expect(refusals([])).toHaveLength(1)
  })
})
