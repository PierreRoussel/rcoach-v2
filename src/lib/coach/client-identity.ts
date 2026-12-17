/** Fiche client : identité tenue par le coach sur la relation coach_clients. */

export type ClientIdentity = {
  first_name: string | null
  last_name: string | null
  birth_date: string | null
  phone: string | null
  contact_email: string | null
}

export type ClientIdentityForm = {
  firstName: string
  lastName: string
  birthDate: string
  phone: string
  email: string
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const PHONE_RE = /^\+?[0-9 .()-]{6,25}$/

export function identityToForm(
  identity: Partial<ClientIdentity> | null | undefined,
  fallbackEmail?: string | null,
): ClientIdentityForm {
  return {
    firstName: identity?.first_name ?? '',
    lastName: identity?.last_name ?? '',
    birthDate: identity?.birth_date ?? '',
    phone: identity?.phone ?? '',
    email: identity?.contact_email ?? fallbackEmail ?? '',
  }
}

export type IdentityValidation =
  | { ok: true; value: ClientIdentity }
  | { ok: false; errors: Partial<Record<keyof ClientIdentityForm, string>> }

/** Nettoie et valide le formulaire ; les champs vides deviennent null. */
export function validateIdentityForm(form: ClientIdentityForm, now = new Date()): IdentityValidation {
  const errors: Partial<Record<keyof ClientIdentityForm, string>> = {}
  const clean = (v: string) => {
    const t = v.trim().replace(/\s+/g, ' ')
    return t === '' ? null : t
  }

  const first_name = clean(form.firstName)
  const last_name = clean(form.lastName)
  if (first_name && first_name.length > 100) errors.firstName = 'Prénom trop long'
  if (last_name && last_name.length > 100) errors.lastName = 'Nom trop long'

  const contact_email = clean(form.email)?.toLowerCase() ?? null
  if (contact_email && (!EMAIL_RE.test(contact_email) || contact_email.length > 254)) {
    errors.email = 'Adresse email invalide'
  }

  const phone = clean(form.phone)
  if (phone && !PHONE_RE.test(phone)) errors.phone = 'Numéro de téléphone invalide'

  const birth_date = clean(form.birthDate)
  if (birth_date) {
    const d = parseIsoDate(birth_date)
    if (!d) errors.birthDate = 'Date invalide'
    else if (d.getFullYear() < 1900) errors.birthDate = 'Date trop ancienne'
    else if (d.getTime() > now.getTime()) errors.birthDate = 'La date ne peut pas être dans le futur'
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, value: { first_name, last_name, birth_date, phone, contact_email } }
}

export function parseIsoDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  if (d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) return null
  return d
}

export function ageFromBirthDate(birthDate: string | null | undefined, now = new Date()): number | null {
  if (!birthDate) return null
  const d = parseIsoDate(birthDate)
  if (!d) return null
  let age = now.getFullYear() - d.getFullYear()
  const beforeBirthday =
    now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())
  if (beforeBirthday) age -= 1
  return age >= 0 ? age : null
}

/** « Prénom Nom » si renseigné, sinon le pseudo de l'athlète. */
export function clientFullName(
  identity: Partial<ClientIdentity> | null | undefined,
  fallback: string,
): string {
  const full = [identity?.first_name, identity?.last_name].filter(Boolean).join(' ').trim()
  return full || fallback
}

/** Nombre de champs d'identité renseignés (sur 5) pour l'indicateur de complétude. */
export function identityCompleteness(identity: Partial<ClientIdentity> | null | undefined): number {
  if (!identity) return 0
  return (['first_name', 'last_name', 'birth_date', 'phone', 'contact_email'] as const).filter(
    (k) => Boolean(identity[k]),
  ).length
}

export type HeldIdentity = {
  firstName: string | null
  lastName: string | null
  birthDate: string | null
  phone: string | null
  contactEmail: string | null
}

/** Côté athlète : lignes lisibles de l'identité que son coach détient (accès RGPD). */
export function heldIdentityLines(identity: HeldIdentity | null | undefined): string[] {
  if (!identity) return []
  const name = [identity.firstName, identity.lastName].filter(Boolean).join(' ')
  const birth = identity.birthDate
    ? new Date(`${identity.birthDate.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null
  return [
    name ? `Nom : ${name}` : null,
    birth ? `Naissance : ${birth}` : null,
    identity.phone ? `Téléphone : ${identity.phone}` : null,
    identity.contactEmail ? `Email de contact : ${identity.contactEmail}` : null,
  ].filter((line): line is string => line !== null)
}
