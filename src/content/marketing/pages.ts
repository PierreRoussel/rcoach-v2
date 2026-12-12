export type MarketingFeature = {
  id: string
  title: string
  description: string
  imageSrc?: string
}

export type MarketingFaqItem = {
  question: string
  answer: string
}

export type MarketingPageContent = {
  path: string
  title: string
  metaDescription: string
  eyebrow: string
  badge?: string
  headline: string
  headlineHighlight?: string
  headlineAfter?: string
  description: string
  features?: MarketingFeature[]
  faq?: MarketingFaqItem[]
  ctaLabel?: string
}

export const HOME_PAGE: MarketingPageContent = {
  path: '/',
  title: 'Application musculation & nutrition',
  metaDescription:
    'RCoach, app française de musculation et nutrition : carnet de séances, macros, surcharge progressive et objectifs. Sur Google Play et le web.',
  eyebrow: 'Musculation & nutrition',
  badge: 'App Android · Google Play',
  headline: 'Le carnet de musculation ',
  headlineHighlight: 'qui suit aussi vos macros',
  headlineAfter: '.',
  description:
    'Notez vos séries et vos repas, gardez vos charges en tête, et voyez quand monter. Conçu pour la salle — en français, sans gadgets inutiles.',
  ctaLabel: 'Créer un compte gratuit',
  features: [
    {
      id: 'sessions',
      title: 'Séances',
      description: 'Séries, charges, repos et dernière perf sous la main.',
      imageSrc: '/onboarding/sessions.png',
    },
    {
      id: 'diet',
      title: 'Diète & macros',
      description: 'Journal alimentaire, scan code-barres, calories du jour.',
      imageSrc: '/onboarding/diet.png',
    },
    {
      id: 'goals',
      title: 'Objectifs',
      description: 'Poids cible, streaks et médailles pour rester régulier.',
      imageSrc: '/onboarding/goals.png',
    },
    {
      id: 'friends',
      title: 'Amis',
      description: 'Partagez des séances et gardez le rythme à plusieurs.',
    },
    {
      id: 'badges',
      title: 'Médailles',
      description: 'Récompenses sur la discipline, le volume et les PR.',
    },
    {
      id: 'coach',
      title: 'Espace coach',
      description: 'Pour les coachs qui suivent leurs athlètes au quotidien.',
    },
  ],
  faq: [
    {
      question: 'RCoach est-il gratuit ?',
      answer:
        'Oui : séances, nutrition, streaks, médailles et suivi de base sont gratuits. Premium débloque l’historique illimité, les stats avancées et les conseils nutrition.',
    },
    {
      question: 'Quelle différence entre gratuit et Premium ?',
      answer:
        'Le gratuit couvre le quotidien avec des plafonds (historique 4 semaines, 6 modèles, 1 programme). Premium les lève et ajoute stats, projection d’objectif et conseils nutrition.',
    },
    {
      question: 'RCoach convient-il aux débutants ?',
      answer:
        'Oui. Vous enregistrez vos séries et vos repas sans jargon. Les suggestions de charge et les objectifs viennent ensuite, quand vous en avez besoin.',
    },
    {
      question: 'Puis-je télécharger RCoach sur Android ?',
      answer:
        'Oui. L’app native est sur Google Play (package com.rcoach.app). Vous pouvez aussi utiliser RCoach sur le web avec le même compte.',
    },
  ],
}

