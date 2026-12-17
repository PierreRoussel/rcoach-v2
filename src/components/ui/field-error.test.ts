import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { FieldError } from '@/components/ui/field-error'
import { fieldErrorId, fieldErrorProps } from '@/lib/ui/field-error'

describe('fieldErrorProps', () => {
  it('lie le champ à son message quand il y a une erreur', () => {
    expect(fieldErrorProps('calc-age', 'Âge requis')).toEqual({
      'aria-invalid': true,
      'aria-describedby': 'calc-age-error',
    })
  })

  it('ne pose aucun lien sans erreur', () => {
    expect(fieldErrorProps('calc-age', undefined)).toEqual({
      'aria-invalid': false,
      'aria-describedby': undefined,
    })
    expect(fieldErrorProps('calc-age', '')['aria-describedby']).toBeUndefined()
  })
})

describe('FieldError', () => {
  it('rend le message avec l’id attendu par aria-describedby', () => {
    const html = renderToStaticMarkup(
      createElement(FieldError, { fieldId: 'identity-email' }, 'E-mail invalide'),
    )
    expect(html).toContain(`id="${fieldErrorId('identity-email')}"`)
    expect(html).toContain('E-mail invalide')
  })

  it('ne rend rien sans message', () => {
    expect(renderToStaticMarkup(createElement(FieldError, { fieldId: 'x' }))).toBe('')
  })
})
