import { describe, expect, it } from 'vitest'

import {
  ACCOUNT_DELETION_APP_PATH,
  ACCOUNT_DELETION_EMAIL_DELAY_DAYS,
  ACCOUNT_DELETION_IN_APP_STEPS,
  accountDeletionDocument,
  DATA_EXPORT_IN_APP_STEPS,
} from '@/content/legal/account-deletion'
import { privacyPolicyDocument } from '@/content/legal/privacy'
import { LEGAL_PATHS, SUPPORT_EMAIL } from '@/lib/legal/config'
import { isStandaloneDocumentPath } from '@/lib/legal/standalone-documents'
import { MARKETING_STATIC_PATHS as PRERENDER_STATIC_PATHS } from '../../../scripts/lib/public-routes.mjs'

function section(id: string) {
  const found = accountDeletionDocument.sections.find((entry) => entry.id === id)
  if (!found) throw new Error(`section ${id} absente`)
  return found.paragraphs.join('\n')
}

describe('page publique de suppression de compte (Google Play)', () => {
  it('est publiée, prérendue et dans le sitemap', () => {
    expect(LEGAL_PATHS.accountDeletion).toBe('/legal/suppression-compte')
    expect(PRERENDER_STATIC_PATHS).toContain(LEGAL_PATHS.accountDeletion)
    expect(isStandaloneDocumentPath(LEGAL_PATHS.accountDeletion)).toBe(true)
  })

  it('donne le chemin exact des écrans dans l’application', () => {
    expect(ACCOUNT_DELETION_IN_APP_STEPS.at(-1)).toBe('Supprimer mon compte')
    expect(section('dans-l-application')).toContain(ACCOUNT_DELETION_IN_APP_STEPS.join(' → '))
    expect(ACCOUNT_DELETION_APP_PATH).toBe('/app/profile/settings')
  })

  it('propose une voie sans application : email au support avec délai', () => {
    const text = section('sans-l-application')
    expect(text).toContain(SUPPORT_EMAIL)
    expect(text).toContain(`${ACCOUNT_DELETION_EMAIL_DELAY_DAYS} jours`)
  })

  it('liste les données supprimées et conservées, cohérentes avec la politique', () => {
    expect(section('donnees-supprimees')).toMatch(/séances/)
    expect(section('donnees-supprimees')).toMatch(/photos du fil/)
    const kept = section('donnees-conservees')
    expect(kept).toMatch(/facturation/)
    const privacyRetention = privacyPolicyDocument.sections
      .find((entry) => entry.id === 'conservation')
      ?.paragraphs.join('\n')
    expect(privacyRetention).toMatch(/30 jours/)
    expect(kept).toMatch(/30 jours/)
  })

  it('mentionne l’export en libre-service avant la suppression (RGPD art. 20)', () => {
    expect(DATA_EXPORT_IN_APP_STEPS.at(-1)).toBe('Exporter mes données')
    expect(section('dans-l-application')).toContain(DATA_EXPORT_IN_APP_STEPS.join(' → '))
    const rights = privacyPolicyDocument.sections
      .find((entry) => entry.id === 'droits')
      ?.paragraphs.join('\n')
    expect(rights).toContain(DATA_EXPORT_IN_APP_STEPS.join(' → '))
    expect(rights).toMatch(/JSON/)
  })
})
