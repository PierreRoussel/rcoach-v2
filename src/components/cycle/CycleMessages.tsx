import { differenceInCalendarDays, parseISO } from 'date-fns'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { exportCycleCopy } from '@/lib/cycle/actions'
import { shouldSuggestMedicalAdvice } from '@/lib/cycle/cycle'
import { setPrivate, type Period } from '@/lib/cycle/private-store'
import { setPaused, useCycleView } from '@/lib/cycle/view'

/** Au-delà, on demande d'abord si la fin a été oubliée. */
const LONG_PERIOD_DAYS = 8
const ADVICE_EVERY_DAYS = 90
const COPY_AFTER_CYCLES = 3

function Message({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-[20px] bg-surface p-5">
      <div>
        <h2 className="m-0 text-base font-bold">{title}</h2>
        <p className="mt-1 mb-0 text-sm leading-[1.5] text-text2">{text}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">{children}</div>
    </section>
  )
}

/** Un seul message à la fois, calme, jamais en notification. Aucun ne pose de diagnostic. */
export function CycleMessages({ onEdit }: { onEdit: (period: Period) => void }) {
  const view = useCycleView()
  const { periods, today, openDays, heavy, paused, estimateEnabled } = view
  const last = periods[0]
  if (!last) return null

  if (openDays != null && openDays > LONG_PERIOD_DAYS && view.longPeriodFor !== last.start) {
    return (
      <Message title="Sont-elles terminées ?" text={`Vos dernières règles sont notées depuis ${openDays} jours, sans date de fin.`}>
        <Button variant="tonal" onClick={() => onEdit(last)}>Oui, noter la fin</Button>
        <Button variant="tonal" onClick={() => void setPrivate({ longPeriodFor: last.start })}>Non, pas encore</Button>
      </Message>
    )
  }

  const adviceDue = !view.longPeriodAdviceOn ||
    differenceInCalendarDays(parseISO(today), parseISO(view.longPeriodAdviceOn)) >= ADVICE_EVERY_DAYS
  if (adviceDue && (heavy || (openDays != null && view.longPeriodFor === last.start))) {
    return (
      <Message
        title="Règles longues ou abondantes"
        text="Des règles longues ou abondantes méritent d’en parler à un médecin ou une sage-femme, surtout en cas de grande fatigue ou d’essoufflement."
      >
        <Button variant="tonal" onClick={() => void setPrivate({ longPeriodAdviceOn: today })}>Compris</Button>
      </Message>
    )
  }

  if (
    view.adviceSeenFor !== last.start &&
    shouldSuggestMedicalAdvice(periods.map((period) => period.start), today, { estimateEnabled, paused })
  ) {
    return (
      <Message
        title="Plus de 3 mois sans date"
        text="Vos dernières règles notées datent de plus de 3 mois. Grossesse, contraception, ménopause, stress, sport intense ou alimentation insuffisante peuvent l’expliquer. Si ce n’est pas un oubli, parlez-en à un médecin ou une sage-femme. En cas de doute, un test de grossesse est le premier pas."
      >
        <Button variant="tonal" onClick={() => void setPrivate({ adviceSeenFor: last.start })}>Compris</Button>
        <Button variant="tonal" onClick={() => void setPaused(true)}>Mettre en pause</Button>
      </Message>
    )
  }

  if (!view.copySuggested && !view.lastExport && periods.length > COPY_AFTER_CYCLES) {
    return (
      <Message title="Garder une copie ?" text="Vos dates n’existent que sur ce téléphone. Une copie dans un fichier permet de les retrouver s’il est perdu.">
        <Button variant="tonal" onClick={() => void exportCycleCopy()}>Exporter</Button>
        <Button variant="ghost" onClick={() => void setPrivate({ copySuggested: true })}>Plus tard</Button>
      </Message>
    )
  }
  return null
}
