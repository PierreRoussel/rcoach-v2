#!/usr/bin/env node
/**
 * App téléphone minifiée (R8) sur émulateur : lancement, puis appel de toutes les fonctions natives
 * d'appairage montre (WearBridge), comme le fait la fiche « Montre Wear OS ». Sans montre jointe,
 * chaque appel doit répondre sans crash. L'APK doit être compilé avec webContentsDebuggingEnabled.
 *
 * Usage : node scripts/phone-wear-emulator-check.mjs [chemin-apk]
 */
import { execFileSync } from 'node:child_process'

const apk = process.argv[2] ?? 'android/app/build/outputs/apk/release/app-release.apk'
const PKG = 'com.rcoach.app'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

function assertNoCrash(step) {
  const events = adb('shell', 'logcat -b events -d')
  const crashed = events.split('\n').filter((line) => /am_(crash|anr)/.test(line) && line.includes(PKG))
  if (crashed.length === 0) {
    console.log(`✓ ${step}`)
    return
  }
  console.log(`✗ ${step}\n${crashed.join('\n')}\n${adb('shell', 'logcat -b crash -d')}`)
  process.exit(1)
}

async function openDevtools() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const socket = adb('shell', 'cat /proc/net/unix').match(/webview_devtools_remote_\d+/)?.[0]
    if (socket) {
      adb('forward', 'tcp:9333', `localabstract:${socket}`)
      const pages = await fetch('http://127.0.0.1:9333/json').then((res) => res.json()).catch(() => [])
      const page = pages.find((candidate) => candidate.url.startsWith('https://localhost'))
      if (page) return new WebSocket(page.webSocketDebuggerUrl)
    }
    assertNoCrash('attente de la WebView')
    await sleep(1000)
  }
  throw new Error('WebView introuvable')
}

adb('install', '-r', apk)
adb('shell', 'logcat -b events -c')
adb('shell', `am start -W -n ${PKG}/.CapacitorMainActivity`)
await sleep(5000)
assertNoCrash('lancement')

const socket = await openDevtools()
await new Promise((resolve) => socket.addEventListener('open', resolve))
let nextId = 0
const evaluate = (expression) =>
  new Promise((resolve) => {
    const id = (nextId += 1)
    const listener = (event) => {
      const message = JSON.parse(event.data)
      if (message.id !== id) return
      socket.removeEventListener('message', listener)
      resolve(message.result?.result?.value ?? JSON.stringify(message))
    }
    socket.addEventListener('message', listener)
    socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
  })

for (const [method, args] of [
  ['isWatchAvailable', {}],
  ['promptWearAppInstall', {}],
  ['launchWearApp', {}],
  ['publishSnapshot', { snapshotJson: '{"sessionId":null}' }],
  ['publishSnapshot', {}],
  ['drainActivityCommands', {}],
]) {
  const answer = await evaluate(`Promise.race([
    Capacitor.nativePromise('WearBridge', '${method}', ${JSON.stringify(args)}).then(
      (value) => 'réponse ' + JSON.stringify(value ?? null),
      (error) => 'refus ' + (error?.message ?? error)),
    new Promise((resolve) => setTimeout(() => resolve('SANS RÉPONSE'), 20000)),
  ])`)
  console.log(`${method} → ${answer}`)
  await sleep(1000)
  assertNoCrash(method)
  if (answer === 'SANS RÉPONSE' || /not implemented/i.test(answer)) process.exit(1)
}
socket.close()
process.exit(0)
