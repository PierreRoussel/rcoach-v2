#!/usr/bin/env node
/**
 * Parcours de l'app montre sur l'émulateur Wear OS connecté (adb), avec les APK minifiés par R8 :
 * lancement de l'APK `release`, puis séance complète avec l'APK `qa` (release + simulateur de
 * téléphone qui écrit dans le vrai Data Layer). Échoue au moindre crash ou ANR.
 *
 * Usage : node scripts/wear-emulator-check.mjs [dossier-captures]
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const outDir = path.resolve(process.argv[2] ?? 'wear-captures')
mkdirSync(outDir, { recursive: true })

const PKG = 'com.rcoach.app'
const ACTIVITY = `${PKG}/com.rcoach.app.wear.MainActivity`
const RECEIVER = `${PKG}/com.rcoach.app.wear.qa.QaDataLayerReceiver`
const apk = (variant) =>
  path.join(root, `android/wear/build/outputs/apk/${variant}/wear-${variant}.apk`)

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const adb = (...args) =>
  execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] })
const sh = (command) => adb('shell', command)
const trySh = (command) => {
  try {
    return sh(command)
  } catch (error) {
    return `${error.stdout ?? ''}${error.stderr ?? ''}`
  }
}

const failures = []
const results = []
const sdk = Number(sh('getprop ro.build.version.sdk'))

function crashes() {
  const events = trySh('logcat -b events -d -s am_crash:* am_anr:*')
  return events.split('\n').filter((line) => /am_(crash|anr)/.test(line) && line.includes(PKG))
}

function uiTexts() {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    trySh('uiautomator dump /sdcard/ui.xml')
    const xml = trySh('cat /sdcard/ui.xml')
    if (xml.includes('<hierarchy')) return xml
  }
  return ''
}

function find(xml, text) {
  const nodes = [...xml.matchAll(/<node [^>]*>/g)].map((match) => match[0])
  const node = nodes.find((candidate) => {
    const label = `${candidate.match(/ text="([^"]*)"/)?.[1] ?? ''}\n${candidate.match(/content-desc="([^"]*)"/)?.[1] ?? ''}`
    return text instanceof RegExp ? text.test(label) : label.includes(text)
  })
  const bounds = node?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)?.slice(1).map(Number)
  return bounds ? { x: (bounds[0] + bounds[2]) >> 1, y: (bounds[1] + bounds[3]) >> 1 } : null
}

async function waitFor(text, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs
  let xml = ''
  while (Date.now() < deadline) {
    xml = uiTexts()
    const hit = find(xml, text)
    if (hit) return hit
    if (crashes().length > 0) break
    await sleep(500)
  }
  const seen = [...xml.matchAll(/(?: text|content-desc)="([^"]+)"/g)].map((match) => match[1])
  throw new Error(`« ${text} » introuvable à l'écran. Vu : ${seen.join(' | ') || '(rien)'}`)
}

/** Appuie sur un élément, en faisant défiler l'écran s'il est plus bas. */
async function tap(text) {
  await waitFor('Développé couché')
  for (let attempt = 0; attempt < 4 && !find(uiTexts(), text); attempt += 1) {
    await scroll('down')
  }
  const { x, y } = await waitFor(text)
  sh(`input tap ${x} ${y}`)
  await sleep(700)
}

const [width, height] = sh('wm size').match(/(\d+)x(\d+)/).slice(1).map(Number)
async function scroll(direction) {
  const [from, to] = direction === 'down' ? [0.65, 0.35] : [0.35, 0.65]
  sh(`input swipe ${width >> 1} ${Math.round(height * from)} ${width >> 1} ${Math.round(height * to)} 300`)
  await sleep(700)
}

function screenshot(name) {
  const png = execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 })
  writeFileSync(path.join(outDir, `${name}.png`), png)
  if (name.includes('autre-sport')) console.log(`CAPTURE ${name} ${png.toString('base64')}`) // TEMPORAIRE
}

