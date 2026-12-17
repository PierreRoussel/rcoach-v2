/**
 * Spec coach-athlete-consent — le coach demande à l'athlète de partager ses
 * données de santé. Pur (testable) : décision, anti-relance, contenu de l'email.
 */

/** Une demande au plus par relation tous les 7 jours (pas de harcèlement). */
export const SHARING_REQUEST_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000

export type SharingRequestLink = {
  coach_id: string
  athlete_id: string | null
  status: string
  share_body_metrics: boolean | null
  share_nutrition: boolean | null
  sharing_requested_at: string | null
}

export function sharingRequestCooldownRemainingMs(requestedAt: string | null, now: number = Date.now()) {
  if (!requestedAt) return 0
  const last = Date.parse(requestedAt)
  if (Number.isNaN(last)) return 0
  return Math.max(0, last + SHARING_REQUEST_COOLDOWN_MS - now)
}

export function sharingRequestDecision(
  link: SharingRequestLink | null,
  coachId: string,
  now: number = Date.now(),
): { ok: true } | { ok: false; status: number; error: string } {
  if (!link || link.coach_id !== coachId || link.status !== 'active' || !link.athlete_id) {
    return { ok: false, status: 404, error: 'Relation introuvable.' }
  }
  if (link.share_body_metrics === true && link.share_nutrition === true) {
    return { ok: false, status: 409, error: 'Ce client partage déjà toutes ses données.' }
  }
  if (sharingRequestCooldownRemainingMs(link.sharing_requested_at, now) > 0) {
    return {
      ok: false,
      status: 429,
      error: 'Demande déjà envoyée cette semaine. Vous pourrez relancer dans 7 jours.',
    }
  }
  return { ok: true }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function buildSharingRequestEmail(input: {
  coachName: string
  appOrigin: string
}): { subject: string; html: string; text: string } {
  const coach = input.coachName.trim() || 'Votre coach'
  const url = `${input.appOrigin}/app/profile`
  const subject = `${coach} aimerait suivre vos mesures et votre nutrition`
  const sentence = `${coach} vous demande de partager votre poids, vos mensurations et votre nutrition pour mieux ajuster votre suivi.`
  const choice =
    'Vous choisissez ce que vous partagez, catégorie par catégorie, depuis votre profil (carte « Mon coach »). Vous pouvez retirer ce partage à tout moment.'
  const text = ['Bonjour,', '', sentence, '', choice, '', url, '', "Si vous ne souhaitez rien partager, ignorez ce message : rien ne change."].join('\n')
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;line-height:1.5;color:#111;">
<p>Bonjour,</p>
<p>${escapeHtml(sentence)}</p>
<p>${escapeHtml(choice)}</p>
<p><a href="${escapeHtml(url)}" style="display:inline-block;padding:10px 16px;background:#111;color:#fff;border-radius:999px;text-decoration:none;">Choisir ce que je partage</a></p>
<p style="font-size:12px;color:#666;">Si vous ne souhaitez rien partager, ignorez ce message : rien ne change.</p>
</body></html>`
  return { subject, html, text }
}
