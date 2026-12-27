import { Link, useNavigate } from '@tanstack/react-router'
import {
  ArrowRight,
  BarChart3,
  CalendarRange,
  Check,
  ClipboardList,
  FileDown,
  Minus,
  Smartphone,
  Users,
  X,
} from 'lucide-react'
import { useState } from 'react'

import { CoachBrowserShot, CoachFeatureShowcase } from '@/components/marketing/CoachFeatureShowcase'
import { CoachProCheckoutCta } from '@/components/marketing/CoachProCheckoutCta'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Pill, useTheme } from '@/design-system'
import {
  COACH_COMPARISON_COLUMNS,
  COACH_COMPARISON_ROWS,
  COACH_LANDING_FAQ,
  COACH_LANDING_FEATURES,
  COACH_LANDING_PAINS,
  COACH_LANDING_REASSURANCE,
  COACH_LANDING_STEPS,
  COACH_PLANS,
  coachAnnualFreeMonths,
  coachAnnualMonthlyEquivalentCents,
  coachShotSrc,
  formatCoachPrice,
  type CoachPlan,
  type ComparisonCell,
} from '@/content/marketing/coach-landing'
import { useMyProfile } from '@/hooks/useProfile'
import {
  COACH_ACTIVATION_PATH,
  COACH_WELCOME_PATH,
  coachActivationRole,
} from '@/lib/coach/coach-access'
import { isCoachProCheckoutEnabled } from '@/lib/billing/coach-pro'
import { isCoachProfile } from '@/lib/profile/roles'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { cn } from '@/lib/utils'

const FEATURE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  programs: CalendarRange,
  prescriptions: ClipboardList,
  dashboard: Users,
  analytics: BarChart3,
  'athlete-app': Smartphone,
  export: FileDown,
}

/** Déjà présentées avec capture dans la vitrine : pas de doublon dans la grille. */
const SHOWCASED_FEATURE_IDS = new Set(['programs', 'dashboard'])

type BillingPeriod = 'monthly' | 'annual'

/**
 * Landing de conversion coach du site vitrine (`/pour-les-coachs`, rendue dans `MarketingShell`).
 * `/coach` y renvoie visiteurs et comptes non-coach.
 * - Visiteur : CTA → inscription, retour sur `/coach`.
 * - Athlète connecté : CTA → onboarding coach (`both` posé à la fin).
 * - Coach : CTA → ouvre l'ERP.
 */
export function CoachConversionLanding() {
  const { isAuthenticated } = useAuth()
  const { data: profile } = useMyProfile()
  const navigate = useNavigate()
  const [period, setPeriod] = useState<BillingPeriod>('annual')

  const nextRole = coachActivationRole(profile?.role)

  // Le rôle `both` n'est posé qu'à la fin de l'onboarding coach.
  function activate() {
    if (!profile?.id || !nextRole) return
    void navigate({ to: COACH_WELCOME_PATH })
  }

  const activation: Activation = {
    mode: !isAuthenticated ? 'register' : isCoachProfile(profile) ? 'open' : 'activate',
    onActivate: activate,
    pending: false,
    disabled: !profile?.id || !nextRole,
  }

  return (
    <div className="text-foreground" data-testid="coach-conversion-landing">
      <Hero activation={activation} />
      <PainSection />
      <CoachFeatureShowcase />
      <MidCta activation={activation} />
      <FeaturesSection />
      <StepsSection />
      <ComparisonSection />
      <PricingSection period={period} onPeriodChange={setPeriod} activation={activation} />
      <FaqSection />
      <FinalCta activation={activation} />
    </div>
  )
}

type Activation = {
  /** `register` : visiteur → inscription ; `open` : déjà coach → ERP ; `activate` : mutation. */
  mode: 'activate' | 'register' | 'open'
  onActivate: () => void
  pending: boolean
  disabled: boolean
}

const OPEN_LABEL = 'Ouvrir mon espace coach'

