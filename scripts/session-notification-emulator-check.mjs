#!/usr/bin/env node
/**
 * Notification de séance en cours, sur émulateur téléphone et APK minifié : l'app reçoit un déroulé,
 * passe en arrière-plan, puis on appuie réellement sur les boutons de la notification (y compris
 * processus tué) et on vérifie ce que l'app relirait à son retour.
 *
 * Usage : node scripts/session-notification-emulator-check.mjs <apk> [dossier-captures]
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

const apk = process.argv[2] ?? 'android/app/build/outputs/apk/release/app-release.apk'
const captures = process.argv[3]
const PKG = 'com.rcoach.app'
const REST_SECONDS = 20
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
const shell = (command) => adb('shell', command)
const tryShell = (command) => {
  try {
    return shell(command)
  } catch (error) {
    return String(error.stdout ?? '')
  }
}

function fail(message) {
  console.log(`✗ ${message}`)
  console.log(tryShell('dumpsys notification --noredact').split('\n').filter((l) => /rcoach|android\.(title|text)/.test(l)).slice(0, 40).join('\n'))
  console.log(tryShell('logcat -d -s SessionNotification AndroidRuntime ActivityManager').split('\n').slice(-80).join('\n'))
  process.exit(1)
}

function assertNoCrash(step) {
  const crashed = shell('logcat -b events -d').split('\n').filter((l) => /am_(crash|anr)/.test(l) && l.includes(PKG))
  if (crashed.length > 0) fail(`${step}\n${crashed.join('\n')}\n${shell('logcat -b crash -d')}`)
  console.log(`✓ ${step}`)
}

/** Notification de séance affichée (id 7301), ou null. */
function notification() {
  const dump = shell('dumpsys notification --noredact')
  const list = dump.split('Notification List:')[1] ?? dump
  const record = list
    .split(/(?=NotificationRecord\()/)
    .find((block) => block.startsWith('NotificationRecord(') && block.includes(`pkg=${PKG}`) && /id=7301\b/.test(block))
  if (!record) return null
  const extra = (name) => record.match(new RegExp(`${name}=\\w+ \\((.*)\\)`))?.[1] ?? ''
  return {
    title: extra('android.title'),
    text: extra('android.text'),
    channel: record.match(/channel=(\w+)/)?.[1] ?? '',
    record,
  }
}

async function waitFor(step, predicate, timeoutMs = 15_000) {
  const start = Date.now()
  let last
  while (Date.now() - start < timeoutMs) {
    last = notification()
    if (predicate(last)) {
      console.log(`✓ ${step} (${((Date.now() - start) / 1000).toFixed(1)} s) → ${last ? `${last.title} | ${last.text} | ${last.channel}` : 'aucune'}`)
      return last
    }
    await sleep(400)
  }
  return fail(`${step} : obtenu ${last ? `${last.title} | ${last.text} | ${last.channel}` : 'aucune notification'}`)
}

async function findOnScreen(label) {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    // Émulateur lent : le volet peut ignorer la première demande.
    if (attempt > 0 && attempt % 3 === 0) {
      shell('cmd statusbar expand-notifications')
      await sleep(1_500)
    }
    const xml = tryShell('uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; cat /sdcard/ui.xml')
    const nodes = xml.match(/<node [^>]*>/g) ?? []
    const node = nodes.find((n) => n.match(/ text="([^"]*)"/)?.[1].toLowerCase().includes(label.toLowerCase()))
    const bounds = node?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)?.slice(1).map(Number)
    if (bounds) return [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2]
    // Notification repliée : la déplier par son chevron.
    const expand = nodes.find((n) => /content-desc="(Expand|Développer)"/.test(n))
    const box = expand?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)?.slice(1).map(Number)
    if (box) shell(`input tap ${(box[0] + box[2]) / 2} ${(box[1] + box[3]) / 2}`)
    await sleep(700)
  }
  return null
}

let lastButton = null

