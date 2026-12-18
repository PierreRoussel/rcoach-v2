import { describe, expect, it } from 'vitest'

import { normalizeAvatarUrl } from './avatar-url'

describe('normalizeAvatarUrl', () => {
  it('renvoie null pour une valeur vide', () => {
    expect(normalizeAvatarUrl(null)).toBeNull()
    expect(normalizeAvatarUrl(undefined)).toBeNull()
    expect(normalizeAvatarUrl('   ')).toBeNull()
  })

  it('force d=404 sur une URL Gravatar en conservant les autres paramètres', () => {
    const url = normalizeAvatarUrl(
      'https://s.gravatar.com/avatar/abc123?r=g&default=blank&s=200',
    )
    const parsed = new URL(url!)
    expect(parsed.hostname).toBe('s.gravatar.com')
    expect(parsed.pathname).toBe('/avatar/abc123')
    expect(parsed.searchParams.get('d')).toBe('404')
    expect(parsed.searchParams.has('default')).toBe(false)
    expect(parsed.searchParams.get('s')).toBe('200')
    expect(parsed.searchParams.get('r')).toBe('g')
  })

  it('remplace un paramètre d existant', () => {
    const url = normalizeAvatarUrl('https://www.gravatar.com/avatar/abc?d=mp&s=80')
    const parsed = new URL(url!)
    expect(parsed.searchParams.getAll('d')).toEqual(['404'])
    expect(parsed.searchParams.get('s')).toBe('80')
  })

  it('ajoute d=404 à une URL Gravatar sans paramètre et gère les URL sans protocole', () => {
    expect(normalizeAvatarUrl('https://gravatar.com/avatar/abc')).toBe(
      'https://gravatar.com/avatar/abc?d=404',
    )
    expect(normalizeAvatarUrl('//www.gravatar.com/avatar/abc')).toBe(
      'https://www.gravatar.com/avatar/abc?d=404',
    )
  })

  it('ne modifie pas les URL non Gravatar', () => {
    const google = 'https://lh3.googleusercontent.com/a/ACg8oc=s96-c?d=mp'
    const storage = 'https://abc.storage.eu-central-1.nhost.run/v1/files/123'
    expect(normalizeAvatarUrl(google)).toBe(google)
    expect(normalizeAvatarUrl(` ${storage} `)).toBe(storage)
    expect(normalizeAvatarUrl('https://gravatar.com.evil.test/a?d=mp')).toBe(
      'https://gravatar.com.evil.test/a?d=mp',
    )
  })

  it('renvoie telle quelle une valeur non analysable', () => {
    expect(normalizeAvatarUrl('/avatars/local.png')).toBe('/avatars/local.png')
  })
})