/** CTA unique de la page : inscription, ouverture de l'ERP ou activation selon l'utilisateur. */
function ActivationCta({
  activation,
  label,
  className,
  variant = 'pill',
  withArrow = true,
}: {
  activation: Activation
  label: string
  className?: string
  variant?: 'pill' | 'tonal'
  withArrow?: boolean
}) {
  const arrow = withArrow ? <ArrowRight className="size-5" aria-hidden /> : null

  if (activation.mode === 'register') {
    return (
      <Button variant={variant} className={className} asChild>
        <Link to="/auth/register" search={{ returnTo: COACH_ACTIVATION_PATH }}>
          {label}
          {arrow}
        </Link>
      </Button>
    )
  }

  if (activation.mode === 'open') {
    return (
      <Button variant={variant} className={className} asChild>
        <Link to="/coach">
          {OPEN_LABEL}
          {arrow}
        </Link>
      </Button>
    )
  }

  return (
    <Button
      variant={variant}
      className={className}
      onClick={activation.onActivate}
      disabled={activation.disabled || activation.pending}
    >
      {activation.pending ? 'Activation…' : label}
      {activation.pending ? null : arrow}
    </Button>
  )
}

function SectionHeading({
  id,
  eyebrow,
  title,
  description,
}: {
  id?: string
  eyebrow: string
  title: string
  description?: string
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-xs font-bold tracking-widest text-brand-accent uppercase">{eyebrow}</p>
      <h2 id={id} className="mt-3 text-3xl font-bold tracking-tight text-balance md:text-4xl">
        {title}
      </h2>
      {description ? (
        <p className="mt-4 text-base text-text2 text-pretty md:text-lg">{description}</p>
      ) : null}
    </div>
  )
}

