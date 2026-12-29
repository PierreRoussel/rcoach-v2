import { writeFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { expectNoAxeViolations } from '../helpers/axe'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * Course en GPS, comme sur Android : module natif simulé (même contrat que
 * `packages/capacitor-activity-tracker`), séance capturée puis relue, rien d'écrit sur le compte.
 * Le GPS n'existe que dans le build Android : `vite build --mode android`, puis `E2E_ANDROID=1`.
 */
const account = readLocalTestAccount()
const WORKOUT_ID = '00000000-0000-4000-8000-0000000d0009'
const SHOTS = process.env.E2E_SHOTS

type Permission = 'prompt' | 'granted' | 'denied' | 'approximate'
type Fake = {
  file: string
  calls: Array<{ method: string; options: Record<string, unknown> }>
  permission: Permission
  answer: Permission
  shared: number
  imageBase64: string
  emit: (event: string, data: unknown) => void
}

async function fakeAndroid(page: Page, options: { supported?: boolean; permission?: Permission; answer?: Permission } = {}) {
  await page.addInitScript(({ supported = true, permission = 'prompt', answer = 'granted' }) => {
    const listeners: Record<string, Array<(data: unknown) => void>> = {}
    const fake = {
      file: sessionStorage.getItem('fake-track') ?? '',
      calls: [] as Array<{ method: string; options: Record<string, unknown> }>,
      permission: (sessionStorage.getItem('fake-permission') ?? permission) as string,
      answer: answer as string,
      shared: 0,
      imageBase64: '',
      emit: (event: string, data: unknown) => listeners[event]?.forEach((listener) => listener(data)),
    }
    const w = window as unknown as Record<string, unknown>
    w.__gps = fake
    const status = () => ({ supported, permission: fake.permission, locationOn: true })
    const write = (line: string) => {
      fake.file += `${line}\n`
      sessionStorage.setItem('fake-track', fake.file)
    }
    const nothing = () => undefined
    const tracker: Record<string, (options: Record<string, never>) => unknown> = {
      status,
      requestAccess: () => {
        fake.permission = fake.answer
        sessionStorage.setItem('fake-permission', fake.permission)
        return status()
      },
      openSettings: nothing,
      startSearch: nothing,
      stopSearch: nothing,
      start: ({ startedAt }) => {
        if (!fake.file) write(`R,${startedAt}`)
      },
      setPaused: ({ paused, at }) => write(`${paused ? 'P' : 'R'},${at}`),
      setStep: nothing,
      stop: nothing,
      read: ({ from }) => ({ text: fake.file.slice(from), next: fake.file.length }),
      remove: () => {
        fake.file = ''
        sessionStorage.removeItem('fake-track')
      },
      clear: nothing,
    }
    const others: Record<string, (options: Record<string, never>) => unknown> = {
      'RcoachCacheFile.write': ({ data }) => {
        fake.imageBase64 = data
        return { uri: 'file:///cache/rcoach-trace.png' }
      },
      'Share.share': () => {
        fake.shared += 1
        return {}
      },
    }
    const header = (name: string, methods: string[]) => ({
      name,
      methods: [
        ...methods.map((method) => ({ name: method, rtype: 'promise' })),
        { name: 'addListener', rtype: 'callback' },
        { name: 'removeListener', rtype: 'callback' },
      ],
    })
    w.CapacitorCustomPlatform = { name: 'android' }
    w.Capacitor = {
      PluginHeaders: [header('ActivityTracker', Object.keys(tracker)), header('RcoachCacheFile', ['write']), header('Share', ['share'])],
      nativePromise: async (plugin: string, method: string, input: Record<string, never>) => {
        if (plugin !== 'ActivityTracker') return others[`${plugin}.${method}`]?.(input ?? {})
        fake.calls.push({ method, options: input ?? {} })
        return tracker[method]!(input ?? {})
      },
      nativeCallback: (_plugin: string, _method: string, input: { eventName?: string }, callback: (data: unknown) => void) => {
        if (input?.eventName) (listeners[input.eventName] ??= []).push(callback)
        return Promise.resolve('listener')
      },
    }
  }, options)
}

const callsTo = (page: Page, method: string) =>
  page.evaluate((name) => (window as unknown as { __gps: Fake }).__gps.calls.filter((call) => call.method === name).length, method)

/** Boucle irrégulière d'environ 2,4 km en 9 minutes, un point par seconde, jusqu'à `now`. */
async function run(page: Page, from: number, to: number) {
  await page.evaluate(
    ([first, last]) => {
      const fake = (window as unknown as { __gps: Fake }).__gps
      const start = Number(/R,(\d+)/.exec(fake.file)![1])
      for (let t = first!; t <= last!; t += 1) {
        const angle = (t / 540) * 2 * Math.PI
        const radius = 330 * (1 + 0.22 * Math.sin(2 * angle) + 0.1 * Math.cos(5 * angle))
        const lat = 48.85 + (radius * Math.sin(angle)) / 111_195
        const lng = 2.35 + (radius * 1.25 * Math.cos(angle)) / (111_195 * Math.cos((48.85 * Math.PI) / 180))
        fake.file += `F,${start + t * 1_000},${lat},${lng},5\n`
      }
      sessionStorage.setItem('fake-track', fake.file)
      fake.emit('trackUpdate', {})
    },
    [from, to],
  )
}

type Inserted = {
  title: string
  started_at: string
  ended_at: string
  activity: { data: { distance_m: number | null; details: Record<string, unknown> } & Record<string, unknown> }
  feedback?: { data: { perceived_effort: number } }
}

async function mockBackend(page: Page) {
  const inserted: Inserted[] = []
  const bodies: string[] = []
  page.on('request', (request) => bodies.push(request.postData() ?? ''))
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postDataJSON() as { query?: string; variables?: Record<string, unknown> } | null
    const query = body?.query ?? ''
    const saved = inserted.at(-1)
    if (/query (ProbeWorkoutActivities|ListPreviousActivities)/.test(query)) {
      return route.fulfill({ json: { data: { workout_activities: [] } } })
    }
    if (/query ListWorkoutActivities/.test(query)) {
      const ids = (body?.variables?.workoutIds ?? []) as string[]
      const row = saved && {
        workout_id: WORKOUT_ID,
        ...saved.activity.data,
        workout: { started_at: saved.started_at, feedback: saved.feedback?.data ?? null },
      }
      return route.fulfill({ json: { data: { workout_activities: row && ids.includes(WORKOUT_ID) ? [row] : [] } } })
    }
    if (query.includes('InsertWorkout(')) {
      inserted.push(body?.variables?.object as Inserted)
      return route.fulfill({ json: { data: { insert_workouts_one: { id: WORKOUT_ID } } } })
    }
    if (/mutation DeleteWorkout/.test(query)) {
      return route.fulfill({ json: { data: { delete_workouts_by_pk: { id: WORKOUT_ID } } } })
    }
    if (saved && /query GetWorkoutById/.test(query)) {
      const { title, started_at, ended_at } = saved
      const workout = { id: WORKOUT_ID, title, started_at, ended_at, notes: null, share_token: null, workout_template_id: null, adjustment: null, workout_exercises: [] }
      return route.fulfill({ json: { data: { workouts_by_pk: workout } } })
    }
    return route.fallback()
  })
  return { inserted, bodies }
}

