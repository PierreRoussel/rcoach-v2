import type { FigureMuscle } from './rig'
import type { HeldGear, MovementId } from './movements'

/**
 * Rattache un exercice du catalogue à un mouvement illustré, d'après son nom
 * (anglais, avec ou sans jeton d'équipement) et l'équipement de la fiche.
 *
 * Les règles sont lues dans l'ordre : la première qui correspond gagne. Une
 * règle sans mouvement (`null`) exclut l'exercice : mieux vaut aucune
 * illustration qu'une illustration fausse.
 */
export type CatalogMovement = { id: MovementId; gear: HeldGear; muscles?: FigureMuscle[] }

type Target =
  | MovementId
  | null
  | ((gear: HeldGear, name: string, equipment?: string | null) => MovementId | null)
type Rule = [pattern: RegExp, target: Target, muscles?: FigureMuscle[]]

/** Minuscules, sans accents ni ponctuation décorative. */
export function normalizeCatalogName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

export function heldGearOf(name: string, equipment?: string | null): HeldGear {
  if (/dumbbell|dumbell|\bdb\b|mancuerna|haltere/.test(name)) return 'dumbbell'
  if (/kettlebell|\bkb\b/.test(name)) return 'kettlebell'
  if (/barbell|\bbar\b|barra|\bez\b|smith|multi ?press|landmine|t-bar/.test(name)) return 'barbell'
  if (/cable|pulley|polea|\brope\b|\bband(ed)?\b|elastic/.test(name)) return 'cable'
  switch (equipment) {
    case 'dumbbell':
    case 'barbell':
    case 'kettlebell':
    case 'cable':
      return equipment
    case 'band':
      return 'cable'
    default:
      return 'none'
  }
}