export const FEATURES_PAGE: MarketingPageContent = {
  path: '/fonctionnalites',
  title: 'Fonctionnalités musculation & nutrition',
  metaDescription:
    'Fonctionnalités RCoach : carnet de musculation, journal nutrition, stats, surcharge progressive, badges, amis et espace coach.',
  eyebrow: 'Fonctionnalités',
  headline: 'Tout pour suivre la salle et l’assiette',
  description:
    'Planning, séance active, macros, stats et objectifs — gratuit pour démarrer, Premium pour aller plus loin.',
  faq: [
    {
      question: 'Quelles fonctionnalités sont gratuites ?',
      answer:
        'Séances, journal nutrition, macros, scan code-barres, streaks, médailles, amis, 6 modèles de séance, 1 programme actif, historique 4 semaines et 1 suggestion de charge par jour.',
    },
    {
      question: 'Que débloque Premium ?',
      answer:
        'Historique illimité, stats avancées, modèles et programmes sans limite, suggestions de charge illimitées, projection objectif poids, coach anti-stagnation, conseils nutrition et couleurs d’accent Premium.',
    },
    {
      question: 'RCoach convient-il aux débutants ?',
      answer:
        'Oui. Vous enregistrez vos séries et vos repas sans jargon. Les suggestions de charge et les objectifs viennent ensuite.',
    },
    {
      question: 'Puis-je télécharger RCoach sur Android ?',
      answer:
        'Oui. L’app est sur Google Play (com.rcoach.app), avec companion Wear OS. Le web reste disponible avec le même compte.',
    },
  ],
}

export const MUSCULATION_PAGE: MarketingPageContent = {
  path: '/application-musculation',
  title: 'Application musculation — carnet de séances',
  metaDescription:
    'Application musculation RCoach : programmes, séries, charges, PR, volume, surcharge progressive et stats d’entraînement en français.',
  eyebrow: 'Musculation',
  headline: 'Votre carnet de salle, version sérieuse',
  description:
    'Planifiez la semaine, notez chaque série, gardez la dernière perf. RCoach suit volume et records pour monter les charges au bon moment.',
  features: [
    {
      id: 'planning',
      title: 'Planning hebdomadaire',
      description: 'Organisez vos séances et visualisez votre semaine d’entraînement.',
    },
    {
      id: 'active',
      title: 'Séance active',
      description: 'Timer de repos, saisie des charges et validation des séries en direct.',
    },
    {
      id: 'pr',
      title: 'Records personnels',
      description: 'Détectez automatiquement vos nouveaux PR et célébrez vos progrès.',
    },
    {
      id: 'stats',
      title: 'Statistiques',
      description: 'Volume, fréquence et évolution par exercice sur plusieurs semaines.',
    },
  ],
  faq: [
    {
      question: 'Puis-je créer mes propres exercices ?',
      answer: 'Oui, vous pouvez personnaliser votre bibliothèque d’exercices et vos modèles de séance.',
    },
    {
      question: 'RCoach gère-t-il les supersets et circuits ?',
      answer: 'Oui, les séances actives supportent les enchaînements et le repos entre séries.',
    },
    {
      question: 'Combien de modèles de séance en gratuit ?',
      answer: 'La formule gratuite inclut 6 modèles actifs. Premium permet d’en créer sans limite.',
    },
    {
      question: 'Les stats avancées sont-elles incluses ?',
      answer: 'Les graphiques détaillés par exercice et le volume long terme sont réservés à Premium.',
    },
  ],
}

export const NUTRITION_PAGE: MarketingPageContent = {
  path: '/application-nutrition',
  title: 'Application nutrition sportive & macros',
  metaDescription:
    'Nutrition sportive RCoach : calories, protéines, glucides, lipides, scan code-barres et journal alimentaire pour la musculation.',
  eyebrow: 'Nutrition',
  headline: 'Macros et calories, sans usine à gaz',
  description:
    'Journal des repas, scan code-barres et objectifs macros — pour coller à votre prise de masse ou sèche.',
  features: [
    {
      id: 'journal',
      title: 'Journal alimentaire',
      description: 'Petit-déjeuner, déjeuner, dîner et collations en un clin d’œil.',
    },
    {
      id: 'macros',
      title: 'Macros & calories',
      description: 'Protéines, glucides, lipides et apport calorique journalier.',
    },
    {
      id: 'scan',
      title: 'Scan code-barres',
      description: 'Ajoutez des aliments rapidement via la base Open Food Facts.',
    },
    {
      id: 'streak',
      title: 'Streak nutrition',
      description: 'Gardez le rythme grâce aux séries de jours consécutifs.',
    },
  ],
  faq: [
    {
      question: 'RCoach calcule-t-il automatiquement mes macros ?',
      answer:
        'Vous définissez vos objectifs et RCoach agrège les apports de chaque repas pour suivre votre progression.',
    },
    {
      question: 'La base alimentaire est-elle complète ?',
      answer:
        'RCoach s’appuie sur Open Food Facts et permet d’ajouter vos aliments personnalisés.',
    },
    {
      question: 'Les conseils nutrition sont-ils inclus ?',
      answer:
        'Le journal et les macros sont gratuits. Les conseils nutrition personnalisés illimités sont une fonctionnalité Premium.',
    },
    {
      question: 'Puis-je scanner des produits du commerce ?',
      answer: 'Oui, le scan code-barres est inclus dans l’offre gratuite via Open Food Facts.',
    },
  ],
}

