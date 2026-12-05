import { Link } from '@tanstack/react-router'

import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { LEGAL_PATHS } from '@/lib/legal/config'

type RegisterLegalConsentFieldProps = {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}

export function RegisterLegalConsentField({
  checked,
  onCheckedChange,
}: RegisterLegalConsentFieldProps) {
  return (
    <div className="flex items-start gap-3">
      <Checkbox
        id="legalConsent"
        checked={checked}
        onCheckedChange={(value) => onCheckedChange(value === true)}
        className="mt-0 size-6 shrink-0 rounded-lg border-line-strong bg-transparent shadow-none data-[state=checked]:border-accent-fill data-[state=checked]:bg-accent-fill data-[state=checked]:text-cta-fg"
      />
      <Label
        htmlFor="legalConsent"
        className="text-sm font-normal leading-[1.45] text-text2"
      >
        J&apos;accepte les{' '}
        <Link
          to={LEGAL_PATHS.terms}
          className="font-semibold text-brand-accent no-underline"
        >
          conditions d&apos;utilisation
        </Link>{' '}
        et la{' '}
        <Link
          to={LEGAL_PATHS.privacy}
          className="font-semibold text-brand-accent no-underline"
        >
          politique de confidentialité
        </Link>
        .
      </Label>
    </div>
  )
}
