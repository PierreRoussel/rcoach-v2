import { expect, test } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { expectNoAxeViolations } from '../helpers/axe'
import {
  TOKEN,
  booking,
  bookings,
  eveningIn,
  mockGroupClasses,
  publicClass,
  session,
  sessionId,
  startedAgo,
} from '../helpers/group-classes'
import type { MyBooking } from '../../src/lib/group-class/types'

const account = readLocalTestAccount()

test.use({ timezoneId: 'Europe/Paris', locale: 'fr-FR' })

test.describe('page publique d’un cours, sans compte', () => {
  test('on lit tout le cours, le compte n’est demandé qu’en réservant', async ({ page }) => {
    await mockGroupClasses(page, {
      get_public_group_class: () => publicClass([session(1, eveningIn(3)), session(2, eveningIn(10))]),
    })
    await page.goto(`/cours/${TOKEN}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Cardio chorégraphié' })).toBeVisible()
    await expect(page.getByText('Avec Léa')).toBeVisible()
    await expect(page.getByText('7 places restantes').first()).toBeVisible()
    await expect(page.getByText('Studio Rivage').first()).toBeVisible()
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
    await expectNoAxeViolations(page)

    await page.getByRole('button', { name: 'Réserver ma place' }).click()
    const signUp = page.getByRole('dialog').getByRole('link', { name: 'Continuer avec mon email' })
    await expect(signUp).toHaveAttribute('href', /returnTo=.*confirmer/)
  })

  test('lien périmé, cours réservé aux clients et séance annulée ont chacun leur message', async ({ page }) => {
    let answer: unknown = { error: 'invalid_link' }
    await mockGroupClasses(page, { get_public_group_class: () => answer })
    await page.goto(`/cours/${TOKEN}`)
    await expect(page.getByRole('heading', { name: 'Ce lien n’est plus valable' })).toBeVisible()

    answer = { restricted: true, title: 'Cardio chorégraphié', coach_name: 'Léa' }
    await page.reload()
    await expect(page.getByText('Réservé aux clients de Léa')).toBeVisible()

    const cancelled = session(1, eveningIn(3), { status: 'cancelled', cancel_reason: 'Salle indisponible' })
    answer = publicClass([session(2, eveningIn(10))], { requested: cancelled })
    await page.goto(`/cours/${TOKEN}?seance=${cancelled.id}`)
    await expect(page.getByText(/est annulée/)).toBeVisible()
    await expect(page.getByText(/Salle indisponible/)).toBeVisible()
    await expect(page.getByRole('button', { name: /^Réserver le/ })).toBeVisible()
  })

  test('le QR code d’arrivée demande un compte et y revient', async ({ page }) => {
    await mockGroupClasses(page, {})
    await page.goto('/cours/presence/e2ePresence01')
    await expect(page.getByRole('link', { name: 'J’ai déjà un compte' })).toHaveAttribute(
      'href',
      /returnTo=.*presence/,
    )
    await expectNoAxeViolations(page)
  })
})

test.describe('live, sans compte', () => {
  test('réserver avec un prénom et un email, puis retrouver sa place', async ({ page }) => {
    const live = session(1, eveningIn(3), { online: true, live: true, venue: '', venue_address: '' })
    const requests: Array<Record<string, unknown>> = []
    let answer: Record<string, unknown> = { error: 'invalid_email' }
    await mockGroupClasses(page, {
      get_public_group_class: () => publicClass([live, session(2, eveningIn(10))], { guest_allowed: true }),
    })
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
    await page.route(/\/v1\/group-class-guest$/, async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      requests.push(route.request().postDataJSON() as Record<string, unknown>)
      return route.fulfill({ headers, json: answer })
    })
    await page.goto(`/cours/${TOKEN}`)
    await expect(page.getByText('En direct dans RCoach')).toBeVisible()
    await expect(page.getByText('Sans compte à créer.')).toBeVisible()
    await page.getByRole('button', { name: 'Réserver ma place' }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByLabel('Prénom').fill('Marc')
    await sheet.getByLabel('Email').fill('marc@example.com')
    await expectNoAxeViolations(page)
    await sheet.getByRole('button', { name: 'Réserver sans compte' }).click()
    await expect(sheet.getByRole('alert')).toBeVisible()

    answer = { status: 'confirmed', guest_token: 'jeton-de-test-0123456789' }
    await sheet.getByRole('button', { name: 'Réserver sans compte' }).click()
    await expect(page.getByRole('heading', { name: 'Ta place est réservée' })).toBeVisible()
    await expect(page.getByText(/marc@example\.com/)).toBeVisible()
    expect(requests.at(-1)).toEqual({
      action: 'book', session_id: live.id, share_token: TOKEN, first_name: 'Marc', email: 'marc@example.com',
    })
    await expectNoAxeViolations(page)

    // La place reste dans ce navigateur, et l'adresse affichée ne contient pas le lien personnel.
    await page.reload()
    await expect(page.getByRole('link', { name: 'Voir ma réservation' })).toHaveAttribute('href', `/live/${live.id}`)
  })

  test('une adresse déjà inscrite ne révèle pas le lien, un compte reste possible', async ({ page }) => {
    const live = session(1, eveningIn(3), { online: true, live: true, venue: '', venue_address: '' })
    await mockGroupClasses(page, { get_public_group_class: () => publicClass([live], { guest_allowed: true }) })
    await page.route(/\/v1\/group-class-guest$/, (route) =>
      route.fulfill({
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
        json: { status: 'already' },
      }),
    )
    await page.goto(`/cours/${TOKEN}`)
    await page.getByRole('button', { name: 'Réserver ma place' }).click()
    await page.getByRole('button', { name: 'J’ai un compte RCoach' }).click()
    await expect(page.getByRole('link', { name: 'J’ai déjà un compte' })).toBeVisible()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Réserver ma place' }).click()
    await page.getByLabel('Prénom').fill('Marc')
    await page.getByLabel('Email').fill('marc@example.com')
    await page.getByRole('button', { name: 'Réserver sans compte' }).click()
    await expect(page.getByRole('heading', { name: 'Regarde tes emails' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Voir ma réservation' })).toHaveCount(0)
  })

  test('complet : la liste d’attente demande un compte', async ({ page }) => {
    const live = session(1, eveningIn(3), { online: true, live: true, venue: '', confirmed: 20 })
    await mockGroupClasses(page, { get_public_group_class: () => publicClass([live], { guest_allowed: true }) })
    await page.goto(`/cours/${TOKEN}`)
    await page.getByRole('button', { name: 'Rejoindre la liste d’attente' }).click()
    await expect(page.getByRole('link', { name: 'Continuer avec mon email' })).toBeVisible()
  })
})

test.describe('réserver et annuler', () => {
  test.skip(!account, 'Pas de compte de test')

  test('un live réservé s’ouvre depuis la réservation et l’accueil', async ({ page }) => {
    const live = session(1, startedAgo(2), { online: true, live: true, live_on: true, venue: '', venue_address: '' })
    const mine = booking(live, { online_url: `https://rcoach.fr/live/${live.id}` })
    await mockGroupClasses(page, { get_my_group_class_bookings: () => bookings([mine]) })
    await loginWithLocalAccount(page, account!)
    await expect(page.getByRole('link', { name: 'Rejoindre le live' })).toHaveAttribute('href', `/live/${live.id}`)
    await page.goto(`/app/cours/${live.id}`)
    await expect(page.getByText('En direct dans RCoach')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Rejoindre le live' })).toHaveAttribute('href', `/live/${live.id}`)
    await expect(page.getByRole('link', { name: 'Rejoindre la visio' })).toHaveCount(0)
  })

  test('réserver, retrouver sa place dans le planning, puis annuler', async ({ page }) => {
    const first = session(1, eveningIn(3))
    let mine: MyBooking[] = []
    const calls = await mockGroupClasses(page, {
      get_public_group_class: () =>
        publicClass([{ ...first, my_status: mine[0]?.my_status ?? null }, session(2, eveningIn(10))]),
      get_my_group_class_bookings: () => bookings(mine),
      book_group_class: ({ p_session_ids }) => {
        const ids = p_session_ids as string[]
        if (ids.includes(first.id)) mine = [booking(first)]
        return { results: ids.map((id) => ({ session_id: id, status: 'confirmed', position: null })) }
      },
      cancel_group_class_booking: () => {
        mine = [booking(first, { my_status: 'cancelled_by_user' })]
        return { late: false }
      },
    })
    await loginWithLocalAccount(page, account!)

    // Ouvrir le lien, même avec « confirmer », ne réserve jamais tout seul.
    await page.goto(`/cours/${TOKEN}?seance=${first.id}&confirmer=1`)
    const confirm = page.getByRole('button', { name: 'Confirmer ma place' })
    await expect(confirm).toBeVisible()
    expect(calls.some((call) => call.name === 'book_group_class')).toBe(false)

    await page.getByRole('switch').first().click()
    await confirm.click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/place|réserv/i)
    expect(calls.find((call) => call.name === 'book_group_class')?.variables).toEqual({
      p_token: TOKEN,
      p_session_ids: [first.id],
      p_history_opt_out: true,
    })
    await expectNoAxeViolations(page)

    await page.goto('/app/planning?filtre=cours')
    await page.getByRole('link', { name: /Cardio chorégraphié/ }).first().click()
    await expect(page).toHaveURL(new RegExp(`/app/cours/${first.id}`))
    await expect(page.getByText('Place confirmée')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Voir l’itinéraire' })).toHaveAttribute('href', /maps/)
    await expectNoAxeViolations(page)

    await page.getByRole('button', { name: 'Annuler ma réservation' }).click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.getByText(/Tu annules à temps/)).toBeVisible()
    await sheet.getByRole('button', { name: 'Annuler ma réservation' }).click()
    await expect(page.getByRole('heading', { name: 'Réservation annulée' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Voir les autres dates' })).toBeVisible()
  })

  test('complet : liste d’attente, puis place libérée à saisir', async ({ page }) => {
    const full = session(1, eveningIn(3), { confirmed: 20, waitlisted: 2 })
    let mine: MyBooking[] = []
    await mockGroupClasses(page, {
      get_public_group_class: () => publicClass([{ ...full, my_status: mine[0]?.my_status ?? null }]),
      get_my_group_class_bookings: () => bookings(mine),
      book_group_class: () => {
        const waiting = mine.length === 0
        mine = [
          waiting ? booking(full, { my_status: 'waitlisted', position: 3 }) : booking(full, { confirmed: 20 }),
        ]
        return { results: [{ session_id: full.id, status: waiting ? 'waitlisted' : 'confirmed', position: 3 }] }
      },
    })
    await loginWithLocalAccount(page, account!)
    await page.goto(`/cours/${TOKEN}`)
    await page.getByRole('button', { name: 'Rejoindre la liste d’attente' }).click()
    await expect(page.getByText(/3/).first()).toBeVisible()

    await page.goto(`/app/cours/${full.id}`)
    await expect(page.getByText('Liste d’attente, rang 3')).toBeVisible()

    // Trop tard pour une promotion automatique : premier arrivé, premier servi.
    const soon = session(1, startedAgo(-60), { confirmed: 19 })
    mine = [booking(soon, { my_status: 'waitlisted', position: 1 })]
    await page.reload()
    await expect(page.getByText(/premier arrivé, premier servi/)).toBeVisible()
    await page.getByRole('button', { name: 'Prendre la place' }).click()
    await expect(page.getByText('Place confirmée')).toBeVisible()
  })

  test('annulation tardive annoncée, horaire modifié et annulation du coach', async ({ page }) => {
    const soon = session(1, startedAgo(-180))
    const moved = session(2, eveningIn(4))
    const dead = session(3, eveningIn(5), { status: 'cancelled', cancel_reason: 'Je suis malade' })
    await mockGroupClasses(page, {
      get_my_group_class_bookings: () =>
        bookings([
          booking(soon),
          booking(moved, {
            changed_at: new Date().toISOString(),
            previous_starts_at: new Date(Date.parse(moved.starts_at) - 30 * 60_000).toISOString(),
          }),
          booking(dead, { my_status: 'cancelled_by_coach' }),
        ]),
    })
    await loginWithLocalAccount(page, account!)
    await page.goto(`/app/cours/${soon.id}`)
    await page.getByRole('button', { name: 'Annuler ma réservation' }).click()
    await expect(page.getByRole('dialog').getByText('Annulation tardive, visible par le coach.')).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Garder ma place' }).click()

    await page.goto(`/app/cours/${moved.id}`)
    await expect(page.getByText(/Nouvel horaire : 19\sh au lieu de 18\sh\s30/)).toBeVisible()
    await page.getByRole('button', { name: 'Garder ma place' }).click()
    await expect(page.getByText(/Nouvel horaire/)).toHaveCount(0)

    await page.goto(`/app/cours/${dead.id}`)
    await expect(page.getByText('Léa a annulé cette séance.')).toBeVisible()
    await expect(page.getByText(/Je suis malade/)).toBeVisible()
  })

  test('accueil : cours du jour, puis « Tu y étais ? » après le cours', async ({ page }) => {
    const today = session(1, startedAgo(20))
    const past = session(2, startedAgo(26 * 60))
    let attendance: MyBooking['attendance'] = null
    const calls = await mockGroupClasses(page, {
      get_my_group_class_bookings: () => bookings([booking(past, { attendance }), booking(today)]),
      confirm_my_attendance: () => {
        attendance = 'absent'
        return { ok: true }
      },
    })
    await loginWithLocalAccount(page, account!)
    await expect(page.getByRole('link', { name: 'Voir ma réservation' })).toBeVisible()
    await page.getByRole('button', { name: 'Non, je n’y étais pas' }).click()
    await expect(page.getByRole('heading', { name: 'Tu y étais ?' })).toHaveCount(0)
    expect(calls.find((call) => call.name === 'confirm_my_attendance')?.variables).toEqual({
      p_session_id: sessionId(2),
      p_present: false,
    })
  })

  test('QR code : un appui confirme la présence, un refus propose une issue', async ({ page }) => {
    let answer: unknown = { error: 'refused' }
    const calls = await mockGroupClasses(page, { check_in_with_qr: () => answer })
    await loginWithLocalAccount(page, account!)
    await page.goto('/cours/presence/e2ePresence01')
    const here = page.getByRole('button', { name: 'Je suis là' })
    await expect(here).toBeVisible()
    expect(calls.some((call) => call.name === 'check_in_with_qr')).toBe(false)
    await here.click()
    await expect(page.getByRole('heading', { name: 'Ce QR code ne marche pas pour toi' })).toBeVisible()

    const live = session(1, startedAgo(5))
    answer = { ...live, session_id: live.id, title: 'Cardio chorégraphié', coach_name: 'Léa' }
    await page.getByRole('button', { name: 'Réessayer' }).click()
    await expect(page.getByRole('heading', { name: 'C’est noté, tu es là' })).toBeVisible()
    await expectNoAxeViolations(page)
  })

  test('payer avec le lien du coach, le signaler, puis entrer une fois validé', async ({ page }) => {
    const live = session(1, startedAgo(-60), { online: true, venue: '', venue_address: '' })
    let state: Partial<MyBooking> = {}
    const calls = await mockGroupClasses(page, {
      get_my_group_class_bookings: () =>
        bookings([
          booking(live, {
            payment_tracked: true,
            payment_required: true,
            payment_url: 'https://www.pay.example/lea',
            payment_note: 'Indique ton prénom.',
            ...state,
          }),
        ]),
      declare_group_class_payment: ({ p_declared }) => {
        state = { payment_status: p_declared ? 'declared' : null }
        return { ok: true }
      },
    })
    await loginWithLocalAccount(page, account!)
    await page.goto(`/app/cours/${live.id}`)
    const pay = page.getByRole('link', { name: 'Payer 12 €' })
    await expect(pay).toHaveAttribute('href', 'https://www.pay.example/lea')
    await expect(page.getByText('Ouvre pay.example')).toBeVisible()
    await expect(page.getByText('Indique ton prénom.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Rejoindre la visio' })).toHaveCount(0)
    await expect(page.getByText(/doit encore valider ta place/)).toBeVisible()
    await expectNoAxeViolations(page)

    await page.getByRole('button', { name: 'J’ai payé', exact: true }).click()
    await expect(page.getByText('Paiement signalé')).toBeVisible()
    await expect(pay).toHaveCount(0)
    expect(calls.find((call) => call.name === 'declare_group_class_payment')?.variables).toEqual({
      p_session_id: live.id,
      p_declared: true,
    })

    state = { payment_status: 'paid', online_url: 'https://visio.example/salle' }
    await page.reload()
    await expect(page.getByText('Léa a confirmé ton paiement.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Rejoindre la visio' })).toBeVisible()
  })
})

test.describe('app Android : aucun prix pour un cours en ligne à plusieurs', () => {
  test.beforeEach(async ({ page }) => {
    // Capacitor reconnaît Android à ce pont.
    await page.addInitScript(() => {
      Object.assign(window, { androidBridge: { postMessage: () => {} } })
    })
  })

  test('page publique : prix caché en ligne, montré sur place', async ({ page }) => {
    let online = true
    await mockGroupClasses(page, {
      get_public_group_class: () =>
        publicClass([session(1, eveningIn(3), { online, venue: online ? '' : 'Studio Rivage' })], {
          payment_direct: true,
          payment_required: true,
        }),
    })
    await page.goto(`/cours/${TOKEN}`)
    await expect(page.getByText('En visio')).toBeVisible()
    await expect(page.getByText(/12\s€|régler/)).toHaveCount(0)
    online = false
    await page.reload()
    await expect(page.getByText('12 €')).toBeVisible()
  })
})
