import { describe, expect, it } from 'vitest'

import {
  normalizeErrorRoute,
  parseClientErrorReport,
  sanitizeErrorMessage,
  sanitizeErrorStack,
} from './client-error'

describe('sanitizeErrorMessage', () => {
  it.each([
    ['Compte jean.dupont+test@example.com introuvable', 'Compte <email> introuvable'],
    ['GET https://x.nhost.run/v1/a?token=abc a échoué', 'GET <url> a échoué'],
    ['/app/share?token=abc&x=1 invalide', '/app/share invalide'],
    ['id 3f2504e0-4f89-41d3-9a0c-0305e82c3301 inconnu', 'id <id> inconnu'],
    ['Bearer abc.def refusé', 'Bearer <jeton> refusé'],
    ['clé eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.abc expirée', 'clé <jeton> expirée'],
    ['Unexpected token \'P\', "Poids 82,5 kg" is not valid JSON', 'Unexpected token <texte>, <texte> is not valid JSON'],
    ['Aliment « Poulet rôti » absent', 'Aliment <texte> absent'],
    ['Poids 82.5 kg et 140 bpm', 'Poids N kg et N bpm'],
  ])('%s', (raw, expected) => {
    expect(sanitizeErrorMessage(raw)).toBe(expected)
  })

  it('garde ce qui sert au diagnostic', () => {
    expect(sanitizeErrorMessage("TypeError: Cannot read properties of undefined (reading 'sets')")).toBe(
      'TypeError: Cannot read properties of undefined (reading <sets>)',
    )
    expect(sanitizeErrorMessage('Minified React error #418')).toBe('Minified React error #418')
    expect(sanitizeErrorMessage('HTTP 500')).toBe('HTTP 500')
  })

  it('borne la longueur et le temps sur une entrée hostile', () => {
    const start = Date.now()
    for (const part of ['a', 'a@', "'", '?a', '1.', 'x://', 'bearer ']) {
      expect(sanitizeErrorMessage(part.repeat(200_000)).length).toBeLessThanOrEqual(300)
    }
    expect(Date.now() - start).toBeLessThan(1000)
  })
})

describe('sanitizeErrorStack', () => {
  it('ne garde que fonctions, fichiers et positions', () => {
    const stack = [
      'Error: jean@example.com pèse 82 kg',
      '    at loadSets (https://rcoach.fr/assets/index-AbC123.js?token=secret:12:345)',
      '    at async https://rcoach.fr/assets/vendor.js:1:2',
      'render@https://localhost/assets/app.js:3:4',
      'jean@example.com',
    ].join('\n')
    expect(sanitizeErrorStack(stack)).toBe(
      'loadSets index-AbC123.js:12:345\n? vendor.js:1:2\nrender app.js:3:4',
    )
  })
})

describe('normalizeErrorRoute', () => {
  it('masque les valeurs, garde les modèles', () => {
    expect(normalizeErrorRoute('/app/workout/$id')).toBe('/app/workout/$id')
    expect(normalizeErrorRoute('/share/workout/9f8e7d6c5b?x=1#y')).toBe('/share/workout/:id')
    expect(normalizeErrorRoute('https://rcoach.fr/app')).toBe('')
  })
})

describe('parseClientErrorReport', () => {
  const valid = { platform: 'web', source: 'window', message: 'Error: x' }

  it('ne garde aucun champ supplémentaire et complète les absents', () => {
    expect(parseClientErrorReport(JSON.stringify({ ...valid, userId: 'u', version: 'a b' }))).toEqual({
      ...valid,
      stack: '',
      route: '',
      version: '',
    })
  })

  it.each([null, 'pas du json', {}, { ...valid, platform: 'ios' }, { ...valid, source: 'x' }, { ...valid, message: ' ' }])(
    'refuse %j',
    (body) => expect(parseClientErrorReport(body)).toBeNull(),
  )
})
