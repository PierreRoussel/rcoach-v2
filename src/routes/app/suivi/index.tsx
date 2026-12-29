import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ChevronRight, SlidersHorizontal } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'

import { CycleGapCard } from '@/components/cycle/CycleGapCard'
import { CycleHeader } from '@/components/cycle/CycleHeader'
import { CycleLengthCard } from '@/components/cycle/CycleLengthCard'
import { CycleMessages } from '@/components/cycle/CycleMessages'
import { CycleRing } from '@/components/cycle/CycleRing'
import { ImportCopyButton } from '@/components/cycle/ImportCopyButton'
import { PeriodEditSheet } from '@/components/cycle/PeriodEditSheet'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useUserMeasurements } from '@/hooks/useUserMeasurements'
import { activateCycle } from '@/lib/cycle/actions'
import { isMinor, MIN_AGE } from '@/lib/cycle/age'
import { findHabits, habitText } from '@/lib/cycle/habits'
import { periodToExtend } from '@/lib/cycle/periods'
import { setPrivate, type Period } from '@/lib/cycle/private-store'
import { SYMPTOMS, toggleSymptom } from '@/lib/cycle/symptoms'
import { dayLabel, endPeriod, rangeLabel, startPeriod, useCycleView } from '@/lib/cycle/view'
import { requestConfirm } from '@/lib/ui/confirm-store'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/app/suivi/')({ component: CyclePage })

const card = 'rounded-[20px] bg-surface p-5'

function CyclePage() {
  const { ready, active } = useCycleView()
  if (!ready) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-12 w-48" /><Skeleton className="h-80 w-full rounded-[20px]" /></div>
  return active ? <CycleDashboard /> : <CycleConsent />
}

function CycleConsent() {
  const [agreed, setAgreed] = useState(false)
  const [oldEnough, setOldEnough] = useState(false)
  const [error, setError] = useState(false)
  const { data: measurements } = useUserMeasurements()
  const age = measurements?.age ?? null
  const ageUnknown = age == null
  if (age != null && age < MIN_AGE) {
    return (
      <div className="space-y-4 pb-8">
        <CycleHeader title="Mon cycle" back="/app/profile" />
        <p className={cn(card, 'm-0 text-[15px] leading-[1.45]')}>Ce suivi est réservé aux personnes de {MIN_AGE} ans et plus.</p>
      </div>
    )
  }
  return (
    <div className="space-y-4 pb-8">
      <CycleHeader title="Mon cycle" back="/app/profile" />
      <section className={cn(card, 'flex flex-col gap-4')}>
        <h2 className="m-0 text-xl font-bold">Un suivi simple, qui reste chez vous</h2>
        <ul className="m-0 flex list-none flex-col gap-3 p-0 text-[15px] leading-[1.45]">
          <li><b>Estimer</b> vos prochaines règles à partir de vos propres cycles, réguliers ou non.</li>
          {isMinor(age) ? null : <li><b>Comprendre</b> une hausse passagère de votre poids.</li>}
          <li><b>Repérer</b> vos propres habitudes, sans règle toute faite.</li>
        </ul>
      </section>
      <section className={cn(card, 'flex flex-col gap-4')}>
        <p className="m-0 text-sm leading-[1.55] text-text2">
          Vos dates restent sur ce téléphone. Ni votre coach, ni vos amis, ni RCoach ne peuvent les lire. Si vous allégez une
          séance, seul ce choix est enregistré en ligne, sans la raison. Si ce téléphone est perdu ou effacé, vos dates le seront
          aussi. Vous pouvez en garder une copie dans un fichier.
        </p>
        <label htmlFor="cycle-index-accord" className="flex min-h-11 items-center gap-3 text-[15px] font-semibold">
          <Checkbox id="cycle-index-accord" checked={agreed} onCheckedChange={(v) => { setAgreed(v === true); setError(false) }} className="size-6 shrink-0 rounded-[7px] border-line-strong" />
          J’accepte de noter ces données sur ce téléphone
        </label>
        {ageUnknown ? (
          <label htmlFor="cycle-index-age" className="flex min-h-11 items-center gap-3 text-[15px] font-semibold">
            <Checkbox id="cycle-index-age" checked={oldEnough} onCheckedChange={(v) => { setOldEnough(v === true); setError(false) }} className="size-6 shrink-0 rounded-[7px] border-line-strong" />
            J’ai {MIN_AGE} ans ou plus
          </label>
        ) : null}
        {error ? <p role="alert" className="m-0 text-sm text-destructive">{ageUnknown ? 'Cochez les deux cases pour activer le suivi.' : 'Cochez la case pour activer le suivi.'}</p> : null}
        <Button variant="pill" onClick={() => (agreed && (oldEnough || !ageUnknown) ? void activateCycle() : setError(true))}>Activer le suivi</Button>
        <ImportCopyButton disabled={() => (ageUnknown && !oldEnough ? `Confirmez d’abord que vous avez ${MIN_AGE} ans ou plus.` : null)}>
          {(open) => <Button variant="ghost" onClick={open}>Importer un fichier</Button>}
        </ImportCopyButton>
      </section>
    </div>
  )
}

