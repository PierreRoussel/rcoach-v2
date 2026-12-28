import { Link } from '@tanstack/react-router'
import { addMonths, format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { BarChart3, ChevronLeft, ChevronRight, PencilLine } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'

import { RISK_COLORS, RISK_TEXT_COLORS } from './risk-colors'
import { Button } from '@/components/ui/button'
import { RC, muscleColor } from '@/components/workout/recap/colors'
import { SegmentRing } from '@/components/workout/recap/SegmentRing'
import {
  RISK_LABELS,
  TIME_SLOTS,
  averageWorkoutHeartRate,
  buildMonthCalendar,
  pairPlannedSessions,
  completedPrescriptions,
  type AdherenceSummary,
  type CalendarDayStatus,
  type DietSummary,
  type EngagementRisk,
  type HabitGrid,
  type InsightWorkout,
  type PlannedSession,
  type WeeklyAttendance,
  type WeightTrend,
  workoutAverageRpe,
  workoutVolume,
} from '@/lib/coach/client-insights'
import { NOT_SHARED_HINT, NOT_SHARED_HOW_TO } from '@/lib/coach/data-sharing'
import { WEEKDAY_LABELS } from '@/lib/coach/program-builder'
import { MUSCLE_GROUP_LABELS, normalizeMuscleGroup } from '@/lib/stats/muscle-groups'
import { countLabel, pluralWord } from '@/lib/i18n/plural'

// ---------------------------------------------------------------------------
// Briques
// ---------------------------------------------------------------------------

type TileProps = {
  span?: 1 | 2 | 3 | 4
  children: ReactNode
  testId?: string
  style?: React.CSSProperties
  /** Rend la tuile cliquable (ouvre un détail). */
  onOpen?: () => void
  openLabel?: string
}

export function InsightTile({ span = 1, children, testId, style, onOpen, openLabel }: TileProps) {
  const spanClass = span === 1 ? '' : ` rcp-span${span}`
  const interactive = onOpen
    ? {
        role: 'button' as const,
        tabIndex: 0,
        'aria-label': openLabel,
        onClick: onOpen,
        onKeyDown: (event: React.KeyboardEvent) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onOpen()
          }
        },
      }
    : {}
  return (
    <section
      className={`rcp-tile${spanClass}${onOpen ? ' rcp-tile-open' : ''}`}
      data-testid={testId}
      style={style}
      {...interactive}
    >
      {children}
    </section>
  )
}

export function Eyebrow({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <h2 className="rcp-eb" style={color ? { color, margin: 0 } : { margin: 0 }}>
      {children}
    </h2>
  )
}


function fmt(value: number, digits = 0) {
  return value.toLocaleString('fr-FR', { maximumFractionDigits: digits })
}

// ---------------------------------------------------------------------------
// Décrochage
// ---------------------------------------------------------------------------

export function RiskTile({ risk }: { risk: EngagementRisk }) {
  const color = RISK_COLORS[risk.level]
  const textColor = RISK_TEXT_COLORS[risk.level]
  return (
    <InsightTile span={2} testId="client-tile-risk" style={{ flexDirection: 'row', gap: 16 }}>
      <div style={{ flex: 'none' }}>
        <Eyebrow color={textColor}>Décrochage</Eyebrow>
        <div className="rcp-ringwrap">
          <SegmentRing value={risk.score / 5} max={20} color={color} />
          <div className="rcp-ringv">
            <b>{risk.score}</b>
            <span>/ 100</span>
          </div>
        </div>
        <div style={{ textAlign: 'center', fontWeight: 700, color: textColor }}>{RISK_LABELS[risk.level]}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 0 }}>
        <span className="rcp-tl" style={{ marginBottom: 2 }}>Signaux sur les 14 derniers jours</span>
        {risk.signals.length === 0 ? (
          <div className="rcp-sig">
            <span>
              <b>Aucun signal d&apos;alerte</b>
              Rythme régulier, séances et suivi à jour.
            </span>
          </div>
        ) : (
          risk.signals.map((signal) => (
            <div key={signal.id} className="rcp-sig">
              <span
                aria-hidden
                style={{ width: 8, height: 8, borderRadius: 4, background: color, marginTop: 5, flex: 'none' }}
              />
              <span style={{ flex: 1 }}>
                <b>{signal.label}</b>
                {signal.detail}
              </span>
              <span style={{ color: RC.text3, fontWeight: 700 }}>+{signal.points}</span>
            </div>
          ))
        )}
      </div>
    </InsightTile>
  )
}

