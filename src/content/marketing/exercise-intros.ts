import type { MuscleGroup } from '@/lib/workout/exercise-meta'

/**
 * Introductions éditoriales des hubs exercices (`/exercices`, `/exercices/<groupe>`) :
 * 150 à 250 mots par page (test `exercise-intros.test.ts`), factuelles, sans promesse
 * de résultat ni conseil de santé. Le lien vers les modèles de séance est ajouté au rendu.
 */
export type ExerciseIntro = {
  /** Paragraphe d'ouverture, affiché sous le H1. */
  lead: string
  /** Sections structurantes, chacune sous un H2. */
  sections: Array<{ title: string; paragraphs: string[] }>
}

export const EXERCISE_HUB_INTRO: ExerciseIntro = {
  lead: 'Le catalogue RCoach réunit les exercices de musculation publics de l’application, classés en dix groupes musculaires. Chaque fiche donne le nom en français, le matériel et, quand elle est complète, la mise en place, l’exécution et les erreurs fréquentes.',
  sections: [
    {
      title: 'Comment choisir vos exercices',
      paragraphs: [
        'Partez de votre objectif et du matériel disponible. Pour progresser en force ou en volume, gardez quelques mouvements polyarticulaires, comme le squat, le développé couché, le rowing ou le soulevé de terre, que vous pourrez charger un peu plus de semaine en semaine. Complétez ensuite avec des exercices d’isolation pour les groupes que vous voulez travailler davantage.',
        'Préférez des variantes que vous maîtrisez : une exécution identique d’une séance à l’autre rend vos charges comparables et votre progression lisible.',
      ],
    },
    {
      title: 'Combien d’exercices par séance',
      paragraphs: [
        'Quatre à six exercices tiennent dans une séance d’une heure environ. Répartissez les groupes musculaires selon votre fréquence : corps entier deux ou trois fois par semaine, ou séparation haut et bas du corps sur quatre séances.',
      ],
    },
    {
      title: 'De la fiche à la séance',
      paragraphs: [
        'Dans RCoach, chaque exercice s’ajoute à une séance pour noter séries, charges et temps de repos. La dernière performance s’affiche au moment de logger la série suivante.',
      ],
    },
  ],
}