const RULES: Rule[] = [
  // Maintiens et cas particuliers, avant les exclusions génériques.
  [/kettlebell swing|\bkb swing/, 'kettlebellSwing'],
  [/hollow/, 'hollowHold'],
  [/dead ?hang|sloper hanging|pull-?up isometric|fingerboard|scapula pulls/, 'deadHang'],
  [/wall.?sit|wall squat|isometric squat/, 'wallSit'],
  [/russian twist|seated corkscrew|medicine ball twist/, 'vSit'],
  [/butterfly sit/, 'sitUp'],
  [/kneeling superman|bird.?dog/, 'birdDog'],

  // Échauffement, cardio sur machine et mobilité illustrés, avant les exclusions.
  [/^warm ?up$/, 'highKnees'],
  [/lunge warm ?up/, 'lunge'],
  [/indoor rower|rowing \(?machine|^rower\b/, 'rowErg'],
  [/\bbike\b|cycling/, 'bike'],
  [/\bski ?(machine|erg)/, 'skiErg'],
  [/cat.?cow|cow.?cat/, 'catCow'],
  [/child's pose/, 'childPose'],
  [/diaphragmatic breath/, 'breathing'],
  [/^leg swings?( \(front.*)?$/, 'legSwing'],
  [/^(solo )?hip flexor stretch|runners lunge stretch/, 'hipFlexorStretch'],
  [/pigeon/, 'pigeonStretch'],
  [/knee to chest/, 'kneeToChest'],
  [/lying hamstring stretch/, 'lyingHamstringStretch'],
  [/^sit (&|and) reach/, 'seatedForwardFold'],
  [/quad stretch/, 'quadStretch'],
  [/(standing|supported) (calf|soleus) stretch/, 'calfStretch'],

  // Étirements, mobilité, automassage, autre cardio : pas d'illustration.
  [
    /stretch|foam|roller|blackroll|\bsmr\b|mobility|circles?\b|rotation|rotator|\bneck\b|breath|meditat|warm ?up|^rest\b|yoga|cat.?cow|cow.?cat|child's pose|pigeon|\bcars\b|drills?\b|swings?\b|\blimber|wall slides|wall angels|dislocates|pendular exercise|chin tuck|head (tilts|turns)|open book|shinbox|bretzel|sphinx|cobra|scorpion|iron cross|elephant walk|toe touch|sit & reach|roll down|hamstring (kicks|chokes)|pancake|figure four|arabesque|\bbear\b/,
    null,
  ],
  [
    /swim|schwimm|\bbike\b|cycling|elliptical|\bski\b|stair|climbmill|rowing \(?machine|jump rope|skipping/,
    null,
  ],
  // Plan frontal : figure vue de face.
  [
    /plank jack|clamshell|fire hydrant|quadruped|copenhagen|supine hip|hip crossover|butterfly superman|bent.?over (\w+ )?fl/,
    null,
  ],
  [/side.?lying.*abduction|side lying hip/, 'sideLyingAbduction'],
  [
    /adduction/,
    (_, name, eq) =>
      /seated|machine/.test(name) || eq === 'machine' ? 'seatedAdduction' : 'standingAdduction',
  ],
  [
    /abduction/,
    (_, name, eq) =>
      /seated|machine/.test(name) || eq === 'machine' ? 'seatedAbduction' : 'standingAbduction',
  ],
  [/side plank/, 'sidePlank'],
  [/side bend|side (\w+ )?trunk flexion|standing side crunch/, 'sideBend'],
  [/jumping jack|step jack|claps over the head/, 'jumpingJack'],
  [/cossack|side squat|\blateral lunge|side split squat/, 'lateralLunge'],
  [
    /reverse (\w+ )?fl|butterfly reverse|pec deck rear|rear.?delt (fly|raise|rise)|pull-?apart/,
    (_, name) =>
      /bent|incline|chest-supported|seated rear|single arm/.test(name) ? null : 'reverseFly',
  ],
  [/butterfly|pec deck|seated (\w+ )?chest fly/, 'pecDeck'],
  [/suspended/, null],
  [/\bfly\b|flye|flies|cross-?over/, (gear) => (gear === 'dumbbell' ? 'lyingFly' : 'cableFly')],
  [
    /y-raise|\bytw|ywt|t\/y\/i|scaption|trap-3|w-raise|y-pull/,
    (_, name) => (/incline|cross-body/.test(name) ? null : 'yRaise'),
  ],
  [
    /\blateral raise|side lateral|lateral-to-front|elevacion lateral|shoulder raise|side raise/,
    'lateralRaise',
  ],
  // Autres mouvements latéraux ou en rotation : pas d'illustration.
  [
    /\blateral raise|side lateral|lateral-to-front|elevacion lateral|side raise|shoulder raise|\bfly\b|flye|flies|cross-?over|crossess|pec deck|butterfly|rear.?delt|abduction|adduction|clamshell|side bend|side crunch|side plank|side trunk|oblique|wood ?chops?|twist|jumping jack|step jack|plank jack|cossack|side squat|\blateral lunge|\blateral walk|side slides|fire hydrant|windshield|wipers|y-raise|\bytw|t\/y\/i|scaption|pull-?apart|snow angel|around the world|\bhalo\b|side split|horse stance|copenhagen|\blateral push|45° lateral|side glute/,
    null,
  ],
  // Gymnastique et appuis illustrés, avant les exclusions.
  [/handstand push.?up/, 'handstandPushUp'],
  [/front lever tuck/, 'frontLeverTuck'],
  [/^(l.?sit|l hold)$/, 'lSit'],
  [/^reverse plank$/, 'reversePlank'],
  [/renegade|plank to row/, 'renegadeRow'],
  [/dead ?bug/, 'deadBug'],
  [/^roll down$/, 'rollDown'],
  [/sled push/, 'sledPush'],
  [/wall ?balls?$/, 'wallBall'],

  // Gymnastique avancée et suspension : hors du modèle.
  [
    /handstand|planche|\blever\b|frog stand|dragon.?flag|typewriter|l.?sit|\bl hold\b|straddle|muscle up/,
    null,
  ],
  [
    /renegade|plank to row|reverse plank|dead ?bug|overhead squat|reverse nordic|leg raises?, standing/,
    null,
  ],
  [/static|\bhold\b|isometr/, null],

  // Abdominaux et gainage
  [/ab ?wheel|roll ?out/, 'abWheel'],
  [/mountain climber/, 'mountainClimber'],
  [/toes to bar|hanging.*leg|leg raises? pull up bar/, 'hangingLegRaise'],
  [/knee raises?/, 'hangingKneeRaise'],
  [/flutter|scissors/, 'flutterKicks'],
  [/leg raises?|reverse crunch|leg wheel|levitation/, 'lyingLegRaise'],
  [/sit.?ups?/, 'sitUp'],
  [/crunch/, 'crunch'],
  [/shoulder taps|high plank|plank reach|plank-to-elbow/, 'highPlank'],
  [/plank/, 'plank'],
  [/superman|back extension|hyperextension|extensions? lombaires?|skydiver|prone scapular/, 'superman'],

  // Pompes, dips
  [/burpee|squat thrust|devil's press/, 'burpee'],
  [/(incline|wall) push.?up|push-?ups \| incline|wall pushup/, 'inclinePushUp'],
  [/decline push.?up|push-?ups \| decline|pike push/, 'declinePushUp'],
  [/knee push/, 'kneePushUp'],
  [/push.?ups?\b|pushup|press-ups/, 'pushUp'],
  [/dips? between|bench dips?|chair dips?|floor dips?/, 'benchDip'],
  [/\bdips?\b/, 'dip'],

  // Tirages
  [/australian|inverted rows?|body row/, 'invertedRow'],
  [/chest-supported row|helms row|^incline (\w+ )?row|buste appuye/, 'chestSupportedRow'],
  [
    /australian|inverted rows?|body row|chest-supported|lying on bench|lying (\w+ )?row|incline (\w+ )?row|helms row|\btrx\b|suspended/,
    null,
  ],
  [/chin.?ups?|pull.?ups?|pullup|body-ups/, 'pullUp'],
  [/face ?pulls?/, 'facePull'],
  [/push ?downs?/, 'pushdown'],
  [/straight.?arm/, 'straightArmPulldown'],
  [/pull ?downs?|lat pull|jalon|front pull/, 'latPulldown'],
  [/pull-?overs?/, 'pullover'],
  [/romanian|\brdl\b|stiff.?leg/, 'romanianDeadlift'],
  [/(single.?leg|one.?legged|kickstand).*deadlift/, 'singleLegDeadlift'],
  [/deadlift/, 'deadlift'],
  [/good morning|hip hinge/, 'goodMorning'],
  [/upright row|high pull/, 'uprightRow'],
  [/remo alto/, null],
  [
    /seated.*row|rows? seated|rowing seated|long-?pulley|low row|v-grip|remo maquina|iso row|high (cable )?row/,
    'seatedRow',
  ],
  [/\brows?\b|rowing|\bremo\b/, 'bentOverRow'],
  [/shrug/, 'shrug'],

  // Épaules
  [/front (plate )?raises?|bar front raise/, 'frontRaise'],
  [/squat to press|thruster/, 'thruster'],
  [/snatch/, 'snatch'],
  [/clean/, 'clean'],
  [
    /(shoulder|overhead|military|arnold|bradford|push|kreis|landmine|trap|smith) press|\bohp\b|lento avanti|\bjerk\b/,
    (_, name) =>
      /seated|machine|smith|incline|seduto|multi ?press/.test(name)
        ? 'seatedPress'
        : 'overheadPress',
  ],

  // Pectoraux
  [/floor press/, 'floorPress'],
  [
    /incline.*(press|bench)|(press|bench).*incline|supino inclinado|press inclinado/,
    'inclinePress',
  ],
  [/decline.*(press|bench)|(press|bench).*decline/, 'declinePress'],
  [
    /(narrow|close).?grip bench|bench press narrow|jm press|tate press|elbows tucked/,
    'benchPress',
    ['triceps'],
  ],
  [
    /bench ?press|chest press|press de banca|hex press|larsen|pause bench|machine press|supine press/,
    'benchPress',
  ],

  // Bras
  [/skull ?crush|lying triceps? ext/, 'skullCrusher'],
  [/donkey|kneeling kickbacks?/, 'donkeyKick'],
  [/glute (kickback|extension|drive)/, 'gluteKickback'],
  [/kickbacks?|patadas traseras/, 'kickback'],
  [/overhead.*tricep|triceps? overhead|seated triceps press/, 'overheadExtension'],
  [
    /triceps?|tri extension/,
    (gear) =>
      gear === 'barbell' ? 'skullCrusher' : gear === 'dumbbell' ? 'overheadExtension' : 'pushdown',
  ],
  [/nordic/, 'nordicCurl'],
  [/leg curls?.*standing|floor glider/, null],
  [/leg curls?.*(lying|laying)/, 'lyingLegCurl'],
  [/leg curl|hamstring curl/, 'seatedLegCurl'],
  [/wrist|muneca|forearm|hand grip|plate pinch/, null],
  [/concentration/, 'concentrationCurl'],
  [/preacher|spider|scott/, null],
  [/incline.*curl/, 'inclineCurl'],
  [/curl/, 'curl'],

  // Jambes
  [/leg extension/, 'legExtension'],
  [/(calf|calves).*press|press.*(calf|calves)/, null],
  [/(seated|sitting).*calf/, 'seatedCalfRaise'],
  [/calf|calves/, 'calfRaise'],
  [/leg press/, 'legPress'],
  [/hip thrust/, 'hipThrust'],
  [/glute bridge|hip bridge|hip raise/, 'gluteBridge'],
  [/bulgarian|rear-foot-elevated/, 'bulgarianSplitSquat'],
  [/step.?ups?/, 'stepUp'],
  [/lunges?|split squat/, 'lunge'],
  [/pistol|shrimp|1 leg box squat|dragon squat/, 'pistolSquat'],
  [/box squat|pin squat/, 'boxSquat'],
  [/front squat/, (gear) => (gear === 'barbell' || gear === 'none' ? 'frontSquat' : 'gobletSquat')],
  [/goblet/, 'gobletSquat'],
  [/squat jumps?|jump squat|box jumps?|high knee jumps|snap down/, 'squatJump'],
  [/squat|pendul|\bhack\b/, 'squat'],

  // Portés et cardio
  [/farmer|carry/, 'carry'],
  [/high knees?|marching|march or jog/, 'highKnees'],
  [/\brun(ning)?\b|jog|sprint|treadmill|bronco/, 'run'],
  [/^walking$/, 'walk'],
]

/** Mouvement illustré de l'exercice, ou null s'il n'est pas (encore) représentable. */
export function resolveCatalogMovement(
  exerciseName: string,
  equipment?: string | null,
): CatalogMovement | null {
  const name = normalizeCatalogName(exerciseName)
  for (const [pattern, target, muscles] of RULES) {
    if (!pattern.test(name)) continue
    const gear = heldGearOf(name, equipment)
    const id = typeof target === 'function' ? target(gear, name, equipment) : target
    return id ? { id, gear, ...(muscles ? { muscles } : {}) } : null
  }
  return null
}
