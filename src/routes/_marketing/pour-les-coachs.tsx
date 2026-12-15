import { createFileRoute } from '@tanstack/react-router'

import { CoachConversionLanding } from '@/components/marketing/CoachConversionLanding'
import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { COACH_LANDING_FAQ } from '@/content/marketing/coach-landing'
import { COACH_PAGE } from '@/content/marketing/pages'
import {
  faqPageJsonLd,
  organizationJsonLd,
  softwareApplicationJsonLd,
} from '@/lib/seo/json-ld'
import { PageMeta } from '@/lib/seo/PageMeta'

export const Route = createFileRoute('/_marketing/pour-les-coachs')({
  component: CoachMarketingPage,
})

function CoachMarketingPage() {
  return (
    <>
      <PageMeta
        title={COACH_PAGE.title}
        description={COACH_PAGE.metaDescription}
        path={COACH_PAGE.path}
      />
      <JsonLdScript
        data={[
          softwareApplicationJsonLd(),
          organizationJsonLd(),
          faqPageJsonLd([...COACH_LANDING_FAQ]),
        ]}
      />
      <CoachConversionLanding />
    </>
  )
}
