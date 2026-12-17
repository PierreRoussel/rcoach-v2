import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { ListSkeleton } from '@/design-system/components/list-skeleton'

function count(html: string, needle: string) {
  return html.split(needle).length - 1
}

describe('ListSkeleton', () => {
  it('annonce le chargement et rend le nombre de cartes demandé', () => {
    const html = renderToStaticMarkup(
      createElement(ListSkeleton, { rows: 4, label: 'Chargement des séances' }),
    )
    expect(html).toContain('aria-busy="true"')
    expect(html).toContain('Chargement des séances')
    expect(count(html, 'rounded-[20px] bg-surface p-5')).toBe(4)
  })

  it('variante lignes : pas de carte, au moins une ligne', () => {
    const html = renderToStaticMarkup(createElement(ListSkeleton, { variant: 'rows', rows: 0 }))
    expect(count(html, 'rounded-[20px] bg-surface p-5')).toBe(0)
    expect(count(html, 'px-5 py-4')).toBe(1)
  })
})
