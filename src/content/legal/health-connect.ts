import { ACCOUNT_DELETION_IN_APP_STEPS, DATA_EXPORT_IN_APP_STEPS } from '@/content/legal/account-deletion'
import type { LegalDocument } from '@/content/legal/types'
import { SUPPORT_EMAIL } from '@/lib/legal/config'

/**
 * Permissions Health Connect déclarées dans `android/app/src/main/AndroidManifest.xml`
 * et demandées par `HealthConnectPlugin.healthPermissions` (SPEC-STORE-001).
 * Le test `health-connect.test.ts` vérifie que ces trois listes restent identiques.
 */
export const HEALTH_CONNECT_PERMISSIONS = [
  {
    permission: 'android.permission.health.WRITE_EXERCISE',
    access: 'écriture',
    data: 'Séance d’exercice (type musculation, titre, heure de début et de fin)',
  },
  {
    permission: 'android.permission.health.READ_HEART_RATE',
    access: 'lecture',
    data: 'Fréquence cardiaque mesurée pendant la séance',
  },
] as const

/** Écran de l'application où se trouve la carte Santé Connect. */
export const HEALTH_CONNECT_IN_APP_STEPS = ['Profil', 'Appareils', 'Santé Connect'] as const

const inApp = HEALTH_CONNECT_IN_APP_STEPS.join(' → ')

/**
 * Page publique liée depuis l'écran de justification Health Connect
 * (`ACTION_SHOW_PERMISSIONS_RATIONALE`) et la carte Santé Connect (SPEC-STORE-002).
 * Chaque phrase décrit le comportement du code : la mettre à jour avec lui
 * (plugin `packages/capacitor-health-connect`, `src/lib/health/`,
 * permissions Hasura de `workout_heart_rate`).
 */
