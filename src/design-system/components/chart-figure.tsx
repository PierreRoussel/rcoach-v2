import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

type ChartFigureTable = {
  headers: readonly string[]
  rows: ReadonlyArray<ReadonlyArray<string | number>>
}

type ChartFigureProps = {
  /** Phrase lue par les lecteurs d'écran (voir `lib/ui/chart-summary`). */
  summary: string
  children: ReactNode
  /** Tableau des données, repliable sous le graphique (utile au coach, web first). */
  table?: ChartFigureTable
  className?: string
}

/**
 * Enveloppe accessible d'un graphique Recharts (WCAG 1.1.1) : `figure` + résumé en
 * `figcaption` masqué visuellement, et tableau « Voir les données » optionnel.
 */
export function ChartFigure({ summary, children, table, className }: ChartFigureProps) {
  return (
    <figure className={cn('m-0', className)}>
      {children}
      <figcaption className="sr-only">{summary}</figcaption>
      {table && table.rows.length > 0 ? (
        <details className="mt-2 text-sm" data-testid="chart-data-table">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-brand-accent">
            Voir les données
          </summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="text-text2">
                  {table.headers.map((header) => (
                    <th key={header} scope="col" className="py-1.5 pr-3 font-semibold">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, rowIndex) => (
                  <tr key={rowIndex} className="border-t border-line">
                    {row.map((cell, cellIndex) =>
                      cellIndex === 0 ? (
                        <th key={cellIndex} scope="row" className="py-1.5 pr-3 font-medium">
                          {cell}
                        </th>
                      ) : (
                        <td key={cellIndex} className="py-1.5 pr-3">
                          {cell}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : null}
    </figure>
  )
}
