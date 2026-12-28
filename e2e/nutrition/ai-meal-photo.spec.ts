import { test, expect, type Page, type Route } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

function food(id: string, name: string, calories: number, ids: { ciqual?: string; slug?: string }) {
  return {
    id,
    user_id: null,
    barcode: null,
    name,
    brand: null,
    calories,
    carbs_g: 20,
    protein_g: 10,
    fat_g: 2,
    salt_g: null,
    sugar_g: null,
    saturated_fat_g: null,
    serving_size_g: 100,
    serving_label: '100 g',
    source: ids.ciqual ? 'ciqual' : 'rcoach',
    off_product_id: null,
    ciqual_code: ids.ciqual ?? null,
    catalog_slug: ids.slug ?? null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  }
}

const RICE = food('00000000-0000-4000-8000-0000000b1001', 'Riz blanc, cuit, sans sel ajouté', 155, { ciqual: '9104' })
const CHICKEN = food('00000000-0000-4000-8000-0000000b1002', 'Poulet, filet sans peau grillé/poêlé', 141, { ciqual: '36018' })
const OIL = food('00000000-0000-4000-8000-0000000b1003', "Huile d'olive", 900, { slug: 'huile-olive' })

function visualItem(label: string, foodKey: string, grams: number) {
  return {
    label, foodKey, brand: null, searchQuery: label, quantity: grams, unit: 'g', gramsSource: 'visual', portion: null,
    gramsEstimate: grams, confidence: 0.8, kcal100Estimate: null, estimatedKcal: null,
  }
}

const FREE_QUOTA = { isPremium: false, period: 'lifetime', limit: 3, used: 0, remaining: 3, resetsAt: null }
const ANALYSIS = {
  items: [visualItem('riz', 'riz_blanc', 180), visualItem('blanc de poulet', 'poulet_blanc', 120)],
  quota: { ...FREE_QUOTA, used: 1, remaining: 2 },
}

type Reply = { status: number; body: unknown }
type State = {
  quota: Reply
  analysis: Reply
  photos: Record<string, unknown>[]
  added: Record<string, unknown>[]
}

function parseBody(route: Route) {
  return (route.request().postDataJSON() ?? {}) as { query?: string; variables?: Record<string, unknown> }
}

async function mockBackend(page: Page, state: State) {
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const { query = '', variables = {} } = parseBody(route)
    if (/^\s*mutation\b/.test(query)) {
      // Aucune écriture ne part vers le vrai Nhost ; l'ajout au journal est enregistré ici.
      if (query.includes('insert_meal_log_entries_one')) {
        state.added.push(variables)
        const input = (variables.object ?? variables) as Record<string, unknown>
        await route.fulfill({
          json: { data: { insert_meal_log_entries_one: { id: crypto.randomUUID(), ...input } } },
        })
        return
      }
      await route.fulfill({ json: { errors: [{ message: 'e2e : écriture bloquée' }] } })
      return
    }
    if (query.includes('GetAiReferenceFoods')) {
      await route.fulfill({ json: { data: { foods: [RICE, CHICKEN, OIL] } } })
      return
    }
    if (/SearchFoodsByTokens|foods\(/.test(query)) {
      await route.fulfill({ json: { data: { foods: [] } } })
      return
    }
    await route.fallback()
  })
  await page.route((url) => url.pathname.endsWith('/v1/analyze-meal-photo'), async (route) => {
    const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>
    const reply = body.action === 'quota' ? state.quota : state.analysis
    if (body.action !== 'quota') state.photos.push(body)
    await route.fulfill({ status: reply.status, json: reply.body as object })
  })
  await page.route(/openfoodfacts\.org|\/api\/off/, (route) => route.fulfill({ json: { products: [], hits: [] } }))
}

/** Photo de test : grande image dessinée dans la page, pour vérifier la réduction à 1 024 px. */
async function mealPhoto(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 2000
    canvas.height = 1500
    const context = canvas.getContext('2d')!
    context.fillStyle = '#8a6f4e'
    context.fillRect(0, 0, 2000, 1500)
    context.fillStyle = '#f5f1e8'
    context.beginPath()
    context.arc(1000, 750, 600, 0, Math.PI * 2)
    context.fill()
    return canvas.toDataURL('image/jpeg', 0.8).split(',')[1]!
  })
  return { name: 'repas.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') }
}