// ---------------------------------------------------------------------------
// Assiduité
// ---------------------------------------------------------------------------

export function AdherenceTile({ adherence }: { adherence: AdherenceSummary }) {
  return (
    <InsightTile testId="client-tile-adherence">
      <Eyebrow>Assiduité</Eyebrow>
      <div className="rcp-ringwrap">
        <SegmentRing value={((adherence.rate ?? 0) / 100) * 20} max={20} color={RC.gold} />
        <div className="rcp-ringv">
          <b>{adherence.rate == null ? '—' : `${adherence.rate}%`}</b>
          <span>28 jours</span>
        </div>
      </div>
      <span className="rcp-tl">
        {adherence.planned > 0
          ? `${adherence.done} / ${adherence.planned} ${pluralWord(adherence.planned, 'séance prévue réalisée', 'séances prévues réalisées')}`
          : 'Aucune séance planifiée sur la période'}
      </span>
    </InsightTile>
  )
}

export function FrequencyTile({ risk, lastWorkoutAt }: { risk: EngagementRisk; lastWorkoutAt: string | null }) {
  const baseline = risk.sessionsPerWeekBaseline
  const delta = baseline ? Math.round((risk.sessionsPerWeekRecent / baseline - 1) * 100) : null
  return (
    <InsightTile testId="client-tile-frequency">
      <Eyebrow>Fréquence</Eyebrow>
      <div className="rcp-tv">
        {fmt(risk.sessionsPerWeekRecent, 1)}
        <small> /sem.</small>
      </div>
      {delta != null ? (
        <span
          className="rcp-pill"
          style={delta < 0 ? { background: RC.inset, color: RC.text2, alignSelf: 'flex-start' } : { alignSelf: 'flex-start' }}
        >
          {delta > 0 ? '+' : ''}
          {delta} % vs 6 sem. avant
        </span>
      ) : null}
      <span className="rcp-tl" style={{ marginTop: 'auto' }}>
        {lastWorkoutAt
          ? `Dernière séance le ${format(new Date(lastWorkoutAt), 'd MMM', { locale: fr })}${
              risk.daysSinceLastWorkout != null ? ` (J-${risk.daysSinceLastWorkout})` : ''
            }`
          : 'Aucune séance sur la période'}
      </span>
    </InsightTile>
  )
}

/** Fréquence cardiaque des séances mesurées par la montre (audit P1-05). */
export function HeartRateTile({ workouts }: { workouts: InsightWorkout[] }) {
  const heart = averageWorkoutHeartRate(workouts)
  return (
    <InsightTile testId="client-tile-heart-rate">
      <Eyebrow>FC des séances</Eyebrow>
      <div className="rcp-tv">
        {heart.avgBpm ?? '—'}
        <small> bpm moy.</small>
      </div>
      <span className="rcp-tl" style={{ marginTop: 'auto' }}>
        {heart.measuredCount > 0
          ? `${countLabel(heart.measuredCount, 'séance mesurée', 'séances mesurées')}${heart.maxBpm ? ` · max ${heart.maxBpm} bpm` : ''}`
          : 'Aucune séance mesurée par une montre'}
      </span>
    </InsightTile>
  )
}

