import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { Check, Plus, Trash2, Undo2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { InsightTile } from '@/components/coach/insights/ClientInsightTiles'
import { Button } from '@/components/ui/button'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Pill } from '@/design-system'
import {
  useAddCoachClientCharge,
  useCoachClientCharges,
  useDeleteCoachClientCharge,
  useUpdateCoachClientCharge,
} from '@/hooks/useCoachClientRecord'
import {
  CHARGE_KIND_LABELS,
  CHARGE_STATUS_LABELS,
  chargeStatus,
  formatCents,
  nextMonthlyDueDate,
  parseAmountToCents,
  sortCharges,
  summarizeCharges,
  todayIso,
  type ChargeKind,
  type ChargeStatus,
  type CoachClientCharge,
} from '@/lib/coach/client-billing'
import { parseIsoDate } from '@/lib/coach/client-identity'
import { describeActionError } from '@/lib/ui/query-error'

const STATUS_TONE: Record<ChargeStatus, 'secondary' | 'accent' | 'purple'> = {
  paid: 'secondary',
  due: 'accent',
  overdue: 'purple',
}

function fmtDate(iso: string) {
  const d = parseIsoDate(iso)
  return d ? format(d, 'd MMM yyyy', { locale: fr }) : iso
}

export function ClientBillingTile({ coachClientId }: { coachClientId: string }) {
  const { data: charges = [], isLoading } = useCoachClientCharges(coachClientId)
  const update = useUpdateCoachClientCharge()
  const remove = useDeleteCoachClientCharge(coachClientId)
  const [open, setOpen] = useState(false)
  const summary = useMemo(() => summarizeCharges(charges), [charges])
  const sorted = useMemo(() => sortCharges(charges), [charges])

  const togglePaid = async (charge: CoachClientCharge) => {
    try {
      await update.mutateAsync({ id: charge.id, set: { paid_at: charge.paid_at ? null : todayIso(new Date()) } })
    } catch (error) {
      toast.error(describeActionError(error, 'Mise à jour impossible'))
    }
  }

  const deleteCharge = async (charge: CoachClientCharge) => {
    if (!window.confirm(`Supprimer « ${charge.label} » ?`)) return
    try {
      await remove.mutateAsync(charge.id)
    } catch (error) {
      toast.error(describeActionError(error, 'Suppression impossible'))
    }
  }

  return (
    <InsightTile span={3} testId="client-tile-billing">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="rcp-eb" style={{ margin: 0 }}>
          Facturation
        </h2>
        <Button size="sm" className="h-7 rounded-full px-2.5" onClick={() => setOpen(true)}>
          <Plus className="mr-1 size-3.5" />
          Ajouter
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div>
          <div className="text-lg font-bold" data-testid="billing-outstanding">
            {formatCents(summary.outstandingCents, summary.currency)}
          </div>
          <span className="rcp-tl">Reste dû</span>
        </div>
        <div>
          <div className="text-lg font-bold" style={summary.overdueCount ? { color: 'var(--recap-purple, #a78bfa)' } : undefined}>
            {formatCents(summary.overdueCents, summary.currency)}
          </div>
          <span className="rcp-tl">
            En retard{summary.overdueCount ? ` · ${summary.overdueCount}` : ''}
          </span>
        </div>
        <div>
          <div className="text-lg font-bold">{formatCents(summary.paidCents, summary.currency)}</div>
          <span className="rcp-tl">Encaissé</span>
        </div>
      </div>
      {summary.nextDue ? (
        <span className="rcp-tl">
          Prochaine échéance : {summary.nextDue.label} · {formatCents(summary.nextDue.amount_cents, summary.currency)} le{' '}
          {fmtDate(summary.nextDue.due_date)}
        </span>
      ) : null}

      {isLoading ? <span className="rcp-tl">Chargement…</span> : null}
      {!isLoading && charges.length === 0 ? (
        <p className="text-sm text-text2">
          Aucune ligne pour l’instant. Ajoutez un abonnement, une séance ou un pack pour suivre ce que ce client vous doit.
        </p>
      ) : null}

      <ul className="flex flex-col divide-y divide-line" data-testid="billing-list">
        {sorted.map((charge) => {
          const status = chargeStatus(charge)
          return (
            <li key={charge.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{charge.label}</div>
                <span className="rcp-tl">
                  {CHARGE_KIND_LABELS[charge.kind]} · échéance {fmtDate(charge.due_date)}
                  {charge.paid_at ? ` · payé le ${fmtDate(charge.paid_at)}` : ''}
                  {charge.payment_method ? ` · ${charge.payment_method}` : ''}
                </span>
              </div>
              <span className="font-semibold tabular-nums">{formatCents(charge.amount_cents, charge.currency)}</span>
              <Pill tone={STATUS_TONE[status]}>{CHARGE_STATUS_LABELS[status]}</Pill>
              <div className="flex gap-1">
                <Button
                  variant="tonal"
                  size="sm"
                  className="h-8 rounded-full px-2.5"
                  onClick={() => void togglePaid(charge)}
                  disabled={update.isPending}
                >
                  {charge.paid_at ? <Undo2 className="mr-1 size-3.5" /> : <Check className="mr-1 size-3.5" />}
                  {charge.paid_at ? 'Non payé' : 'Marquer payé'}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 rounded-full p-0"
                  aria-label={`Supprimer ${charge.label}`}
                  onClick={() => void deleteCharge(charge)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </li>
          )
        })}
      </ul>

      <AddChargeDialog coachClientId={coachClientId} open={open} onOpenChange={setOpen} />
    </InsightTile>
  )
}

const KIND_DEFAULT_LABEL: Record<ChargeKind, string> = {
  subscription: 'Abonnement mensuel',
  session: 'Séance',
  pack: 'Pack de séances',
  other: '',
}

function AddChargeDialog({
  coachClientId,
  open,
  onOpenChange,
}: {
  coachClientId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const add = useAddCoachClientCharge()
  const [kind, setKind] = useState<ChargeKind>('session')
  const [label, setLabel] = useState(KIND_DEFAULT_LABEL.session)
  const [amount, setAmount] = useState('')
  const [dueDate, setDueDate] = useState(() => todayIso(new Date()))
  const [paid, setPaid] = useState(false)
  const [method, setMethod] = useState('')
  const [months, setMonths] = useState('1')
  const [error, setError] = useState<string | null>(null)

  const reset = () => {
    setKind('session')
    setLabel(KIND_DEFAULT_LABEL.session)
    setAmount('')
    setDueDate(todayIso(new Date()))
    setPaid(false)
    setMethod('')
    setMonths('1')
    setError(null)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const cents = parseAmountToCents(amount)
    if (!label.trim()) return setError('Indiquez un libellé.')
    if (cents === null) return setError('Montant invalide (ex. 45 ou 45,50).')
    if (!parseIsoDate(dueDate)) return setError('Date d’échéance invalide.')
    const count = kind === 'subscription' ? Math.min(Math.max(Number(months) || 1, 1), 12) : 1

    try {
      let due = dueDate
      for (let i = 0; i < count; i += 1) {
        await add.mutateAsync({
          coach_client_id: coachClientId,
          kind,
          label: label.trim(),
          amount_cents: cents,
          due_date: due,
          paid_at: paid && i === 0 ? todayIso(new Date()) : null,
          payment_method: method.trim() || null,
        })
        due = nextMonthlyDueDate(due)
      }
      toast.success(count > 1 ? `${count} échéances ajoutées` : 'Ligne ajoutée')
      reset()
      onOpenChange(false)
    } catch (err) {
      setError(describeActionError(err, 'Ajout impossible'))
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset()
        onOpenChange(next)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nouvelle ligne de facturation</DialogTitle>
          <DialogDescription>
            Votre suivi personnel de ce que ce client vous doit. Rien n’est facturé ni envoyé au client.
          </DialogDescription>
        </DialogHeader>
        <form id="client-charge-form" className="grid gap-3 sm:grid-cols-2" onSubmit={submit} noValidate>
          <div className="grid gap-1.5">
            <Label htmlFor="charge-kind">Type</Label>
            <NativeSelect
              id="charge-kind"
              value={kind}
              onChange={(e) => {
                const next = e.target.value as ChargeKind
                if (!label.trim() || label === KIND_DEFAULT_LABEL[kind]) setLabel(KIND_DEFAULT_LABEL[next])
                setKind(next)
              }}
            >
              {(Object.keys(CHARGE_KIND_LABELS) as ChargeKind[]).map((k) => (
                <option key={k} value={k}>
                  {CHARGE_KIND_LABELS[k]}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="charge-amount">Montant (€)</Label>
            <Input
              id="charge-amount"
              inputMode="decimal"
              placeholder="45,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="charge-label">Libellé</Label>
            <Input id="charge-label" maxLength={120} value={label} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="charge-due">{kind === 'subscription' ? 'Première échéance' : 'Échéance'}</Label>
            <Input id="charge-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          {kind === 'subscription' ? (
            <div className="grid gap-1.5">
              <Label htmlFor="charge-months">Nombre de mois</Label>
              <Input
                id="charge-months"
                type="number"
                min={1}
                max={12}
                value={months}
                onChange={(e) => setMonths(e.target.value)}
              />
            </div>
          ) : (
            <div className="grid gap-1.5">
              <Label htmlFor="charge-method">Moyen de paiement</Label>
              <Input
                id="charge-method"
                maxLength={40}
                placeholder="Virement, espèces…"
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              />
            </div>
          )}
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
            {kind === 'subscription' ? 'Premier mois déjà payé' : 'Déjà payé'}
          </label>
          <FeedbackMessage className="text-xs sm:col-span-2">{error}</FeedbackMessage>
        </form>
        <DialogFooter>
          <Button variant="tonal" type="button" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button type="submit" form="client-charge-form" disabled={add.isPending}>
            Ajouter
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