/** Première date : sans elle, le suivi ne peut rien estimer. « Je ne sais plus » suffit. */
function LastPeriodCard() {
  const id = useId()
  const { today } = useCycleView()
  const [date, setDate] = useState('')
  const valid = date !== '' && date <= today
  return (
    <section className={cn(card, 'flex flex-col gap-3')}>
      <label htmlFor={id} className="text-base font-bold">Quand ont commencé vos dernières règles ?</label>
      <Input id={id} type="date" max={today} value={date} onChange={(event) => setDate(event.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="tonal" disabled={!valid} onClick={() => void startPeriod(date)}>Enregistrer</Button>
        <Button variant="ghost" onClick={() => void setPrivate({ firstDateSkipped: true })}>Je ne sais plus</Button>
      </div>
    </section>
  )
}

function CycleDashboard() {
  const navigate = useNavigate()
  const { current, window, estimate, estimateEnabled, profile, declareSkipped, firstDateSkipped, today, symptoms, periods, paused } = useCycleView()
  const { data: measurements } = useUserMeasurements()
  const [showAll, setShowAll] = useState(false)
  const [editing, setEditing] = useState<Period | null>(null)
  const chosen = symptoms[today] ?? []
  const habits = findHabits(periods.map((period) => period.start), symptoms, today)

  function toggle(name: string) {
    void setPrivate({ symptoms: { ...symptoms, [today]: toggleSymptom(chosen, name) } })
  }

  async function notePeriod() {
    const before = periods
    const undo = { action: { label: 'Annuler', onClick: () => void setPrivate({ periods: before }) } }
    if (current) {
      void endPeriod(current.start, today)
      toast('Fin des règles notée.', undo)
      return
    }
    const recent = periodToExtend(periods, today)
    if (recent) {
      const same = await requestConfirm({
        title: 'Les mêmes règles ?',
        description: `Vos dernières règles ont commencé le ${dayLabel(recent.start)}. Si ce sont les mêmes, elles seront prolongées jusqu’à aujourd’hui.`,
        confirmLabel: 'Oui, les prolonger',
        cancelLabel: 'Annuler',
      })
      if (!same) return
      void endPeriod(recent.start, today)
      toast('Durée des règles corrigée.', undo)
      return
    }
    void startPeriod(today)
    toast('Règles notées aujourd’hui.', undo)
  }

  return (
    <div className="space-y-4 pb-8">
      <CycleHeader
        title="Mon cycle"
        back="/app/profile"
        action={
          <Button variant="ghost" size="icon" className="bg-surface" aria-label="Réglages du cycle" onClick={() => void navigate({ to: '/app/suivi/reglages' })}>
            <SlidersHorizontal className="size-5" strokeWidth={1.75} />
          </Button>
        }
      />
      <section className={cn(card, 'flex flex-col gap-3')}>
        <CycleRing />
        <p className="m-0 text-center text-sm leading-[1.45] text-text2">
          {paused ? 'Suivi en pause.' : !estimateEnabled ? 'Notez vos règles quand elles arrivent.' : window ? (
            <>
              {window.wide ? 'Prochaines règles possibles' : 'Prochaines règles estimées'}<br />
              <b className="text-foreground">{window.from > today ? `entre le ${dayLabel(window.from)} et le ${dayLabel(window.to)}` : `d’ici le ${dayLabel(window.to)}`}</b>
              {profile.range ? (
                <span className="mt-1 block text-[13px]">
                  {window.source === 'noted' ? `D’après vos ${profile.lengths.length} derniers cycles` : 'D’après la durée que vous avez indiquée'} : {rangeLabel(profile.range)}.
                </span>
              ) : null}
            </>
          ) : estimate?.kind === 'none' && estimate.reason === 'overdue' ? 'Les cycles varient. Notez vos règles quand elles arrivent.'
            : 'L’estimation se construit avec vos dates.'}
        </p>
        <Button
          variant="pill"
          onClick={() => void notePeriod()}
        >
          {current ? 'Règles terminées' : 'Mes règles ont commencé'}
        </Button>
      </section>

      {periods.length === 0 && !firstDateSkipped ? <LastPeriodCard /> : null}
      <CycleMessages onEdit={setEditing} />
      {profile.gap && estimateEnabled ? <CycleGapCard gap={profile.gap} /> : null}
      {profile.source === null && !declareSkipped && estimateEnabled ? <CycleLengthCard /> : null}

      <section className={cn(card, 'flex flex-col gap-3')}>
        <h2 className="m-0 text-base font-bold">Aujourd’hui</h2>
        <div className="flex flex-wrap gap-2">
          {SYMPTOMS.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={chosen.includes(name)}
              onClick={() => toggle(name)}
              className={cn('min-h-11 rounded-full border-[1.5px] border-transparent bg-surface2 px-4 text-sm font-semibold', chosen.includes(name) && 'border-accent-ui text-brand-accent')}
            >
              {name}
            </button>
          ))}
        </div>
        {chosen.includes('Crampes') ? (
          <p className="m-0 rounded-2xl bg-surface2 p-3.5 text-sm leading-[1.5] text-text2">
            Faites ce qui vous convient aujourd’hui, repos compris. Si la douleur revient à chaque cycle, résiste au paracétamol ou
            vous empêche de travailler ou de bouger, parlez-en à un médecin ou une sage-femme.
          </p>
        ) : null}
        {chosen.includes('Plus faim') && !isMinor(measurements?.age) ? (
          <p className="m-0 rounded-2xl bg-surface2 p-3.5 text-sm leading-[1.5] text-text2">
            Avoir plus faim avant les règles est fréquent. Un jour au-dessus ne change pas votre tendance.
          </p>
        ) : null}
      </section>

      {habits.length ? (
        <section className={cn(card, 'flex flex-col gap-3')}>
          <h2 className="m-0 text-base font-bold">Vos habitudes</h2>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {habits.map((habit) => (
              <li key={habit.symptom}>
                <span className="block text-[15px] font-semibold">{habit.symptom}</span>
                <span className="block text-[13px] leading-[1.45] text-text2">{habitText(habit)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {periods.length ? <section className={cn(card, 'pb-2')}>
        <h2 className="m-0 mb-1 text-base font-bold">Règles notées</h2>
        <ul className="m-0 list-none divide-y divide-line p-0">
          {periods.slice(0, showAll ? undefined : 5).map((p) => (
            <li key={p.start}>
              <button type="button" onClick={() => setEditing(p)} className="flex min-h-14 w-full items-center justify-between text-left text-foreground">
                <span>
                  <span className="block text-[15px] font-semibold">{p.end ? `Du ${dayLabel(p.start)} au ${dayLabel(p.end)}` : `Depuis le ${dayLabel(p.start)}`}</span>
                  <span className="block text-[13px] font-normal text-text2">{p.end ? 'Toucher pour corriger' : 'En cours'}</span>
                </span>
                <ChevronRight className="size-[18px] text-text2" strokeWidth={1.75} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        {periods.length > 5 && !showAll ? (
          <button type="button" className="min-h-11 text-sm font-semibold text-brand-accent" onClick={() => setShowAll(true)}>Tout afficher</button>
        ) : null}
      </section> : null}
      <PeriodEditSheet period={editing} onClose={() => setEditing(null)} />
    </div>
  )
}
