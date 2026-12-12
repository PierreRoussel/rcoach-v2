import { Link } from '@tanstack/react-router'

import { PlayStoreLink } from '@/components/marketing/PlayStoreLink'
import { Button } from '@/components/ui/button'
import { AnimateIn } from '@/design-system'

type MarketingCtaProps = {
  title?: string
  description?: string
  ctaLabel?: string
  ctaTo?: string
  showPlayStore?: boolean
}

export function MarketingCta({
  title = 'Prêt pour la prochaine séance ?',
  description = 'Créez un compte gratuit ou installez RCoach depuis Google Play. Même compte sur le web et Android.',
  ctaLabel = 'Créer mon compte',
  ctaTo = '/auth/register',
  showPlayStore = true,
}: MarketingCtaProps) {
  return (
    <section className="mx-auto max-w-6xl px-5 py-16 md:py-20">
      <AnimateIn>
        <div className="rounded-[20px] bg-surface2 px-6 py-12 text-center md:px-10 md:py-14">
          <h2 className="font-display text-3xl font-bold text-foreground md:text-4xl">{title}</h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-text2">{description}</p>
          <div className="mt-8 flex w-full flex-col items-stretch justify-center gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-center">
            <Button
              variant="pill"
              size="lg"
              className="h-14 w-full shrink-0 px-6 sm:w-auto"
              asChild
            >
              <Link to={ctaTo}>{ctaLabel}</Link>
            </Button>
            {showPlayStore ? (
              <PlayStoreLink size="lg" className="w-full shrink-0 sm:w-auto" />
            ) : null}
          </div>
        </div>
      </AnimateIn>
    </section>
  )
}
