import { describe, expect, it } from 'vitest'

import { importedSessionListSchema } from '../../src/lib/session-import/schema.ts'
import { SESSION_IMPORT_OUTPUT_SCHEMA } from './prompt.ts'
import {
  aiImportQuotaExceededMessage,
  buildAiImportQuota,
  FREE_LIFETIME_AI_IMPORTS,
  isQuotaRequest,
  modelForSource,
  parseSessionImportRequest,
  PREMIUM_MONTHLY_AI_IMPORTS,
  startOfUtcMonth,
} from './request.ts'

describe('parseSessionImportRequest', () => {
  it('accepte texte, tableau et images', () => {
    expect(parseSessionImportRequest({ source: 'text', text: ' Squat 3x5 ' })).toEqual({ source: 'text', text: 'Squat 3x5' })
    expect(parseSessionImportRequest(JSON.stringify({ source: 'table', text: '| a |' })).source).toBe('table')
    expect(parseSessionImportRequest({ source: 'image', images: ['/9j/4AAQ'] }).source).toBe('image')
  })

  it('refuse les entrées invalides', () => {
    expect(() => parseSessionImportRequest({ source: 'text', text: '' })).toThrow(/vide/)
    expect(() => parseSessionImportRequest({ source: 'image', images: [] })).toThrow(/1 à 4/)
    expect(() => parseSessionImportRequest({ source: 'image', images: Array(5).fill('AAAA') })).toThrow(/1 à 4/)
    expect(() => parseSessionImportRequest({ source: 'image', images: ['<script>'] })).toThrow(/invalide/)
    expect(() => parseSessionImportRequest({ source: 'pdf' })).toThrow(/inconnue/)
  })
})

describe('quota et modèle', () => {
  const now = new Date('2026-12-15T10:00:00Z')

  it('gratuit : 1 import IA à vie, sans remise à zéro', () => {
    expect(FREE_LIFETIME_AI_IMPORTS).toBe(1)
    const fresh = buildAiImportQuota(false, 0, now)
    expect(fresh).toMatchObject({ period: 'lifetime', limit: 1, remaining: 1, since: null, resetsAt: null })
    const spent = buildAiImportQuota(false, 1, now)
    expect(spent.remaining).toBe(0)
    expect(aiImportQuotaExceededMessage(spent)).toMatch(/quota.*Premium/i)
  })

  it('Premium : 30 imports IA par mois UTC', () => {
    expect(PREMIUM_MONTHLY_AI_IMPORTS).toBe(30)
    const quota = buildAiImportQuota(true, 12, now)
    expect(quota).toMatchObject({
      period: 'month',
      limit: 30,
      remaining: 18,
      since: '2026-12-01T00:00:00.000Z',
      resetsAt: '2027-01-01T00:00:00.000Z',
    })
    expect(buildAiImportQuota(true, 45, now).remaining).toBe(0)
    expect(aiImportQuotaExceededMessage(buildAiImportQuota(true, 30, now))).toMatch(/quota.*par mois/i)
    expect(startOfUtcMonth(now)).toBe('2026-12-01T00:00:00.000Z')
  })

  it('reconnaît la lecture du quota', () => {
    expect(isQuotaRequest({ action: 'quota' })).toBe(true)
    expect(isQuotaRequest('{"action":"quota"}')).toBe(true)
    expect(isQuotaRequest({ source: 'text', text: 'x' })).toBe(false)
  })

  it('utilise Haiku 5.5 pour toutes les sources', () => {
    expect(modelForSource()).toBe('claude-haiku-5-5')
    expect(modelForSource()).toBe('claude-haiku-5-5')
  })
})

describe('schéma de sortie', () => {
  it('une réponse conforme au schéma JSON passe la validation Zod partagée', () => {
    const response = {
      sessions: [
        {
          title: 'Push', program_title: null, session_mode: 'circuit', emom_interval_seconds: null,
          emom_total_minutes: null, global_rest_seconds: 90, unparsed_lines: [], language: 'fr',
          blocks: [{ kind: 'single', exercises: [{
            raw_name: 'DC', normalized_name_en: 'Bench Press', equipment_hint: 'barbell', unilateral: false,
            notes: null, rest_seconds: null, source_ref: 'DC 4x8 80', confidence: { name: 'high', values: 'medium' },
            sets: [{ set_type: 'normal', reps: 8, reps_max: null, is_amrap: false, weight_kg: 80, weight_unit_source: 'kg',
              target_percent_1rm: null, duration_seconds: null, distance_m: null, rest_seconds: null, target_rpe: null, tempo: null }],
          }] }],
        },
      ],
    }
    expect(importedSessionListSchema.parse(response).sessions[0]!.blocks[0]!.exercises[0]!.sets[0]!.weight_kg).toBe(80)
    expect(SESSION_IMPORT_OUTPUT_SCHEMA.required).toEqual(['sessions'])
  })
})
