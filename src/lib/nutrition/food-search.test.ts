import { describe, expect, it } from 'vitest'

import {
  buildCiqualNamePrefixPattern,
  buildFoodSearchAltPattern,
  buildFoodSearchDbText,
  buildFoodSearchContainsPattern,
  buildFoodSearchPattern,
} from '@/lib/nutrition/food-search'

describe('buildFoodSearchPattern', () => {
  it('uses prefix search for short single-token queries', () => {
    expect(buildFoodSearchPattern('nut')).toEqual({
      pattern: 'nut%',
      mode: 'prefix',
    })
  })

  it('uses contains search for multi-word queries', () => {
    expect(buildFoodSearchPattern('pomme golden')).toEqual({
      pattern: '%pomme%golden%',
      mode: 'contains',
    })
  })

  it('uses contains search for longer single-token queries', () => {
    expect(buildFoodSearchPattern('nutella')).toEqual({
      pattern: '%nutella%',
      mode: 'contains',
    })
  })

  it('normalizes casing and whitespace', () => {
    expect(buildFoodSearchPattern('  NuTeLLa  ')).toEqual({
      pattern: '%nutella%',
      mode: 'contains',
    })
  })

  it('folds accents for contains search', () => {
    expect(buildFoodSearchPattern('pané végétal')).toEqual({
      pattern: '%pane%vegetal%',
      mode: 'contains',
    })
  })
})

describe('buildFoodSearchContainsPattern', () => {
  it('wraps the normalized query', () => {
    expect(buildFoodSearchContainsPattern('  Foo Bar ')).toBe('%foo%bar%')
  })
})

describe('buildCiqualNamePrefixPattern', () => {
  it('builds a case-normalized name prefix', () => {
    expect(buildCiqualNamePrefixPattern('  Tomate ')).toBe('tomate%')
  })
})

describe('buildFoodSearchDbText — œ, apostrophes, pluriels', () => {
  it.each([
    ['œuf', 'oeuf'],
    ['Œufs', 'oeuf'],
    ['bœuf haché', 'boeuf%hache'],
    ['flocons d\'avoine', 'flocon%d%avoine'],
    ['flocons d’avoine', 'flocon%d%avoine'],
    ['petits pois', 'petit%poi'],
    ['pommes de terre', 'pomme%de%terre'],
    ['haricots verts', 'haricot%vert'],
    ['pain-de-mie', 'pain_de_mie'],
    ['poulet', 'poulet'],
    ['riz', 'riz'],
    ['jus', 'jus'],
    ['noix', 'noi'],
  ])('%s → %s', (query, expected) => {
    expect(buildFoodSearchDbText(query)).toBe(expected)
  })

  it('builds the same contains pattern for both apostrophes', () => {
    expect(buildFoodSearchPattern('flocons d’avoine').pattern).toBe('%flocon%d%avoine%')
    expect(buildFoodSearchPattern("flocons d'avoine").pattern).toBe('%flocon%d%avoine%')
  })

  it('keeps « œuf » in prefix mode with a ligature variant', () => {
    const { pattern, mode } = buildFoodSearchPattern('œuf')
    expect({ pattern, mode }).toEqual({ pattern: 'oeuf%', mode: 'prefix' })
    expect(buildFoodSearchAltPattern(pattern)).toBe('œuf%')
    expect(buildFoodSearchAltPattern('%poulet%')).toBe('%poulet%')
  })
})

describe('buildFoodSearchPattern — mots de cuisson', () => {
  it('retire « cuit » / « cru » du motif SQL (CIQUAL : « Riz blanc, cuit »)', () => {
    expect(buildFoodSearchPattern('riz cuit')).toEqual({ pattern: 'riz%', mode: 'prefix' })
    expect(buildFoodSearchPattern('poulet cru').pattern).toBe('%poulet%')
  })

  it('garde la requête si elle ne contient que le mot de cuisson', () => {
    expect(buildFoodSearchPattern('frites').pattern).toBe('%frite%')
  })

  it('garde frites, grillé, vapeur et rôti dans le motif (partie du nom, revue F7)', () => {
    expect(buildFoodSearchPattern('pommes frites').pattern).toBe('%pomme%frite%')
    expect(buildFoodSearchPattern('poulet rôti').pattern).toBe('%poulet%roti%')
    expect(buildFoodSearchPattern('légumes vapeur').pattern).toBe('%legume%vapeur%')
  })

  it('retire les accords de cru / cuit', () => {
    expect(buildFoodSearchPattern('carottes crues').pattern).toBe('%carotte%')
    expect(buildFoodSearchPattern('pâtes cuites').pattern).toBe('%pate%')
  })
})