function Hero({ activation }: { activation: Activation }) {
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pt-8 pb-16 md:grid-cols-[1.1fr_1fr] md:pt-16 md:pb-24">
      <div>
        <Pill tone="accent">Pour les coachs sportifs</Pill>
        <h1 className="mt-5 text-4xl leading-[1.05] font-bold tracking-tight text-balance md:text-6xl">
          Vos clients s’entraînent.
          <br />
          <span className="text-brand-accent">Vous, vous coachez.</span>
        </h1>
        <p className="mt-6 max-w-xl text-lg text-text2 text-pretty">
          RCoach classe vos clients par risque de décrochage, à partir de leurs séances, de leur
          diète et de leur assiduité. Vous savez qui relancer avant qu’il ne résilie. Programmes,
          suivi et facturation tiennent dans un seul cockpit, en français.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
          <ActivationCta
            activation={activation}
            label="Activer mon espace coach"
            className="px-6 sm:w-auto"
          />
          <Button variant="tonal" size="lg" className="h-14 px-6" asChild>
            <a href="#tarifs">Voir les tarifs</a>
          </Button>
        </div>
        <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-text2">
          {COACH_LANDING_REASSURANCE.map((item) => (
            <li key={item} className="flex items-center gap-1.5">
              <Check className="size-4 text-sage" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </div>
      <HeroPreview />
    </section>
  )
}

const HERO_SHOT = {
  image: 'dashboard',
  alt: 'Dashboard coach : clients classés de « Décroche » à « Engagé » avec leur score',
  width: 2296,
  height: 1480,
}

const HERO_MOBILE_SHOT = {
  image: 'mobile-dashboard',
  alt: 'Dashboard coach sur mobile',
}

/** Capture réelle du dashboard (données de démonstration) + aperçu mobile superposé. */
function HeroPreview() {
  const { colorMode } = useTheme()
  return (
    <div className="relative">
      <CoachBrowserShot shot={HERO_SHOT} priority className="hidden md:block" />
      <img
        src={coachShotSrc(HERO_MOBILE_SHOT.image, colorMode)}
        alt={HERO_MOBILE_SHOT.alt}
        width={1179}
        height={1980}
        loading="eager"
        decoding="async"
        className="mx-auto block w-[78%] max-w-[320px] rounded-[28px] border-4 border-surface shadow-[0_24px_50px_-20px_rgba(0,0,0,0.45)] md:hidden"
      />
      <img
        src={coachShotSrc(HERO_MOBILE_SHOT.image, colorMode)}
        alt=""
        aria-hidden
        width={1179}
        height={1980}
        loading="eager"
        decoding="async"
        className="absolute -bottom-10 -left-10 hidden w-[24%] rounded-[22px] border-4 border-surface shadow-[0_24px_50px_-20px_rgba(0,0,0,0.45)] md:block"
      />
    </div>
  )
}

function MidCta({ activation }: { activation: Activation }) {
  return (
    <section className="px-5 pb-16 md:pb-24">
      <div className="mx-auto flex max-w-4xl flex-col items-center gap-5 rounded-[28px] bg-surface px-6 py-10 text-center md:flex-row md:justify-between md:px-10 md:text-left">
        <div>
          <p className="text-xl font-bold text-balance">Essayez-le avec vos 3 premiers clients.</p>
          <p className="mt-1 text-sm text-text2">Gratuit, sans carte bancaire, sans engagement.</p>
        </div>
        <ActivationCta
          activation={activation}
          label="Activer mon espace coach"
          className="shrink-0 px-6 md:w-auto"
        />
      </div>
    </section>
  )
}

function PainSection() {
  return (
    <section className="bg-surface py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-5">
        <SectionHeading
          eyebrow="Le constat"
          title="Vous êtes coach, pas secrétaire."
          description="La majorité de votre temps non facturé part dans l’administratif. C’est exactement ce que RCoach supprime."
        />
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {COACH_LANDING_PAINS.map((pain) => (
            <div key={pain.title} className="rounded-[20px] bg-bg p-6">
              <X className="size-6 text-flame" aria-hidden />
              <h3 className="mt-4 text-lg font-bold">{pain.title}</h3>
              <p className="mt-2 text-sm text-text2">{pain.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function FeaturesSection() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-16 md:py-24" aria-labelledby="coach-features">
      <SectionHeading
        id="coach-features"
        eyebrow="Et aussi"
        title="Tout ce qu’il faut pour suivre 3 ou 300 athlètes"
        description="Un ERP coach sur le web, une app athlète sur le téléphone. Les deux parlent la même langue : les données réelles de vos clients."
      />
      <div className="mt-12 grid gap-4 md:grid-cols-2">
        {COACH_LANDING_FEATURES.filter((feature) => !SHOWCASED_FEATURE_IDS.has(feature.id)).map(
          (feature) => {
            const Icon = FEATURE_ICONS[feature.id] ?? Check
            return (
              <Card key={feature.id} className="rounded-[20px] border-0 p-6 shadow-none">
                <div className="flex items-center gap-3">
                  <span className="flex size-11 items-center justify-center rounded-full bg-surface2 text-brand-accent">
                    <Icon className="size-5" />
                  </span>
                  <span className="text-xs font-bold tracking-widest text-text3 uppercase">
                    {feature.eyebrow}
                  </span>
                </div>
                <h3 className="mt-5 text-xl font-bold text-balance">{feature.title}</h3>
                <p className="mt-3 text-sm text-text2">{feature.description}</p>
                <ul className="mt-5 space-y-2 text-sm">
                  {feature.bullets.map((bullet) => (
                    <li key={bullet} className="flex gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-sage" aria-hidden />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )
          },
        )}
      </div>
    </section>
  )
}

function StepsSection() {
  return (
    <section className="bg-surface py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-5">
        <SectionHeading eyebrow="Mise en route" title="Opérationnel avant votre prochain client" />
        <ol className="mt-10 grid gap-4 md:grid-cols-3">
          {COACH_LANDING_STEPS.map((step, index) => (
            <li key={step.title} className="rounded-[20px] bg-bg p-6">
              <span className="flex size-10 items-center justify-center rounded-full bg-cta text-base font-bold text-cta-fg tabular-nums">
                {index + 1}
              </span>
              <h3 className="mt-4 text-lg font-bold">{step.title}</h3>
              <p className="mt-2 text-sm text-text2">{step.description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function ComparisonMark({ value, strong }: { value: ComparisonCell; strong?: boolean }) {
  if (value === true) {
    return (
      <span className="inline-flex items-center justify-center">
        <Check className={cn('size-5', strong ? 'text-sage' : 'text-text2')} />
        <span className="sr-only">Oui</span>
      </span>
    )
  }
  if (value === false) {
    return (
      <span className="inline-flex items-center justify-center">
        <X className="size-5 text-text3" />
        <span className="sr-only">Non</span>
      </span>
    )
  }
  if (value === '—') {
    return (
      <span className="inline-flex items-center justify-center">
        <Minus className="size-5 text-text3" />
        <span className="sr-only">Sans objet</span>
      </span>
    )
  }
  return (
    <span className={cn('text-xs', strong ? 'font-semibold text-text' : 'text-text2')}>
      {value}
    </span>
  )
}

function ComparisonSection() {
  const columns = [
    { key: 'rcoach', ...COACH_COMPARISON_COLUMNS.rcoach },
    { key: 'usApps', ...COACH_COMPARISON_COLUMNS.usApps },
    { key: 'spreadsheet', ...COACH_COMPARISON_COLUMNS.spreadsheet },
  ] as const

  return (
    <section className="mx-auto max-w-6xl px-5 py-16 md:py-24" aria-labelledby="coach-compare">
      <SectionHeading
        id="coach-compare"
        eyebrow="Comparatif"
        title="Pourquoi les coachs passent à RCoach"
        description="Les grandes apps de coaching sont américaines, facturées en dollars et au nombre de clients. Le tableur, lui, ne vous dit jamais qui décroche."
      />

      {/* Desktop / tablette : tableau */}
      <div className="mt-10 hidden overflow-hidden rounded-[20px] bg-surface md:block">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th scope="col" className="p-5 text-left font-semibold text-text2">
                <span className="sr-only">Critère</span>
              </th>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={cn(
                    'w-[22%] p-5 text-center',
                    column.key === 'rcoach' && 'bg-surface2',
                  )}
                >
                  <span className="block text-base font-bold">{column.title}</span>
                  <span className="block text-xs font-normal text-text3">{column.subtitle}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {COACH_COMPARISON_ROWS.map((row) => (
              <tr key={row.label} className="border-t border-line">
                <th scope="row" className="p-5 text-left font-medium">
                  {row.label}
                </th>
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={cn('p-5 text-center', column.key === 'rcoach' && 'bg-surface2')}
                  >
                    <ComparisonMark value={row[column.key]} strong={column.key === 'rcoach'} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile : une carte par critère, sans débordement horizontal */}
      <ul className="mt-8 space-y-3 md:hidden">
        {COACH_COMPARISON_ROWS.map((row) => (
          <li key={row.label} className="rounded-[20px] bg-surface p-5">
            <p className="text-sm font-bold">{row.label}</p>
            <dl className="mt-3 space-y-2 text-sm">
              {columns.map((column) => (
                <div key={column.key} className="flex items-center justify-between gap-3">
                  <dt className={cn(column.key === 'rcoach' ? 'font-semibold' : 'text-text2')}>
                    {column.title}
                  </dt>
                  <dd className="text-right">
                    <ComparisonMark value={row[column.key]} strong={column.key === 'rcoach'} />
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>

      <p className="mt-4 text-center text-xs text-text3">
        Comparaison indicative établie à partir des offres publiques des principales apps de
        coaching anglophones, décembre 2026.
      </p>
    </section>
  )
}

function PricingSection({
  period,
  onPeriodChange,
  activation,
}: {
  period: BillingPeriod
  onPeriodChange: (period: BillingPeriod) => void
  activation: Activation
}) {
  const proPlan = COACH_PLANS.find((plan) => plan.highlighted)
  const freeMonths = proPlan ? coachAnnualFreeMonths(proPlan) : 0

  return (
    <section
      id="tarifs"
      className="scroll-mt-20 bg-surface py-16 md:py-24"
      aria-labelledby="coach-pricing"
    >
      <div className="mx-auto max-w-6xl px-5">
        <SectionHeading
          id="coach-pricing"
          eyebrow="Tarifs"
          title="Simple. En euros. Sans palier par client."
          description="Un abonnement rentabilisé dès votre premier client. Vos athlètes, eux, ne paient rien."
        />

        <div className="mt-8 flex justify-center">
          <div
            role="radiogroup"
            aria-label="Période de facturation"
            className="inline-flex rounded-full bg-bg p-1"
          >
            {(
              [
                { id: 'monthly', label: 'Mensuel' },
                {
                  id: 'annual',
                  label: freeMonths ? `Annuel · ${freeMonths} mois offerts` : 'Annuel',
                },
              ] as const
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={period === option.id}
                onClick={() => onPeriodChange(option.id)}
                className={cn(
                  'rounded-full px-4 py-2 text-sm font-semibold transition-colors',
                  period === option.id ? 'bg-cta text-cta-fg' : 'text-text2',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mx-auto mt-10 grid max-w-4xl gap-4 md:grid-cols-2">
          {COACH_PLANS.map((plan) => (
            <PlanCard key={plan.id} plan={plan} period={period} activation={activation} />
          ))}
        </div>
      </div>
    </section>
  )
}

function PlanCard({
  plan,
  period,
  activation,
}: {
  plan: CoachPlan
  period: BillingPeriod
  activation: Activation
}) {
  const isFree = plan.monthlyPriceCents === 0
  const displayedCents =
    period === 'annual' ? coachAnnualMonthlyEquivalentCents(plan) : plan.monthlyPriceCents

  return (
    <div
      className={cn(
        'flex flex-col rounded-[28px] p-6 md:p-8',
        plan.highlighted ? 'bg-cta text-cta-fg' : 'bg-bg',
      )}
      data-testid={`coach-plan-${plan.id}`}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-2xl font-bold">{plan.name}</h3>
        {plan.highlighted ? (
          <span className="rounded-full bg-cta-fg px-3 py-1 text-xs font-bold text-cta">
            Le plus choisi
          </span>
        ) : null}
      </div>
      <p className={cn('mt-2 text-sm', plan.highlighted ? 'opacity-80' : 'text-text2')}>
        {plan.tagline}
      </p>
      <p className="mt-6 flex items-baseline gap-1">
        <span className="text-5xl font-bold tracking-tight tabular-nums">
          {formatCoachPrice(displayedCents)}
        </span>
        <span
          className={cn('text-sm font-semibold', plan.highlighted ? 'opacity-80' : 'text-text2')}
        >
          HT / mois
        </span>
      </p>
      <p className={cn('mt-1 h-5 text-xs', plan.highlighted ? 'opacity-80' : 'text-text3')}>
        {isFree
          ? 'Gratuit, pour toujours'
          : period === 'annual'
            ? `Facturé ${formatCoachPrice(plan.annualPriceCents)} HT par an`
            : 'Sans engagement, résiliable à tout moment'}
      </p>

      <ul className="mt-6 flex-1 space-y-3 text-sm">
        {plan.features.map((feature) => (
          <li key={feature} className="flex gap-2">
            <Check
              className={cn('mt-0.5 size-4 shrink-0', plan.highlighted ? '' : 'text-sage')}
              aria-hidden
            />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      {plan.id === 'pro' && activation.mode === 'open' && isCoachProCheckoutEnabled() ? (
        <CoachProCheckoutCta period={period} className="mt-8 h-14 w-full bg-cta-fg text-cta" />
      ) : (
        <ActivationCta
          activation={activation}
          label={plan.cta}
          variant={plan.highlighted ? 'tonal' : 'pill'}
          className={cn('mt-8 h-14 w-full', plan.highlighted && 'bg-cta-fg text-cta')}
          withArrow={false}
        />
      )}
    </div>
  )
}

function FaqSection() {
  return (
    <section className="mx-auto max-w-3xl px-5 py-16 md:py-24" aria-labelledby="coach-faq">
      <SectionHeading id="coach-faq" eyebrow="Questions" title="Vous hésitez encore ?" />
      <div className="mt-10 space-y-3">
        {COACH_LANDING_FAQ.map((item) => (
          <details key={item.question} className="group rounded-[20px] bg-surface p-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
              {item.question}
              <ArrowRight
                className="size-4 shrink-0 transition-transform group-open:rotate-90"
                aria-hidden
              />
            </summary>
            <p className="mt-3 text-sm text-text2">{item.answer}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

function FinalCta({ activation }: { activation: Activation }) {
  return (
    <section className="px-5 pb-16 md:pb-24">
      <div className="mx-auto max-w-6xl rounded-[28px] bg-surface px-6 py-12 text-center md:px-12 md:py-16">
        <h2 className="text-3xl font-bold tracking-tight text-balance md:text-4xl">
          Votre prochain client mérite mieux qu’un tableur.
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-text2">
          Activez votre espace en un clic, invitez vos 3 premiers clients gratuitement. Vous
          passerez en Pro quand votre activité le demandera.
        </p>
        <div className="mx-auto mt-8 max-w-sm">
          <ActivationCta
            activation={activation}
            label="Activer mon espace coach"
            className="px-6"
          />
        </div>
      </div>
    </section>
  )
}
