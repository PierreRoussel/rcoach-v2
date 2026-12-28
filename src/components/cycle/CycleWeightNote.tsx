import { Link } from '@tanstack/react-router'
import { addDays, parseISO } from 'date-fns'
import { ChevronRight } from 'lucide-react'

import { useUserMeasurements } from '@/hooks/useUserMeasurements'
import { useWeightEntries } from '@/hooks/useWeightEntries'
import { isMinor } from '@/lib/cycle/age'
import { keyOf, useCycleView } from '@/lib/cycle/view'

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length

/** Pesées des jours de règles (2 au moins) comparées aux 7 jours d'avant (3 au moins). */
export function CycleWeightNote() {
  const { visible, periods, today } = useCycleView()
  const { data: entries = [] } = useWeightEntries()
  const { data: measurements } = useUserMeasurements()
  const last = periods[0]
  if (!visible || !last || isMinor(measurements?.age)) return null
  const between = (from: string, to: string) =>
    entries.filter((e) => { const k = e.logged_at.slice(0, 10); return k >= from && k <= to }).map((e) => Number(e.weight_kg))
  const during = between(last.start, last.end ?? today)
  const before = between(keyOf(addDays(parseISO(last.start), -7)), keyOf(addDays(parseISO(last.start), -1)))
  if (during.length < 2 || before.length < 3) return null
  const diff = mean(during) - mean(before)
  if (diff < 0.3 || diff > 1) return null
  return (
    <section className="rounded-[20px] bg-surface p-5">
      <h2 className="m-0 text-base font-bold">+{diff.toFixed(1).replace('.', ',')} kg ces derniers jours</h2>
      <p className="mt-1 mb-1 text-sm leading-[1.5] text-text2">
        Une petite hausse juste avant et au début des règles est fréquente, souvent due à l’eau.
      </p>
      <Link to="/app/suivi" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-accent no-underline">
        Ouvrir Mon cycle <ChevronRight className="size-4" aria-hidden />
      </Link>
    </section>
  )
}
