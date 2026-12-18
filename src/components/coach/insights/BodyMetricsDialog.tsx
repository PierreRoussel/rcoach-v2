import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { useMemo, useState } from 'react'

import { CoachHelpLink } from '@/components/help/CoachHelpLink'
import { RC } from '@/components/workout/recap/colors'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import {
  BODY_RANGE_LABELS,
  TDEE_CONFIDENCE_LABELS,
  buildBodySeries,
  intakeForWeeklyChange,
  type BodyBucket,
  type BmrEstimate,
  type BodyRange,
  type TdeeEstimate,
} from '@/lib/coach/body-metrics'
import type { InsightMeal, InsightWeight } from '@/lib/coach/client-insights'
import { pluralWord } from '@/lib/i18n/plural'

export type BodyView = 'diet' | 'weight' | 'combined'

const VIEW_LABELS: Record<BodyView, string> = {
  diet: 'Diète',
  weight: 'Poids',
  combined: 'Diète × poids',
}

function fmt(value: number, digits = 0) {
  return value.toLocaleString('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: digits })
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: Record<T, string>
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div className="rcp-seg" role="group" aria-label={label}>
      {(Object.keys(options) as T[]).map((key) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>
          {options[key]}
        </button>
      ))}
    </div>
  )
}

/** Graduations « rondes » pour un axe. */
function niceTicks(min: number, max: number, count = 4) {
  const span = max - min || 1
  const raw = span / count
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  const ticks: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(6)))
  return { lo, hi, ticks }
}

const W = 720
const H = 260
const PAD = { top: 14, bottom: 26, left: 48, right: 48 }

