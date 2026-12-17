import type { LegalDocument } from '@/content/legal/types'
import { SUPPORT_EMAIL } from '@/lib/legal/config'

/** Écran où se trouve le bouton de suppression (retour après connexion). */
export const ACCOUNT_DELETION_APP_PATH = '/app/profile/settings'

/** Chemin exact des écrans dans l’application, du profil au bouton. */
export const ACCOUNT_DELETION_IN_APP_STEPS = [
  'Profil',
  'Compte et sécurité',
  'Aide & légal',
  'Supprimer mon compte',
] as const

/** Délai de traitement d’une demande envoyée par email (aligné sur /help). */
export const ACCOUNT_DELETION_EMAIL_DELAY_DAYS = 30

/** Chemin du bouton d'export des données (RGPD art. 15 et 20), à côté de la suppression. */
export const DATA_EXPORT_IN_APP_STEPS = [
  'Profil',
  'Compte et sécurité',
  'Aide & légal',
  'Exporter mes données',
] as const

export const ACCOUNT_DELETION_EMAIL_SUBJECT = 'Suppression de mon compte RCoach'

/**
 * Page publique exigée par Google Play (champ « URL de suppression de compte »).
 * Les durées reprennent la politique de confidentialité (§5) : ne rien promettre
 * de plus sans mise à jour de la politique.
 */
// À valider DPO : durées de conservation et liste des données conservées.
export const accountDeletionDocument: LegalDocument = {
  title: 'Supprimer son compte RCoach',
  description:
    'Comment supprimer votre compte RCoach et vos données, depuis l’application ou sans elle, et ce qui est conservé.',
  sections: [
    {
      id: 'dans-l-application',
      title: '1. Depuis l’application (Android ou web)',
      paragraphs: [
        `Avant de supprimer votre compte, vous pouvez télécharger vos données : ${DATA_EXPORT_IN_APP_STEPS.join(' → ')}. Vous obtenez une archive ZIP (JSON complet et CSV des séances, du journal alimentaire et des pesées).`,
        `Ouvrez ${ACCOUNT_DELETION_IN_APP_STEPS.join(' → ')}, puis confirmez.`,
        `La suppression est immédiate : vous êtes déconnecté et ne pouvez plus vous reconnecter avec ce compte.`,
        `Abonnement Premium payé par carte (web, Stripe) : il est résilié automatiquement lors de la suppression.`,
        `Abonnement Premium souscrit sur Google Play : résiliez-le d’abord dans le Play Store (Paiements et abonnements → Abonnements). RCoach ne peut pas l’annuler à votre place.`,
      ],
    },
    {
      id: 'sans-l-application',
      title: '2. Sans l’application installée',
      paragraphs: [
        `Connectez-vous sur rcoach.fr depuis un navigateur : vous arrivez directement sur l’écran de suppression.`,
        `Vous n’avez plus accès à votre compte ? Écrivez à ${SUPPORT_EMAIL} depuis l’adresse email du compte, avec l’objet « ${ACCOUNT_DELETION_EMAIL_SUBJECT} ». Nous traitons la demande sous ${ACCOUNT_DELETION_EMAIL_DELAY_DAYS} jours.`,
      ],
    },
    {
      id: 'donnees-supprimees',
      title: '3. Données supprimées',
      paragraphs: [
        `Compte : email, nom affiché, photo de profil, code ami.`,
        `Entraînement : séances, séries, notes, programmes, modèles, fréquence cardiaque importée de Health Connect.`,
        `Nutrition et mesures : journal alimentaire, objectifs, poids, tour de taille et autres mesures.`,
        `Social et coaching : amitiés, publications et photos du fil, messages de motivation, relations avec un coach.`,
        `Fichiers : photo de profil et photos publiées dans le fil sont effacées du stockage.`,
        `Connecteurs : accès accordés à des agents IA tiers.`,
      ],
    },
    {
      id: 'donnees-conservees',
      title: '4. Données conservées et durée',
      paragraphs: [
        `Les données sont supprimées ou anonymisées sous 30 jours, sauf obligation légale contraire.`,
        `Données de facturation (abonnement Premium) : conservées selon les obligations comptables applicables. Les justificatifs de paiement sont aussi conservés par Stripe ou Google Play, selon leurs propres politiques.`,
      ],
    },
  ],
}
