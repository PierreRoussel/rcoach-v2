import { Card } from '@/components/ui/card'

type ResultRow = {
  label: string
  value: string
  hint?: string
}

type CalculatorResultPanelProps = {
  title?: string
  rows: ResultRow[]
  testId?: string
}

export function CalculatorResultPanel({
  title = 'Résultat',
  rows,
  testId = 'calculator-result',
}: CalculatorResultPanelProps) {
  if (rows.length === 0) {
    return null
  }

  return (
    <Card
      className="rounded-[20px] border-0 bg-surface2 p-5 shadow-none"
      data-testid={testId}
      aria-live="polite"
    >
      <h2 className="text-base font-bold text-foreground">{title}</h2>
      <dl className="mt-4 space-y-4">
        {rows.map((row) => (
          <div key={row.label}>
            <dt className="text-sm text-text2">{row.label}</dt>
            <dd className="font-display text-2xl font-bold tabular-nums text-foreground">{row.value}</dd>
            {row.hint ? <p className="mt-1 text-xs text-text3">{row.hint}</p> : null}
          </div>
        ))}
      </dl>
    </Card>
  )
}