export function BodyChart({ buckets, view, target }: { buckets: BodyBucket[]; view: BodyView; target: number | null }) {
  const showKcal = view !== 'weight'
  const showWeight = view !== 'diet'
  const kcalValues = buckets.map((b) => b.kcal).filter((v): v is number => v != null)
  const weightValues = buckets.map((b) => b.weight).filter((v): v is number => v != null)

  const kcalAxis = niceTicks(0, Math.max(target ?? 0, ...kcalValues, 1000) * 1.05)
  const wMin = weightValues.length ? Math.min(...weightValues) : 60
  const wMax = weightValues.length ? Math.max(...weightValues) : 80
  const wPad = Math.max(0.5, (wMax - wMin) * 0.15)
  const weightAxis = niceTicks(wMin - wPad, wMax + wPad)

  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const slot = plotW / buckets.length
  const cx = (i: number) => PAD.left + slot * i + slot / 2
  const yK = (v: number) => PAD.top + plotH - ((v - kcalAxis.lo) / (kcalAxis.hi - kcalAxis.lo)) * plotH
  const yW = (v: number) => PAD.top + plotH - ((v - weightAxis.lo) / (weightAxis.hi - weightAxis.lo)) * plotH
  const bar = Math.max(3, Math.min(34, slot * 0.62))
  const labelEvery = buckets.length > 14 ? 5 : 1

  // Segments de la courbe de poids : on relie les pesées entre elles (trous comblés en pointillé).
  const weightPoints = buckets
    .map((b, i) => (b.weight == null ? null : { x: cx(i), y: yW(b.weight), i }))
    .filter((p): p is { x: number; y: number; i: number } => p != null)

  const gridAxis = showKcal ? kcalAxis : weightAxis
  const gridY = showKcal ? yK : yW

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      role="img"
      aria-label={`${VIEW_LABELS[view]} : ${buckets.length} points`}
      data-testid="body-chart"
    >
      {gridAxis.ticks.map((t) => (
        <line key={t} x1={PAD.left} x2={W - PAD.right} y1={gridY(t)} y2={gridY(t)} style={{ stroke: RC.inset }} strokeWidth={1} />
      ))}
      {showKcal
        ? kcalAxis.ticks.map((t) => (
            <text key={t} x={PAD.left - 6} y={yK(t) + 4} textAnchor="end" fontSize={11} style={{ fill: RC.green }}>
              {fmt(t)}
            </text>
          ))
        : null}
      {showWeight
        ? weightAxis.ticks.map((t) => (
            <text
              key={t}
              x={showKcal ? W - PAD.right + 6 : PAD.left - 6}
              y={yW(t) + 4}
              textAnchor={showKcal ? 'start' : 'end'}
              fontSize={11}
              style={{ fill: RC.text2 }}
            >
              {fmt(t, Number.isInteger(t) ? 0 : 1)}
            </text>
          ))
        : null}

      {showKcal
        ? buckets.map((b, i) =>
            b.kcal == null ? null : (
              <rect
                key={b.key}
                x={cx(i) - bar / 2}
                y={yK(b.kcal)}
                width={bar}
                height={Math.max(2, yK(kcalAxis.lo) - yK(b.kcal))}
                rx={Math.min(5, bar / 3)}
                style={{ fill: RC.green }}
                opacity={view === 'combined' ? 0.45 : 0.9}
              >
                <title>{`${b.title} : ${fmt(b.kcal)} kcal/j${b.days > 1 ? ` (${b.loggedDays}/${b.days} j saisis)` : ''}`}</title>
              </rect>
            ),
          )
        : null}
      {showKcal && target ? (
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={yK(target)}
          y2={yK(target)}
          style={{ stroke: RC.green }}
          strokeDasharray="5 4"
          strokeWidth={1.2}
        >
          <title>{`Cible ${fmt(target)} kcal`}</title>
        </line>
      ) : null}

      {showWeight && weightPoints.length > 1 ? (
        <polyline
          points={weightPoints.map((p) => `${p.x},${p.y}`).join(' ')}
          fill="none"
          style={{ stroke: RC.text }}
          strokeWidth={2.4}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : null}
      {showWeight
        ? weightPoints.map((p) => (
            <circle key={p.i} cx={p.x} cy={p.y} r={buckets.length > 14 ? 2.6 : 3.6} style={{ fill: RC.tile, stroke: RC.text }} strokeWidth={2}>
              <title>{`${buckets[p.i].title} : ${fmt(buckets[p.i].weight!, 1)} kg`}</title>
            </circle>
          ))
        : null}

      {buckets.map((b, i) =>
        i % labelEvery === 0 || i === buckets.length - 1 ? (
          <text key={b.key} x={cx(i)} y={H - 8} textAnchor="middle" fontSize={11} style={{ fill: RC.text3 }}>
            {b.label}
          </text>
        ) : null,
      )}
    </svg>
  )
}