/** Caméra simulée : flux 1 600 × 1 200 dessiné dans la page, ou refus. */
async function stubCamera(page: Page, errorName: string | null) {
  await page.evaluate((name) => {
    const tracks: MediaStreamTrack[] = []
    Object.assign(window, { e2eCameraTracks: tracks })
    navigator.mediaDevices.getUserMedia = async () => {
      if (name) throw new DOMException('e2e', name)
      const canvas = document.createElement('canvas')
      canvas.width = 1600
      canvas.height = 1200
      const context = canvas.getContext('2d')!
      let frame = 0
      setInterval(() => {
        context.fillStyle = frame++ % 2 ? '#8a6f4e' : '#8a6f4f'
        context.fillRect(0, 0, 1600, 1200)
      }, 50)
      const stream = canvas.captureStream(20)
      tracks.push(...stream.getTracks())
      return stream
    }
  }, errorName)
}

function liveCameraTracks(page: Page) {
  return page.evaluate(
    () =>
      (window as unknown as { e2eCameraTracks: MediaStreamTrack[] }).e2eCameraTracks.filter(
        (track) => track.readyState === 'live',
      ).length,
  )
}

function jpegSize(base64: string) {
  const bytes = Buffer.from(base64, 'base64')
  for (let offset = 2; offset < bytes.length; offset += 2 + bytes.readUInt16BE(offset + 2)) {
    const marker = bytes[offset + 1]!
    if (marker >= 0xc0 && marker <= 0xc2) return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) }
  }
  return null
}

