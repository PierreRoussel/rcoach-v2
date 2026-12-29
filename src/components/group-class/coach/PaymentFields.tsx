import { SwitchRow } from '@/components/group-class/class-ui'
import { Field } from '@/components/group-class/coach/fields'
import { Input } from '@/components/ui/input'
import { fieldErrorProps } from '@/lib/ui/field-error'

export type PaymentValues = { price: string; url: string; note: string; required: boolean }

/** Prix, moyen de payer et accès : commun à la publication et à la fiche. */
export function PaymentFields({
  values,
  online,
  live = false,
  urlError,
  onChange,
}: {
  values: PaymentValues
  online: boolean
  live?: boolean
  urlError?: string
  onChange: (changes: Partial<PaymentValues>) => void
}) {
  const payable = Boolean(values.url.trim() || values.note.trim())
  return (
    <>
      <Field
        id="class-price"
        label="Prix affiché"
        optional
        hint={online || payable ? 'À régler directement à vous, hors RCoach.' : 'À régler sur place, hors RCoach.'}
      >
        <Input
          id="class-price"
          value={values.price}
          maxLength={40}
          placeholder="12 €"
          onChange={(event) => onChange({ price: event.target.value })}
        />
      </Field>
      <Field
        id="class-payment-url"
        label="Lien de paiement"
        optional
        error={urlError}
        hint="Votre lien Stripe, PayPal, SumUp… RCoach ne prend aucune commission. Seuls les inscrits confirmés le voient."
      >
        <Input
          id="class-payment-url"
          type="url"
          inputMode="url"
          value={values.url}
          maxLength={500}
          placeholder="https://"
          autoComplete="off"
          onChange={(event) => onChange({ url: event.target.value })}
          {...fieldErrorProps('class-payment-url', urlError)}
        />
      </Field>
      <Field
        id="class-payment-note"
        label="Consigne de paiement"
        optional
        hint="Par exemple : espèces sur place, ou virement avant le cours."
      >
        <Input
          id="class-payment-note"
          value={values.note}
          maxLength={160}
          onChange={(event) => onChange({ note: event.target.value })}
        />
      </Field>
      {online && payable ? (
        <SwitchRow
          id="class-payment-required"
          label="Paiement demandé pour entrer"
          hint={`${live ? 'Le live reste fermé' : 'Le lien de la visio reste caché'} tant que vous n’avez pas marqué la personne « Payé ».`}
          checked={values.required}
          onChange={(required) => onChange({ required })}
        />
      ) : null}
    </>
  )
}
