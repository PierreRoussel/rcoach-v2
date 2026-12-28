import { describe, expect, it } from 'vitest'

import { clientIpRateLimitKey, readPublicClientIp } from './client-ip'

describe('readPublicClientIp', () => {
  it('prend la première adresse publique de la chaîne', () => {
    expect(readPublicClientIp({ 'x-forwarded-for': '81.2.69.142, 10.0.3.4' })).toBe('81.2.69.142')
    expect(readPublicClientIp({ 'x-forwarded-for': '10.0.3.4, 81.2.69.142' })).toBe('81.2.69.142')
    expect(readPublicClientIp({ 'x-forwarded-for': '::ffff:81.2.69.142' })).toBe('81.2.69.142')
    expect(readPublicClientIp({ 'x-forwarded-for': '2A01:CB00::1' })).toBe('2a01:cb00::1')
  })

  it.each([undefined, '', 'unknown', '10.0.0.1', '192.168.1.4, 172.16.0.2', '127.0.0.1', '::1', 'fd00::1', '100.64.0.1'])(
    'aucune adresse exploitable : %s',
    (value) => {
      expect(readPublicClientIp({ 'x-forwarded-for': value })).toBeNull()
      expect(clientIpRateLimitKey('s', { 'x-forwarded-for': value })).toBeNull()
    },
  )
})

describe('clientIpRateLimitKey', () => {
  it('une clé par adresse, sans l’adresse en clair', () => {
    const a = clientIpRateLimitKey('off', { 'x-forwarded-for': '81.2.69.142' })
    expect(a).toMatch(/^off:ip:[0-9a-f]{32}$/)
    expect(a).toBe(clientIpRateLimitKey('off', { 'x-forwarded-for': '81.2.69.142, 10.1.1.1' }))
    expect(a).not.toBe(clientIpRateLimitKey('off', { 'x-forwarded-for': '81.2.69.143' }))
  })
})