async function openSetup(page: Page, sport: string) {
  await loginWithLocalAccount(page, account!)
  await dismissAccountDialogs(page)
  await page.goto('/app/sport')
  await page.getByRole('searchbox', { name: 'Chercher un sport' }).fill(sport)
  await page.getByRole('button', { name: sport, exact: true }).click()
  const setup = page.getByTestId('activity-setup')
  await expect(setup.getByRole('button', { name: 'Libre' })).toBeVisible()
  return setup
}

async function expectSound(page: Page, name: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await expectNoAxeViolations(page)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${test.info().title.slice(0, 12)}-${name}.png` })
}

test.describe('course en GPS', () => {
  test.skip(!account, 'Pas de compte de test')
  test.skip(process.env.E2E_ANDROID !== '1', 'Demande le build Android dans dist/')
  test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2 })

  for (const theme of ['dark', 'light'] as const) {
    test(`${theme} : autorise, court, enregistre, relit et partage le tracé`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.addInitScript((mode) => localStorage.setItem('rcoach-theme', JSON.stringify({ colorModePreference: mode })), theme)
      await page.clock.install()
      await fakeAndroid(page)
      const { inserted, bodies } = await mockBackend(page)
      const setup = await openSetup(page, 'Course')

      // Sans GPS par défaut : ni position demandée, ni recherche.
      await expect(setup.getByRole('button', { name: 'Sans GPS' })).toHaveAttribute('aria-pressed', 'true')
      expect(await callsTo(page, 'requestAccess')).toBe(0)
      expect(await callsTo(page, 'startSearch')).toBe(0)
      await setup.getByRole('button', { name: 'GPS', exact: true }).click()
      const dialog = page.getByRole('dialog', { name: 'Mesurer avec le GPS' })
      await expect(dialog.getByText(/Le tracé reste sur ton téléphone/)).toBeVisible()
      await page.clock.runFor(1_000)
      await expectSound(page, '1-autorisation')
      await dialog.getByRole('button', { name: 'Autoriser' }).click()
      await expect(dialog).toBeHidden()
      await expect(setup.getByText('Recherche du GPS')).toBeVisible()
      await expect(setup.getByRole('heading', { name: 'Un tour mesure' })).toBeHidden()
      await page.evaluate(() => (window as unknown as { __gps: Fake }).__gps.emit('signal', { accuracy: 6 }))
      await expect(setup.getByText('GPS prêt')).toBeVisible()
      await page.clock.runFor(1_000)
      await expectSound(page, '2-preparer')

      await setup.getByRole('button', { name: 'Démarrer' }).click()
      const live = page.getByTestId('activity-live')
      await expect(live.getByText('Recherche du GPS')).toBeVisible()
      await expect.poll(() => callsTo(page, 'start')).toBe(1)
      await run(page, 0, 480)
      await page.clock.fastForward(480_000)
      await expect(live.getByText('GPS', { exact: true })).toBeVisible()
      await expect(live.getByText(/^Km 2 en/)).toBeVisible()
      await expect(live.getByRole('button', { name: 'Terminer' })).toBeInViewport({ ratio: 1 })
      expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0)
      await expectSound(page, '3-course')

      // Signal perdu : annoncé, puis choix de continuer sans.
      await page.clock.fastForward(40_000)
      await expect(live.getByText('Signal perdu')).toBeVisible()
      await expect(live.getByRole('button', { name: 'Continuer sans GPS' })).toBeInViewport({ ratio: 1 })
      await expectSound(page, '4-signal')
      await run(page, 521, 540)
      await page.clock.fastForward(20_000)
      await expect(live.getByText('Signal perdu')).toBeHidden()

      await live.getByRole('button', { name: 'Pause' }).click()
      await expect(live.getByRole('button', { name: 'Reprendre' })).toBeVisible()
      await expect.poll(() => callsTo(page, 'setPaused')).toBe(1)
      await live.getByRole('button', { name: 'Terminer' }).click()
      await expect(page.getByLabel(/Distance/)).toHaveValue(/^2,\d{1,2}$/)
      await expect(page.getByText(/Mesurée par GPS, dont \d+ m estimés sans signal/)).toBeVisible()
      await expectSound(page, '5-fin')
      await page.getByRole('button', { name: 'Enregistrer' }).click()

      const detail = page.getByTestId('activity-detail')
      await expect(detail.getByRole('img', { name: 'Tracé de la séance' })).toBeVisible()
      await expect(detail.getByRole('heading', { name: 'Tes kilomètres' })).toBeVisible()
      const { details, distance_m } = inserted[0]!.activity.data
      expect(details).toMatchObject({ v: 2, lapM: 1_000, source: 'gps' })
      expect(distance_m).toBeGreaterThan(2_000)
      // Le tracé reste dans le téléphone : aucune coordonnée dans une requête.
      expect(bodies.filter((body) => /48\.8\d|2\.3[45]\d{3}/.test(body))).toEqual([])
      await page.clock.runFor(1_000)
      await expectSound(page, '6-recap')

      await detail.getByRole('button', { name: 'Partager', exact: true }).click()
      const share = page.getByRole('dialog', { name: 'Partager mon tracé' })
      await expect(share.getByRole('switch', { name: 'Masquer le départ et l’arrivée' })).toBeChecked()
      const photo = await page.evaluate(() => {
        const canvas = Object.assign(document.createElement('canvas'), { width: 60, height: 80 })
        const context = canvas.getContext('2d')!
        context.fillStyle = '#c65f3c'
        context.fillRect(0, 0, 60, 80)
        return canvas.toDataURL('image/png').split(',')[1]!
      })
      await share.getByRole('tab', { name: 'Ma photo' }).click()
      await share.getByLabel('Photo de fond').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') })
      await expect(share.getByRole('button', { name: 'Changer de photo' })).toBeVisible()
      await page.clock.runFor(1_000)
      await expectSound(page, '9-photo')
      for (const [tab, name] of [['Story', '7-story'], ['Autocollant', '8-autocollant']] as const) {
        await share.getByRole('tab', { name: tab }).click()
        await page.clock.runFor(1_000)
        await expect(share.getByRole('button', { name: "Partager l'image" })).toBeEnabled({ timeout: 20_000 })
        await expectSound(page, name)
      }
      await share.getByRole('button', { name: "Partager l'image" }).click()
      await expect.poll(() => page.evaluate(() => (window as unknown as { __gps: Fake }).__gps.shared)).toBe(1)
      if (SHOTS) {
        const image = await page.evaluate(() => (window as unknown as { __gps: Fake }).__gps.imageBase64)
        writeFileSync(`${SHOTS}/image-${theme}.png`, Buffer.from(image, 'base64'))
      }
      // L'autocollant a bien un fond transparent, et du contenu.
      const alpha = await page.evaluate(async () => {
        const image = new Image()
        image.src = `data:image/png;base64,${(window as unknown as { __gps: Fake }).__gps.imageBase64}`
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        const context = canvas.getContext('2d')!
        context.drawImage(image, 0, 0)
        const { data } = context.getImageData(0, 0, image.width, image.height)
        let opaque = 0
        for (let index = 3; index < data.length; index += 4) if (data[index]! > 200) opaque += 1
        return { corner: data[3], share: opaque / (data.length / 4), width: image.width }
      })
      expect(alpha.corner).toBe(0)
      expect(alpha.width).toBe(1_080)
      expect(alpha.share).toBeGreaterThan(0.01)
    })
  }

  test('refus : la séance se fait sans GPS, comme avant', async ({ page }) => {
    await fakeAndroid(page, { answer: 'denied' })
    await mockBackend(page)
    const setup = await openSetup(page, 'Course')
    await setup.getByRole('button', { name: 'GPS', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Mesurer avec le GPS' })
    await dialog.getByRole('button', { name: 'Autoriser' }).click()
    await expect(dialog.getByRole('alert')).toContainText('La position est refusée')
    await expectSound(page, 'refus')
    await dialog.getByRole('button', { name: 'Continuer sans GPS' }).click()
    await expect(dialog).toBeHidden()
    await setup.getByRole('button', { name: 'Démarrer' }).click()
    await expect(page.getByTestId('activity-live').getByRole('button', { name: 'Tour' })).toBeVisible()
    expect(await callsTo(page, 'start')).toBe(0)
  })

  test('app fermée : la distance et la pause de la notification reviennent', async ({ page }) => {
    await fakeAndroid(page, { permission: 'granted' })
    await mockBackend(page)
    const setup = await openSetup(page, 'Course')
    await setup.getByRole('button', { name: 'GPS', exact: true }).click()
    await setup.getByRole('button', { name: 'Démarrer' }).click()
    const live = page.getByTestId('activity-live')
    await expect.poll(() => callsTo(page, 'start')).toBe(1)
    // Pendant que l'app est fermée, le service écrit seul.
    await page.waitForTimeout(3_000)
    await page.evaluate(() => {
      const start = Number(/R,(\d+)/.exec(sessionStorage.getItem('fake-track')!)![1])
      const lines = [0, 1, 2].map((t) => `F,${start + t * 1_000},${48 + (t * 6) / 111_195},2,5\n`)
      sessionStorage.setItem('fake-track', `R,${start}\n${lines.join('')}P,${start + 2_500},n\n`)
    })
    await page.reload()
    await expect(live.getByText('En pause')).toBeVisible()
    await expect(live.getByText('0,01')).toBeVisible()
  })

  test('fractionné : une étape de 400 m se compte à rebours et finit seule', async ({ page }) => {
    await page.clock.install()
    await fakeAndroid(page, { permission: 'granted' })
    await mockBackend(page)
    const setup = await openSetup(page, 'Course')
    await setup.getByRole('button', { name: 'GPS', exact: true }).click()
    await setup.getByRole('button', { name: 'Fractionné' }).click()
    await setup.getByRole('button', { name: 'Moyen' }).click()
    await setup.getByRole('button', { name: 'Démarrer' }).click()
    const live = page.getByTestId('activity-live')
    await page.clock.runFor(3_000)
    await live.getByRole('button', { name: 'Étape suivante' }).click()
    await expect(live.getByText('Vite 1 sur 6')).toBeVisible()
    await expect.poll(() => callsTo(page, 'setStep')).toBe(1)
    await run(page, 0, 40)
    await page.clock.fastForward(40_000)
    await expect(live.getByText(/mètres restants/)).toBeVisible()
    await expect(live.getByRole('button', { name: 'Terminer' })).toBeInViewport({ ratio: 1 })
    await expectSound(page, 'etape')
    await page.evaluate(() => {
      const fake = (window as unknown as { __gps: Fake }).__gps
      fake.file += `E,${Date.now()}\n`
      fake.emit('trackUpdate', {})
    })
    await expect(live.getByTestId('distance-step').getByText('Récup')).toBeVisible()
  })

  test('version sans GPS : le choix n’apparaît pas', async ({ page }) => {
    await fakeAndroid(page, { supported: false })
    await mockBackend(page)
    const setup = await openSetup(page, 'Course')
    await expect(setup.getByRole('heading', { name: 'Un tour mesure' })).toBeVisible()
    await expect(setup.getByRole('button', { name: 'Sans GPS' })).toBeHidden()
  })
})