export function WeeklyAttendanceTile({ weeks }: { weeks: WeeklyAttendance[] }) {
  const max = Math.max(1, ...weeks.map((w) => Math.max(w.done, w.planned)))
  const width = 560
  const height = 120
  const top = 16
  const slot = width / weeks.length
  const bar = Math.min(26, slot - 10)
  return (
    <InsightTile span={2} testId="client-tile-weekly">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Eyebrow>Séances par semaine</Eyebrow>
        <span className="rcp-tl">
          <Legend color={RC.gold} label="Réalisées" /> <Legend color={RC.inset} label="Prévues" />
        </span>
      </div>
      <svg viewBox={`0 ${-top} ${width} ${height + 18 + top}`} width="100%" style={{ marginTop: 10 }} role="img" aria-label="Séances réalisées et prévues par semaine sur 12 semaines">
        {weeks.map((week, index) => {
          const x = index * slot + (slot - bar) / 2
          const hPlanned = (week.planned / max) * height
          const hDone = (week.done / max) * height
          const last = index === weeks.length - 1
          return (
            <g key={week.weekStart}>
              <rect x={x} y={height - hPlanned} width={bar} height={hPlanned} rx={5} style={{ fill: RC.inset }} />
              <rect
                x={x + 4}
                y={height - hDone}
                width={bar - 8}
                height={hDone}
                rx={4}
                style={{ fill: RC.gold }}
                opacity={last ? 1 : 0.75}
              />
              {week.done > 0 ? (
                <text x={x + bar / 2} y={height - hDone - 4} textAnchor="middle" fontSize={11} fontWeight={700} style={{ fill: RC.text }}>
                  {week.done}
                </text>
              ) : null}
              <text x={x + bar / 2} y={height + 14} textAnchor="middle" fontSize={10} style={{ fill: RC.text3 }}>
                {week.label}
              </text>
            </g>
          )
        })}
      </svg>
    </InsightTile>
  )
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginLeft: 8 }}>
      <i style={{ width: 8, height: 8, borderRadius: 2, background: color, display: 'inline-block' }} />
      {label}
    </span>
  )
}

export function RpeTile({ weeks }: { weeks: WeeklyAttendance[] }) {
  const points = weeks.map((w, i) => ({ i, v: w.avgRpe })).filter((p): p is { i: number; v: number } => p.v != null)
  const last = points.at(-1)?.v ?? null
  const width = 200
  const height = 62
  const x = (i: number) => (i / Math.max(1, weeks.length - 1)) * (width - 8) + 4
  const y = (v: number) => height - 4 - ((Math.min(10, Math.max(4, v)) - 4) / 6) * (height - 8)
  return (
    <InsightTile testId="client-tile-rpe">
      <Eyebrow color={RC.orange}>Effort perçu</Eyebrow>
      <div className="rcp-tv">
        {last == null ? '—' : fmt(last, 1)}
        <small> RPE</small>
      </div>
      {points.length > 1 ? (
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} style={{ marginTop: 'auto' }} aria-hidden>
          <polyline
            points={points.map((p) => `${x(p.i)},${y(p.v)}`).join(' ')}
            fill="none"
            style={{ stroke: RC.orange }}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          {points.map((p) => (
            <circle key={p.i} cx={x(p.i)} cy={y(p.v)} r={2.6} style={{ fill: RC.orange }} />
          ))}
        </svg>
      ) : (
        <span style={{ marginTop: 'auto' }} />
      )}
      <span className="rcp-tl">{points.length > 0 ? 'Moyenne hebdo, 12 semaines' : 'RPE non renseigné'}</span>
    </InsightTile>
  )
}

export function VolumeTile({ weeks }: { weeks: WeeklyAttendance[] }) {
  const max = Math.max(0, ...weeks.map((w) => w.volume))
  const recent = weeks.slice(-4).reduce((s, w) => s + w.volume, 0) / 4
  return (
    <InsightTile testId="client-tile-volume">
      <Eyebrow>Tonnage</Eyebrow>
      <div className="rcp-tv">
        {fmt(recent / 1000, 1)}
        <small> t/sem.</small>
      </div>
      {max > 0 ? (
        <svg viewBox="0 0 200 62" width="100%" height={62} style={{ marginTop: 'auto' }} aria-hidden>
          {weeks.map((w, i) => {
            const h = 4 + (w.volume / max) * 56
            return (
              <rect
                key={w.weekStart}
                x={i * (200 / weeks.length) + 2}
                y={62 - h}
                width={200 / weeks.length - 5}
                height={h}
                rx={3}
                style={{ fill: i === weeks.length - 1 ? RC.gold : RC.inset }}
              />
            )
          })}
        </svg>
      ) : (
        <span style={{ marginTop: 'auto' }} />
      )}
      <span className="rcp-tl">Moyenne des 4 dernières semaines</span>
    </InsightTile>
  )
}

// ---------------------------------------------------------------------------
// Habitudes
// ---------------------------------------------------------------------------

