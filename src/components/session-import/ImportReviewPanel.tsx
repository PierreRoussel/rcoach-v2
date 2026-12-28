import { useState } from 'react'
import { AlertTriangle, ChevronDown, Eye } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Pill } from '@/design-system'
import { formatImportedSet } from '@/lib/session-import/format-imported-set'
import type { ImportedSession } from '@/lib/session-import/schema'
import type { ReviewAlert, ReviewItem } from '@/lib/session-import/to-template-draft'
import { summarizeImport } from '@/lib/session-import/to-template-draft'
import { resolveExerciseDisplayName } from '@/lib/workout/translate-exercise-name'
import type { Exercise } from '@/lib/graphql/operations'

type Props = {
  session: ImportedSession
  items: ReviewItem[]
  alerts: ReviewAlert[]
  catalogById: Map<string, Exercise>
  sourceImages: string[]
  onOpenChoice: (itemKey: string) => void
  onUnparsedToNote: (line: string) => void
  onUnparsedIgnore: (line: string) => void
}

function statusPill(item: ReviewItem) {
  if (item.decision?.kind === 'ignore') return <Pill>Ignoré</Pill>
  if (item.resolution.status === 'sure') return null
  if (!item.decision) return <Pill tone="streak">Inconnu</Pill>
  const autoId = (item.resolution.exercise ?? item.resolution.candidates[0]?.exercise)?.id
  return item.decision.kind === 'catalog' && item.decision.exerciseId === autoId ? (
    <Pill tone="accent">À vérifier</Pill>
  ) : null
}

export function ImportReviewPanel({
  session,
  items,
  alerts,
  catalogById,
  sourceImages,
  onOpenChoice,
  onUnparsedToNote,
  onUnparsedIgnore,
}: Props) {
  const [sourceOpenKey, setSourceOpenKey] = useState<string | null>(null)
  const [unparsedOpen, setUnparsedOpen] = useState(true)
  const summary = summarizeImport(items)
  const alertsByItem = new Map<string, ReviewAlert[]>()
  for (const alert of alerts) {
    if (!alert.itemKey) continue
    alertsByItem.set(alert.itemKey, [...(alertsByItem.get(alert.itemKey) ?? []), alert])
  }

  function scrollTo(itemKey: string | null) {
    const target = document.getElementById(itemKey ? `import-item-${itemKey}` : 'import-unparsed')
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <div className="space-y-4">
      <Card className="rounded-[20px] p-5" data-testid="import-summary">
        <p className="text-base font-bold">
          {summary.exerciseCount} exercice{summary.exerciseCount > 1 ? 's' : ''}, {summary.setCount} série
          {summary.setCount > 1 ? 's' : ''}.{' '}
          {alerts.length === 0
            ? 'Rien à vérifier.'
            : `${alerts.length} point${alerts.length > 1 ? 's' : ''} à vérifier.`}
        </p>
        {alerts.length > 0 ? (
          <ul className="mt-3 space-y-1">
            {alerts.map((alert) => (
              <li key={alert.key}>
                <button
                  type="button"
                  className={
                    alert.level === 'blocking'
                      ? 'text-left text-sm font-semibold text-brand-accent underline-offset-2 hover:underline'
                      : 'text-left text-sm text-text2 underline-offset-2 hover:underline'
                  }
                  onClick={() => scrollTo(alert.itemKey)}
                >
                  {alert.level === 'blocking' ? '• ' : '◦ '}
                  {alert.message}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      {items.map((item) => {
        const chosen =
          item.decision?.kind === 'catalog' ? catalogById.get(item.decision.exerciseId) : null
        const itemAlerts = alertsByItem.get(item.key) ?? []
        const block = session.blocks[item.blockIndex]
        const ignored = item.decision?.kind === 'ignore'
        return (
          <Card
            key={item.key}
            id={`import-item-${item.key}`}
            data-testid="import-review-item"
            className={`rounded-[20px] p-5 ${ignored ? 'opacity-60' : ''}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-bold">
                  {chosen ? resolveExerciseDisplayName(chosen, 'fr') : item.imported.raw_name}
                </h2>
                {chosen && item.imported.raw_name !== resolveExerciseDisplayName(chosen, 'fr') ? (
                  <p className="text-xs text-text2">Lu : « {item.imported.raw_name} »</p>
                ) : null}
                {block?.kind === 'superset' ? (
                  <p className="text-xs font-semibold text-text2">Superset {item.blockIndex + 1}</p>
                ) : null}
              </div>
              {statusPill(item)}
            </div>

            <ol className="mt-3 space-y-1 text-sm tabular-nums">
              {item.imported.sets.map((set, index) => (
                <li
                  key={index}
                  className={
                    set.copied || item.imported.confidence.values === 'low'
                      ? 'rounded-[8px] bg-soft-accent px-2 py-0.5 text-soft-accent-fg'
                      : 'px-2 py-0.5'
                  }
                >
                  {index + 1}. {formatImportedSet(set)}
                </li>
              ))}
            </ol>
            {item.imported.notes ? (
              <p className="mt-2 text-sm text-text2">Note : {item.imported.notes}</p>
            ) : null}
            {itemAlerts.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {itemAlerts.map((alert) => (
                  <li key={alert.key} className="flex items-start gap-1.5 text-xs text-text2">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-accent-ui" />
                    {alert.message}
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="soft" size="sm" onClick={() => onOpenChoice(item.key)}>
                {item.decision ? 'Changer' : 'Choisir l’exercice'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSourceOpenKey(sourceOpenKey === item.key ? null : item.key)}
              >
                <Eye className="size-4" />
                Voir la source
              </Button>
            </div>
            {sourceOpenKey === item.key ? (
              <div className="mt-3 space-y-2 rounded-[12px] bg-surface2 p-3 text-sm">
                {item.imported.source_ref ? <p className="whitespace-pre-wrap">{item.imported.source_ref}</p> : null}
                {sourceImages.map((src, index) => (
                  <img
                    key={index}
                    src={src}
                    alt={`Source page ${index + 1}`}
                    loading="lazy"
                    decoding="async"
                    className="w-full rounded-[8px]"
                  />
                ))}
              </div>
            ) : null}
          </Card>
        )
      })}

      {session.unparsed_lines.length > 0 ? (
        <Card id="import-unparsed" className="rounded-[20px] p-5" data-testid="import-unparsed">
          <button
            type="button"
            className="flex w-full items-center justify-between text-left"
            onClick={() => setUnparsedOpen((open) => !open)}
          >
            <h2 className="text-base font-bold">
              Lignes non comprises ({session.unparsed_lines.length})
            </h2>
            <ChevronDown className={`size-4 transition-transform ${unparsedOpen ? 'rotate-180' : ''}`} />
          </button>
          {unparsedOpen ? (
            <ul className="mt-3 space-y-3">
              {session.unparsed_lines.map((line, index) => (
                <li key={`${index}-${line}`} className="text-sm">
                  <p className="whitespace-pre-wrap">{line}</p>
                  <div className="mt-1 flex gap-2">
                    <Button variant="soft" size="sm" onClick={() => onUnparsedToNote(line)}>
                      Ajouter comme note
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => onUnparsedIgnore(line)}>
                      Ignorer
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      ) : null}
    </div>
  )
}