const launch = () => sh(`am start -W -n ${ACTIVITY}`)

function publish(payload) {
  const json = typeof payload === 'string' ? payload : JSON.stringify(payload)
  const encoded = Buffer.from(json).toString('base64')
  sh(`am broadcast -n ${RECEIVER} --es snapshot '${encoded}'`)
}

const startedAt = new Date(Date.now() - 5 * 60_000).toISOString()
function session(overrides = {}, step = {}) {
  return {
    sessionId: startedAt,
    title: 'Haut du corps',
    activeStepIndex: 1,
    totalSteps: 6,
    currentStep: {
      exerciseIndex: 0,
      setIndex: 1,
      exerciseName: 'Développé couché',
      exerciseId: 'ex-1',
      setNumber: 2,
      totalSets: 4,
      weightKg: 62.5,
      reps: 8,
      rpe: null,
      previousSet: { weightKg: 60, reps: 10 },
      prescriptionLabel: '8–12 · AMRAP · Tempo 3010',
      ...step,
    },
    nextStepLabel: 'Développé couché · Série 3',
    exercises: [],
    isResting: false,
    restSecondsLeft: 0,
    restTargetSeconds: 0,
    defaultRestSeconds: 90,
    updatedAt: new Date().toISOString(),
    ...overrides,
  }
}
const IDLE = session({ sessionId: null, title: '', currentStep: null, nextStepLabel: null, totalSteps: 0 })
const IDLE_TEXT = /Ouvrez une séance|Téléphone non connecté/

async function check(name, run) {
  sh('logcat -b events -c')
  sh('logcat -b crash -c')
  let error = null
  try {
    await run()
    await sleep(500)
  } catch (cause) {
    error = cause.message
  }
  const crashed = crashes()
  if (crashed.length > 0) error = `CRASH/ANR\n${crashed.join('\n')}\n${trySh('logcat -b crash -d')}`
  try {
    screenshot(`${String(results.length + 1).padStart(2, '0')}-${name.replace(/[^a-z0-9]+/gi, '-')}`)
  } catch {
    // La capture n'est qu'une aide au diagnostic.
  }
  results.push(`${error ? '✗' : '✓'} ${name}`)
  console.log(results.at(-1))
  if (error) {
    failures.push(name)
    console.log(error)
    console.log(trySh('logcat -d -v time -s RCoachQa:* RCoachWear:* WearableLS:* | tail -15'))
  }
}

console.log(`Montre API ${sdk} · ${sh('wm size').trim()} · ${sh('wm density').trim()}`)
console.log(trySh('dumpsys package com.google.android.gms | grep versionName | head -1').trim())
trySh('settings put global window_animation_scale 1')
trySh('svc power stayon true')
trySh('input keyevent KEYCODE_WAKEUP')

// Émulateur tout juste démarré : laisse passer l'écran « Ready to go! » qui recouvrirait l'app.
for (let attempt = 0; attempt < 30; attempt += 1) {
  await sleep(2000)
  if (uiTexts() && !find(uiTexts(), /Ready to go|Getting ready/i)) break
}
sh('input keyevent KEYCODE_HOME')
await sleep(2000)

