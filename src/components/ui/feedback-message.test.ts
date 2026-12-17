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

  it('annonce les erreurs en alert et le reste en status', () => {
    const role = (variant: 'error' | 'success' | 'info') =>
      renderToStaticMarkup(createElement(FeedbackMessage, { variant }, 'x'))
    expect(role('error')).toContain('role="alert"')
    expect(role('success')).toContain('role="status"')
    expect(role('info')).toContain('role="status"')
  })

  it("double la couleur d'une icône décorative, masquable", () => {
    const html = renderToStaticMarkup(createElement(FeedbackMessage, null, 'Oups'))
    expect(html).toContain('<svg')
    expect(html).toContain('aria-hidden="true"')
    const bare = renderToStaticMarkup(
      createElement(FeedbackMessage, { hideIcon: true }, 'Oups'),
    )
    expect(bare).not.toContain('<svg')
  })

  it('laisse surcharger le rôle', () => {
    const html = renderToStaticMarkup(
      createElement(FeedbackMessage, { role: 'note', variant: 'info' }, 'Note'),
    )
    expect(html).toContain('role="note"')
  })
})
