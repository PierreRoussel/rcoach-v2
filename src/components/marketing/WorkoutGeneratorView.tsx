import { Link, useNavigate } from '@tanstack/react-router'
import { useMemo, useState } from 'react'

import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { MarketingCta } from '@/components/marketing/MarketingCta'
import { MarketingFaq } from '@/components/marketing/MarketingFaq'
import { MarketingHero } from '@/components/marketing/MarketingHero'
import { Button } from '@/components/ui/button'
import { FormField, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card } from '@/components/ui/card'
import {
  matchWorkoutGeneratorTemplates,
  normalizeGeneratorInput,
  WORKOUT_GENERATOR_FOCUS_LABELS,
  WORKOUT_GENERATOR_FOCUSES,
  WORKOUT_GENERATOR_GOAL_LABELS,
  WORKOUT_GENERATOR_GOALS,
  WORKOUT_GENERATOR_LEVEL_LABELS,
  WORKOUT_GENERATOR_LEVELS,
  type GeneratorTemplateRule,
  type WorkoutGeneratorFocus,
  type WorkoutGeneratorGoal,
  type WorkoutGeneratorLevel,
  type WorkoutGeneratorMatchResult,
} from '@/lib/catalog/workout-generator'
import { storePendingCatalogSlug } from '@/lib/catalog/workout-generator-storage'
import { runPostLoginCatalogImport } from '@/lib/auth/post-login-catalog-import'
import { PageMeta } from '@/lib/seo/PageMeta'
import { faqPageJsonLd, howToJsonLd, organizationJsonLd } from '@/lib/seo/json-ld'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { AEO_HOWTOS } from '@/content/marketing/aeo'
import type { MarketingFaqItem } from '@/content/marketing/pages'
import { describeActionError } from '@/lib/ui/query-error'

const PAGE_PATH = '/generateur-entrainement'

const FAQ: MarketingFaqItem[] = [
  {
    question: 'Le générateur crée-t-il une séance sur mesure avec IA ?',
    answer:
      'Non. RCoach compare votre profil à une liste finie de modèles officiels préparés par nos coachs. Le résultat est déterministe et reproductible.',
  },
  {
    question: 'Dois-je créer un compte pour voir le résultat ?',
    answer:
      'Non : le formulaire et la recommandation sont gratuits et sans compte. Le compte sert à importer le modèle dans l’app et à lancer la séance.',
  },
  {
    question: 'Mes mensurations sont-elles enregistrées ?',
    answer:
      'Rien n’est stocké côté serveur tant que vous n’avez pas de compte. Le choix du modèle peut être conservé temporairement dans votre navigateur pour l’import après inscription.',
  },
]

const generatorHowTo =
  AEO_HOWTOS.find((item) => item.id === 'workout-generator') ?? AEO_HOWTOS[0]!

type FormState = {
  age: string
  heightCm: string
  weightKg: string
  goal: WorkoutGeneratorGoal
  focus: WorkoutGeneratorFocus
  level: WorkoutGeneratorLevel | ''
}

const INITIAL_FORM: FormState = {
  age: '30',
  heightCm: '175',
  weightKg: '75',
  goal: 'remise_forme',
  focus: 'full_body',
  level: '',
}

function TemplateResultCard({
  template,
  variant,
}: {
  template: GeneratorTemplateRule
  variant: 'primary' | 'alternate'
}) {
  return (
    <Card
      className="rounded-[20px] border-0 bg-surface p-5"
      data-testid={variant === 'primary' ? 'generator-result-primary' : 'generator-result-alternate'}
    >
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
        {variant === 'primary' ? 'Recommandé' : 'Alternative'}
      </p>
      <h2 className="mt-2 text-base font-bold">{template.titleFr}</h2>
      <p className="mt-1 text-sm text-text2">{template.summaryMuscles}</p>
      <p className="mt-3 text-sm text-text3 tabular-nums">
        Durée indicative · {template.durationMinutes} min ·{' '}
        {WORKOUT_GENERATOR_LEVEL_LABELS[template.level]}
      </p>
    </Card>
  )
}