/**
 * Pendant un décompte, l'écran change chaque seconde et uiautomator refuse de le lire
 * (« could not get idle state ») : on appuie là où était le bouton précédent, au même endroit.
 */
async function tap(label, { shot, ticking = false } = {}) {
  shell('cmd statusbar expand-notifications')
  await sleep(1_500)
  const at = ticking ? lastButton : await findOnScreen(label)
  if (!ticking) lastButton = at
  if (shot) screenshot(shot)
  if (!at) fail(`« ${label} » introuvable à l'écran`)
  shell(`input tap ${at[0]} ${at[1]}`)
  await sleep(300)
}

function screenshot(name) {
  if (!captures) return
  mkdirSync(captures, { recursive: true })
  writeFileSync(`${captures}/${name}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 }))
}

async function connect() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const pid = tryShell(`pidof ${PKG}`).trim()
    if (pid && shell('cat /proc/net/unix').includes(`webview_devtools_remote_${pid}`)) {
      adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`)
      const pages = await fetch('http://127.0.0.1:9333/json').then((res) => res.json()).catch(() => [])
      const page = pages.find((candidate) => candidate.url.startsWith('https://localhost'))
      if (page) {
        const socket = new WebSocket(page.webSocketDebuggerUrl)
        await new Promise((resolve) => socket.addEventListener('open', resolve))
        return socket
      }
    }
    await sleep(1000)
  }
  return fail('WebView introuvable')
}

async function call(method, args = {}) {
  const socket = await connect()
  // App relancée à froid : le pont Capacitor peut ne pas être encore là.
  const expression = `(async () => {
    while (!window.Capacitor?.nativePromise) await new Promise((r) => setTimeout(r, 200))
    return window.Capacitor.nativePromise('SessionNotification', '${method}', ${JSON.stringify(args)}).then((v) => JSON.stringify(v ?? null), (e) => 'ERREUR ' + (e?.message ?? e))
  })()`
  const answer = await new Promise((resolve) => {
    setTimeout(() => resolve('SANS RÉPONSE'), 15_000)
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      if (message.id === 1) resolve(message.result?.result?.value ?? `ERREUR ${JSON.stringify(message)}`)
    })
    socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
  })
  socket.close()
  if (/^(ERREUR|SANS)/.test(answer)) fail(`${method} → ${answer}`)
  return JSON.parse(answer)
}

const step = (setIndex, restSeconds, holdSeconds = null, title = 'Squat') => ({
  exerciseIndex: title === 'Squat' ? 0 : 1,
  setIndex,
  exerciseId: title,
  title,
  detail: `Série ${setIndex + 1}/3 · ${holdSeconds ? `${holdSeconds} s` : '80 kg × 8'}`,
  restSeconds,
  holdSeconds,
})

