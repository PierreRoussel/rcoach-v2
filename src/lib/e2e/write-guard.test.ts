import { describe, expect, it } from 'vitest'

import { remoteWriteName } from '../../../e2e/helpers/write-guard'

const url = (service: string, path = '') => `https://projet.${service}.eu-central-1.nhost.run/v1${path}`
const post = (target: string, body?: unknown) =>
  remoteWriteName({ url: target, method: 'POST', body: body === undefined ? null : JSON.stringify(body) })

describe('garde d’écriture des tests e2e', () => {
  it('GraphQL : mutations arrêtées, lectures laissées', () => {
    expect(post(url('graphql'), { query: '\n  mutation InsertWorkout($o: x!) { a }' })).toBe('graphql:InsertWorkout')
    expect(post(url('graphql'), { query: 'fragment F on x { a }\nmutation M { a }' })).toBe('graphql:M')
    expect(post(url('graphql'), { query: 'query ListMutations { a }' })).toBeNull()
  })

  it('fonctions : seules les lectures connues passent', () => {
    expect(post(url('functions', '/account-delete'))).toBe('function:account-delete')
    expect(post(url('functions', '/session-import'), { action: 'quota' })).toBeNull()
    expect(post(url('functions', '/session-import'), { text: 'x' })).toBe('function:session-import')
    expect(post(url('functions', '/coach-invite-respond'), { action: 'coaches' })).toBeNull()
    expect(post(url('functions', '/coach-invite-respond'), { action: 'leave' })).toBe('function:coach-invite-respond:leave')
    expect(post(url('functions', '/toString'), { action: 'quota' })).toBe('function:toString:quota')
  })

  it('auth : connexion et renouvellement seulement', () => {
    expect(post(url('auth', '/signin/email-password'), {})).toBeNull()
    expect(post(url('auth', '/token'), {})).toBeNull()
    expect(post(url('auth', '/signup/email-password'), {})).toBe('auth:POST /v1/signup/email-password')
    expect(post(url('auth', '/user/password'), {})).toBe('auth:POST /v1/user/password')
  })

  it('stockage : envoi et suppression arrêtés ; autres hôtes et lectures ignorés', () => {
    expect(post(url('storage', '/files'))).toBe('storage:POST /v1/files')
    expect(remoteWriteName({ url: url('storage', '/files/1'), method: 'DELETE', body: null })).toMatch(/^storage:DELETE/)
    expect(remoteWriteName({ url: url('storage', '/files/1'), method: 'GET', body: null })).toBeNull()
    expect(post('https://exemple.com/v1/files')).toBeNull()
  })
})
