import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { AEO_MACHINE_SUMMARY_EN, AEO_MACHINE_SUMMARY_FR } from '@/content/marketing/aeo'
import { PRICING_PAGE } from '@/content/marketing/pages'
import { PREMIUM_PLAN } from '@/lib/subscription/plans'

const MIGRATIONS_DIR = path.resolve(__dirname, '../../../nhost/migrations/default')

/** Durée appliquée par la dernière définition SQL de `start_my_premium_trial`. */
function serverTrialDays(): number {
  const dirs = fs.readdirSync(MIGRATIONS_DIR).sort()
  let days: number | null = null
  for (const dir of dirs) {
    const file = path.join(MIGRATIONS_DIR, dir, 'up.sql')
    if (!fs.existsSync(file)) continue
    const sql = fs.readFileSync(file, 'utf8')
    const fn = sql.split(/CREATE OR REPLACE FUNCTION/i).find((chunk) =>
      /^\s*public\.start_my_premium_trial\s*\(/i.test(chunk),
    )
    const match = fn?.match(/trial_end\s*:=\s*now\(\)\s*\+\s*interval\s*'(\d+)\s*days'/i)
    if (match) days = Number(match[1])
  }
  if (days == null) throw new Error('start_my_premium_trial introuvable dans les migrations')
  return days
}

describe('durée de l’essai Premium (SPEC-STORE-007)', () => {
  it('correspond à la durée appliquée par le serveur', () => {
    expect(PREMIUM_PLAN.trialDays).toBe(serverTrialDays())
  })

  it('est la seule durée annoncée sur la page Tarifs', () => {
    const trialFaq = PRICING_PAGE.faq?.find((item) => /essai/i.test(item.question))
    expect(trialFaq?.answer).toContain(`${PREMIUM_PLAN.trialDays} jours`)
    const allText = JSON.stringify(PRICING_PAGE)
    const durations = [...allText.matchAll(/(\d+) jours d’essai/g)].map((m) => Number(m[1]))
    expect(new Set(durations)).toEqual(new Set([PREMIUM_PLAN.trialDays]))
  })

  it('est reprise telle quelle dans les résumés machine (llms.txt, GEO)', () => {
    const llms = fs.readFileSync(path.resolve(__dirname, '../../../public/llms.txt'), 'utf8')
    expect(llms).toContain(`essai gratuit de ${PREMIUM_PLAN.trialDays} jours`)
    expect(llms).toContain(`${PREMIUM_PLAN.trialDays}-day free trial`)
    expect(AEO_MACHINE_SUMMARY_FR).toContain(`${PREMIUM_PLAN.trialDays} jours`)
    expect(AEO_MACHINE_SUMMARY_EN).toContain(`${PREMIUM_PLAN.trialDays}-day`)
    expect(llms).not.toMatch(/14 jours d’essai|selon offre|depends on offer/)
  })
})
