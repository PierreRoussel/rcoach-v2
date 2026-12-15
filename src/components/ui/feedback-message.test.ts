import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { FeedbackMessage } from '@/components/ui/feedback-message'

describe('FeedbackMessage', () => {
  it('affiche son texte avec la variante', () => {
    const html = renderToStaticMarkup(
      createElement(FeedbackMessage, { variant: 'success' }, 'Modèle publié.'),
    )
    expect(html).toContain('Modèle publié.')
    expect(html).toContain('data-variant="success"')
  })

  it("ne rend rien sans contenu", () => {
    expect(renderToStaticMarkup(createElement(FeedbackMessage, null))).toBe('')
  })
})
