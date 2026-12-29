/**
 * Liste blanche des domaines tiers (SPEC-RGPD-007).
 *
 * Tout domaine écrit dans le front web, le shell Android, les functions ou les en-têtes
 * Cloudflare (`public/_headers`) doit figurer ici, avec son sous-traitant et sa finalité.
 * `allowed-domains.test.ts` scanne les sources et échoue sur un domaine inconnu ;
 * `e2e/public/third-party-domains.spec.ts` vérifie les requêtes réellement émises.
 *
 * Module pur (aucun import `@/`) : il est aussi importé par les tests Playwright.
 */

/**
 * - `data` : appel de données ou chargement d'une ressource (fetch, SDK, image, CSP).
 * - `navigation` : simple lien hypertexte ou redirection vers un site externe, sans appel
 *   de données par l'application.
 * - `reference` : identifiant ou référence documentaire (espace de noms XML, JSON-LD,
 *   scope OAuth, `@see` en commentaire) : aucun appel réseau.
 */
export type DomainUsage = 'data' | 'navigation' | 'reference'

/** Où le domaine est appelé : navigateur (web/PWA), shell Android, functions serveur. */
export type DomainSurface = 'web' | 'android' | 'functions'

/** Directives CSP qui doivent autoriser le domaine (appels faits depuis le navigateur). */
export type CspDirective = 'connect-src' | 'img-src' | 'media-src' | 'script-src' | 'style-src' | 'font-src'

export type AllowedDomain = {
  /** Hôte exact (`api.stripe.com`) ou joker de sous-domaines (`*.nhost.run`). */
  pattern: string
  usage: DomainUsage
  /** Organisation qui reçoit l'appel ; `null` pour une simple référence. */
  processor: string | null
  purpose: string
  surfaces: readonly DomainSurface[]
  /** Nom cherché dans la section « Sous-traitants » de la politique de confidentialité. */
  privacyPolicyName: string | null
  /** Vérifié par le test unitaire contre le texte de la politique. */
  inPrivacyPolicy: boolean
  /** Directives de la CSP Report-Only qui doivent lister ce domaine. */
  csp?: readonly CspDirective[]
  note?: string
}