test.describe('nutrition — calories par photo', () => {
  test.skip(!account, 'Pas de compte de test (RCOACH_E2E_EMAIL ou .local/test-account.md)')
  // Une seule connexion par projet : l'auth Nhost limite les connexions rapprochées.
  test.describe.configure({ mode: 'serial' })

  let page: Page
  const state: State = {
    quota: { status: 200, body: { quota: FREE_QUOTA } },
    analysis: { status: 200, body: ANALYSIS },
    photos: [],
    added: [],
  }
  const dialog = () => page.locator('[data-slot="full-page-dialog"]')

  test.beforeAll(async ({ browser }, testInfo) => {
    const context = await browser.newContext(testInfo.project.use)
    page = await context.newPage()
    await loginWithLocalAccount(page, account!)
    await mockBackend(page, state)
  })

  test.beforeEach(async () => {
    state.quota = { status: 200, body: { quota: FREE_QUOTA } }
    state.analysis = { status: 200, body: ANALYSIS }
    state.photos = []
    state.added = []
    await page.goto('/app/diet/add?mealType=lunch&aiPhoto=true')
    await dismissAccountDialogs(page)
    await expect(page.getByRole('heading', { name: 'Photo du repas' })).toBeVisible()
  })

  test.afterAll(async () => {
    await page?.context().close()
  })

  async function pickPhoto(testId = 'ai-meal-photo-gallery') {
    await page.getByTestId(testId).setInputFiles(await mealPhoto(page))
    await expect(dialog().getByAltText('Ton repas')).toBeVisible()
  }

  test('photo, revue, correction, huile puis ajout au repas', async () => {
    await expect(page.getByTestId('ai-meal-photo-remaining')).toHaveText('3 photos offertes restantes')
    await expect(page.getByText('Elle n’est pas conservée par RCoach.', { exact: false })).toBeVisible()
    await expect(page.getByTestId('ai-meal-analyze')).toBeHidden()
    await expect(page.getByRole('button', { name: 'Choisir une image' })).toBeVisible()
    await prepareStablePage(page)
    await expect(dialog()).toHaveScreenshot('ai-meal-photo-input.png')

    await pickPhoto('ai-meal-photo-camera')
    // Rien n'est envoyé avant « Analyser ».
    expect(state.photos).toHaveLength(0)
    await page.getByLabel('Précision (facultatif)').fill('sans sauce')
    await page.getByRole('button', { name: 'Pivoter' }).click()
    await expect(dialog()).toHaveScreenshot('ai-meal-photo-preview.png')
    await page.getByTestId('ai-meal-analyze').click()

    await expect(page.getByRole('heading', { name: 'Vérifie ton repas' })).toBeVisible({ timeout: 20_000 })
    expect(state.photos).toHaveLength(1)
    expect(state.photos[0]).toMatchObject({ note: 'sans sauce', mealType: 'lunch' })
    // Réduite à 1 024 px et pivotée d'un quart de tour.
    expect(jpegSize(String(state.photos[0]!.image))).toEqual({ width: 768, height: 1024 })

    const lines = page.getByTestId('ai-meal-line')
    await expect(lines).toHaveCount(2)
    await expect(lines.nth(0).getByText('279 kcal')).toBeVisible()
    await expect(lines.nth(0).getByText('À vérifier')).toBeVisible()
    await expect(page.getByTestId('ai-meal-add')).toHaveText('Ajouter (2 aliments · 448 kcal)')
    await expect(page.getByTestId('estimate-notice')).toBeVisible()
    await expect(dialog()).toHaveScreenshot('ai-meal-photo-review.png')

    // La photo entière s'ouvre d'un appui ; « Retour » ne ferme qu'elle.
    await page.getByRole('button', { name: 'Agrandir la photo' }).click()
    await expect(page.getByRole('heading', { name: 'Ta photo' })).toBeVisible()
    await expect(dialog().last()).toHaveScreenshot('ai-meal-photo-enlarged.png')
    await page.getByRole('button', { name: 'Retour' }).last().click()
    await expect(page.getByRole('heading', { name: 'Ta photo' })).toBeHidden()

    // Une bande de la photo reste visible pendant la correction des aliments du bas.
    await page.getByTestId('estimate-notice').scrollIntoViewIfNeeded()
    await expect(page.getByTestId('ai-meal-photo-hero')).toBeInViewport()
    await expect(page.getByRole('button', { name: 'Fermer' })).toBeInViewport()
    await expect(dialog()).toHaveScreenshot('ai-meal-photo-review-scrolled.png')

    await lines.nth(0).getByLabel('Grammes de riz').fill('200')
    await expect(lines.nth(0).getByText('310 kcal')).toBeVisible()
    await expect(lines.nth(0).getByText('À vérifier')).toBeHidden()

    await page.getByTestId('ai-meal-fat-question').getByRole('button', { name: '1 c. à soupe' }).click()
    await expect(lines).toHaveCount(3)
    await expect(lines.nth(2).getByText('126 kcal')).toBeVisible()
    await expect(page.getByTestId('ai-meal-fat-question')).toBeHidden()
    await expect(page.getByTestId('ai-meal-add')).toHaveText('Ajouter (3 aliments · 605 kcal)')

    await page.getByTestId('ai-meal-add').click()
    await expect(page).toHaveURL(/\/app\/diet\/meals\/lunch/)
    expect(state.added).toHaveLength(3)
    // Corriger ou ajouter de l'huile ne relance pas l'IA.
    expect(state.photos).toHaveLength(1)
  })

  test('thème sombre : saisie et revue', async () => {
    await page.evaluate(() => localStorage.setItem('rcoach-theme', JSON.stringify({ colorModePreference: 'dark' })))
    await page.reload()
    await dismissAccountDialogs(page)
    await expect(page.locator('html')).toHaveClass(/dark/)
    await pickPhoto()
    await prepareStablePage(page)
    await expect(dialog()).toHaveScreenshot('ai-meal-photo-preview-dark.png')
    await page.getByTestId('ai-meal-analyze').click()
    await expect(page.getByTestId('ai-meal-line')).toHaveCount(2)
    await expect(dialog()).toHaveScreenshot('ai-meal-photo-review-dark.png')
    await page.evaluate(() => localStorage.removeItem('rcoach-theme'))
  })

  test('aucun aliment : message et photo conservée', async () => {
    state.analysis = { status: 200, body: { items: [], quota: FREE_QUOTA } }
    await pickPhoto()
    await page.getByTestId('ai-meal-analyze').click()
    await expect(page.getByText('Je n’ai reconnu aucun aliment. Cette photo n’est pas décomptée.')).toBeVisible()
    await expect(dialog().getByAltText('Ton repas')).toBeVisible()
  })

  test('quota gratuit atteint : bloqué, puis description en texte', async () => {
    state.quota = { status: 200, body: { quota: { ...FREE_QUOTA, used: 3, remaining: 0 } } }
    await page.reload()
    await expect(page.getByText('Tes 3 photos offertes sont utilisées.', { exact: false })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Voir l’offre Premium' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ouvrir l’appareil photo' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Prendre une photo' })).toBeHidden()
    await expect(dialog().getByRole('button', { name: 'Décrire mon repas' })).toHaveCount(1)
    await pickPhoto()
    await expect(page.getByTestId('ai-meal-analyze')).toBeDisabled()
    await dialog().getByRole('button', { name: 'Décrire mon repas' }).click()
    await expect(page.getByRole('heading', { name: 'Décrire mon repas' })).toBeVisible()
    await expect(page).toHaveURL(/ai=true/)
    await expect(page).not.toHaveURL(/aiPhoto/)
  })

  test('plafond global atteint : analyse en pause, accès au texte', async () => {
    state.analysis = { status: 503, body: { error: 'pause', code: 'photo_budget' } }
    await pickPhoto()
    await page.getByTestId('ai-meal-analyze').click()
    await expect(page.getByText('L’analyse photo est en pause ce mois-ci. Décris ton repas à la place.')).toBeVisible()
    await expect(dialog().getByRole('button', { name: 'Décrire mon repas' })).toBeVisible()
  })

  test('échec : photo et précision restent affichées, nouvel essai possible', async () => {
    state.analysis = { status: 502, body: { error: 'ko', code: 'unavailable' } }
    await pickPhoto()
    await page.getByLabel('Précision (facultatif)').fill('200 g de riz')
    await page.getByTestId('ai-meal-analyze').click()
    await expect(page.getByText('Analyse indisponible, ajoute tes aliments manuellement.')).toBeVisible()
    await expect(dialog().getByAltText('Ton repas')).toBeVisible()
    await expect(page.getByLabel('Précision (facultatif)')).toHaveValue('200 g de riz')

    state.analysis = { status: 200, body: ANALYSIS }
    await page.getByTestId('ai-meal-analyze').click()
    await expect(page.getByTestId('ai-meal-line')).toHaveCount(2)
  })

  test('analyse en cours : la photo reste à l’écran, sans commande', async () => {
    let release = () => {}
    const waiting = new Promise<void>((resolve) => (release = resolve))
    await pickPhoto()
    await page.route((url) => url.pathname.endsWith('/v1/analyze-meal-photo'), async (route) => {
      await waiting
      await route.fallback()
    })
    await page.getByTestId('ai-meal-analyze').click()
    await expect(page.getByText('Analyse du repas…')).toBeVisible()
    await expect(page.getByTestId('ai-meal-photo-hero')).toBeInViewport()
    await expect(page.getByRole('button', { name: 'Reprendre' })).toBeHidden()
    release()
    await expect(page.getByTestId('ai-meal-line')).toHaveCount(2)
  })

  test('hors ligne : aucun envoi', async () => {
    await pickPhoto()
    await page.context().setOffline(true)
    try {
      await expect(page.getByText('Hors ligne : l’analyse photo a besoin d’une connexion.')).toBeVisible()
      await expect(page.getByTestId('ai-meal-analyze')).toBeDisabled()
      expect(state.photos).toHaveLength(0)
    } finally {
      await page.context().setOffline(false)
    }
  })

  test('caméra : image en direct, capture, reprise, puis arrêt à la fermeture', async () => {
    await stubCamera(page, null)
    await page.getByRole('button', { name: 'Prendre une photo' }).click()
    await expect(page.getByTestId('ai-meal-camera-video')).toBeVisible()
    await expect(page.getByTestId('ai-meal-photo-shutter')).toHaveText('Capturer')
    await page.getByTestId('ai-meal-photo-shutter').click()
    await expect(dialog().getByAltText('Ton repas')).toBeVisible()
    expect(await liveCameraTracks(page)).toBe(0)

    // « Reprendre » rouvre directement la caméra ; le viseur sert aussi de déclencheur.
    await page.getByRole('button', { name: 'Reprendre' }).click()
    await page.getByRole('button', { name: 'Prendre la photo', exact: true }).click()
    await page.getByTestId('ai-meal-analyze').click()
    await expect(page.getByTestId('ai-meal-line')).toHaveCount(2)
    expect(jpegSize(String(state.photos[0]!.image))).toEqual({ width: 1024, height: 768 })

    await page.getByRole('button', { name: 'Fermer' }).click()
    await page.getByTestId('ai-meal-photo-open').click()
    await page.getByRole('button', { name: 'Ouvrir l’appareil photo' }).click()
    await expect(page.getByTestId('ai-meal-camera-video')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog()).toBeHidden()
    expect(await liveCameraTracks(page)).toBe(0)
  })

  test('caméra refusée : explication, puis appareil photo du téléphone ou fichiers', async () => {
    await stubCamera(page, 'NotAllowedError')
    await page.getByRole('button', { name: 'Prendre une photo' }).click()
    await expect(page.getByText('Accès à la caméra refusé.', { exact: false })).toBeVisible()
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Prendre une photo' }).click()
    await (await chooser).setFiles(await mealPhoto(page))
    await expect(dialog().getByAltText('Ton repas')).toBeVisible()
  })

  test('fermer efface la photo', async () => {
    await pickPhoto()
    await page.keyboard.press('Escape')
    await expect(dialog()).toBeHidden()
    await page.getByTestId('ai-meal-photo-open').click()
    await expect(page.getByRole('button', { name: 'Prendre une photo' })).toBeVisible()
  })
})