export function HabitsTile({ habits }: { habits: HabitGrid }) {
  return (
    <InsightTile span={2} testId="client-tile-habits">
      <Eyebrow color={RC.blue}>Quand il s&apos;entraîne</Eyebrow>
      <div style={{ display: 'grid', gridTemplateColumns: '84px repeat(7, minmax(0, 1fr))', gap: 5, marginTop: 10 }}>
        <span />
        {WEEKDAY_LABELS.map((day) => (
          <span key={day} className="rcp-cal-h">
            {day}
          </span>
        ))}
        {TIME_SLOTS.map((slot, slotIndex) => (
          <HabitRow key={slot} label={slot} counts={habits.counts[slotIndex]} max={habits.max} />
        ))}
      </div>
      <span className="rcp-tl" style={{ marginTop: 8 }}>
        {habits.total > 0 && habits.favoriteDay != null && habits.favoriteSlot != null
          ? `${habits.total} séances sur 12 semaines · créneau favori : ${WEEKDAY_LABELS[habits.favoriteDay].toLowerCase()}. ${TIME_SLOTS[habits.favoriteSlot].toLowerCase()}`
          : 'Pas encore de séance sur 12 semaines'}
      </span>
    </InsightTile>
  )
}

function HabitRow({ label, counts, max }: { label: string; counts: number[]; max: number }) {
  return (
    <>
      <span className="rcp-tl" style={{ alignSelf: 'center' }}>
        {label}
      </span>
      {counts.map((count, index) => (
        <i
          key={index}
          title={countLabel(count, 'séance')}
          style={{
            height: 26,
            borderRadius: 6,
            display: 'block',
            background: count > 0 ? RC.blue : RC.inset,
            opacity: count > 0 ? 0.3 + 0.7 * (count / Math.max(1, max)) : 1,
          }}
        />
      ))}
    </>
  )
}

// ---------------------------------------------------------------------------
// Diète & poids
// ---------------------------------------------------------------------------

export function DietTile({ diet, onOpen }: { diet: DietSummary; onOpen?: () => void }) {
  const values = diet.days.map((d) => d.kcal)
  const top = Math.max(diet.target ?? 0, ...values, 1) * 1.1
  const width = 560
  const height = 90
  const slot = width / diet.days.length
  const targetY = diet.target ? height - (diet.target / top) * height : null
  return (
    <InsightTile span={2} testId="client-tile-diet" onOpen={onOpen} openLabel="Ouvrir le détail diète">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <Eyebrow color={RC.green}>Diète · 28 jours</Eyebrow>
        <span className="rcp-tl">
          {diet.lastLoggedDate
            ? `Dernière saisie le ${format(new Date(`${diet.lastLoggedDate}T12:00:00`), 'd MMM', { locale: fr })}`
            : 'Aucune saisie'}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
        <div className="rcp-tv">
          {diet.loggedDays}
          <small> / 28 j saisis</small>
        </div>
        <div className="rcp-tv">
          {diet.avgKcal == null ? '—' : fmt(diet.avgKcal)}
          <small> kcal/j</small>
        </div>
        {diet.targetDeltaPct != null ? (
          <span className="rcp-pill" style={Math.abs(diet.targetDeltaPct) > 10 ? { background: RC.inset, color: RC.text2 } : undefined}>
            {diet.targetDeltaPct > 0 ? '+' : ''}
            {diet.targetDeltaPct} % vs cible {fmt(diet.target!)} kcal
          </span>
        ) : null}
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" style={{ marginTop: 10 }} role="img" aria-label="Calories saisies par jour sur 28 jours">
        {diet.days.map((day, index) => {
          const h = day.logged ? Math.max(4, (day.kcal / top) * height) : 4
          return (
            <rect
              key={day.dateKey}
              x={index * slot + 2}
              y={height - h}
              width={slot - 4}
              height={h}
              rx={3}
              style={{ fill: day.logged ? RC.green : RC.inset }}
            >
              <title>{`${day.dateKey} : ${day.logged ? `${day.kcal} kcal` : 'non saisi'}`}</title>
            </rect>
          )
        })}
        {targetY != null ? (
          <line x1={0} x2={width} y1={targetY} y2={targetY} style={{ stroke: RC.text3 }} strokeDasharray="4 4" strokeWidth={1} />
        ) : null}
      </svg>
      {diet.macros ? (
        <div style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 10 }} aria-hidden>
          <i style={{ width: `${diet.macros.protein}%`, background: RC.pink }} />
          <i style={{ width: `${diet.macros.carbs}%`, background: RC.gold }} />
          <i style={{ width: `${diet.macros.fat}%`, background: RC.blue }} />
        </div>
      ) : null}
      {diet.macros ? (
        <span className="rcp-tl" style={{ marginTop: 4 }}>
          <Legend color={RC.pink} label={`Protéines ${diet.macros.protein} %`} />
          <Legend color={RC.gold} label={`Glucides ${diet.macros.carbs} %`} />
          <Legend color={RC.blue} label={`Lipides ${diet.macros.fat} %`} />
        </span>
      ) : null}
    </InsightTile>
  )
}

