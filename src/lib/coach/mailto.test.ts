import { describe, expect, it } from 'vitest'

import { buildMailto } from '@/lib/coach/mailto'

describe('buildMailto', () => {
  it('garde une adresse simple lisible', () => {
    expect(buildMailto(' lea@example.com ')).toBe('mailto:lea@example.com')
    expect(buildMailto('lea@example.com', { subject: 'À bientôt & merci', body: 'a\nb' })).toBe(
      'mailto:lea@example.com?subject=%C3%80%20bient%C3%B4t%20%26%20merci&body=a%0Ab',
    )
  })

  it('une adresse ne peut pas ajouter de champ ni de destinataire', () => {
    const href = buildMailto('lea@example.com?cc=x@example.com&bcc=y,z#a', { subject: 'S' })
    const url = new URL(href)
    expect([...url.searchParams.keys()]).toEqual(['subject'])
    expect(url.hash).toBe('')
    expect(url.pathname).not.toContain(',')
    expect(decodeURIComponent(url.pathname)).toBe('lea@example.com?cc=x@example.com&bcc=y,z#a')
  })

  it('conserve les alias avec +', () => {
    expect(decodeURIComponent(buildMailto('lea+sport@example.com'))).toBe('mailto:lea+sport@example.com')
  })
})