export function WorkoutGeneratorView() {
  const { nhost, isAuthenticated, isLoading } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState<FormState>(INITIAL_FORM)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<WorkoutGeneratorMatchResult | null>(null)
  const [ctaPending, setCtaPending] = useState(false)

  const jsonLd = useMemo(
    () => [
      organizationJsonLd(),
      howToJsonLd(generatorHowTo),
      faqPageJsonLd(FAQ),
    ],
    [],
  )

  function patchForm(patch: Partial<FormState>) {
    setForm((prev) => ({ ...prev, ...patch }))
    setResult(null)
    setError(null)
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    const normalized = normalizeGeneratorInput({
      age: Number(form.age),
      heightCm: Number(form.heightCm),
      weightKg: Number(form.weightKg),
      goal: form.goal,
      focus: form.focus,
      level: form.level || undefined,
    })

    if (!normalized) {
      setError(
        'Vérifiez les valeurs : âge (14–90), taille (120–230 cm), poids (35–250 kg).',
      )
      setResult(null)
      return
    }

    const match = matchWorkoutGeneratorTemplates(normalized)
    if (!match) {
      setError('Aucun modèle ne correspond à ce profil pour le moment.')
      setResult(null)
      return
    }

    setResult(match)
    document.getElementById('generator-result')?.scrollIntoView({ behavior: 'smooth' })
  }

  async function handleStartWithRcoach(template: GeneratorTemplateRule) {
    setCtaPending(true)
    setError(null)

    try {
      storePendingCatalogSlug(template.catalogSlug)

      if (!isLoading && isAuthenticated) {
        const outcome = await runPostLoginCatalogImport(
          nhost,
          template.catalogSlug,
        )
        if (outcome.status === 'imported') {
          await navigate({
            to: '/app/sessions/$templateId',
            params: { templateId: outcome.templateId },
            viewTransition: false,
          })
          return
        }
        await navigate({ to: '/app/sessions', viewTransition: false })
        return
      }

      await navigate({ to: '/auth/register' })
    } catch (ctaError) {
      const message =
        describeActionError(ctaError, 'Impossible de préparer l’import du modèle.')
      setError(message)
    } finally {
      setCtaPending(false)
    }
  }

  return (
    <>
      <PageMeta
        title="Générateur d’entraînement gratuit"
        description="Trouvez un modèle de séance musculation selon votre objectif (sèche, prise de masse, remise en forme). Recommandation instantanée, import gratuit dans RCoach."
        path={PAGE_PATH}
        keywords="générateur séance musculation, programme débutant, full body, RCoach"
      />
      <JsonLdScript data={jsonLd} />

      <MarketingHero
        variant="centered"
        eyebrow="Outil gratuit"
        headline="Quel modèle de séance vous correspond ?"
        description="Répondez à quelques questions : nous comparons votre profil à nos modèles officiels (sans IA, liste fermée)."
        secondaryCtaLabel="Modèles musculation"
        secondaryCtaTo="/application-musculation"
        showPlayStore={false}
      />

      <section
        id="generator-form"
        className="bg-bg py-12 md:py-16"
        aria-labelledby="generator-form-title"
      >
        <div className="mx-auto max-w-lg px-5">
          <h2 id="generator-form-title" className="text-xl font-bold">
            Votre profil
          </h2>
          <p className="mt-1 text-sm text-text2">
            Full body et niveau débutant par défaut si non précisés.
          </p>

          <form className="mt-6 flex flex-col gap-4" onSubmit={handleSubmit}>
            <div className="grid grid-cols-3 gap-3">
              <FormField>
                <Label htmlFor="gen-age" className="text-[13px] font-semibold">
                  Âge
                </Label>
                <Input
                  id="gen-age"
                  inputMode="numeric"
                  data-testid="generator-age"
                  value={form.age}
                  onChange={(event) => patchForm({ age: event.target.value })}
                  required
                />
              </FormField>
              <FormField>
                <Label htmlFor="gen-height" className="text-[13px] font-semibold">
                  Taille (cm)
                </Label>
                <Input
                  id="gen-height"
                  inputMode="decimal"
                  data-testid="generator-height"
                  value={form.heightCm}
                  onChange={(event) => patchForm({ heightCm: event.target.value })}
                  required
                />
              </FormField>
              <FormField>
                <Label htmlFor="gen-weight" className="text-[13px] font-semibold">
                  Poids (kg)
                </Label>
                <Input
                  id="gen-weight"
                  inputMode="decimal"
                  data-testid="generator-weight"
                  value={form.weightKg}
                  onChange={(event) => patchForm({ weightKg: event.target.value })}
                  required
                />
              </FormField>
            </div>

            <FormField>
              <Label htmlFor="gen-goal" className="text-[13px] font-semibold">
                Objectif
              </Label>
              <select
                id="gen-goal"
                data-testid="generator-goal"
                className="flex h-[52px] w-full rounded-xl border border-line-strong bg-surface px-3 text-sm"
                value={form.goal}
                onChange={(event) =>
                  patchForm({ goal: event.target.value as WorkoutGeneratorGoal })
                }
              >
                {WORKOUT_GENERATOR_GOALS.map((goal) => (
                  <option key={goal} value={goal}>
                    {WORKOUT_GENERATOR_GOAL_LABELS[goal]}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField>
              <Label htmlFor="gen-focus" className="text-[13px] font-semibold">
                Focus
              </Label>
              <select
                id="gen-focus"
                data-testid="generator-focus"
                className="flex h-[52px] w-full rounded-xl border border-line-strong bg-surface px-3 text-sm"
                value={form.focus}
                onChange={(event) =>
                  patchForm({ focus: event.target.value as WorkoutGeneratorFocus })
                }
              >
                {WORKOUT_GENERATOR_FOCUSES.map((focus) => (
                  <option key={focus} value={focus}>
                    {WORKOUT_GENERATOR_FOCUS_LABELS[focus]}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField>
              <Label htmlFor="gen-level" className="text-[13px] font-semibold">
                Niveau (optionnel)
              </Label>
              <select
                id="gen-level"
                data-testid="generator-level"
                className="flex h-[52px] w-full rounded-xl border border-line-strong bg-surface px-3 text-sm"
                value={form.level}
                onChange={(event) =>
                  patchForm({
                    level: event.target.value as WorkoutGeneratorLevel | '',
                  })
                }
              >
                <option value="">Débutant (par défaut)</option>
                {WORKOUT_GENERATOR_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {WORKOUT_GENERATOR_LEVEL_LABELS[level]}
                  </option>
                ))}
              </select>
            </FormField>

            {error ? <FormMessage>{error}</FormMessage> : null}

            <Button variant="pill" type="submit" data-testid="generator-submit">
              Voir ma recommandation
            </Button>
          </form>
        </div>
      </section>

      {result ? (
        <section
          id="generator-result"
          className="bg-muted/20 py-12"
          aria-live="polite"
        >
          <div className="mx-auto max-w-lg space-y-4 px-5">
            <TemplateResultCard template={result.primary} variant="primary" />
            {result.alternates.map((template) => (
              <TemplateResultCard
                key={template.catalogSlug}
                template={template}
                variant="alternate"
              />
            ))}

            <Button
              variant="pill"
              type="button"
              disabled={ctaPending}
              data-testid="generator-cta-primary"
              onClick={() => void handleStartWithRcoach(result.primary)}
            >
              {ctaPending ? 'Préparation…' : 'Commencer avec RCoach'}
            </Button>

            <p className="text-center text-sm text-text2">
              Déjà inscrit ?{' '}
              <Link className="font-semibold text-brand-accent" to="/auth/login">
                Se connecter
              </Link>
            </p>
          </div>
        </section>
      ) : null}

      <MarketingFaq items={FAQ} />

      <MarketingCta />
    </>
  )
}