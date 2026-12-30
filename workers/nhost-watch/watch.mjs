/**
 * Logique de la surveillance Nhost, sans dépendance à Cloudflare : testée dans
 * src/lib/ci/nhost-watch.test.ts. Mise en service : docs/reparation-nhost.md.
 */
const MINUTE = 60_000

export const RULES = {
  /** Contrôles ratés de suite avant de conclure à une panne (un par minute). */
  failuresToConfirm: 3,
  /** Contrôles réussis de suite avant de la dire terminée. */
  successesToRecover: 5,
  /** Un service qui tombe et revient ne doit pas réveiller Claude en boucle. */
  minDelayBetweenWakes: 60 * MINUTE,
  maxWakesPerDay: 4,
  /** Attente avant de réessayer quand l'appel à Claude échoue. */
  retryDelay: 5 * MINUTE,
}

const NHOST = (service) => `https://knnxqdyuwqvdrupkbvgr.${service}.eu-central-1.nhost.run`

export const SERVICES = [
  { name: 'Authentification', url: `${NHOST('auth')}/healthz`, expect: (body) => body.includes('ok') },
  {
    name: 'GraphQL (et base)',
    url: `${NHOST('graphql')}/v1`,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: '{ __typename }' }),
    },
    expect: (body) => JSON.parse(body)?.data?.__typename === 'query_root',
  },
  { name: 'Fonctions', url: `${NHOST('functions')}/v1/mcp`, expect: (body) => Boolean(JSON.parse(body)?.name) },
  { name: 'Stockage', url: `${NHOST('storage')}/healthz`, expect: (body) => body.includes('ok') },
]

export const initialState = () => ({
  failures: 0,
  successes: 0,
  since: null,
  /** Panne en cours déjà signalée à Claude. */
  notified: false,
  wakes: [],
  retryAt: 0,
})

async function probe(service, fetchImpl) {
  try {
    const response = await fetchImpl(service.url, { ...service.init, signal: AbortSignal.timeout(10_000) })
    const body = await response.text()
    if (response.status !== 200) return `HTTP ${response.status}`
    return service.expect(body) ? null : 'contenu inattendu'
  } catch (error) {
    // Le nom suffit : le corps d'une réponse ne doit jamais arriver dans le message envoyé à Claude.
    return error instanceof Error ? error.name : 'erreur inconnue'
  }
}

/** Services en panne, avec la raison. */
export async function probeAll(fetchImpl = fetch, services = SERVICES) {
  const reasons = await Promise.all(services.map((service) => probe(service, fetchImpl)))
  return services.flatMap((service, index) => (reasons[index] ? [{ name: service.name, reason: reasons[index] }] : []))
}

/** Décision pure : nouvel état, et faut-il réveiller Claude maintenant ? */
export function decide(previous, down, now, rules = RULES) {
  const state = { ...previous, wakes: previous.wakes.filter((at) => now - at < 24 * 60 * MINUTE) }

  if (down.length === 0) {
    state.failures = 0
    state.successes = Math.min(state.successes + 1, rules.successesToRecover)
    if (state.successes >= rules.successesToRecover) Object.assign(state, { since: null, notified: false, retryAt: 0 })
    return { state, wake: false }
  }

  state.successes = 0
  state.failures += 1
  state.since ??= now
  const lastWake = state.wakes.at(-1) ?? -Infinity
  const wake =
    !state.notified &&
    state.failures >= rules.failuresToConfirm &&
    now >= state.retryAt &&
    now - lastWake >= rules.minDelayBetweenWakes &&
    state.wakes.length < rules.maxWakesPerDay
  return { state, wake }
}

export async function wakeClaude({ url, token, text }, fetchImpl = fetch) {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(20_000),
  })
  if (!response.ok) throw new Error(`Réveil refusé : HTTP ${response.status}`)
}

/** Un passage complet. `save` est appelé avant et après le réveil. */
export async function tick({ state: previous, save, env, now = Date.now(), fetchImpl = fetch }) {
  const down = await probeAll(fetchImpl)
  const { state, wake } = decide(previous ?? initialState(), down, now)

  if (wake) {
    // Compté avant l'appel : si la réponse se perd, mieux vaut un réveil manqué que des doublons.
    state.notified = true
    state.wakes = [...state.wakes, now]
    await save(state)
    try {
      if (!env.CLAUDE_REPAIR_URL || !env.CLAUDE_REPAIR_TOKEN) throw new Error('Secrets CLAUDE_REPAIR_* absents')
      const list = down.map((entry) => `${entry.name} (${entry.reason})`).join(', ')
      const text = `Panne Nhost : ${list}. Début : ${new Date(state.since).toISOString()}. Source : surveillance Cloudflare.`
      await wakeClaude({ url: env.CLAUDE_REPAIR_URL, token: env.CLAUDE_REPAIR_TOKEN, text }, fetchImpl)
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error))
      // Un délai dépassé laisse un doute : l'appel a pu aboutir, on ne le refait pas.
      const uncertain = error instanceof Error && error.name === 'TimeoutError'
      if (!uncertain) {
        state.notified = false
        state.wakes = state.wakes.slice(0, -1)
        state.retryAt = now + RULES.retryDelay
      }
    }
  }
  await save(state)
  return { down, wake, state }
}
