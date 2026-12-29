import { formatDay, formatTime } from '@/lib/group-class/format'
import { slotHours } from '@/lib/group-class/labels'
import { groupClassUrl } from '@/lib/group-class/urls'

export type InviteStyle = 'nuit' | 'affiche' | 'billet' | 'photo'
export type InvitePhoto = 'cardio' | 'hiit' | 'musculation' | 'mobilite' | 'poids-du-corps'

export type ClassInvite = {
  title: string
  coachName: string
  token: string
  sessionId: string
  /** Un participant propose à un ami de venir ; le coach annonce son cours. */
  from: 'coach' | 'participant'
  slot: {
    starts_at: string
    ends_at: string
    time_zone: string
    venue: string
    venue_address: string
    online: boolean
  }
}

/** Contenu exact de l'image. Aucun champ pour le prix, les places, les inscrits ou le lien de visio. */
export type InviteModel = {
  eyebrow: string
  title: string
  weekday: string
  day: string
  month: string
  hours: string
  place: string | null
  coach: string | null
  callToAction: string
  /** Lien complet vers la date, porté par le QR code. */
  url: string
}

/** Nom rendu par le serveur quand le coach n'en a pas renseigné. */
const NAMELESS_COACH = 'Votre coach'

const venueOf = ({ slot }: ClassInvite) => slot.venue.trim() || slot.venue_address.trim()

/** Le lieu ne se masque que s'il y en a un à montrer. */
export const canHidePlace = (invite: ClassInvite) => !invite.slot.online && venueOf(invite) !== ''

export function buildInvite(invite: ClassInvite, options: { showPlace: boolean }): InviteModel {
  const { slot, from } = invite
  // « mardi 12 janvier » : une espace, puis une espace insécable avant le mois.
  const [weekday, day, month] = formatDay(slot.starts_at, slot.time_zone).split(/\s/)
  const coach = invite.coachName.trim()
  return {
    eyebrow: from === 'coach' ? 'Cours collectif' : 'J’y vais, tu viens ?',
    title: invite.title,
    weekday,
    day,
    month,
    hours: slotHours(slot, { duration: false }),
    place: slot.online ? 'En visio' : options.showPlace ? venueOf(invite) || null : null,
    coach: coach && coach !== NAMELESS_COACH ? `avec ${coach}` : null,
    callToAction: from === 'coach' ? 'Réserve ta place' : 'Prends ta place',
    url: groupClassUrl(invite.token, invite.sessionId),
  }
}

/** Message joint à l'image : dans WhatsApp, c'est lui qui rend le lien cliquable. */
export function inviteText(invite: ClassInvite): string {
  const { slot, title } = invite
  const when = `${formatDay(slot.starts_at, slot.time_zone)} à ${formatTime(slot.starts_at, slot.time_zone)}`
  const url = groupClassUrl(invite.token, invite.sessionId)
  return invite.from === 'coach'
    ? `${title}, ${when}. Réserve ta place : ${url}`
    : `Je vais à « ${title} » ${when}. Tu viens ? ${url}`
}

const PHOTO_WORDS: ReadonlyArray<[InvitePhoto, RegExp]> = [
  ['mobilite', /yoga|pilates|stretch|mobilite|souplesse|etirement|relax|barre au sol/],
  ['hiit', /hiit|tabata|cross|circuit|boot ?camp|interval/],
  ['poids-du-corps', /poids du corps|calisth|street ?workout|abdos|gainage|caf\b/],
  ['musculation', /muscu|force|halter|pump|renfo|kettlebell/],
]

/** Photo proposée d'office d'après le titre du cours. */
export function suggestInvitePhoto(title: string): InvitePhoto {
  const text = title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  return PHOTO_WORDS.find(([, words]) => words.test(text))?.[0] ?? 'cardio'
}
