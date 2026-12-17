import { Clock } from 'lucide-react'
import { type ReactNode } from 'react'

import {
  CLIENT_RANGES,
  COACH_TYPES,
  DELIVERY_FORMATS,
  initials,
  labelOf,
  nextStepsFor,
  specialtyLabels,
  type OnboardingAnswers,
  type OnboardingStep,
} from '@/lib/coach/coach-onboarding'

const TITLES: Record<OnboardingStep, [string, string]> = {
  bienvenue: ['Votre espace coach', 'prend forme'],
  identite: ['Votre carte,', 'telle que vos clients la verront'],
  metier: ['Vos spécialités', 'guident vos suggestions'],
  profil: ['Un dashboard', 'à votre façon de coacher'],
  activite: ['Dimensionné pour', 'votre activité'],
  source: ['Votre espace coach', 'est presque prêt'],
  fin: ['Tout est en place.', 'À vous de jouer.'],
}

const card = 'rounded-[18px] bg-surface p-4 shadow-[inset_0_0_0_1px_var(--line)]'
const kicker =
  'mb-2.5 flex justify-between text-[11px] font-bold tracking-[0.1em] text-text3 uppercase'

function Skeleton({ width }: { width: string }) {
  return <div className="h-2.5 rounded-md bg-surface2 [&+&]:mt-2" style={{ width }} />
}

/**
 * Aperçu « votre espace coach prend forme » (≥1024 px). Les blocs nouveaux ou modifiés
 * entrent un par un (stagger 40 ms) ; décoratif → `aria-hidden` côté parent.
 */
export function PreviewPanel({
  step,
  answers,
}: {
  step: OnboardingStep
  answers: OnboardingAnswers
}) {
  const name = answers.displayName.trim() || 'Votre nom'
  const specs = specialtyLabels(answers)
  const format =
    answers.deliveryFormat === 'both'
      ? 'Présentiel · À distance'
      : labelOf(DELIVERY_FORMATS, answers.deliveryFormat)
  const next = nextStepsFor(answers)

  const blocks: Array<[string, ReactNode]> = []
  blocks.push([
    'coach',
    <div className={card}>
      <div className={kicker}>Vu par vos clients</div>
      <div className="flex items-center gap-3.5">
        <span className="grid size-[52px] place-items-center rounded-[16px] bg-accent-fill text-lg font-extrabold text-cta-fg">
          {initials(name)}
        </span>
        <div className="min-w-0">
          <b className="block truncate text-[17px] tracking-tight">{name}</b>
          <span className="text-[13.5px] text-text2">{answers.businessName.trim() || 'Coach'}</span>
        </div>
        <span className="ml-auto rounded-full bg-soft-secondary px-2.5 py-1 text-xs font-bold text-sage">
          Mon coach
        </span>
      </div>
    </div>,
  ])
  blocks.push(
    specs.length
      ? [
          `specs:${specs.join()}`,
          <div className={card}>
            <div className={kicker}>Spécialités</div>
            <div className="flex flex-wrap gap-1.5">
              {specs.map((label) => (
                <span
                  key={label}
                  className="rounded-full bg-soft-accent px-[11px] py-1.5 text-[12.5px] font-bold text-brand-accent"
                >
                  {label}
                </span>
              ))}
            </div>
          </div>,
        ]
      : [
          'sk-specs',
          <div className={card}>
            <div className={kicker}>Spécialités</div>
            <Skeleton width="60%" />
            <Skeleton width="40%" />
          </div>,
        ],
  )
  blocks.push(
    answers.coachType || answers.monthlyClients || format
      ? [
          `act:${answers.coachType}:${answers.monthlyClients}:${format}`,
          <div className="grid grid-cols-2 gap-3">
            <div className={card}>
              <div className={kicker}>Profil</div>
              <b className="block text-base">{labelOf(COACH_TYPES, answers.coachType) ?? '—'}</b>
              <span className="text-[12.5px] text-text2">{format ?? 'Format à définir'}</span>
            </div>
            <div className={card}>
              <div className={kicker}>Clients / mois</div>
              <b className="block text-[22px] font-extrabold tracking-tight">
                {labelOf(CLIENT_RANGES, answers.monthlyClients)?.replace(' · je démarre', '') ?? '—'}
              </b>
              <span className="text-[12.5px] text-text2">
                {answers.monthlyClients === '0' ? 'On démarre ensemble' : 'Tableau dimensionné'}
              </span>
            </div>
          </div>,
        ]
      : [
          'sk-act',
          <div className="grid grid-cols-2 gap-3">
            <div className={card}>
              <Skeleton width="80%" />
              <Skeleton width="40%" />
            </div>
            <div className={card}>
              <Skeleton width="60%" />
              <Skeleton width="40%" />
            </div>
          </div>,
        ],
  )
  blocks.push([
    `next:${next.map((n) => n.id).join()}`,
    <div className={card}>
      <div className={kicker}>
        <span>Pour bien démarrer</span>
        <span>0/3</span>
      </div>
      <div className="grid gap-2">
        {next.map((item) => (
          <div key={item.id} className="flex items-center gap-2.5 text-[13.5px] font-semibold">
            <i className="size-5 flex-none rounded-[6px] shadow-[inset_0_0_0_1.5px_var(--line-strong)]" />
            {item.title}
          </div>
        ))}
      </div>
    </div>,
  ])

  // Un bloc dont la clé change est remonté : seule son animation d'entrée rejoue
  // (stagger 40 ms par position) ; les blocs inchangés restent en place.
  const rendered = blocks.map(([key, node], index) => (
    <div key={key} className="ob-pv-in" style={{ animationDelay: `${index * 40}ms` }}>
      {node}
    </div>
  ))

  const [lead, accent] = TITLES[step]
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[32px] bg-surface2 px-9 py-[34px]">
      <div className="mb-[22px] flex items-center justify-between">
        <p className="text-xs font-bold tracking-[0.12em] text-text3 uppercase">Aperçu</p>
        <span className="flex items-center gap-[7px] text-[12.5px] font-semibold text-text2">
          <i className="size-[7px] rounded-full bg-sage shadow-[0_0_0_4px_color-mix(in_srgb,var(--sage)_20%,transparent)]" />
          En direct
        </span>
      </div>
      <h2 className="mb-[22px] max-w-[22ch] text-[22px] leading-tight font-extrabold tracking-tight">
        {lead} <span className="text-brand-accent">{accent}</span>
      </h2>
      <div className="grid flex-1 content-start gap-3 rounded-3xl bg-background p-[18px] shadow-[0_30px_60px_-36px_rgba(26,27,31,0.35)]">
        <div className="flex items-center gap-2 px-1 pt-0.5 pb-1.5">
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-2 rounded-full bg-line" />
          ))}
          <em className="ml-2.5 text-xs font-semibold text-text3 not-italic">rcoach.app/coach</em>
        </div>
        {rendered}
      </div>
      <p className="mt-4 flex items-center gap-2 text-[12.5px] text-text3">
        <Clock className="size-3.5" aria-hidden />
        Modifiable à tout moment dans Réglages → Espace coach.
      </p>
    </div>
  )
}