function SeriesSummary({ buckets, view }: { buckets: BodyBucket[]; view: BodyView }) {
  const logged = buckets.reduce((s, b) => s + b.loggedDays, 0)
  const totalDays = buckets.reduce((s, b) => s + b.days, 0)
  const kcalSum = buckets.reduce((s, b) => s + (b.kcal ?? 0) * b.loggedDays, 0)
  const weights = buckets.map((b) => b.weight).filter((v): v is number => v != null)
  const delta = weights.length > 1 ? weights.at(-1)! - weights[0] : null
  return (
    <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
      {view !== 'weight' ? (
        <>
          <div className="rcp-tv">
            {logged ? fmt(kcalSum / logged) : '—'}
            <small> kcal/j</small>
          </div>
          <div className="rcp-tv">
            {logged}
            <small> / {totalDays} j saisis</small>
          </div>
        </>
      ) : null}
      {view !== 'diet' ? (
        <>
          <div className="rcp-tv">
            {weights.length ? fmt(weights.at(-1)!, 1) : '—'}
            <small> kg</small>
          </div>
          {delta != null ? (
            <div className="rcp-tv">
              {delta > 0 ? '+' : ''}
              {fmt(delta, 1)}
              <small> kg sur la période</small>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  )
}

export function BodyMetricsDialog({
  open,
  onOpenChange,
  initialView,
  meals,
  weights,
  target,
  now,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialView: BodyView
  meals: InsightMeal[]
  weights: InsightWeight[]
  target: number | null
  now: Date
}) {
  const [view, setView] = useState<BodyView>(initialView)
  const [range, setRange] = useState<BodyRange>('month')
  const [lastInitial, setLastInitial] = useState(initialView)
  if (lastInitial !== initialView) {
    setLastInitial(initialView)
    setView(initialView)
  }
  const buckets = useMemo(() => buildBodySeries(meals, weights, range, now), [meals, weights, range, now])
  const empty =
    (view === 'diet' && buckets.every((b) => b.kcal == null)) ||
    (view === 'weight' && buckets.every((b) => b.weight == null)) ||
    (view === 'combined' && buckets.every((b) => b.kcal == null && b.weight == null))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rcp rcp-coach sm:max-w-3xl" data-testid="body-metrics-dialog" style={{ background: RC.tile }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          <div>
            <DialogTitle style={{ fontSize: 18, fontWeight: 800 }}>{VIEW_LABELS[view]}</DialogTitle>
            <DialogDescription className="rcp-tl">
              {range === 'year'
                ? 'Moyennes mensuelles sur 12 mois'
                : `Par jour, ${range === 'week' ? '7' : '30'} derniers jours`}{' '}
              · jours à 0 kcal ignorés (non remplis)
            </DialogDescription>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <Segmented label="Donnée affichée" value={view} options={VIEW_LABELS} onChange={setView} />
            <Segmented label="Période" value={range} options={BODY_RANGE_LABELS} onChange={setRange} />
          </div>
          <SeriesSummary buckets={buckets} view={view} />
          {empty ? (
            <p className="rcp-tl" style={{ padding: '48px 0', textAlign: 'center' }}>
              Aucune donnée sur cette période.
            </p>
          ) : (
            <BodyChart buckets={buckets} view={view} target={target} />
          )}
          <span className="rcp-tl" style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            {view !== 'weight' ? <Key color={RC.green} label={`kcal / jour${view === 'combined' ? ' (axe gauche)' : ''}`} /> : null}
            {view !== 'weight' && target ? <Key color={RC.green} dashed label={`Cible ${fmt(target)} kcal`} /> : null}
            {view !== 'diet' ? <Key color={RC.text} line label={`Poids en kg${view === 'combined' ? ' (axe droit)' : ''}`} /> : null}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Key({ color, label, line, dashed }: { color: string; label: string; line?: boolean; dashed?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <i
        style={{
          display: 'inline-block',
          width: line || dashed ? 16 : 9,
          height: line || dashed ? 0 : 9,
          borderRadius: 2,
          background: line || dashed ? 'transparent' : color,
          borderTop: line ? `2.5px solid ${color}` : dashed ? `1.5px dashed ${color}` : undefined,
        }}
      />
      {label}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Tuile « Maintien calorique »
// ---------------------------------------------------------------------------

export function MaintenanceTile({ estimate, bmr }: { estimate: TdeeEstimate; bmr: BmrEstimate }) {
  if (estimate.status === 'insufficient') {
    return (
      <section className="rcp-tile rcp-span2" data-testid="client-tile-maintenance">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <h2 className="rcp-eb" style={{ color: RC.orange, margin: 0 }}>
            Maintien calorique estimé
          </h2>
          <MaintenanceHelpLink />
        </div>
        <div className="rcp-tv">
          —<small> données insuffisantes</small>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
          {estimate.reasons.map((reason) => (
            <span key={reason} className="rcp-tl">
              · {reason}
            </span>
          ))}
        </div>
        <BmrLine bmr={bmr} maintenance={null} />
        <span className="rcp-tl" style={{ marginTop: 'auto' }}>
          Calcul sur les {estimate.windowDays} derniers jours : apport moyen des jours saisis et tendance des pesées.
        </span>
      </section>
    )
  }
  const color = estimate.confidence === 'high' ? RC.green : estimate.confidence === 'medium' ? RC.gold : RC.orange
  const balanceLabel =
    Math.abs(estimate.balance) < 75
      ? 'proche de l’équilibre'
      : estimate.balance < 0
        ? `déficit ≈ ${fmt(-estimate.balance)} kcal/j`
        : `surplus ≈ ${fmt(estimate.balance)} kcal/j`
  const r = estimate.weeklyCorrelation
  return (
    <section className="rcp-tile rcp-span2" data-testid="client-tile-maintenance">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <h2 className="rcp-eb" style={{ color: RC.orange, margin: 0 }}>
          Maintien calorique estimé
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="rcp-pill" style={{ background: RC.inset, color }}>
            {TDEE_CONFIDENCE_LABELS[estimate.confidence]}
          </span>
          <MaintenanceHelpLink />
        </div>
      </div>
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <div className="rcp-tv">
          {fmt(estimate.maintenance)}
          <small> kcal/j</small>
        </div>
        <span className="rcp-tl">
          fourchette {fmt(estimate.low)} – {fmt(estimate.high)}
        </span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, marginTop: 8 }}>
        <Stat
          label="Métabolisme de base"
          value={bmr.status === 'ok' ? `${fmt(bmr.bmr)} kcal/j` : 'profil incomplet'}
        />
        <Stat
          label="Niveau d’activité réel"
          value={bmr.status === 'ok' ? `× ${fmt(estimate.maintenance / bmr.bmr, 2)} le métabolisme` : '—'}
        />
        <Stat label="Apport moyen" value={`${fmt(estimate.avgIntake)} kcal/j`} />
        <Stat
          label="Tendance poids"
          value={`${estimate.weeklyChangeKg > 0 ? '+' : ''}${fmt(estimate.weeklyChangeKg, 2)} kg/sem.`}
        />
        <Stat label="Bilan" value={balanceLabel} />
        <Stat label="Perte 0,5 kg/sem." value={`${fmt(intakeForWeeklyChange(estimate.maintenance, -0.5))} kcal/j`} />
        <Stat label="Prise 0,25 kg/sem." value={`${fmt(intakeForWeeklyChange(estimate.maintenance, 0.25))} kcal/j`} />
        <Stat
          label="Corrélation hebdo kcal → poids"
          value={r == null ? 'pas assez de semaines' : `r = ${fmt(r, 2)}`}
        />
      </div>
      <span className="rcp-tl" style={{ marginTop: 8 }}>
        Du {format(new Date(`${estimate.from}T12:00:00`), 'd MMM', { locale: fr })} au{' '}
        {format(new Date(`${estimate.to}T12:00:00`), 'd MMM', { locale: fr })} · {estimate.loggedDays}/
        {estimate.windowDays} j saisis · {estimate.weighIns} pesées. Suppose que les jours saisis sont complets ; les
        jours à 0 kcal sont exclus.
        {bmr.status === 'ok'
          ? ` Métabolisme de base : Mifflin-St Jeor (${bmr.sex === 'male' ? 'homme' : 'femme'}, ${bmr.age} ans, ${fmt(bmr.heightCm)} cm, ${fmt(bmr.weightKg, 1)} kg).`
          : ` Métabolisme de base indisponible : ${bmr.missing.join(', ')} ${pluralWord(bmr.missing.length, 'non renseigné', 'non renseignés')}.`}
      </span>
    </section>
  )
}

function MaintenanceHelpLink() {
  return <CoachHelpLink slug="maintien-calorique" label="le maintien calorique estimé" />
}

function BmrLine({ bmr }: { bmr: BmrEstimate; maintenance: null }) {
  return (
    <div style={{ marginTop: 10 }}>
      <Stat
        label="Métabolisme de base (Mifflin-St Jeor)"
        value={
          bmr.status === 'ok'
            ? `${fmt(bmr.bmr)} kcal/j · ${bmr.sex === 'male' ? 'homme' : 'femme'}, ${bmr.age} ans, ${fmt(bmr.heightCm)} cm, ${fmt(bmr.weightKg, 1)} kg`
            : `Manque : ${bmr.missing.join(', ')}`
        }
      />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ background: RC.inset, borderRadius: 12, padding: '8px 10px' }}>
      <div className="rcp-tl">{label}</div>
      <div style={{ fontWeight: 700, fontSize: 14 }}>{value}</div>
    </div>
  )
}
