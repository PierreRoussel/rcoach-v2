import { expect, test, type Page } from '@playwright/test'

import {
  loginWithLocalAccount,
  readLocalTestAccount,
  userIdFromAuthorization,
} from '../helpers/auth'
import { NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

const FRIEND_POST = {
  id: '11111111-1111-4111-8111-111111111111',
  user_id: '22222222-2222-4222-8222-222222222222',
  workout_id: '33333333-3333-4333-8333-333333333333',
  format: 'gauges',
  caption: 'Jambes en feu.',
  photo_file_id: null,
  created_at: new Date().toISOString(),
  snapshot: {
    title: 'Jambes lourdes',
    durationSeconds: 3480,
    tonnageKg: 8420,
    setsCount: 18,
    loadScore: 14.2,
    recordsCount: 1,
    bestRecord: { name: 'Squat', weightKg: 110, reps: 5 },
    avgBpm: null,
    muscles: [{ label: 'Jambes', pct: 80 }],
    timeline: [
      { cumulative: 1200, hasWork: true, isRecord: false },
      { cumulative: 4300, hasWork: true, isRecord: true },
      { cumulative: 8420, hasWork: true, isRecord: false },
    ],
  },
  author: {
    id: '22222222-2222-4222-8222-222222222222',
    display_name: 'Camille Coach',
    avatar_url: null,
    is_premium: true,
    role: 'coach',
  },
}

const COACH_POST = {
  id: '55555555-5555-4555-8555-555555555555',
  coach_id: '22222222-2222-4222-8222-222222222222',
  body: 'Semaine de décharge : on baisse les charges de 10 %.',
  // Plus récent que la séance : il doit passer en tête du fil.
  created_at: new Date(Date.now() + 60_000).toISOString(),
  coach: {
    id: '22222222-2222-4222-8222-222222222222',
    display_name: 'Camille Coach',
    avatar_url: null,
    is_premium: true,
  },
}

type FeedMock = {
  posts: unknown[]
  inserts: Array<Record<string, unknown>>
  deletes: string[]
}

/** Le fil est simulé : les autres requêtes GraphQL partent vers le vrai backend. */
async function mockFeed(
  page: Page,
  posts: unknown[] = [],
  coachPosts: unknown[] = [],
  options: { includeOwnPost?: boolean; ownPostLookupEmpty?: boolean; noFriends?: boolean } = {},
): Promise<FeedMock> {
  const state: FeedMock = { posts: [...posts], inserts: [], deletes: [] }

  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postDataJSON() as {
      query?: string
      variables?: { object?: Record<string, unknown> }
    } | null
    const query = body?.query ?? ''

    if (query.includes('insert_feed_posts_one')) {
      const object = body?.variables?.object ?? {}
      state.inserts.push(object)
      state.posts.unshift({ ...FRIEND_POST, ...object, id: 'mine' })
      await route.fulfill({ json: { data: { insert_feed_posts_one: { id: 'mine' } } } })
      return
    }
    if (query.includes('GetMyFeedPostForWorkout')) {
      // ownPostLookupEmpty : la relecture ne voit pas encore la publication (cas signalé).
      const feed_posts =
        state.inserts.length > 0 && !options.ownPostLookupEmpty ? [{ id: 'mine' }] : []
      await route.fulfill({ json: { data: { feed_posts } } })
      return
    }
    if (options.noFriends && query.includes('ListMyFriendships')) {
      await route.fulfill({ json: { data: { friendships: [] } } })
      return
    }
    if (query.includes('ListCoachPosts')) {
      await route.fulfill({ json: { data: { coach_posts: coachPosts } } })
      return
    }
    if (query.includes('delete_feed_posts_by_pk')) {
      const id = String((body?.variables as { id?: string } | undefined)?.id ?? '')
      state.deletes.push(id)
      state.posts = state.posts.filter((post) => (post as { id: string }).id !== id)
      await route.fulfill({
        json: { data: { delete_feed_posts_by_pk: { id, photo_file_id: null } } },
      })
      return
    }
    if (query.includes('ListFeedPosts')) {
      const myId = userIdFromAuthorization(route.request().headers()['authorization'])
      if (options.includeOwnPost && myId && state.deletes.length === 0) {
        if (!state.posts.some((post) => (post as { id: string }).id === 'own-post')) {
          state.posts.unshift({
            ...FRIEND_POST,
            id: 'own-post',
            user_id: myId,
            author: { ...FRIEND_POST.author, id: myId, display_name: 'Moi', role: 'athlete' },
          })
        }
      }
      await route.fulfill({ json: { data: { feed_posts: state.posts } } })
      return
    }
    await route.fallback()
  })

  return state
}

