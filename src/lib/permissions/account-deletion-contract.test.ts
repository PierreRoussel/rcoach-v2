/**
 * P1-11 — contrat de suppression de compte pour les relations coach.
 * Vérifie dans les migrations les comportements ON DELETE attendus et le trigger
 * qui clôt un programme actif privé de son athlète.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const dir = join(process.cwd(), 'nhost/migrations/default')
const sql = readdirSync(dir)
  .sort()
  .map((name) => {
    try {
      return readFileSync(join(dir, name, 'up.sql'), 'utf8')
    } catch {
      return ''
    }
  })
  .join('\n')

describe('suppression de compte et relations coach (P1-11)', () => {
  it.each([
    [/coach_prescriptions \([\s\S]*?athlete_id UUID REFERENCES public\.profiles\(id\) ON DELETE SET NULL/],
    [/programs[\s\S]*?ADD COLUMN IF NOT EXISTS athlete_id UUID REFERENCES public\.profiles\(id\) ON DELETE SET NULL/],
    [/coach_clients \([\s\S]*?athlete_id UUID REFERENCES public\.profiles\(id\) ON DELETE CASCADE/],
    [/coach_prescription_id UUID\s+REFERENCES public\.coach_prescriptions\(id\) ON DELETE SET NULL/],
    [/program_session_id UUID REFERENCES public\.program_sessions\(id\) ON DELETE SET NULL/],
  ])('FK attendue %s', (pattern) => {
    expect(sql).toMatch(pattern)
  })

  it('un programme actif qui perd son athlète passe en completed', () => {
    expect(sql).toMatch(/CREATE TRIGGER programs_athlete_detached\s+BEFORE UPDATE OF athlete_id ON public\.programs/)
    expect(sql).toMatch(/NEW\.athlete_id IS NULL AND NEW\.status = 'active' THEN\s+NEW\.status := 'completed'/)
  })
})