export const EXERCISE_GROUP_INTROS: Record<MuscleGroup, ExerciseIntro> = {
  chest: {
    lead: 'Les exercices de pectoraux sollicitent le grand pectoral, avec l’aide des épaules (deltoïdes antérieurs) et des triceps. On les reconnaît à un mouvement de poussée devant soi ou de rapprochement des bras.',
    sections: [
      {
        title: 'Comment choisir vos exercices de pectoraux',
        paragraphs: [
          'Une base solide tient en deux familles. Les développés, à la barre, aux haltères ou à la machine, permettent de charger lourd et de suivre une progression chiffrée. Les écartés et les poulies vis-à-vis travaillent le muscle en isolation, avec des charges plus légères.',
          'L’inclinaison du banc change l’accent : le développé incliné cible davantage le haut des pectoraux, le développé à plat l’ensemble du muscle. Les pompes restent une option sans matériel, que l’on peut rendre plus difficile en surélevant les pieds.',
        ],
      },
      {
        title: 'Les placer dans votre semaine',
        paragraphs: [
          'Placez le développé en début de séance, quand vous êtes le plus frais, puis un ou deux exercices d’isolation. Comme les triceps et les épaules participent déjà aux poussées, évitez de les charger lourdement la veille d’une séance de pectoraux.',
        ],
      },
    ],
  },
  back: {
    lead: 'Les exercices de dos font travailler le grand dorsal, les trapèzes, les rhomboïdes et les muscles le long de la colonne. Ils reposent sur deux gestes : tirer une charge vers soi et tirer son corps vers une barre.',
    sections: [
      {
        title: 'Comment choisir vos exercices de dos',
        paragraphs: [
          'Combinez un tirage vertical et un tirage horizontal. Les tractions et le tirage à la poulie haute développent surtout la largeur du dos ; le rowing à la barre, aux haltères ou à la poulie basse travaille l’épaisseur, entre les omoplates.',
          'Si les tractions sont encore difficiles, la poulie haute ou les tractions assistées permettent de régler la charge. Le soulevé de terre et ses variantes sollicitent aussi les lombaires et les fessiers : gardez le dos neutre et une charge que vous contrôlez.',
        ],
      },
      {
        title: 'Les placer dans votre semaine',
        paragraphs: [
          'Le dos se travaille souvent avec les biceps, qui participent à tous les tirages. Pour un équilibre entre poussées et tirages, prévoyez au moins autant de séries de dos que de pectoraux sur la semaine.',
        ],
      },
    ],
  },
  shoulders: {
    lead: 'Les exercices d’épaules ciblent les trois faisceaux du deltoïde, antérieur, latéral et postérieur, ainsi que les petits muscles qui stabilisent l’articulation.',
    sections: [
      {
        title: 'Comment choisir vos exercices d’épaules',
        paragraphs: [
          'Le développé militaire, debout ou assis, à la barre ou aux haltères, est le mouvement de base : il se charge progressivement et sollicite surtout l’avant de l’épaule. Les élévations latérales donnent de la largeur en isolant le faisceau latéral, avec des charges légères et un geste contrôlé.',
          'L’arrière de l’épaule est souvent le moins travaillé. Les oiseaux aux haltères, le face pull ou l’écarté inversé à la machine le compensent. Choisissez une amplitude confortable plutôt qu’une charge qui oblige à tricher sur le mouvement.',
        ],
      },
      {
        title: 'Les placer dans votre semaine',
        paragraphs: [
          'Les épaules travaillent déjà pendant les développés de pectoraux et les tirages de dos. Deux ou trois exercices dédiés suffisent souvent, en séance de poussée ou de haut du corps, avec un exercice pour chaque faisceau. Les élévations et les oiseaux se prêtent bien à des séries de douze à vingt répétitions.',
        ],
      },
    ],
  },
  biceps: {
    lead: 'Les exercices de biceps font fléchir le coude et sollicitent le biceps brachial, le brachial et le brachio-radial, sur le dessus de l’avant-bras.',
    sections: [
      {
        title: 'Comment choisir vos exercices de biceps',
        paragraphs: [
          'Le curl à la barre ou aux haltères reste la référence : il se charge facilement et se compare bien d’une séance à l’autre. La prise change l’accent. En supination, paume vers le haut, le biceps travaille davantage ; en prise marteau, le brachial et l’avant-bras prennent le relais.',
          'Le curl incliné étire le muscle en début de mouvement, le curl pupitre limite l’élan du buste. À la poulie, la tension reste constante sur toute l’amplitude. Une ou deux variantes bien choisies valent mieux qu’une longue liste.',
        ],
      },
      {
        title: 'Les placer dans votre semaine',
        paragraphs: [
          'Les biceps participent à tous les tirages de dos. Placez leurs exercices en fin de séance de dos ou de haut du corps, avec des séries de huit à quinze répétitions et une charge qui vous laisse contrôler la descente. Si les avant-bras fatiguent avant les biceps, une prise marteau répartit l’effort.',
        ],
      },
    ],
  },
  triceps: {
    lead: 'Les exercices de triceps font tendre le coude. Le triceps brachial, à l’arrière du bras, compte trois chefs et représente une grande partie du volume du bras.',
    sections: [
      {
        title: 'Comment choisir vos exercices de triceps',
        paragraphs: [
          'Les mouvements polyarticulaires, comme le développé couché prise serrée ou les dips, permettent de charger plus lourd. Les extensions, à la poulie, à la barre au front ou aux haltères au-dessus de la tête, isolent le muscle.',
          'La position du bras compte : bras au-dessus de la tête, le chef long est étiré et travaille davantage ; bras le long du corps, comme à la poulie haute, les chefs latéral et médial dominent. Associer une extension de chaque type couvre l’ensemble du muscle.',
        ],
      },
      {
        title: 'Les placer dans votre semaine',
        paragraphs: [
          'Les triceps participent à toutes les poussées. Placez leurs exercices après les développés de pectoraux ou d’épaules, en gardant les coudes fixes et une amplitude complète plutôt qu’une charge maximale. Des séries de huit à quinze répétitions conviennent à la plupart des extensions.',
        ],
      },
    ],
  },
  legs: {
    lead: 'Les exercices de jambes font travailler les quadriceps, les ischio-jambiers, les adducteurs et les mollets. Ce sont les plus gros muscles du corps, ceux qui supportent les charges les plus lourdes.',
    sections: [
      {
        title: 'Comment choisir vos exercices de jambes',
        paragraphs: [
          'Le squat et ses variantes, comme le squat avant, la presse à cuisses ou le squat bulgare, sollicitent surtout les quadriceps et les fessiers. Le soulevé de terre jambes tendues et le leg curl ciblent l’arrière de la cuisse, souvent moins entraîné.',
          'Les fentes et les exercices sur une jambe corrigent les écarts entre les deux côtés et demandent moins de charge. Les mollets se travaillent à part, debout ou assis, avec une amplitude complète. Commencez par une variante que vous exécutez proprement avant d’ajouter du poids.',
        ],
      },
      {
        title: 'Les placer dans votre semaine',
        paragraphs: [
          'Un exercice de poussée des jambes, un exercice pour l’arrière de la cuisse et un pour les mollets forment une base complète. Une à deux séances par semaine conviennent à la plupart des programmes.',
        ],
      },
    ],
  },
  glutes: {
    lead: 'Les exercices de fessiers ciblent le grand, le moyen et le petit fessier. Ils servent à étendre la hanche, à écarter la jambe et à stabiliser le bassin.',
    sections: [
      {
        title: 'Comment choisir vos exercices de fessiers',
        paragraphs: [
          'Le hip thrust et le pont fessier isolent l’extension de hanche et se chargent progressivement, à la barre ou à la machine. Le squat, les fentes et le soulevé de terre roumain sollicitent aussi les fessiers, avec les cuisses.',
          'Pour le moyen fessier, sur le côté de la hanche, les abductions à la machine, à l’élastique ou à la poulie complètent le travail. Les montées sur banc et le squat bulgare ajoutent un travail sur une jambe, utile pour l’équilibre entre les deux côtés.',
        ],
      },
      {
        title: 'Les placer dans votre semaine',
        paragraphs: [
          'Les fessiers se travaillent souvent avec les jambes. Commencez par un mouvement lourd comme le hip thrust ou le squat, puis terminez par un exercice d’isolation à répétitions plus nombreuses. Une pause en haut du mouvement aide à sentir le muscle travailler.',
        ],
      },
    ],
  },
  abs: {
    lead: 'Les exercices d’abdos sollicitent le grand droit, les obliques et le transverse. Ces muscles fléchissent et font pivoter le buste, mais servent surtout à le gainer pendant les autres mouvements.',
    sections: [
      {
        title: 'Comment choisir vos exercices d’abdos',
        paragraphs: [
          'Variez trois types d’effort. Le gainage, avec la planche, la planche latérale ou l’ab wheel, apprend à garder le dos stable. Les flexions, comme le crunch ou les relevés de jambes, raccourcissent le muscle. Les rotations et anti-rotations, au câble ou avec un disque, ciblent les obliques.',
          'Comme pour les autres groupes, une progression est possible : allongez la durée du gainage, ajoutez une charge ou passez à une variante plus exigeante. Une sangle abdominale visible dépend surtout du taux de masse grasse, pas du nombre de crunchs.',
        ],
      },
      {
        title: 'Les placer dans votre semaine',
        paragraphs: [
          'Deux ou trois exercices en fin de séance, deux à trois fois par semaine, suffisent dans la plupart des programmes. Les squats et soulevés de terre sollicitent déjà fortement la sangle abdominale. Notez le temps de gainage ou le nombre de répétitions pour suivre vos progrès.',
        ],
      },
    ],
  },
  full_body: {
    lead: 'Les exercices corps entier sollicitent plusieurs grands groupes musculaires dans un même mouvement : jambes, dos, épaules et sangle abdominale travaillent ensemble.',
    sections: [
      {
        title: 'Comment choisir vos exercices corps entier',
        paragraphs: [
          'On y trouve des mouvements de force, comme l’épaulé, l’arraché ou le soulevé de terre, et des mouvements dynamiques, comme les burpees, les kettlebell swings ou les thrusters. Les premiers demandent une technique précise et se chargent progressivement ; les seconds s’enchaînent en circuit pour faire monter le rythme cardiaque.',
          'Si vous débutez, commencez par les variantes les plus simples et une charge légère. Ces exercices fatiguent vite : la qualité d’exécution baisse avant que les muscles n’aient tout donné.',
        ],
      },
      {
        title: 'Les placer dans votre semaine',
        paragraphs: [
          'Placez les mouvements techniques en début de séance, quand vous êtes frais. Les exercices dynamiques conviennent en fin de séance ou en circuit, avec un temps de travail et de repos fixé à l’avance. Ils complètent bien une séance corps entier quand le temps manque. Notez le nombre de tours ou le temps total pour comparer vos circuits.',
        ],
      },
    ],
  },
  cardio: {
    lead: 'Les exercices de cardio font travailler le cœur et la respiration sur la durée : course, vélo, rameur, corde à sauter, elliptique ou circuits au poids du corps.',
    sections: [
      {
        title: 'Comment choisir vos exercices de cardio',
        paragraphs: [
          'Choisissez d’abord une activité que vous pouvez répéter. Le vélo, le rameur et l’elliptique ménagent les articulations grâce à l’absence d’impact ; la course et la corde à sauter demandent peu de matériel. Le rameur sollicite aussi le dos et les bras.',
          'Deux formats se complètent. L’effort continu à intensité modérée, où vous pouvez encore parler, se prolonge longtemps. Le fractionné alterne des efforts courts et intenses avec des temps de récupération, sur une séance plus brève.',
        ],
      },
      {
        title: 'Les placer dans votre semaine',
        paragraphs: [
          'Après la musculation ou lors d’une séance à part, le cardio s’ajoute sans remplacer le travail de force. Notez la durée, la distance ou l’intensité pour comparer vos séances d’une semaine à l’autre, comme vous le faites avec vos charges. Sur Android, RCoach peut aussi lire la fréquence cardiaque de vos séances via Health Connect.',
        ],
      },
    ],
  },
}

/** Nombre de mots d'une introduction (lead + titres + paragraphes). */
export function exerciseIntroWordCount(intro: ExerciseIntro): number {
  const text = [
    intro.lead,
    ...intro.sections.flatMap((section) => [section.title, ...section.paragraphs]),
  ].join(' ')
  return text.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length
}