/** Vrai geste tactile (CDP) : le navigateur arbitre lui-même défilement et glissement. */
async function touchDrag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  const client = await page.context().newCDPSession(page)
  const steps = 10
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
  for (let step = 1; step <= steps; step += 1) {
    const ratio = step / steps
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio },
      ],
    })
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await client.detach()
}

/** Transition de page et élan du défilement terminés : ils absorbent sinon le geste suivant. */
async function waitForStillPage(page: Page) {
  await page.evaluate(async () => {
    let still = 0
    let lastY = window.scrollY
    while (still < 10) {
      await new Promise((resolve) => requestAnimationFrame(resolve))
      const moving =
        window.scrollY !== lastY || document.documentElement.matches(':active-view-transition')
      still = moving ? 0 : still + 1
      lastY = window.scrollY
    }
  })
}

test.describe('fil Social', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip fil Social')
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('fil vide : invitation à publier, « Mon cercle » garde amis et coach', async ({ page }) => {
    await mockFeed(page)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/friends')

    await expect(page.getByTestId('feed-empty')).toContainText('Publier dans mon fil')
    await expect(page.getByRole('heading', { name: 'Mes amis' })).toHaveCount(0)

    await page.getByTestId('social-tab-cercle').click()
    await expect(page.getByRole('heading', { name: 'Mes amis' })).toBeVisible()
    await expect(page.getByTestId('feed-empty')).not.toBeInViewport()
  })

  test('glisser vers la gauche ouvre « Mon cercle », vers la droite revient au fil', async ({
    page,
  }) => {
    // Fil plus long que « Mon cercle » : il ne doit pas laisser de vide sous le cercle.
    const posts = Array.from({ length: 12 }, (_, index) => ({ ...FRIEND_POST, id: `post-${index}` }))
    await mockFeed(page, posts)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/friends')
    await expect(page.getByTestId('feed-post')).toHaveCount(12)

    const fil = page.getByRole('tab', { name: 'Fil' })
    const cercle = page.getByRole('tab', { name: 'Mon cercle' })
    const filHeight = await page.evaluate(() => document.documentElement.scrollHeight)

    await waitForStillPage(page)
    // Défilement vertical : l'onglet ne change pas.
    await touchDrag(page, { x: 200, y: 600 }, { x: 190, y: 350 })
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
    await expect(fil).toHaveAttribute('aria-selected', 'true')

    await waitForStillPage(page)
    await touchDrag(page, { x: 330, y: 500 }, { x: 60, y: 505 })
    await expect(cercle).toHaveAttribute('aria-selected', 'true')
    await expect(page).toHaveURL(/tab=cercle/)
    await expect(page.getByRole('heading', { name: 'Mon code ami' })).toBeInViewport()
    await expect(page.getByTestId('feed-post').first()).not.toBeInViewport()
    expect(
      await page.evaluate(() => document.documentElement.scrollHeight),
    ).toBeLessThan(filHeight)

    await waitForStillPage(page)
    await touchDrag(page, { x: 60, y: 500 }, { x: 330, y: 505 })
    await expect(fil).toHaveAttribute('aria-selected', 'true')
    await expect(page).not.toHaveURL(/tab=cercle/)
    await expect(page.getByTestId('feed-post').first()).toBeInViewport()
  })

  test('« Inviter un ami » depuis le fil vide : champ prêt et carrousel bien calé', async ({
    page,
  }) => {
    await mockFeed(page, [], [], { noFriends: true })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/friends')

    await page.getByTestId('feed-empty').getByRole('button', { name: 'Inviter un ami' }).click()
    const email = page.getByLabel('Email de votre ami')
    await expect(email).toBeFocused()
    await expect(email).toBeInViewport({ ratio: 1 })
    await expect(page.getByTestId('feed-empty')).not.toBeInViewport()
  })

  test('fil en échec : message FR et « Réessayer » relance le chargement', async ({ page }) => {
    let failing = true
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      const query = (route.request().postDataJSON() as { query?: string } | null)?.query ?? ''
      if (query.includes('ListFeedPosts') || query.includes('ListCoachPosts')) {
        if (failing) {
          await route.fulfill({ json: { errors: [{ message: 'field "feed_posts" not found' }] } })
          return
        }
        const key = query.includes('ListFeedPosts') ? 'feed_posts' : 'coach_posts'
        await route.fulfill({ json: { data: { [key]: [] } } })
        return
      }
      await route.fallback()
    })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/friends')

    const errorState = page.getByTestId('query-error-state')
    await expect(errorState).toContainText('Impossible de charger le fil.', { timeout: 20_000 })

    failing = false
    await errorState.getByRole('button', { name: 'Réessayer' }).click()
    await expect(page.getByTestId('feed-empty')).toBeVisible()
  })

  test('onglets Social : navigation au clavier', async ({ page }) => {
    await mockFeed(page)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/friends')

    const fil = page.getByRole('tab', { name: 'Fil' })
    await expect(fil).toHaveAttribute('aria-selected', 'true')
    await fil.focus()
    await page.keyboard.press('ArrowRight')

    const cercle = page.getByRole('tab', { name: 'Mon cercle' })
    await expect(cercle).toHaveAttribute('aria-selected', 'true')
    await expect(cercle).toBeFocused()
    await expect(page).toHaveURL(/tab=cercle/)
    await expect(page.locator('[role="tabpanel"]:not([inert])')).toHaveAccessibleName('Mon cercle')
  })

  test('séance d’un ami : tuile jauges, record, badge Coach et Premium', async ({ page }) => {
    await mockFeed(page, [FRIEND_POST])
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/friends')

    const post = page.getByTestId('feed-post')
    await expect(post).toHaveCount(1)
    await expect(post).toContainText('Camille Coach')
    await expect(post.getByTestId('feed-post-coach-badge')).toHaveText('Coach')
    await expect(post.getByLabel('Compte Premium')).toBeVisible()
    await expect(post.getByTestId('feed-post-tile')).toHaveAttribute('data-format', 'gauges')
    await expect(post.getByTestId('feed-post-tile')).toContainText('Jambes lourdes')
    await expect(post.getByTestId('feed-post-tile')).toContainText('8,4 t')
    await expect(post.getByTestId('feed-post-record')).toContainText('Squat · 110 kg × 5')
    await expect(post).toContainText('Jambes en feu.')
    // La publication d'un ami ne se retire pas.
    await expect(post.getByRole('button', { name: 'Retirer du fil' })).toHaveCount(0)
  })

  test('retirer ma publication demande une confirmation', async ({ page }) => {
    const feed = await mockFeed(page, [], [], { includeOwnPost: true })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/friends')

    const post = page.getByTestId('feed-post')
    await expect(post).toHaveCount(1)
    await post.getByRole('button', { name: 'Retirer du fil' }).click()

    // Annuler : rien n'est supprimé.
    const dialog = page.getByTestId('global-confirm-dialog')
    await expect(dialog).toContainText('Retirer cette séance du fil ?')
    await dialog.getByRole('button', { name: 'Annuler' }).click()
    await expect(dialog).toBeHidden()
    expect(feed.deletes).toHaveLength(0)
    await expect(post).toHaveCount(1)

    // Confirmer : la publication part.
    await post.getByRole('button', { name: 'Retirer du fil' }).click()
    await dialog.getByRole('button', { name: 'Retirer', exact: true }).click()
    await expect.poll(() => feed.deletes).toEqual(['own-post'])
  })

  test('photo d’un ami : téléchargée avec la session, jamais en lien anonyme (audit H4)', async ({
    page,
  }) => {
    const PHOTO_ID = '66666666-6666-4666-8666-666666666666'
    const PNG_1PX = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    )
    const photoRequests: Array<string | null> = []
    await page.route(new RegExp(`/v1/files/${PHOTO_ID}`), async (route) => {
      photoRequests.push(route.request().headers()['authorization'] ?? null)
      await route.fulfill({ status: 200, contentType: 'image/png', body: PNG_1PX })
    })
    await mockFeed(page, [{ ...FRIEND_POST, format: 'photo', photo_file_id: PHOTO_ID }])
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/friends')

    const photo = page.getByTestId('feed-post').getByRole('img', { name: /^Séance / })
    await expect(photo).toBeVisible()
    await expect(photo).toHaveAttribute('src', /^blob:/)
    expect(photoRequests.length).toBeGreaterThan(0)
    expect(photoRequests.every((header) => header?.startsWith('Bearer '))).toBe(true)
  })

  test('message du coach : mêlé aux séances, le plus récent en premier', async ({ page }) => {
    await mockFeed(page, [FRIEND_POST], [COACH_POST])
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/friends')

    const coachPost = page.getByTestId('coach-post')
    await expect(coachPost).toContainText('Camille Coach')
    await expect(coachPost).toContainText('Semaine de décharge')
    // Le message d'un coach ne se supprime pas côté athlète.
    await expect(coachPost.getByRole('button', { name: 'Supprimer le message' })).toHaveCount(0)

    const order = await page
      .getByTestId('feed-list')
      .locator('article')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')))
    expect(order).toEqual(['coach-post', 'feed-post'])
  })

  // `?previewRecap` n'existe que sur le serveur de développement.
  test('fin de séance : rien n’est publié sans action, puis publication manuelle @serveur-dev', async ({
    page,
  }) => {
    const feed = await mockFeed(page, [], [], { ownPostLookupEmpty: true })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/workout/active?previewRecap=nowear')
    await prepareStablePage(page)

    const publish = page.getByTestId('recap-publish-feed')
    await expect(publish).toHaveText('Publier dans mon fil')
    // Le partage existant reste l'action principale.
    await expect(page.getByRole('button', { name: 'Partager ma séance' })).toBeVisible()
    expect(feed.inserts).toHaveLength(0)

    await publish.click()
    const drawer = page.getByTestId('feed-publish-drawer')
    await expect(drawer.getByTestId('feed-post-tile')).toHaveAttribute('data-format', 'gauges')
    // Courbe légendée (ligne + aire), plus un nuage de points sans repère.
    const curve = drawer.getByTestId('feed-post-curve')
    await expect(curve).toContainText('Tonnage cumulé')
    await expect(curve.getByRole('img', { name: /^Tonnage cumulé au fil de la séance/ })).toBeVisible()

    // Format photo : impossible de publier sans photo.
    await drawer.getByTestId('feed-format-photo').click()
    await expect(drawer.getByTestId('feed-publish-submit')).toBeDisabled()
    await drawer.getByTestId('feed-format-gauges').click()

    await drawer.getByLabel('Légende de la publication').fill('Belle séance')
    await drawer.getByTestId('feed-publish-submit').click()

    await expect(drawer).toBeHidden()
    await expect(
      page.locator('[data-sonner-toast]').filter({ hasText: 'Séance publiée dans votre fil' }),
    ).toBeVisible()
    await expect(publish).toHaveText('Publiée dans mon fil')
    await expect(publish).toBeDisabled()
    expect(feed.inserts).toHaveLength(1)
    expect(feed.inserts[0]).toMatchObject({ format: 'gauges', caption: 'Belle séance' })
    expect(feed.inserts[0].photo_file_id).toBeNull()

    // Fermer le récap : retour à l'accueil, pas au formulaire « Nouvelle séance ».
    await page.getByTestId('workout-recap-screen').getByRole('button', { name: 'Fermer' }).click()
    await expect(page).toHaveURL(/\/app\/?$/)
    await expect(page.getByRole('heading', { name: 'Nouvelle séance' })).toHaveCount(0)
  })

  // Déploiement sécurité (docs/deploiement-securite-2026-12.md) : en phase 2, le stockage
  // refuse les photos du fil en anonyme. Le nouveau front les télécharge avec la session,
  // il marche donc avec la metadata de phase 1 comme avec celle de phase 2.
  test('photo du fil chargée avec la session, même si l’accès anonyme est refusé', async ({
    page,
  }) => {
    const PHOTO_ID = '44444444-4444-4444-8444-444444444444'
    // PNG 1×1 transparent.
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
      'base64',
    )
    const storageCalls: Array<{ authorized: boolean }> = []
    await page.route(new RegExp(`/v1/files/${PHOTO_ID}`), async (route) => {
      const authorized = Boolean(route.request().headers()['authorization'])
      storageCalls.push({ authorized })
      if (!authorized) {
        await route.fulfill({ status: 403, json: { error: 'forbidden' } })
        return
      }
      await route.fulfill({ status: 200, contentType: 'image/png', body: png })
    })
    await mockFeed(page, [{ ...FRIEND_POST, format: 'photo', photo_file_id: PHOTO_ID }])
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/friends')

    const photo = page.getByTestId('feed-post').getByRole('img', { name: /^Séance / })
    await expect(photo).toBeVisible({ timeout: 20_000 })
    await expect(photo).toHaveAttribute('src', /^blob:/)
    await expect
      .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0)
    expect(storageCalls.length).toBeGreaterThan(0)
    expect(storageCalls.every((call) => call.authorized)).toBe(true)
  })
})
