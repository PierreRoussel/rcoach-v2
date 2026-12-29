import { sanitizeInviteSenderName } from '../_coach/invite-email.ts'

const DEFAULT_NAME = 'Un ami'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** `hasAccount` : le destinataire a déjà un compte, la demande l'attend dans l'app. */
export function buildFriendInviteEmail(input: {
  senderName: string | null | undefined
  to: string
  appOrigin: string
  hasAccount: boolean
}): { subject: string; html: string; text: string } {
  const name = sanitizeInviteSenderName(input.senderName, DEFAULT_NAME)
  const loginUrl = `${input.appOrigin}/auth/login?returnTo=${encodeURIComponent('/app/friends?tab=cercle')}`
  const registerUrl = `${input.appOrigin}/auth/register?email=${encodeURIComponent(input.to)}`

  const copy = input.hasAccount
    ? {
        subject: `${name} vous ajoute en ami sur RCoach`,
        intro: 'souhaite vous ajouter en ami sur RCoach pour partager vos séances et vous encourager.',
        action: 'Voir la demande',
        url: loginUrl,
        note: "La demande vous attend dans l'onglet « Mon cercle » de la page Social.",
      }
    : {
        subject: `${name} vous invite sur RCoach`,
        intro: 'vous invite à rejoindre RCoach pour partager vos séances et vous encourager.',
        action: 'Créer mon compte',
        url: registerUrl,
        note: `Inscrivez-vous avec l'adresse ${input.to} : la demande d'ami vous attendra dans l'application.`,
      }
  const ignore = 'Si vous ne connaissez pas cette personne, ignorez simplement ce message.'

  return {
    subject: copy.subject,
    text: ['Bonjour,', '', `${name} ${copy.intro}`, '', `${copy.action} : ${copy.url}`, '', copy.note, '', ignore].join('\n'),
    html: `<!doctype html><html lang="fr"><body style="font-family:Arial,sans-serif;color:#111;">
<p>Bonjour,</p>
<p><strong>${escapeHtml(name)}</strong> ${escapeHtml(copy.intro)}</p>
<p><a href="${escapeHtml(copy.url)}" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#111;color:#fff;text-decoration:none;font-weight:bold;">${copy.action}</a></p>
<p>${escapeHtml(copy.note)}</p>
<p style="font-size:12px;color:#666;">${ignore}</p>
</body></html>`,
  }
}
