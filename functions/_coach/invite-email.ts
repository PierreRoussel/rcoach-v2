export const INVITE_RESEND_COOLDOWN_MS = 60 * 1000

export type InviteEmailConfig = {
  apiKey: string
  from: string
  appOrigin: string
}

/** Reads the email provider config. Returns null when it is not set. */
export function readInviteEmailConfig(
  env: Record<string, string | undefined> = process.env,
): InviteEmailConfig | null {
  const apiKey = env.RESEND_API_KEY?.trim()
  const from = env.INVITE_EMAIL_FROM?.trim()
  if (!apiKey || !from) {
    return null
  }

  const appOrigin = (
    env.RCOACH_APP_ORIGIN ??
    env.VITE_PUBLIC_APP_URL ??
    'https://rcoach.fr'
  ).replace(/\/$/, '')

  return { apiKey, from, appOrigin }
}

export function inviteCooldownRemainingMs(
  lastInvitedAt: string | null,
  now: number = Date.now(),
): number {
  if (!lastInvitedAt) return 0
  const last = Date.parse(lastInvitedAt)
  if (Number.isNaN(last)) return 0
  return Math.max(0, last + INVITE_RESEND_COOLDOWN_MS - now)
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const COACH_NAME_MAX_LENGTH = 60
const URL_LIKE = /(https?:\/\/|www\.|[a-z0-9-]+\.(?:[a-z]{2,24})(?:\/|\b))/i

/**
 * Nom de l'expéditeur affiché dans l'objet et le corps de l'invitation (audit sécurité M5) :
 * nom libre saisi par l'utilisateur, donc borné, sans saut de ligne ni lien, pour que
 * l'email RCoach ne serve pas de relais de spam ou d'hameçonnage.
 */
export function sanitizeInviteSenderName(
  raw: string | null | undefined,
  fallback: string,
): string {
  const name = (raw ?? '')
    .replace(/\p{Cc}+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!name || URL_LIKE.test(name)) {
    return fallback
  }
  return name.length > COACH_NAME_MAX_LENGTH
    ? `${name.slice(0, COACH_NAME_MAX_LENGTH - 1).trimEnd()}…`
    : name
}

export function sanitizeInviteCoachName(raw: string | null | undefined): string {
  return sanitizeInviteSenderName(raw, 'Votre coach')
}

export function buildInviteEmail(input: {
  coachName: string
  to: string
  appOrigin: string
}): { subject: string; html: string; text: string } {
  const coachName = sanitizeInviteCoachName(input.coachName)
  const signupUrl = `${input.appOrigin}/auth/register?email=${encodeURIComponent(input.to)}`
  // P2-03 : un athlète déjà inscrit se connecte ; l'invitation l'attend sur l'accueil.
  const loginUrl = `${input.appOrigin}/auth/login?returnTo=${encodeURIComponent('/app')}`
  const subject = `${coachName} vous invite sur RCoach`
  const text = [
    'Bonjour,',
    '',
    `${coachName} vous invite à rejoindre RCoach pour suivre vos entraînements avec son accompagnement.`,
    '',
    `Créez votre compte avec cette adresse email : ${signupUrl}`,
    '',
    `Vous avez déjà un compte RCoach avec cette adresse ? Connectez-vous : ${loginUrl}`,
    "L'invitation vous attend sur l'accueil de l'application.",
    '',
    "Si vous ne connaissez pas cette personne, ignorez simplement ce message.",
  ].join('\n')
  const safeName = escapeHtml(coachName)
  const safeUrl = escapeHtml(signupUrl)
  const html = `<!doctype html><html lang="fr"><body style="font-family:Arial,sans-serif;color:#111;">
<p>Bonjour,</p>
<p><strong>${safeName}</strong> vous invite à rejoindre RCoach pour suivre vos entraînements avec son accompagnement.</p>
<p><a href="${safeUrl}" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#111;color:#fff;text-decoration:none;font-weight:bold;">Créer mon compte</a></p>
<p>Déjà inscrit avec cette adresse ? <a href="${escapeHtml(loginUrl)}">Se connecter</a> : l'invitation vous attend sur l'accueil.</p>
<p style="font-size:12px;color:#666;">Utilisez l'adresse ${escapeHtml(input.to)} pour être relié à votre coach. Si vous ne connaissez pas cette personne, ignorez ce message.</p>
</body></html>`
  return { subject, html, text }
}

export async function sendInviteEmail(
  config: InviteEmailConfig,
  message: { to: string; subject: string; html: string; text: string },
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const response = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: config.from,
      to: [message.to],
      subject: message.subject,
      html: message.html,
      text: message.text,
    }),
  })

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`Email provider error ${response.status}: ${detail.slice(0, 300)}`)
  }
}
