import { describe, expect, it } from 'vitest'

import { cgvDocument } from '@/content/legal/cgv'
import { legalNoticeDocument } from '@/content/legal/mentions'
import {
  buildHostLines,
  buildMediatorLines,
  buildPublicationDirectorLines,
} from '@/content/legal/shared'
import { LEGAL_MEDIATOR, optionalLegalEnv } from '@/lib/legal/config'

describe('variables légales optionnelles (VITE_LEGAL_*)', () => {
  it('ignore les valeurs absentes ou vides', () => {
    expect(optionalLegalEnv(undefined)).toBeNull()
    expect(optionalLegalEnv('   ')).toBeNull()
    expect(optionalLegalEnv(' Jean Dupont ')).toBe('Jean Dupont')
  })

  it('n’affiche le directeur de la publication que s’il est renseigné', () => {
    expect(buildPublicationDirectorLines(null)).toEqual([])
    expect(buildPublicationDirectorLines('Jean Dupont')).toEqual([
      'Directeur de la publication : Jean Dupont',
    ])
  })

  it('compose une ligne par hébergeur sans champ vide', () => {
    expect(
      buildHostLines([
        { name: 'Hôte A', service: 'web', address: '1 rue X', phone: '+33 1 23' },
        { name: 'Hôte B', service: 'base', address: null, phone: null },
      ]),
    ).toEqual(['Hôte A — web — 1 rue X — Tél. +33 1 23', 'Hôte B — base'])
  })

  it('n’ajoute la médiation que si un médiateur est désigné', () => {
    expect(buildMediatorLines(null)).toEqual([])
    const lines = buildMediatorLines({ name: 'Médiateur X', url: 'https://m.example', address: null })
    expect(lines).toHaveLength(2)
    expect(lines[1]).toBe('Médiateur X — https://m.example')
  })
})

describe('mentions légales et CGV par défaut', () => {
  it('liste les hébergeurs avec l’adresse publique de Cloudflare', () => {
    const hosts = legalNoticeDocument.sections.find((s) => s.id === 'hebergeurs')
    expect(hosts?.paragraphs.join('\n')).toContain('Cloudflare, Inc. — ')
    expect(hosts?.paragraphs.join('\n')).toContain('101 Townsend St, San Francisco')
    expect(hosts?.paragraphs.join('\n')).toMatch(/Nhost AB — .* — Tallåsstigen 4, 141 71 Segeltorp, Suède/)
  })

  it('n’invente pas de médiateur : section absente sans variable', () => {
    expect(cgvDocument.sections.some((s) => s.id === 'mediation')).toBe(Boolean(LEGAL_MEDIATOR))
    expect(cgvDocument.sections.at(-1)?.title).toBe(LEGAL_MEDIATOR ? '7. Éditeur' : '6. Éditeur')
  })
})