await check('release lancement a froid', async () => {
  trySh(`pm uninstall ${PKG}`)
  adb('install', apk('release'))
  // Pendant la fin du démarrage, le système peut ramener le cadran devant l'app : on rouvre.
  for (let attempt = 0; attempt < 6; attempt += 1) {
    launch()
    await sleep(5000)
    if (find(uiTexts(), IDLE_TEXT) || crashes().length > 0) break
  }
  await waitFor(IDLE_TEXT)
})
await check('release retour puis relance', async () => {
  sh('input keyevent KEYCODE_HOME')
  await sleep(1000)
  launch()
  await waitFor(IDLE_TEXT)
  sh('input keyevent KEYCODE_BACK')
  await sleep(1000)
  launch()
  await waitFor(IDLE_TEXT)
})
await check('qa installation et lancement', async () => {
  trySh(`pm uninstall ${PKG}`)
  adb('install', apk('qa'))
  launch()
  await waitFor(IDLE_TEXT)
})
await check('appairage sans seance en cours', async () => {
  // Le téléphone publie `sessionId: null` hors séance : la montre doit rester en attente.
  publish(IDLE)
  await sleep(3000)
  await waitFor(IDLE_TEXT)
})
await check('seance recue app ouverte', async () => {
  publish(session())
  if (sdk >= 33) {
    // Première séance : Wear OS 4+ demande l'autorisation de notification par-dessus l'app.
    await waitFor(/Allow|Autoriser/i)
    screenshot('permission-notifications')
    const allow = find(uiTexts(), /^\s*(Allow|Autoriser)\s*$/im) ?? find(uiTexts(), /Allow|Autoriser/i)
    sh(`input tap ${allow.x} ${allow.y}`)
    await sleep(1500)
  }
  await waitFor('Développé couché')
})
await check('indicateur de seance en cours', async () => {
  if (sdk >= 33) trySh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`)
  launch()
  await sleep(1500)
  if (!sh('dumpsys notification --noredact').includes('rcoach_workout_ongoing')) {
    throw new Error('notification de séance absente')
  }
})
await check('modification du poids', async () => {
  await tap(/Kg : /)
  screenshot('choix-poids')
  const confirm = await waitFor('Valider')
  sh(`input tap ${confirm.x} ${confirm.y}`)
  await waitFor(/Kg : 62,5/)
})
await check('valider une serie sans telephone', async () => {
  await tap('Valider la série')
  await waitFor('Téléphone injoignable')
})
await check('repos avec decompte', async () => {
  publish(session({ isResting: true, restSecondsLeft: 4, restTargetSeconds: 90 }))
  await waitFor(/Repos/)
  await sleep(5000)
  await waitFor(/Repos 0 s/)
})
await check('fin de seance', async () => {
  publish(IDLE)
  await waitFor(IDLE_TEXT)
  if (/NotificationRecord\([^\n]*com\.rcoach\.app/.test(sh('dumpsys notification --noredact'))) {
    throw new Error('notification de séance encore affichée')
  }
})
await check('seance recue processus arrete', async () => {
  sh('input keyevent KEYCODE_HOME')
  await sleep(2000)
  trySh(`am kill ${PKG}`)
  await sleep(1000)
  publish(session({ sessionId: new Date(Date.now() - 60_000).toISOString() }))
  await sleep(5000)
  launch()
  await waitFor('Développé couché')
})
const sport = (overrides = {}) => ({
  ...IDLE,
  updatedAt: new Date().toISOString(),
  activity: {
    sessionId: 'sport-1',
    title: 'Padel',
    color: '#EC8F9B',
    runningSinceMs: Date.now() - 125_000,
    elapsedMs: 0,
    countdownEndMs: null,
    finished: false,
    value: '4 - 3',
    label: 'Nous - Eux',
    detail: 'Changez de côté',
    actions: [
      { id: 'us:1', label: 'Nous' },
      { id: 'them:1', label: 'Eux' },
      { id: 'undo', label: 'Annuler le point' },
    ],
    ...overrides,
  },
})
/** Appuie sur un bouton de l'écran sport, en défilant au besoin. */
async function tapSport(text) {
  for (let attempt = 0; attempt < 5 && !find(uiTexts(), text); attempt += 1) await scroll('down')
  const { x, y } = await waitFor(text)
  sh(`input tap ${x} ${y}`)
  await sleep(700)
}
await check('autre sport score et chrono', async () => {
  publish(sport())
  launch()
  await waitFor('4 - 3')
  await waitFor(/2:[0-5]\d/)
  await waitFor('Changez de côté')
})
await check('autre sport appui sans telephone', async () => {
  await tapSport(/^\s*Nous\s*$/m)
  await waitFor('Téléphone injoignable')
})
await check('autre sport decompte', async () => {
  publish(sport({ value: null, label: 'Round 2 sur 6', detail: null, countdownEndMs: 131_000, actions: [{ id: 'skip', label: 'Finir ce round' }] }))
  await waitFor('Round 2 sur 6')
  await waitFor('0:00')
})
await check('autre sport pause', async () => {
  publish(sport({ runningSinceMs: null, elapsedMs: 754_000, value: null, label: null, detail: null }))
  await waitFor('En pause')
  await waitFor('12:34')
  await waitFor('Reprendre')
})
await check('autre sport terminer demande confirmation', async () => {
  await tapSport('Terminer')
  await tapSport('Continuer')
  publish(sport({ runningSinceMs: null, elapsedMs: 754_000, finished: true, actions: [] }))
  await waitFor('Enregistre-la')
})
await check('autre sport fin', async () => {
  publish(IDLE)
  await waitFor(IDLE_TEXT)
})
await check('messages illisibles ou incomplets', async () => {
  const weird = [
    '',
    'pas du json',
    '[]',
    '{}',
    { sessionId: 'x' },
    session({ currentStep: null }),
    session({ activeStepIndex: -1, totalSteps: 0 }, { exerciseName: null, weightKg: null, reps: null, previousSet: null }),
    session({ title: null }, { weightKg: 'abc', reps: 'abc', rpe: 99, setNumber: null, totalSets: null }),
    session({ title: '#title# 100% %s' }, { exerciseName: 'É'.repeat(400), prescriptionLabel: '#'.repeat(400) }),
    session({ isResting: true, restSecondsLeft: -5 }),
    session({ isResting: true, restSecondsLeft: 2147483647 }),
    { ...IDLE, activity: {} },
    { ...IDLE, activity: 'x' },
    sport({ title: null, color: 'x', runningSinceMs: 'x', elapsedMs: null, actions: [null, {}, 'x'] }),
    sport({ value: '9'.repeat(400), detail: 'É'.repeat(400), runningSinceMs: 1e300, countdownEndMs: -1 }),
  ]
  for (const payload of weird) {
    publish(payload)
    await sleep(900)
  }
  launch()
  publish(session())
  await waitFor('Développé couché')
})
await check('grande police', async () => {
  sh('settings put system font_scale 1.3')
  await sleep(2500)
  launch()
  await waitFor('Développé couché')
  screenshot('grande-police')
  await tap(/Reps : /)
  screenshot('grande-police-choix-reps')
  const confirm = await waitFor('Valider')
  sh(`input tap ${confirm.x} ${confirm.y}`)
  await waitFor('Développé couché')
  sh('settings put system font_scale 1.0')
  await sleep(2000)
})
await check('rafale de seances', async () => {
  for (let index = 0; index < 40; index += 1) {
    publish(session({ activeStepIndex: index % 6, isResting: index % 3 === 0, restSecondsLeft: 30 }, { setIndex: index % 4, setNumber: (index % 4) + 1 }))
  }
  publish(session())
  await waitFor('Développé couché')
})
// Les plantages du système de l'émulateur sont ignorés ; ceux de l'app sont relevés par check().
await check('monkey 3000 evenements', async () => {
  const output = trySh(`monkey -p ${PKG} --ignore-crashes --ignore-timeouts --pct-syskeys 0 --pct-anyevent 0 --pct-majornav 0 --pct-appswitch 5 --throttle 20 -s 42 3000`)
  if (!/Events injected: 3000/.test(output)) throw new Error(output.slice(-1500))
})

if (failures.length > 0) {
  console.log('--- logcat ---')
  console.log(trySh('logcat -d -t 400 *:W').slice(-30_000))
}
console.log(`\nMontre API ${sdk} : ${results.length - failures.length}/${results.length} scénarios réussis`)
console.log(results.join('\n'))
process.exit(failures.length > 0 ? 1 : 0)
