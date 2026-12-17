import { describe, expect, it } from 'vitest'

import { serializeJsonLd } from '@/lib/seo/serialize-json-ld'

describe('serializeJsonLd', () => {
  it('ne laisse jamais sortir du bloc script', () => {
    const out = serializeJsonLd({
      name: 'Squat</script><script>alert(1)</script>',
      description: '<!-- & -->',
    })
    expect(out).not.toContain('<')
    expect(out).not.toContain('>')
    expect(out).not.toContain('&')
    expect(out.toLowerCase()).not.toContain('</script')
  })

  it('reste du JSON valide qui se relit à l’identique', () => {
    const data = {
      '@context': 'https://schema.org',
      name: 'Développé couché <barre> & haltères',
      items: [{ text: 'a</script>b' }],
    }
    expect(JSON.parse(serializeJsonLd(data))).toEqual(data)
  })
})