/** Tuile remplaçante quand l'athlète n'a pas activé le partage (opt-in RGPD). */
export function NotSharedTile({ title, testId }: { title: string; testId: string }) {
  return (
    <InsightTile testId={testId}>
      <Eyebrow>{title}</Eyebrow>
      <div className="rcp-tv" style={{ color: RC.text2 }}>—</div>
      <span className="rcp-tl" style={{ marginTop: 'auto' }}>
        {NOT_SHARED_HINT}
      </span>
      <span className="rcp-tl" style={{ color: RC.text3 }}>
        {NOT_SHARED_HOW_TO}
      </span>
    </InsightTile>
  )
}

export function WeightTile({ weight, onOpen }: { weight: WeightTrend; onOpen?: () => void }) {
  const values = weight.points.map((p) => p.weight_kg)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const width = 200
  const height = 62
  return (
    <InsightTile testId="client-tile-weight" onOpen={onOpen} openLabel="Ouvrir le détail poids">
      <Eyebrow>Poids</Eyebrow>
      <div className="rcp-tv">
        {weight.latest == null ? '—' : fmt(weight.latest, 1)}
        <small> kg</small>
      </div>
      {weight.delta != null ? (
        <span className="rcp-pill" style={{ background: RC.inset, color: RC.text2, alignSelf: 'flex-start' }}>
          {weight.delta > 0 ? '+' : ''}
          {fmt(weight.delta, 1)} kg sur 4 mois
        </span>
      ) : null}
      {values.length > 1 ? (
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} style={{ marginTop: 'auto' }} aria-hidden>
          <polyline
            points={values
              .map((v, i) => `${(i / (values.length - 1)) * (width - 8) + 4},${height - 4 - ((v - min) / span) * (height - 8)}`)
              .join(' ')}
            fill="none"
            style={{ stroke: RC.text2 }}
            strokeWidth={2}
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <span className="rcp-tl" style={{ marginTop: 'auto' }}>
          Aucune pesée récente
        </span>
      )}
    </InsightTile>
  )
}

export function MusclesTile({ muscles }: { muscles: Array<{ muscle: string; sets: number; pct: number }> }) {
  return (
    <InsightTile testId="client-tile-muscles">
      <Eyebrow>Muscles · 28 j</Eyebrow>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 8 }}>
        {muscles.length === 0 ? <span className="rcp-tl">Aucune série</span> : null}
        {muscles.slice(0, 5).map((m) => (
          <div key={m.muscle} style={{ display: 'grid', gridTemplateColumns: '76px 1fr 26px', gap: 8, alignItems: 'center', fontSize: 12 }}>
            <span style={{ color: RC.text2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {MUSCLE_GROUP_LABELS[normalizeMuscleGroup(m.muscle)] ?? m.muscle}
            </span>
            <span style={{ height: 8, borderRadius: 4, background: RC.inset }}>
              <span style={{ display: 'block', height: 8, borderRadius: 4, width: `${m.pct}%`, background: muscleColor(m.pct) }} />
            </span>
            <span style={{ color: RC.text3, textAlign: 'right' }}>{m.sets.toLocaleString('fr-FR')}</span>
          </div>
        ))}
      </div>
    </InsightTile>
  )
}

// ---------------------------------------------------------------------------
// Calendrier du programme
// ---------------------------------------------------------------------------

