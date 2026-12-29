import { SwitchRow } from '@/components/group-class/class-ui'

/** Dit avant de réserver ce que la séance deviendra, et permet de refuser. */
export function HistorySwitch({
  id,
  optOut,
  onChange,
  disabled,
}: {
  id: string
  optOut: boolean
  onChange: (optOut: boolean) => void
  disabled?: boolean
}) {
  return (
    <SwitchRow
      id={id}
      label="Ajouter à mon historique"
      hint={
        optOut
          ? 'La séance ne sera pas ajoutée après le cours.'
          : 'Après le cours, la séance sera visible de tes amis et du coach qui te suit.'
      }
      checked={!optOut}
      disabled={disabled}
      onChange={(checked) => onChange(!checked)}
    />
  )
}
