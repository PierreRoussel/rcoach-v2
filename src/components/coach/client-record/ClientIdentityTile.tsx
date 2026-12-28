import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { Pencil } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { InsightTile } from '@/components/coach/insights/ClientInsightTiles'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { FieldError } from '@/components/ui/field-error'
import { Label } from '@/components/ui/label'
import { useUpdateCoachClientIdentity } from '@/hooks/useCoachClientRecord'
import {
  ageFromBirthDate,
  identityCompleteness,
  identityToForm,
  parseIsoDate,
  validateIdentityForm,
  type ClientIdentityForm,
} from '@/lib/coach/client-identity'
import { buildMailto } from '@/lib/coach/mailto'
import type { CoachClient } from '@/lib/graphql/operations'
import { fieldErrorProps } from '@/lib/ui/field-error'
import { describeActionError } from '@/lib/ui/query-error'

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="rcp-tl shrink-0">{label}</span>
      <span className="min-w-0 truncate text-right font-medium">{children}</span>
    </div>
  )
}

const EMPTY = <span className="text-text3">—</span>

export function ClientIdentityTile({ client }: { client: CoachClient }) {
  const [open, setOpen] = useState(false)
  const age = ageFromBirthDate(client.birth_date)
  const birth = client.birth_date ? parseIsoDate(client.birth_date) : null
  const email = client.contact_email ?? client.invited_email
  const filled = identityCompleteness(client)

  return (
    <InsightTile testId="client-tile-identity">
      <div className="flex items-center justify-between gap-2">
        <h2 className="rcp-eb" style={{ margin: 0 }}>
          Identité
        </h2>
        <Button
          variant="tonal"
          size="sm"
          className="h-7 rounded-full px-2.5"
          onClick={() => setOpen(true)}
          aria-label="Modifier l’identité du client"
        >
          <Pencil className="mr-1 size-3.5" />
          Modifier
        </Button>
      </div>
      <div className="flex flex-col gap-1.5">
        <Row label="Prénom">{client.first_name || EMPTY}</Row>
        <Row label="Nom">{client.last_name || EMPTY}</Row>
        <Row label="Naissance">
          {birth ? `${format(birth, 'd MMM yyyy', { locale: fr })}${age !== null ? ` · ${age} ans` : ''}` : EMPTY}
        </Row>
        <Row label="Téléphone">
          {client.phone ? <a href={`tel:${client.phone.replace(/[^\d+]/g, '')}`}>{client.phone}</a> : EMPTY}
        </Row>
        <Row label="Email">{email ? <a href={buildMailto(email)}>{email}</a> : EMPTY}</Row>
      </div>
      {filled < 5 ? <span className="rcp-tl">Fiche complétée à {filled}/5</span> : null}
      <IdentityDialog client={client} open={open} onOpenChange={setOpen} />
    </InsightTile>
  )
}

const FIELDS: Array<{ key: keyof ClientIdentityForm; label: string; type: string; autoComplete: string }> = [
  { key: 'firstName', label: 'Prénom', type: 'text', autoComplete: 'off' },
  { key: 'lastName', label: 'Nom', type: 'text', autoComplete: 'off' },
  { key: 'birthDate', label: 'Date de naissance', type: 'date', autoComplete: 'off' },
  { key: 'phone', label: 'Téléphone', type: 'tel', autoComplete: 'off' },
  { key: 'email', label: 'Adresse email', type: 'email', autoComplete: 'off' },
]

function IdentityDialog({
  client,
  open,
  onOpenChange,
}: {
  client: CoachClient
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [form, setForm] = useState(() => identityToForm(client, client.invited_email))
  const [errors, setErrors] = useState<Partial<Record<keyof ClientIdentityForm, string>>>({})
  const update = useUpdateCoachClientIdentity()

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setForm(identityToForm(client, client.invited_email))
      setErrors({})
    }
    onOpenChange(next)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const result = validateIdentityForm(form)
    if (!result.ok) {
      setErrors(result.errors)
      return
    }
    try {
      await update.mutateAsync({ id: client.id, identity: result.value })
      toast.success('Fiche client mise à jour')
      onOpenChange(false)
    } catch (error) {
      toast.error(describeActionError(error, 'Enregistrement impossible'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Identité du client</DialogTitle>
          <DialogDescription>
            Ces informations ne sont visibles que de vous et de votre client. Elles sont effacées si
            vous supprimez ce client.
          </DialogDescription>
        </DialogHeader>
        <form id="client-identity-form" className="grid gap-3 sm:grid-cols-2" onSubmit={submit} noValidate>
          {FIELDS.map((f) => (
            <div key={f.key} className={f.key === 'email' ? 'grid gap-1.5 sm:col-span-2' : 'grid gap-1.5'}>
              <Label htmlFor={`identity-${f.key}`}>{f.label}</Label>
              <Input
                id={`identity-${f.key}`}
                type={f.type}
                autoComplete={f.autoComplete}
                value={form[f.key]}
                max={f.type === 'date' ? new Date().toISOString().slice(0, 10) : undefined}
                {...fieldErrorProps(`identity-${f.key}`, errors[f.key])}
                onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
              />
              <FieldError fieldId={`identity-${f.key}`} className="text-xs">
                {errors[f.key]}
              </FieldError>
            </div>
          ))}
        </form>
        <DialogFooter>
          <Button variant="tonal" type="button" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button type="submit" form="client-identity-form" disabled={update.isPending}>
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