export const ALLOWED_DOMAINS: readonly AllowedDomain[] = [
  // --- Appels de données -----------------------------------------------------------------
  {
    pattern: 'rcoach.fr',
    usage: 'data',
    processor: 'RCoach (premier niveau, hébergé sur Cloudflare Pages)',
    purpose: 'Site, PWA, liens d’application Android et liens de partage',
    surfaces: ['web', 'android', 'functions'],
    privacyPolicyName: 'Cloudflare',
    inPrivacyPolicy: true,
  },
  {
    pattern: '*.nhost.run',
    usage: 'data',
    processor: 'Nhost',
    purpose: 'Authentification, base de données GraphQL (Hasura), stockage de fichiers, functions',
    surfaces: ['web', 'android', 'functions'],
    privacyPolicyName: 'Nhost',
    inPrivacyPolicy: true,
    csp: ['connect-src', 'img-src', 'media-src'],
  },
  {
    pattern: '*.openfoodfacts.org',
    usage: 'data',
    processor: 'Open Food Facts',
    purpose:
      'Recherche de produits alimentaires et code-barres (world., search.), images de produits (images.)',
    surfaces: ['web', 'android', 'functions'],
    privacyPolicyName: 'Open Food Facts',
    inPrivacyPolicy: true,
    csp: ['connect-src', 'img-src'],
  },
  {
    pattern: 'lh3.googleusercontent.com',
    usage: 'data',
    processor: 'Google',
    purpose: 'Photo de profil Google affichée après connexion OAuth',
    surfaces: ['web', 'android'],
    privacyPolicyName: 'Google',
    inPrivacyPolicy: true,
    csp: ['img-src'],
  },
  {
    pattern: 'www.gravatar.com',
    usage: 'data',
    processor: 'Gravatar (Automattic Inc.)',
    purpose: 'Image de profil par défaut des comptes email (URL `avatarUrl` attribuée par Nhost Auth)',
    surfaces: ['web', 'android'],
    privacyPolicyName: 'Gravatar',
    inPrivacyPolicy: true,
    csp: ['img-src'],
    note: 'URL stockée en base (auth.users.avatar_url copiée dans profiles.avatar_url), absente du code source. Option Gravatar de Nhost Auth active par défaut (absente de nhost/config.yaml) : appel jugé inutile, à désactiver après validation. Le client force `d=404` (src/lib/profile/avatar-url.ts) : sans vrai Gravatar, l’avatar retombe sur les initiales, mais l’appel subsiste.',
  },
  {
    pattern: 'oauth2.googleapis.com',
    usage: 'data',
    processor: 'Google',
    purpose: 'Jeton du compte de service Google Play (vérification des achats)',
    surfaces: ['functions'],
    privacyPolicyName: 'Google',
    inPrivacyPolicy: true,
  },
  {
    pattern: 'androidpublisher.googleapis.com',
    usage: 'data',
    processor: 'Google',
    purpose: 'Google Play Billing : vérification et acquittement des abonnements',
    surfaces: ['functions'],
    privacyPolicyName: 'Google',
    inPrivacyPolicy: true,
  },
  {
    pattern: 'rtc.live.cloudflare.com',
    usage: 'data',
    processor: 'Cloudflare',
    purpose: 'Cours en direct : transport de l’image et du son (Cloudflare Realtime)',
    surfaces: ['functions'],
    privacyPolicyName: 'Cloudflare',
    inPrivacyPolicy: true,
  },
  {
    pattern: 'api.stripe.com',
    usage: 'data',
    processor: 'Stripe',
    purpose: 'Paiement web : session de paiement, portail client, annulation, suppression du client',
    surfaces: ['functions'],
    privacyPolicyName: 'Stripe',
    inPrivacyPolicy: true,
  },
  {
    pattern: 'api.resend.com',
    usage: 'data',
    processor: 'Resend',
    purpose: 'Emails transactionnels : invitations d’amis et de coachs, acceptation, fin de suivi',
    surfaces: ['functions'],
    privacyPolicyName: 'Resend',
    inPrivacyPolicy: true,
  },
  {
    pattern: 'api.anthropic.com',
    usage: 'data',
    processor: 'Anthropic PBC',
    purpose: 'Fonctions IA : import de séance, saisie de repas en texte libre ou photo (SDK @anthropic-ai/sdk)',
    surfaces: ['functions'],
    privacyPolicyName: 'Anthropic',
    inPrivacyPolicy: true,
    note: 'Hôte par défaut du SDK, absent du code source : il n’est pas détecté par le scan.',
  },
  {
    pattern: 'wger.de',
    usage: 'data',
    processor: 'wger',
    purpose:
      'Catalogue d’exercices open source : description, images et vidéos copiées dans le stockage Nhost',
    surfaces: ['functions'],
    privacyPolicyName: 'wger',
    inPrivacyPolicy: true,
    note: 'Appel serveur avec l’identifiant wger de l’exercice : aucune donnée personnelle transmise.',
  },
  {
    pattern: 'cdn.jsdelivr.net',
    usage: 'data',
    processor: 'jsDelivr (Volentio JSD Limited)',
    purpose:
      'Lecture d’une étiquette nutritionnelle en photo : moteur Tesseract et données de langue, téléchargés à la première utilisation',
    surfaces: ['web', 'android'],
    privacyPolicyName: 'jsDelivr',
    inPrivacyPolicy: true,
    csp: ['script-src', 'connect-src'],
    note: 'Adresses écrites dans tesseract.js, absentes du code source. La photo est analysée sur l’appareil et n’est pas envoyée.',
  },
  {
    pattern: 'fonts.googleapis.com',
    usage: 'data',
    processor: 'Google',
    purpose: 'Feuilles de style Google Fonts (autorisées par la CSP)',
    surfaces: ['web'],
    privacyPolicyName: 'Google',
    inPrivacyPolicy: true,
    csp: ['style-src'],
    note: 'Aucun appel constaté : la police Hanken Grotesk est auto-hébergée (@fontsource). Entrée CSP superflue.',
  },
  {
    pattern: 'fonts.gstatic.com',
    usage: 'data',
    processor: 'Google',
    purpose: 'Fichiers de police Google Fonts (autorisés par la CSP)',
    surfaces: ['web'],
    privacyPolicyName: 'Google',
    inPrivacyPolicy: true,
    csp: ['font-src'],
    note: 'Aucun appel constaté : police auto-hébergée. Entrée CSP superflue.',
  },
  {
    pattern: 'static.cloudflareinsights.com',
    usage: 'data',
    processor: 'Cloudflare',
    purpose: 'Script de mesure d’audience Cloudflare Web Analytics (pages vues, temps de chargement)',
    surfaces: ['web'],
    privacyPolicyName: 'Cloudflare',
    inPrivacyPolicy: true,
    csp: ['script-src'],
    note: 'Actif en production : script injecté par Cloudflare dans les pages de rcoach.fr (constaté le 28/12/2026), absent du code source et du shell Android.',
  },
  {
    pattern: 'cloudflareinsights.com',
    usage: 'data',
    processor: 'Cloudflare',
    purpose: 'Envoi des mesures Cloudflare Web Analytics',
    surfaces: ['web'],
    privacyPolicyName: 'Cloudflare',
    inPrivacyPolicy: true,
    csp: ['connect-src'],
    note: 'Voir static.cloudflareinsights.com. Un site servi par Cloudflare envoie ses mesures à son propre domaine (/cdn-cgi/rum).',
  },

  // --- Liens hypertextes et redirections -------------------------------------------------
  {
    pattern: 'gitlab.com',
    usage: 'reference',
    processor: null,
    purpose: 'Dépôt OpenPowerlifting cité en commentaire comme source des repères de force',
    surfaces: ['web'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },
  {
    pattern: 'www.google.com',
    usage: 'navigation',
    processor: 'Google',
    purpose: 'Lien « Voir l’itinéraire » d’un cours collectif : ouvre Google Maps avec l’adresse du cours.',
    surfaces: ['web', 'android'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },
  {
    pattern: 'calendar.google.com',
    usage: 'navigation',
    processor: 'Google',
    purpose: 'Lien « Ajouter à mon agenda » d’un cours collectif : ouvre Google Agenda prérempli (titre, date, lieu, coach, lien).',
    surfaces: ['web', 'android'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },
  {
    pattern: 'outlook.live.com',
    usage: 'navigation',
    processor: 'Microsoft',
    purpose: 'Lien « Ajouter à mon agenda » d’un cours collectif : ouvre Outlook prérempli (titre, date, lieu, coach, lien).',
    surfaces: ['web', 'android'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },
  {
    pattern: 'www.openpowerlifting.org',
    usage: 'navigation',
    processor: 'OpenPowerlifting',
    purpose: 'Source des repères de force, citée dans l’aide (données embarquées dans l’app)',
    surfaces: ['web'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },
  {
    pattern: 'data.mendeley.com',
    usage: 'navigation',
    processor: 'Mendeley Data',
    purpose: 'Étude citée dans l’aide pour mesurer l’erreur du max de reps estimé',
    surfaces: ['web'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },
  {
    pattern: 'play.google.com',
    usage: 'navigation',
    processor: 'Google',
    purpose: 'Fiche Play Store, gestion de l’abonnement Google Play, page Health Connect',
    surfaces: ['web', 'android'],
    privacyPolicyName: 'Google',
    inPrivacyPolicy: true,
  },
  {
    pattern: 'accounts.google.com',
    usage: 'navigation',
    processor: 'Google',
    purpose: 'Écran de connexion Google (redirection OAuth par Nhost Auth)',
    surfaces: ['web', 'android'],
    privacyPolicyName: 'Google',
    inPrivacyPolicy: true,
    note: 'URL construite par Nhost Auth, absente du code source.',
  },
  {
    pattern: 'checkout.stripe.com',
    usage: 'navigation',
    processor: 'Stripe',
    purpose: 'Page de paiement Stripe (URL renvoyée par la function stripe-checkout)',
    surfaces: ['web'],
    privacyPolicyName: 'Stripe',
    inPrivacyPolicy: true,
    note: 'URL renvoyée par l’API Stripe, absente du code source.',
  },
  {
    pattern: 'billing.stripe.com',
    usage: 'navigation',
    processor: 'Stripe',
    purpose: 'Portail client Stripe (URL renvoyée par la function stripe-portal)',
    surfaces: ['web'],
    privacyPolicyName: 'Stripe',
    inPrivacyPolicy: true,
    note: 'URL renvoyée par l’API Stripe, absente du code source.',
  },
  {
    pattern: 'app.nhost.io',
    usage: 'navigation',
    processor: 'Nhost',
    purpose: 'Lien vers la console Nhost (avis de déploiement, écran admin)',
    surfaces: ['web'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },

  // --- Références sans appel réseau ------------------------------------------------------
  {
    pattern: 'developers.cloudflare.com',
    usage: 'reference',
    processor: null,
    purpose: 'Documentation de Cloudflare Realtime citée en commentaire',
    surfaces: ['functions'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },
  {
    pattern: 'nhost.io',
    usage: 'reference',
    processor: null,
    purpose: 'Conditions d’utilisation de Nhost, source de l’adresse citée dans les mentions légales (commentaire)',
    surfaces: ['web'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },
  {
    pattern: 'schema.org',
    usage: 'reference',
    processor: null,
    purpose: 'Vocabulaire JSON-LD (SEO)',
    surfaces: ['web'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },
  {
    pattern: 'www.w3.org',
    usage: 'reference',
    processor: null,
    purpose: 'Espace de noms SVG / XML',
    surfaces: ['web'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },
  {
    pattern: 'schemas.android.com',
    usage: 'reference',
    processor: null,
    purpose: 'Espace de noms XML Android',
    surfaces: ['android'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },
  {
    pattern: 'hasura.io',
    usage: 'reference',
    processor: null,
    purpose: 'Espace de noms des claims JWT Hasura (`https://hasura.io/jwt/claims`)',
    surfaces: ['web', 'functions'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },
  {
    pattern: 'www.googleapis.com',
    usage: 'reference',
    processor: null,
    purpose: 'Scope OAuth du compte de service Google Play (`auth/androidpublisher`)',
    surfaces: ['functions'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },
  {
    pattern: 'developers.google.com',
    usage: 'reference',
    processor: null,
    purpose: "Lien de documentation de l'API Google Play en commentaire",
    surfaces: ['functions'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },
  {
    pattern: 'capacitorjs.com',
    usage: 'reference',
    processor: null,
    purpose: 'Lien de documentation en commentaire',
    surfaces: ['android'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },
  {
    pattern: 'www.autoentrepreneur.urssaf.fr',
    usage: 'reference',
    processor: null,
    purpose: 'Source du taux de cotisation URSSAF cité en commentaire',
    surfaces: ['web'],
    privacyPolicyName: null,
    inPrivacyPolicy: false,
  },
]

/** `*.exemple.org` couvre `a.exemple.org` et `a.b.exemple.org`, pas `exemple.org`. */
export function matchesDomainPattern(host: string, pattern: string): boolean {
  const normalized = host.toLowerCase().replace(/\.$/, '')
  if (pattern.startsWith('*.')) return normalized.endsWith(pattern.slice(1))
  return normalized === pattern
}

const RESERVED_SUFFIXES = ['.test', '.example', '.invalid', '.localhost', '.local']
const RESERVED_HOSTS = ['localhost', 'example.com', 'example.org', 'example.net']

/**
 * Hôtes locaux ou réservés à la documentation (RFC 2606 / 6761) : exemples de docs,
 * placeholders et serveurs de développement, jamais des tiers réels.
 */
export function isLocalOrReservedHost(host: string): boolean {
  const normalized = host.toLowerCase().replace(/^\[|\]$/g, '')
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(normalized) || normalized === '::1') return true
  if (RESERVED_HOSTS.some((reserved) => normalized === reserved || normalized.endsWith(`.${reserved}`))) {
    return true
  }
  return RESERVED_SUFFIXES.some((suffix) => normalized.endsWith(suffix))
}

/** Entrée de la liste blanche correspondant à `host` (le joker le moins précis passe après). */
export function findAllowedDomain(host: string): AllowedDomain | null {
  return ALLOWED_DOMAINS.find((entry) => matchesDomainPattern(host, entry.pattern)) ?? null
}

/** Vrai si le navigateur ou les functions peuvent appeler `host` (usage `data`). */
export function isAllowedDataHost(host: string): boolean {
  if (isLocalOrReservedHost(host)) return true
  return findAllowedDomain(host)?.usage === 'data'
}
