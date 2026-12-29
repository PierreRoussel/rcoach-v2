import { createFileRoute, Navigate } from '@tanstack/react-router'
import { AlertCircle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { CoachPageTitle } from '@/components/coach/CoachPageTitle'
import { CARD, Notice } from '@/components/group-class/class-ui'
import { ClassForm } from '@/components/group-class/coach/ClassForm'
import { ClassesBack, CoachClassPage } from '@/components/group-class/coach/coach-page'
import { DateList } from '@/components/group-class/coach/DateList'
import { PublishedCard } from '@/components/group-class/coach/PublishedCard'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/design-system'
import { useCoachGroupClassesToday, usePublishGroupClass } from '@/hooks/useCoachGroupClasses'
import { useCoachSessionTemplates } from '@/hooks/useCoachSessionTemplates'
import {
  classFormDates,
  emptyClassForm,
  toPublishInput,
  validateClassForm,
} from '@/lib/group-class/class-form'
import { describeCoachError } from '@/lib/group-class/errors'
import { formatClock } from '@/lib/group-class/format'
import { onlineLabel, plural } from '@/lib/group-class/labels'
import { formatDateKey, formatWeekdays } from '@/lib/group-class/recurrence'

export const Route = createFileRoute('/coach/classes/new')({
  component: NewClassPage,
})

function NewClassPage() {
  const [form, setForm] = useState(emptyClassForm)
  const [submitted, setSubmitted] = useState(false)
  /** Mobile : les dates sont relues sur leur propre écran avant de publier. */
  const [reviewing, setReviewing] = useState(false)
  const topRef = useRef<HTMLDivElement>(null)
  const overview = useCoachGroupClassesToday()
  const liveRight = overview.data?.live_right
  // Le choix « Live » ne compte que si le coach y a droit.
  const values = useMemo(() => ({ ...form, live: form.live && liveRight === 'ok' }), [form, liveRight])
  const templatesQuery = useCoachSessionTemplates()
  const templates = templatesQuery.data
  const publish = usePublishGroupClass()

  const errors = submitted ? validateClassForm(values) : {}
  const errorCount = Object.keys(errors).length
  const dates = useMemo(() => classFormDates(values), [values])
  const first = dates[0]
  const last = dates.at(-1)

  useEffect(() => {
    if (reviewing || publish.isSuccess) window.scrollTo({ top: 0 })
  }, [reviewing, publish.isSuccess])

  if (overview.data && !overview.data.can_publish) return <Navigate to="/coach/classes" replace />

  const heading =
    dates.length > 1
      ? `${plural(dates.length, 'séance')}, ${formatWeekdays(dates)} à ${formatClock(values.time)}`
      : `Une séance à ${formatClock(values.time)}`
  const span =
    first && last
      ? first === last
        ? formatDateKey(first, { year: true })
        : `du ${formatDateKey(first, { year: first.slice(0, 4) !== last.slice(0, 4) })} au ${formatDateKey(last, { year: true })}`
      : ''
  const publishLabel = dates.length > 1 ? `Publier ${dates.length} séances` : 'Publier le cours'

  if (publish.data) {
    return (
      <div className="py-2">
        <CoachPageTitle title="Cours publié" />
        <PublishedCard
          classId={publish.data.class_id}
          title={values.title}
          token={publish.data.share_token}
          clientsOnly={values.access === 'clients'}
          guests={values.online && values.live && values.guestAllowed}
          summary={`${values.title}, ${dates.length > 1 ? `${plural(dates.length, 'séance')} ` : ''}${span}, ${plural(values.capacity, 'place')}.`}
        />
      </div>
    )
  }

  function check(): boolean {
    setSubmitted(true)
    if (Object.keys(validateClassForm(values)).length === 0) return true
    topRef.current?.scrollIntoView({ block: 'start' })
    topRef.current?.focus({ preventScroll: true })
    return false
  }

  function submit() {
    if (!check()) {
      setReviewing(false)
      return
    }
    publish.mutate(toPublishInput(values, templates.find((item) => item.id === values.templateId)))
  }

  const failure = publish.error ? (
    <Notice role="alert" tone="warning" icon={AlertCircle}>
      {describeCoachError(publish.error)}
    </Notice>
  ) : null
  const publishButton = (
    <Button variant="pill" disabled={publish.isPending || dates.length === 0} onClick={submit}>
      {publish.isPending ? 'Publication…' : publishLabel}
    </Button>
  )
  const copyNote =
    'Le contenu du modèle est copié dans chaque séance. Le modifier ensuite ne change pas les séances publiées.'

  if (reviewing && errorCount === 0) {
    return (
      <div className="flex flex-col gap-4 lg:hidden">
        <CoachPageTitle title="Vérifier les dates" />
        <Button variant="ghost" className="self-start bg-transparent px-0" onClick={() => setReviewing(false)}>
          Modifier
        </Button>
        <PageHeader
          eyebrow="Avant de publier"
          title={heading}
          description={`${span.charAt(0).toUpperCase()}${span.slice(1)}. ${plural(values.capacity, 'place')} par séance, ${values.online ? onlineLabel(values) : values.venue}.`}
        />
        <section className="rounded-[20px] bg-surface p-4">
          <DateList dates={dates} />
        </section>
        <p className="text-[13px] text-text2">{copyNote}</p>
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 flex flex-col gap-2 bg-background px-4 py-3 md:bottom-0">
          {failure}
          {publishButton}
        </div>
      </div>
    )
  }

  return (
    <CoachClassPage back={<ClassesBack />} title="Nouveau cours">
      <div ref={topRef} tabIndex={-1} className="scroll-mt-4 outline-none">
        {errorCount > 0 ? (
          <Notice
            role="alert"
            tone="warning"
            icon={AlertCircle}
            title={errorCount > 1 ? `${errorCount} points à corriger` : 'Un point à corriger'}
          >
            {Object.values(errors).join(' ')}
          </Notice>
        ) : null}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <ClassForm values={form} errors={errors} onChange={setForm} templates={templates} liveRight={liveRight} />
        <aside className="hidden lg:sticky lg:top-8 lg:block">
          <section className={CARD}>
            <div>
              <h2 className="text-base font-bold">{first ? heading : 'Dates à vérifier'}</h2>
              <p className="text-[13px] text-text2">
                {first
                  ? `${span.charAt(0).toUpperCase()}${span.slice(1)}, ${plural(values.capacity, 'place')}${dates.length > 1 ? ' par séance' : ''}.`
                  : 'Choisissez la première date pour voir la liste.'}
              </p>
            </div>
            {dates.length > 1 ? <DateList dates={dates} columns /> : null}
            {failure}
            <Button variant="pill" disabled={publish.isPending} onClick={submit}>
              {publish.isPending ? 'Publication…' : publishLabel}
            </Button>
            <p className="text-[13px] text-text2">{copyNote}</p>
          </section>
        </aside>
      </div>
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 bg-background px-4 py-3 md:bottom-0 lg:hidden">
        <Button
          variant="pill"
          onClick={() => {
            if (check()) setReviewing(true)
          }}
        >
          {dates.length > 1 ? `Vérifier les ${dates.length} dates` : 'Vérifier la date'}
        </Button>
      </div>
    </CoachClassPage>
  )
}