const STATUS_STYLE: Record<CalendarDayStatus, { bg: string; fg: string; label: string }> = {
  done: { bg: 'var(--recap-chip-green)', fg: RC.green, label: 'Faite' },
  missed: { bg: 'var(--recap-chip-pink)', fg: RC.pink, label: 'Manquée' },
  planned: { bg: RC.tile, fg: RC.gold, label: 'Prévue' },
  extra: { bg: RC.tile, fg: RC.blue, label: 'Libre' },
  empty: { bg: 'transparent', fg: RC.text3, label: '' },
}

export function ProgramCalendarTile({
  athleteId,
  programId = null,
  programName,
  programRange,
  planned,
  workouts,
  now,
}: {
  /** Ouvre les séances réalisées depuis le calendrier. */
  athleteId?: string
  /** Programme du coach : liens vers l'éditeur et le prévu / fait (absent en vue « moi-même »). */
  programId?: string | null
  programName: string | null
  programRange: string | null
  planned: PlannedSession[]
  workouts: InsightWorkout[]
  now: Date
}) {
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1))
  const days = useMemo(() => buildMonthCalendar(month, planned, workouts, now), [month, planned, workouts, now])
  const pairs = useMemo(() => pairPlannedSessions(planned, workouts), [planned, workouts])
  return (
    <InsightTile span={4} testId="client-tile-calendar">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <Eyebrow>Programme en cours</Eyebrow>
          <div style={{ fontSize: 18, fontWeight: 800, marginTop: 2 }}>{programName ?? 'Aucun programme assigné'}</div>
          {programRange ? <span className="rcp-tl">{programRange}</span> : null}
          {programId ? (
            <div className="mt-2 flex flex-wrap gap-2" data-testid="client-program-links">
              <Button variant="soft" size="sm" className="min-h-11 w-auto md:min-h-9" asChild>
                <Link to="/coach/programs/$programId" params={{ programId }} search={{}}>
                  <PencilLine className="size-4" aria-hidden />
                  Modifier le programme
                </Link>
              </Button>
              <Button variant="soft" size="sm" className="min-h-11 w-auto md:min-h-9" asChild>
                <Link to="/coach/programs/$programId/analytics" params={{ programId }} search={{}}>
                  <BarChart3 className="size-4" aria-hidden />
                  Prévu / réalisé
                </Link>
              </Button>
            </div>
          ) : null}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="rcp-tl">
            <Legend color={RC.green} label="Faite" />
            <Legend color={RC.pink} label="Manquée" />
            <Legend color={RC.gold} label="Prévue" />
            <Legend color={RC.blue} label="Séance libre" />
          </span>
          <button type="button" className="rcp-rb" style={{ width: 36, height: 36 }} aria-label="Mois précédent" onClick={() => setMonth((m) => addMonths(m, -1))}>
            <ChevronLeft className="size-4" />
          </button>
          <span style={{ minWidth: 110, textAlign: 'center', fontWeight: 700, textTransform: 'capitalize' }}>
            {format(month, 'MMMM yyyy', { locale: fr })}
          </span>
          <button type="button" className="rcp-rb" style={{ width: 36, height: 36 }} aria-label="Mois suivant" onClick={() => setMonth((m) => addMonths(m, 1))}>
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
      <div className="rcp-cal" style={{ marginTop: 12 }}>
        {WEEKDAY_LABELS.map((day) => (
          <span key={day} className="rcp-cal-h">
            {day}
          </span>
        ))}
        {days.map((day) => {
          const classes = ['rcp-cal-d', day.inMonth ? '' : 'is-out', day.isToday ? 'is-today' : ''].join(' ')
          const style = STATUS_STYLE[day.status]
          const events: Array<{ label: string; workoutId?: string; programId?: string }> =
            day.planned.length > 0
              ? day.planned.map((p) => ({
                  label: `${p.timeLocal ? `${p.timeLocal} ` : ''}${p.title}`,
                  workoutId: pairs.get(p.id)?.id,
                  programId: p.programId,
                }))
              : day.workouts.map((w) => ({ label: w.title || 'Séance', workoutId: w.id }))
          return (
            <div key={day.dateKey} className={classes} data-status={day.status}>
              <span>{Number(day.dateKey.slice(8))}</span>
              {events.slice(0, 2).map((event, index) => {
                const shared = {
                  className: 'rcp-cal-ev',
                  style: { background: style.bg, boxShadow: `inset 3px 0 0 ${style.fg}` },
                  title: `${style.label} · ${event.label}`,
                }
                // Faite : la séance réalisée. Prévue ou manquée : ce jour dans le programme, pour l'adapter.
                if (event.workoutId && athleteId) {
                  return (
                    <Link
                      key={index}
                      to="/coach/clients/$athleteId/workouts/$workoutId"
                      params={{ athleteId, workoutId: event.workoutId }}
                      {...shared}
                    >
                      {event.label}
                    </Link>
                  )
                }
                if (programId && event.programId) {
                  return (
                    <Link
                      key={index}
                      to="/coach/programs/$programId"
                      params={{ programId: event.programId }}
                      search={{ day: day.dateKey }}
                      {...shared}
                    >
                      {event.label}
                    </Link>
                  )
                }
                return (
                  <span key={index} {...shared}>
                    {event.label}
                  </span>
                )
              })}
              {events.length > 2 ? <span className="rcp-tl">+{events.length - 2}</span> : null}
            </div>
          )
        })}
      </div>
    </InsightTile>
  )
}