adb('install', '-r', apk)
const sdk = Number(shell('getprop ro.build.version.sdk'))
if (sdk >= 33) shell(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`)
shell('logcat -b events -c')
shell(`am start -W -n ${PKG}/.CapacitorMainActivity`)
await sleep(4000)
assertNoCrash('lancement')

const plan = {
  sessionId: '2026-12-29T08:00:00.000Z',
  title: 'Jambes',
  phase: 'ready',
  endsAt: null,
  holdSeconds: null,
  infoText: null,
  steps: [step(0, REST_SECONDS), step(1, 60), step(2, REST_SECONDS), step(0, 0, 5, 'Gainage'), step(1, 0, null, 'Presse')],
}
if (!(await call('update', { planJson: JSON.stringify(plan) })).accepted) fail('plan refusé')
if (notification()) fail("notification affichée alors que l'app est à l'écran")
console.log("✓ rien d'affiché tant que l'app est ouverte")

shell('input keyevent KEYCODE_HOME')
await waitFor('app quittée : exercice en cours', (n) => n?.title === 'Squat' && n.text.includes('Série 1/3'))

await tap('Valider la série', { shot: '1-exercice' })
const validatedAt = Date.now()
await waitFor('série validée : repos', (n) => n?.title === 'Repos' && n.text.includes('Série 2/3'))
if (!tryShell(`dumpsys activity services ${PKG}`).includes('SessionTimerService')) fail('service de repos absent')
await sleep(1200)
screenshot('2-repos')
await waitFor('fin du repos signalée', (n) => n?.channel === 'workout_rest_end' && n.text.startsWith('Repos terminé'), 30_000)
const lateness = (Date.now() - validatedAt) / 1000 - REST_SECONDS
console.log(`  écart avec les ${REST_SECONDS} s prévues : ${lateness.toFixed(1)} s`)
// Marge : sur un émulateur chargé, lire la notification prend déjà 1 à 3 s.
if (Math.abs(lateness) > 6) fail('fin du repos trop loin de son heure')
await sleep(800)
screenshot('3-fin-du-repos')

await tap('Valider la série')
await waitFor('deuxième série validée', (n) => n?.title === 'Repos' && n.text.includes('Série 3/3'))
await tap('Passer le repos', { ticking: true })
await waitFor('repos passé', (n) => n?.title === 'Squat' && n.text === 'Série 3/3 · 80 kg × 8')
await sleep(1000)
if (/SessionTimerService/.test(tryShell(`dumpsys activity services ${PKG}`))) fail('service encore actif hors repos')

adb('root')
await sleep(3000)
adb('wait-for-device')
const killApp = async (label) => {
  const pid = tryShell(`pidof ${PKG}`).trim()
  if (pid) {
    shell(`kill -9 ${pid}`)
  } else {
    // Déjà tué par Android faute de mémoire : même situation, à condition que ce ne soit pas un crash.
    const died = shell('logcat -b events -d').split('\n').filter((l) => /am_(kill|proc_died|crash)/.test(l) && l.includes(PKG))
    console.log(`  déjà arrêté par le système :\n${died.slice(-3).join('\n')}`)
    assertNoCrash('arrêt sans crash')
  }
  await sleep(1500)
  console.log(`  processus tué ${label}`)
}
await killApp('avant un appui')
if (!notification()) fail('notification perdue avec le processus')
await tap('Valider la série')
await waitFor('app tuée : le bouton valide quand même', (n) => n?.title === 'Repos')
await killApp('pendant le repos')
await waitFor("app tuée : l'alarme termine le repos", (n) => n?.title === 'Gainage' && n.text.startsWith('Repos terminé'), 45_000)

await tap('Démarrer (5 s)')
await waitFor('maintien terminé tout seul, série suivante', (n) => n?.title === 'Presse')
await tap('Valider la série')
await waitFor('dernière série', (n) => n?.title === 'Toutes les séries sont faites')

await tap('Toutes les séries sont faites')
await waitFor("retour dans l'app : notification retirée", (n) => n === null)
assertNoCrash('aucun crash')
// Relance à froid : la page de connexion se recharge une fois au démarrage.
await sleep(8_000)
const { eventsJson, opened } = await call('drain')
const events = JSON.parse(eventsJson)
const summary = events.map((e) => `${e.type}${e.exerciseId ? `:${e.exerciseId}${e.setIndex}` : ''}`).join(' ')
console.log(`  actions gardées : ${summary} ; ouvert depuis la notification : ${opened}`)
const expected =
  'complete:Squat0 endRest complete:Squat1 endRest complete:Squat2 endRest startHold:Gainage0 complete:Gainage0 complete:Presse1'
if (summary !== expected) fail(`actions attendues : ${expected}`)
if (!opened) fail("l'app ne sait pas qu'elle a été ouverte par la notification")
if ((await call('update', { planJson: JSON.stringify(plan) })).accepted) fail('plan accepté avant relecture des actions')
await call('ack', { upTo: events.at(-1).id })
if (!(await call('update', { planJson: JSON.stringify(plan) })).accepted) fail('plan refusé après relecture')
await call('clear')
shell('input keyevent KEYCODE_HOME')
await sleep(2000)
if (notification()) fail('notification affichée sans séance')
assertNoCrash('séance terminée : plus de notification')
process.exit(0)