export const healthConnectDocument: LegalDocument = {
  title: 'Données Health Connect',
  description:
    'Quelles données Health Connect RCoach lit et écrit sur Android, pourquoi, où elles sont stockées, qui y a accès et comment retirer votre autorisation.',
  sections: [
    {
      id: 'activation',
      title: '1. Une fonctionnalité optionnelle',
      paragraphs: [
        `Health Connect n’est utilisé que dans l’application Android, et seulement si vous l’activez vous-même : ${inApp} → Connecter Health Connect.`,
        `Avant toute demande d’autorisation, vous cochez une case de consentement explicite aux données de santé. Elle n’est jamais pré-cochée et la date de votre consentement est enregistrée sur votre profil.`,
        `Si vous refusez ou ne l’activez pas, RCoach fonctionne normalement : seule la fréquence cardiaque de vos séances n’est pas affichée.`,
      ],
    },
    {
      id: 'donnees',
      title: '2. Données lues et écrites',
      paragraphs: [
        `Écriture : à la fin de chaque séance de musculation terminée dans RCoach, une séance d’exercice est enregistrée dans Health Connect, avec le type « musculation », le titre de la séance, l’heure de début et l’heure de fin. Les exercices, séries et charges ne sont pas envoyés. Les séances des autres sports ne sont pas écrites dans Health Connect.`,
        `Lecture : à la fin de chaque séance de musculation, RCoach lit la fréquence cardiaque enregistrée dans Health Connect (par exemple par votre montre) entre le début et la fin de cette séance, et uniquement sur cette période.`,
        `Autres sports (course, match, cours…) : quand vous ouvrez le récapitulatif d’une séance de moins de 7 jours et tant qu’aucune mesure n’est enregistrée, RCoach lit la fréquence cardiaque entre le début et la fin de cette séance, qu’elle ait été suivie en direct ou notée après coup.`,
        `Cours collectifs réservés dans RCoach : la séance est ajoutée à votre historique sans que vous ayez lancé le suivi. À l’ouverture de l’application, pendant les 7 jours qui suivent le cours et tant qu’aucune mesure n’est enregistrée, RCoach lit la fréquence cardiaque entre le début et la fin du cours, car une montre peut se synchroniser plus tard. Si vous corrigez ces horaires, la lecture porte sur les nouveaux. Ces séances ajoutées automatiquement ne sont pas écrites dans Health Connect.`,
        `RCoach ne lit aucune autre donnée de Health Connect : ni les séances d’autres applications, ni les pas, le sommeil, le poids ou toute autre mesure.`,
      ],
    },
    {
      id: 'finalite',
      title: '3. Pourquoi',
      paragraphs: [
        `Les séances écrites permettent de retrouver vos entraînements RCoach dans les autres applications reliées à Health Connect.`,
        `La fréquence cardiaque sert à afficher, dans le récapitulatif de la séance, votre fréquence moyenne et maximale, la courbe minute par minute et le temps passé dans chaque zone cardiaque. Elle affine aussi l’estimation des calories dépensées. Pour un cours collectif, elle est comparée à celle de vos venues précédentes au même cours.`,
        `Ces données servent uniquement à votre suivi sportif. Elles ne sont ni vendues, ni utilisées à des fins publicitaires, ni transmises à des tiers en dehors des cas décrits ci-dessous.`,
      ],
    },
    {
      id: 'stockage',
      title: '4. Où elles sont stockées',
      paragraphs: [
        `Les séances écrites restent dans Health Connect, sur votre téléphone.`,
        `La fréquence cardiaque est résumée sur votre téléphone : RCoach n’enregistre pas les mesures brutes, mais la fréquence par minute, le temps par zone, la moyenne, le maximum et la fréquence maximale de référence utilisée pour les zones.`,
        `Ce résumé est rattaché à la séance et enregistré sur les serveurs de RCoach (Nhost, région Union européenne). Il est conservé tant que la séance ou votre compte existe.`,
      ],
    },
    {
      id: 'acces',
      title: '5. Qui y a accès',
      paragraphs: [
        `Vous, depuis votre compte.`,
        `Le coach d’un cours collectif ne voit pas votre fréquence cardiaque : réserver ne crée pas de suivi. Votre coach, si vous avez accepté l’invitation d’un coach sur RCoach : tant que la relation est active, il voit la fréquence cardiaque de vos séances avec le détail de vos séances. Il n’y a plus accès dès que la relation prend fin. La fréquence cardiaque des séances d’autres sports n’est visible que par vous.`,
        `Vos amis, seulement si vous publiez une séance dans le fil : la publication affiche alors la fréquence moyenne de la séance.`,
        `Toute personne disposant du lien, seulement si vous créez un lien de partage pour une séance : la page partagée affiche la fréquence cardiaque de cette séance. Le lien reste valable tant que la séance existe.`,
        `Les données Health Connect ne sont transmises à aucun autre tiers, et les connecteurs d’agents IA que vous autorisez n’y ont pas accès.`,
      ],
    },
    {
      id: 'revocation',
      title: '6. Retirer votre autorisation',
      paragraphs: [
        `Dans RCoach : ${inApp} → Déconnecter. RCoach cesse immédiatement de lire et d’écrire dans Health Connect, et le retrait de votre consentement est enregistré.`,
        `Dans Health Connect : ${inApp} → Gérer les autorisations, ou Paramètres Android → Health Connect → Autorisations des applications → RCoach. Vous pouvez y retirer chaque autorisation séparément.`,
        `Retirer l’autorisation n’efface pas les données déjà enregistrées : voir la section suivante.`,
      ],
    },
    {
      id: 'suppression-export',
      title: '7. Supprimer ou exporter vos données',
      paragraphs: [
        `Séances écrites dans Health Connect : supprimez-les depuis l’application Health Connect (Paramètres Android → Health Connect → Données et accès).`,
        `Fréquence cardiaque enregistrée par RCoach : elle est supprimée avec la séance correspondante, et avec l’ensemble de vos données si vous supprimez votre compte (${ACCOUNT_DELETION_IN_APP_STEPS.join(' → ')}).`,
        `Export : ${DATA_EXPORT_IN_APP_STEPS.join(' → ')} produit une archive ZIP dont le fichier JSON contient la fréquence cardiaque de vos séances.`,
        `Pour toute question sur vos données de santé, écrivez à ${SUPPORT_EMAIL}.`,
      ],
    },
  ],
}
