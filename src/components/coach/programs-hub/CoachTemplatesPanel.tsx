import { Copy, Dumbbell, Pencil, Search } from 'lucide-react'
import { useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Pill } from '@/design-system'
import {
  filterCoachTemplatesByQuery,
  templateMuscleSummary,
  templateWorkingSetCount,
} from '@/lib/coach/coach-session-templates'
import { PROGRAM_SESSION_DOT_CLASS, sessionColorToken } from '@/lib/coach/program-builder'
import type { WorkoutTemplate } from '@/lib/graphql/operations'
import { cn } from '@/lib/utils'
import { describeActionError } from '@/lib/ui/query-error'

type CoachTemplatesPanelProps = {
  templates: WorkoutTemplate[]
  isLoading: boolean
  error: unknown
  usage: Map<string, number>
  onOpen: (templateId: string) => void
  onCreate: () => void
  onImportPersonal: () => void
}

/** Bibliothèque de modèles de séance du coach (onglet « Modèles de séance »). */
export function CoachTemplatesPanel({
  templates,
  isLoading,
  error,
  usage,
  onOpen,
  onCreate,
  onImportPersonal,
}: CoachTemplatesPanelProps) {
  const [query, setQuery] = useState('')
  const visible = useMemo(
    () => filterCoachTemplatesByQuery(templates, query),
    [templates, query],
  )

  return (
    <section aria-labelledby="coach-templates-title" className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 id="coach-templates-title" className="text-base font-bold text-text">
            Bibliothèque de séances
          </h2>
          <p className="text-[13px] text-text2">
            Réservée à vos programmes : ces modèles n’apparaissent pas dans vos séances perso.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative block sm:w-72">
            <span className="sr-only">Rechercher un modèle</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text3"
              aria-hidden
            />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nom, exercice…"
              className="h-11 pl-10"
            />
          </label>
          <Button type="button" variant="soft" className="h-11" onClick={onImportPersonal}>
            <Copy className="size-4" />
            Copier depuis mes séances
          </Button>
        </div>
      </div>

      {isLoading ? <p className="text-sm text-text2">Chargement des modèles…</p> : null}
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {describeActionError(error, 'Impossible de charger les modèles.')}
        </p>
      ) : null}

      {!isLoading && templates.length === 0 ? (
        <div className="rounded-[20px] bg-surface p-8 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-surface2 text-brand-accent">
            <Dumbbell className="size-5" aria-hidden />
          </span>
          <h3 className="mt-3 text-base font-bold text-text">Aucun modèle de séance</h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-text2">
            Composez vos séances types (Push, Pull, Full body…) une fois, puis posez-les
            dans vos programmes en un glisser-déposer.
          </p>
          <Button type="button" variant="soft" className="mt-4" onClick={onCreate}>
            Créer un modèle
          </Button>
        </div>
      ) : null}

      {templates.length > 0 && visible.length === 0 ? (
        <p className="rounded-[20px] bg-surface p-5 text-sm text-text2">
          Aucun modèle ne correspond à « {query.trim()} ».
        </p>
      ) : null}

      {visible.length > 0 ? (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((template) => (
            <li key={template.id}>
              <TemplateCard
                template={template}
                usage={usage.get(template.id) ?? 0}
                onOpen={() => onOpen(template.id)}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

function TemplateCard({
  template,
  usage,
  onOpen,
}: {
  template: WorkoutTemplate
  usage: number
  onOpen: () => void
}) {
  const muscles = templateMuscleSummary(template)
  const exerciseCount = template.workout_template_exercises.length
  const setCount = templateWorkingSetCount(template)

  return (
    <article className="flex h-full flex-col gap-4 rounded-[20px] bg-surface p-5">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            PROGRAM_SESSION_DOT_CLASS[sessionColorToken(template.id)],
            'mt-1.5 size-2.5 shrink-0',
          )}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-bold text-text">{template.name}</h3>
          <p className="text-[13px] tabular-nums text-text2">
            {exerciseCount} exercice{exerciseCount > 1 ? 's' : ''}
            {setCount > 0 ? ` · ${setCount} série${setCount > 1 ? 's' : ''}` : ''}
          </p>
        </div>
      </div>

      {muscles.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {muscles.map((muscle) => (
            <Pill key={muscle} className="bg-surface2 text-text2">
              {muscle}
            </Pill>
          ))}
        </div>
      ) : null}

      <div className="mt-auto flex items-center justify-between gap-3">
        <span className="text-[13px] text-text2">
          {usage > 0
            ? `Dans ${usage} programme${usage > 1 ? 's' : ''}`
            : 'Pas encore utilisé'}
        </span>
        <Button
          type="button"
          variant="soft"
          size="sm"
          className="h-11"
          aria-label={`Modifier ${template.name}`}
          onClick={onOpen}
        >
          <Pencil className="size-4" />
          Modifier
        </Button>
      </div>
    </article>
  )
}
