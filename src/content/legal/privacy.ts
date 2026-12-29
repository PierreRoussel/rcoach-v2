import { publisherLines, privacyContactLine } from '@/content/legal/shared'
import { DATA_EXPORT_IN_APP_STEPS } from '@/content/legal/account-deletion'
import type { LegalDocument } from '@/content/legal/types'
import { LEGAL_PATHS, LEGAL_PUBLISHER_NAME, SUPPORT_EMAIL } from '@/lib/legal/config'

export const privacyPolicyDocument: LegalDocument = {
  title: 'Politique de confidentialité',
  description:
    'Comment RCoach collecte, utilise et protège vos données personnelles (RGPD).',
  sections: [
    {
      id: 'responsable',
      title: '1. Responsable du traitement',
      paragraphs: [...publisherLines],
    },
    {
      id: 'donnees',
      title: '2. Données collectées',
      paragraphs: [
        `Compte : email, nom affiché, photo de profil (optionnelle), identifiant technique.`,
        `Entraînement : séances, exercices, charges, répétitions, notes, modèles de séance. Pour les autres sports : sport pratiqué, durée, distance, tours ou score, ressenti et, si vous les notez, résultats détaillés, style et zones travaillées, moments, nom du professeur, lieu, noms de vos partenaires et adversaires, et note privée ; vous seul pouvez lire ce détail.`,
        `Nutrition : journal alimentaire, objectifs, mesures corporelles (poids, tour de taille).`,
        `Social : code ami, invitations, messages de motivation entre amis.`,
        `Abonnement Premium : statut d’abonnement, période d’essai, identifiants de facturation (Google Play ou Stripe).`,
        `Santé (optionnel, Android) : si vous activez Health Connect, RCoach y écrit vos séances de musculation terminées et y lit la fréquence cardiaque mesurée pendant chaque séance, y compris celles des autres sports et les cours collectifs réservés dans RCoach, jusqu’à 7 jours après. Ces données ne sont ni vendues ni utilisées à des fins publicitaires. Le détail figure sur la page « Données Health Connect ».`,
        // À valider DPO et juriste : suivi conservé sur l'appareil seulement (src/lib/cycle).
        `Forme du jour et suivi du cycle (optionnels) : vos réponses, vos dates de règles et vos symptômes restent sur votre appareil. Ils ne sont pas envoyés à nos serveurs ; ni RCoach, ni votre coach, ni vos amis n’y ont accès. Si vous allégez une séance, seule la mention « séance allégée » est enregistrée en ligne, sans la raison, et vous seul pouvez la lire. Vous pouvez exporter ou effacer ce suivi à tout moment dans « Mon cycle ».`,
        `Fonctions IA (optionnelles) : texte, photos ou tableurs que vous soumettez pour importer une séance, et texte libre ou photo d’un repas pour la saisie IA.`,
        // À valider DPO : visibilité coach décrite d'après les permissions Hasura (opt-in share_body_metrics / share_nutrition).
        `Coaching (optionnel) : si vous acceptez l’invitation d’un coach, celui-ci consulte, tant que la relation est active, vos séances (exercices, séries, charges, notes), la fréquence cardiaque de vos séances (sauf celle des autres sports), votre profil et vos programmes. Il ne voit vos mesures corporelles (poids, tour de taille, mensurations) que si vous activez le partage des mesures, et votre journal alimentaire et vos objectifs nutritionnels que si vous activez le partage de la nutrition. Vous pouvez désactiver ces partages à tout moment ; ils sont désactivés quand la relation prend fin.`,
        // À valider DPO : cours collectifs (group_class_bookings, workout_feedback).
        `Cours collectifs (optionnel) : quand vous réservez, le coach du cours voit votre nom affiché, votre réservation et votre présence, pas votre email ni votre historique. Réserver ne crée pas de relation de suivi. La séance s’ajoute à votre historique, sauf si vous le refusez. Si le coach demande un paiement, il vous donne son propre moyen de payer, hors de RCoach : RCoach ne reçoit ni le montant ni vos données bancaires et garde seulement l’état « payé » ou « signalé comme payé », que le coach voit. Votre ressenti n’est visible que de vous. Votre email sert à confirmer la réservation, à la rappeler et à annoncer un changement ou une annulation.`,
        // À valider DPO : cours en direct et entrée sans compte (group_class_guests, group_class_live_visits).
        `Cours en direct (optionnel) : votre caméra et votre micro ne s’allument que si vous le demandez. Seul le coach peut vous voir et vous entendre ; les autres participants voient le coach, pas vous. RCoach n’enregistre ni l’image ni le son. RCoach garde votre heure d’arrivée, votre temps de présence, votre main levée et un éventuel signalement. Sans compte, seul votre prénom est demandé pour entrer pendant un cours ; votre email s’y ajoute si vous réservez à l’avance. Le coach voit votre prénom, pas votre email.`,
        // À valider DPO : données de la fiche client tenue par le coach (coach_clients, coach_client_charges).
        `Données saisies par votre coach (optionnel) : un coach peut renseigner dans sa fiche client votre prénom, votre nom, votre date de naissance, votre téléphone, un email de contact et le suivi des montants qu’il vous facture. Ces informations ne sont visibles que de ce coach et de vous.`,
        `Technique : jetons de session, préférences d’affichage, logs techniques limités.`,
        // À valider DPO : mesure d'audience sans identifiant (src/lib/analytics/funnel.ts).
        `Mesure de l’arrivée dans l’application : RCoach compte, une fois par installation, les étapes franchies (première ouverture, tentative de connexion, connexion, présentation, première séance, premier repas) et la plateforme (Android ou web). Votre appareil retient les étapes déjà comptées ; nos serveurs n’enregistrent que des totaux par jour, sans identifiant de compte ou d’appareil ni adresse IP. Ces totaux ne sont ni partagés ni utilisés pour la publicité. La mesure est désactivée si votre navigateur envoie un signal « Do Not Track » ou « Global Privacy Control ».`,
        // À valider DPO : suivi des erreurs (function client-error).
        `Erreurs techniques : quand l’application rencontre une erreur imprévue, elle nous envoie un message d’erreur nettoyé, l’écran concerné, la version et la plateforme (Android ou web). Nous n’enregistrons ni identifiant de compte ou d’appareil, ni adresse IP, et l’application masque les textes cités, les nombres et les adresses e-mail. Les erreurs identiques sont regroupées et supprimées après 30 jours sans nouvelle occurrence, au plus tard à l’enregistrement ou à la consultation suivante. Cet envoi est désactivé si votre navigateur envoie un signal « Do Not Track » ou « Global Privacy Control ».`,
        // À valider DPO : Cloudflare Web Analytics, activé dans Cloudflare Pages. L'adresse de page peut contenir
        // un identifiant technique (ex. fiche d'un client coach). Faits : developers.cloudflare.com/web-analytics.
        `Mesure d’audience du site : sur rcoach.fr et l’application web, Cloudflare Web Analytics relève les pages vues (adresse de la page sans ses paramètres, page d’origine), le pays, le type d’appareil, le navigateur, le système d’exploitation et les temps de chargement. D’après Cloudflare, cette mesure n’utilise ni cookie ni stockage local et ne cherche pas à reconnaître les visiteurs à partir de leur adresse IP ou de leur navigateur. Elle ne sert pas à la publicité.`,
      ],
      links: [{ label: 'Données Health Connect : détail et révocation', path: LEGAL_PATHS.healthConnect }],
    },
    {
      id: 'finalites',
      title: '3. Finalités et bases légales',
      paragraphs: [
        `Fourniture du service (exécution du contrat) : compte, suivi sportif, nutrition, social.`,
        // À valider DPO : usage ajouté par SPEC-ATH-023, à couvrir par le consentement de SPEC-RGPD-002.
        `Niveau de force (exécution du contrat) : votre sexe, votre poids, votre âge et vos séries servent à situer vos charges par rapport à des repères publics. Le calcul se fait sur votre appareil et son résultat n’est pas enregistré sur nos serveurs. L’image que vous choisissez de partager ne contient ni votre poids, ni votre sexe, ni votre âge.`,
        // À valider DPO, comme ci-dessus : usage ajouté par SPEC-ATH-024.
        `Estimation du max de reps (exécution du contrat) : pour les tractions et les dips lestés, votre poids et vos séries servent à estimer combien de répétitions vous feriez sans lest. Le calcul se fait sur votre appareil, son résultat n’est pas enregistré sur nos serveurs et votre coach ne le voit pas.`,
        // À valider DPO, comme ci-dessus : usage ajouté par SPEC-ATH-025.
        `Récap de la semaine (exécution du contrat) : vos séances, vos repas et vos pesées servent à résumer votre semaine. Le calcul se fait sur votre appareil et son résultat n’est pas enregistré sur nos serveurs. L’image que vous choisissez de partager ne contient ni votre poids ni vos calories ; vos jours de repas suivis et vos protéines moyennes n’y figurent que si vous le choisissez à ce partage.`,
        `Abonnement Premium (exécution du contrat) : essai, facturation, gestion de l’abonnement.`,
        `Amélioration et sécurité (intérêt légitime) : prévention des abus, support, fiabilité, mesure anonyme de l’arrivée dans l’application, mesure d’audience et de rapidité du site (Cloudflare Web Analytics).`,
        `Consentement : connexion Google, Health Connect, notifications si vous les activez.`,
        `Fonctions IA (exécution du contrat, à votre initiative) : extraire une séance d’un texte, d’une photo ou d’un tableur, et estimer les valeurs nutritionnelles d’un repas décrit en texte libre ou pris en photo.`,
        `Obligations légales : conservation des données de facturation le cas échéant.`,
      ],
    },
    {
      id: 'sous-traitants',
      title: '4. Sous-traitants',
      paragraphs: [
        `Nhost (authentification, base de données, fonctions) — région UE configurée pour le projet.`,
        // À valider DPO : mesure d'audience Cloudflare Web Analytics (static.cloudflareinsights.com).
        // À valider DPO : Cloudflare Realtime (SFU et TURN), appelé par la fonction group-class-live.
        `Cloudflare, Inc. (États-Unis) — transport de l’image et du son des cours en direct (Cloudflare Realtime). Les flux passent par ses serveurs le temps du cours, sans enregistrement par RCoach ; Cloudflare reçoit l’adresse IP de votre appareil.`,
        `Cloudflare, Inc. (États-Unis) — hébergement web/PWA (Cloudflare Pages) et mesure d’audience du site (Cloudflare Web Analytics). La mesure repose sur un script chargé depuis static.cloudflareinsights.com ; comme pour toute requête web, Cloudflare reçoit l’adresse IP de votre appareil.`,
        `Google (connexion OAuth, Google Play Billing sur Android, Health Connect si activé).`,
        `Stripe (paiement web, le cas échéant).`,
        `Open Food Facts (recherche de produits alimentaires — données de recherche, pas d’identité directe).`,
        `wger (catalogue d’exercices open source) — consulté par nos serveurs pour compléter la fiche d’un exercice (description, images, vidéos) ; seul l’identifiant de l’exercice est transmis, aucune donnée personnelle.`,
        // À valider DPO : image de profil par défaut attribuée par Nhost Auth (SPEC-RGPD-007).
        `Gravatar (Automattic Inc., États-Unis) — image de profil par défaut des comptes créés par email : le service d’authentification associe au compte une adresse d’image Gravatar calculée à partir d’une empreinte (hachage MD5) de l’adresse email. Votre appareil, et celui des personnes qui voient votre profil (amis, coach), télécharge cette image depuis Gravatar.`,
        // À valider DPO : moteur de lecture d'étiquette (tesseract.js), appel déjà existant mais non déclaré.
        `jsDelivr (réseau de diffusion de fichiers) — uniquement lorsque vous photographiez une étiquette nutritionnelle : votre appareil télécharge le moteur de lecture de texte depuis ce service, qui reçoit alors votre adresse IP. La photo est analysée sur votre appareil et n’est pas envoyée.`,
        // À valider DPO : sous-traitant d'envoi d'emails (functions/_coach/invite-email.ts).
        `Resend (envoi des emails transactionnels, États-Unis) — invitations envoyées par un coach ou par un ami et notifications au coach (acceptation d’une invitation, fin d’un suivi). Données transmises : adresse email du destinataire et contenu du message, qui contient le nom affiché du coach, de l’ami ou de l’athlète concerné.`,
        `Anthropic PBC (modèles d’IA Claude, États-Unis) — uniquement lorsque vous utilisez l’import de séance par IA ou la saisie de repas par IA (texte ou photo). Données transmises : le contenu que vous soumettez (texte, photos de séance ou de repas sans leurs métadonnées de localisation, contenu du tableur) ; ni votre email ni votre nom ne sont envoyés. Finalité : extraire la séance ou estimer le repas, résultat renvoyé immédiatement. Selon les conditions commerciales d’Anthropic, ces données ne servent pas à entraîner ses modèles et ne sont conservées que pour une durée limitée à des fins de sécurité. Transfert hors UE encadré par les clauses contractuelles types de la Commission européenne. RCoach ne conserve pas les photos soumises ; seuls la séance ou le repas que vous validez et un compteur d’usage (date, type, modèle, volume et coût de l’analyse) sont enregistrés.`,
      ],
    },
    {
      id: 'conservation',
      title: '5. Durées de conservation',
      paragraphs: [
        `Données de compte et d’activité : tant que le compte est actif.`,
        `Après suppression du compte : suppression ou anonymisation sous 30 jours, sauf obligation légale contraire.`,
        `Données de facturation : selon les obligations comptables applicables.`,
        `Cours en direct : prénom et email d’un invité sans compte, et détail des connexions, effacés 30 jours après le cours. La présence d’une personne qui a un compte reste avec sa réservation.`,
        `Mesure d’audience du site (Cloudflare Web Analytics) : mesures détaillées conservées 7 jours par Cloudflare, puis réduites à un échantillon d’environ 10 %.`,
        `Journaux techniques : durée limitée (quelques semaines à quelques mois).`,
      ],
    },
    {
      id: 'droits',
      title: '6. Vos droits (RGPD)',
      paragraphs: [
        `Vous disposez des droits d’accès, de rectification, d’effacement, de limitation, d’opposition et de portabilité.`,
        `Vous pouvez supprimer votre compte depuis les paramètres de l’application.`,
        `Vous pouvez télécharger une copie de vos données depuis l’application (${DATA_EXPORT_IN_APP_STEPS.join(' → ')}) : archive ZIP contenant un fichier JSON complet et des fichiers CSV (séances et séries, journal alimentaire, poids et mesures). L’archive est générée sur votre appareil.`,
        `Pour toute autre demande d’accès ou de portabilité, contactez ${SUPPORT_EMAIL}.`,
        privacyContactLine,
        `Vous pouvez introduire une réclamation auprès de la CNIL (www.cnil.fr).`,
      ],
    },
    {
      id: 'securite',
      title: '7. Sécurité',
      paragraphs: [
        `${LEGAL_PUBLISHER_NAME} met en œuvre des mesures techniques et organisationnelles adaptées (HTTPS, authentification, permissions par rôle).`,
        `Aucune transmission sur Internet n’est totalement sûre ; nous nous efforçons de protéger vos données de manière raisonnable.`,
      ],
    },
    {
      id: 'mineurs',
      title: '8. Mineurs',
      paragraphs: [
        `RCoach n’est pas destiné aux personnes de moins de 16 ans sans consentement parental vérifiable.`,
      ],
    },
    {
      id: 'modifications',
      title: '9. Modifications',
      paragraphs: [
        `Cette politique peut être mise à jour. La date de dernière mise à jour figure en haut de la page.`,
      ],
    },
  ],
}
