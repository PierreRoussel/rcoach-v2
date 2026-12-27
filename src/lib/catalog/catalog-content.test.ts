import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { CATALOG_EQUIPMENT_LABELS, CATALOG_FOCUS_LABELS } from '@/lib/catalog/catalog-browse'
import { CATALOG_GOAL_LABELS, CATALOG_LEVEL_LABELS } from '@/lib/catalog/session-template-labels'

type SeedLine = {
  e: string
  eq: string
  m: string
  ss?: number
  reps?: number
  sets: Array<{ r?: number; rm?: number; t?: number; rest: number }>
}
type SeedSession = {
  slug: string
  cat: string
  title: string
  tag: string
  desc: string
  level: string
  dur: number
  gear: string[]
  zone: string
  goals: string[]
  emom?: number
  lines: SeedLine[]
}
type SeedCollection = { slug: string; starts: string | null; ends: string | null; items: string[] }

const sql = readFileSync('nhost/migrations/default/1766250000000_catalog_sessions_content/up.sql', 'utf8')
const sessions = JSON.parse(sql.split('$seances$')[1]) as SeedSession[]
const collections = JSON.parse(sql.split('$collections$')[1]) as SeedCollection[]

const CATEGORIES = ['hiit', 'musculation', 'hybride', 'poids-du-corps', 'mobilite', 'cardio']

/** Matériel de ligne autorisé selon le matériel annoncé (hors salle complète). */
const ALLOWED_LINE_EQUIPMENT: Record<string, string[]> = {
  aucun: ['bodyweight'],
  traction: ['bodyweight'],
  halteres: ['bodyweight', 'dumbbell'],
  kettlebell: ['bodyweight', 'kettlebell'],
  barre: ['bodyweight', 'barbell'],
  machines: ['bodyweight', 'machine', 'cable', 'other'],
}

describe('contenu du catalogue (migration)', () => {
  it('a des slugs uniques et valides', () => {
    const slugs = sessions.map((session) => session.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  })

  it('couvre chaque catégorie, avec du débutant partout', () => {
    for (const category of CATEGORIES) {
      const entries = sessions.filter((session) => session.cat === category)
      expect(entries.length).toBeGreaterThanOrEqual(6)
      expect(entries.some((session) => session.level === 'debutant')).toBe(true)
    }
  })

  it.each(sessions.map((session) => [session.slug, session] as const))('%s est cohérente', (_slug, session) => {
    expect(CATEGORIES).toContain(session.cat)
    expect(CATALOG_LEVEL_LABELS).toHaveProperty(session.level)
    expect(CATALOG_FOCUS_LABELS).toHaveProperty(session.zone)
    expect(session.tag.length).toBeLessThanOrEqual(80)
    expect(session.dur).toBeGreaterThanOrEqual(10)
    for (const gear of session.gear) expect(CATALOG_EQUIPMENT_LABELS).toHaveProperty(gear)
    for (const goal of session.goals) expect(CATALOG_GOAL_LABELS).toHaveProperty(goal)

    for (const line of session.lines) {
      if (!session.gear.includes('salle')) {
        const allowed = session.gear.flatMap((gear) => ALLOWED_LINE_EQUIPMENT[gear])
        expect(allowed, line.e).toContain(line.eq)
      }
      if (session.emom) {
        expect(line.reps).toBeGreaterThan(0)
        expect(line.sets).toEqual([])
        continue
      }
      expect(line.sets.length).toBeGreaterThan(0)
      for (const set of line.sets) {
        // Soit des reps, soit une durée : jamais les deux, jamais rien.
        expect((set.r ?? 0) > 0).not.toBe((set.t ?? 0) > 0)
        if (set.rm != null) expect(set.rm).toBeGreaterThan(set.r!)
      }
    }
  })

  it('enchaîne les circuits sans exercice intercalé ni tour incomplet', () => {
    for (const session of sessions) {
      const groups = new Map<number, number[]>()
      session.lines.forEach((line, index) => {
        if (line.ss != null) groups.set(line.ss, [...(groups.get(line.ss) ?? []), index])
      })
      for (const indices of groups.values()) {
        expect(indices.length, session.slug).toBeGreaterThan(1)
        expect(indices.at(-1)! - indices[0], session.slug).toBe(indices.length - 1)
        expect(new Set(indices.map((index) => session.lines[index].sets.length)).size, session.slug).toBe(1)
      }
    }
  })

  it('a des collections qui pointent vers des séances existantes, aux dates valides', () => {
    const slugs = new Set(sessions.map((session) => session.slug))
    for (const collection of collections) {
      expect(collection.items.length).toBeGreaterThanOrEqual(3)
      for (const item of collection.items) expect(slugs, collection.slug).toContain(item)
      if (collection.starts && collection.ends) expect(collection.starts < collection.ends).toBe(true)
    }
  })
})