// ---------------------------------------------------------------------------
// Dernières séances
// ---------------------------------------------------------------------------

export function RecentSessionsTile({
  workouts,
  athleteId,
}: {
  workouts: InsightWorkout[]
  /** Renseigné : chaque séance ouvre son détail (audit P1-02). */
  athleteId?: string
}) {
  return (
    <InsightTile span={2} testId="client-tile-sessions">
      <Eyebrow>Dernières séances</Eyebrow>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
        {workouts.length === 0 ? <span className="rcp-tl">Aucune séance récente</span> : null}
        {workouts.slice(0, 5).map((workout) => {
          const rpe = workoutAverageRpe(workout)
          const minutes = workout.ended_at
            ? Math.round((new Date(workout.ended_at).getTime() - new Date(workout.started_at).getTime()) / 60000)
            : null
          return (
            <div
              key={workout.id}
              style={{ display: 'grid', gridTemplateColumns: '64px minmax(0,1fr) auto', gap: 10, alignItems: 'center', fontSize: 13 }}
            >
              <span style={{ color: RC.text3 }}>{format(new Date(workout.started_at), 'EEE d', { locale: fr })}</span>
              <span style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {athleteId ? (
                  <Link
                    to="/coach/clients/$athleteId/workouts/$workoutId"
                    params={{ athleteId, workoutId: workout.id }}
                    style={{ textDecoration: 'underline', textUnderlineOffset: 2 }}
                  >
                    {workout.title || 'Séance'}
                  </Link>
                ) : (
                  workout.title || 'Séance'
                )}
                {workout.program_session_id ? (
                  <span style={{ color: RC.goldText, fontWeight: 600 }}> · programme</span>
                ) : null}
                {workout.coach_prescription_id ? (
                  <span style={{ color: RC.goldText, fontWeight: 600 }}> · prescription</span>
                ) : null}
              </span>
              <span style={{ color: RC.text2 }}>
                {[
                  minutes != null && minutes > 0 ? `${minutes} min` : null,
                  `${fmt(workoutVolume(workout))} kg`,
                  rpe != null ? `RPE ${fmt(rpe, 1)}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
          )
        })}
      </div>
      <CompletedPrescriptionsList workouts={workouts} />
    </InsightTile>
  )
}

function CompletedPrescriptionsList({ workouts }: { workouts: InsightWorkout[] }) {
  const done = completedPrescriptions(workouts).slice(0, 5)
  if (done.length === 0) return null
  return (
    <div style={{ marginTop: 12 }} data-testid="client-completed-prescriptions">
      <Eyebrow>Prescriptions réalisées</Eyebrow>
      <ul style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6, fontSize: 13 }}>
        {done.map((item) => (
          <li key={item.prescriptionId}>
            Prescription « {item.title} » réalisée le{' '}
            {format(new Date(item.completedAt), 'd MMM yyyy', { locale: fr })}
          </li>
        ))}
      </ul>
    </div>
  )
}
