import type { Page } from '@playwright/test'

export type ForcedSharing = {
  share_body_metrics: boolean
  share_nutrition: boolean
  sharing_requested_at?: string | null
}

/**
 * Opt-in athlète (adr-coach-data-sharing-opt-in) : force les drapeaux de partage
 * renvoyés par ListMyCoachClients, pour rendre la fiche client déterministe.
 * Renvoie les relations actives vues par le coach.
 */
export async function forceCoachClientSharing(page: Page, sharing: ForcedSharing) {
  const activeAthleteIds: string[] = []
  await page.route(/graphql\.[a-z0-9-]+\.nhost\.run\/v1/, async (route) => {
    const body = route.request().postDataJSON() as { query?: string } | null
    if (!body?.query?.includes('ListMyCoachClients')) {
      await route.fallback()
      return
    }
    const response = await route.fetch()
    const json = (await response.json()) as {
      data?: { coach_clients?: Array<{ status: string; athlete_id: string | null }> }
    }
    const clients = json.data?.coach_clients
    if (clients) {
      json.data!.coach_clients = clients.map((client) => ({ sharing_requested_at: null, ...client, ...sharing }))
      activeAthleteIds.splice(
        0,
        activeAthleteIds.length,
        ...clients.filter((c) => c.status === 'active' && c.athlete_id).map((c) => c.athlete_id!),
      )
    }
    await route.fulfill({ response, json })
  })
  return activeAthleteIds
}