export const COACH_PAGE: MarketingPageContent = {
  path: '/pour-les-coachs',
  title: 'Solution pour coachs sportifs',
  metaDescription:
    'RCoach pour les coachs : suivez vos clients, programmes, analytics et accompagnement nutrition depuis un espace dédié.',
  eyebrow: 'Professionnels',
  headline: 'Pilotez vos athlètes depuis un seul outil',
  description:
    'L’espace coach RCoach centralise le suivi de vos clients, leurs séances et leur progression pour un accompagnement plus efficace.',
  features: [
    {
      id: 'clients',
      title: 'Gestion clients',
      description: 'Vue d’ensemble de vos athlètes et de leur activité récente.',
    },
    {
      id: 'programs',
      title: 'Programmes',
      description: 'Créez et assignez des programmes d’entraînement structurés.',
    },
    {
      id: 'analytics',
      title: 'Analytics',
      description: 'Indicateurs de suivi pour ajuster l’accompagnement.',
    },
  ],
  faq: [
    {
      question: 'Comment accéder à l’espace coach ?',
      answer:
        'Créez un compte puis contactez le support pour activer le rôle coach sur votre profil.',
    },
    {
      question: 'Puis-je suivre la nutrition de mes clients ?',
      answer:
        'Vous consultez l’activité et les séances de vos athlètes. Le détail nutrition dépend des données qu’ils renseignent dans leur app.',
    },
    {
      question: 'L’espace coach est-il payant ?',
      answer:
        'Contactez le support pour connaître les conditions d’accès à l’ERP coach selon votre activité.',
    },
  ],
}

export const PRICING_PAGE: MarketingPageContent = {
  path: '/tarifs',
  title: 'Tarifs Premium musculation & nutrition',
  metaDescription:
    'Tarifs RCoach : gratuit pour démarrer, Premium avec essai. Historique illimité, stats et conseils nutrition pour la musculation.',
  eyebrow: 'Tarifs',
  headline: 'Gratuit pour entraîner, Premium pour analyser',
  description:
    'Commencez sans carte. Passez Premium quand vous voulez l’historique long, les stats et les conseils nutrition.',
  faq: [
    {
      question: 'Y a-t-il un essai Premium ?',
      answer: 'Oui, jusqu’à 14 jours d’essai selon l’offre en cours au moment de l’abonnement (web ou Google Play).',
    },
    {
      question: 'Puis-je annuler à tout moment ?',
      answer:
        'Oui. Sur le web, depuis votre profil. Sur Android, depuis Google Play → Abonnements.',
    },
    {
      question: 'Que garde-t-on en restant gratuit ?',
      answer:
        'Séances, journal nutrition, macros, scan, streaks, médailles, amis — seules les limites (historique, modèles, programmes, conseils) restent.',
    },
    {
      question: 'Premium vaut-il le coup si je débute ?',
      answer:
        'Commencez gratuitement. Premium devient utile quand vous voulez un historique long, des stats détaillées et un suivi nutrition plus poussé.',
    },
  ],
}

export const BLOG_INDEX_PAGE = {
  path: '/blog',
  title: 'Blog musculation & nutrition',
  metaDescription:
    'Articles musculation et nutrition sportive : charges, macros, récupération et régularité — le blog RCoach.',
  eyebrow: 'Blog',
  headline: 'Notes de salle et d’assiette',
  description:
    'Guides concrets sur la musculation, les macros et la régularité, pour mieux utiliser RCoach.',
}
