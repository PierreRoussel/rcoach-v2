/**
 * Évaluation de la précision texte / photo, avec le prompt et les paramètres de production.
 * Usage : ANTHROPIC_API_KEY=... npm run eval:meal-analysis -- --dir <dossier>
 * À relancer à chaque changement de prompt, de modèle ou de référentiel. Appels payants.
 *
 * <dossier>/meals.json : au moins 30 repas (le jeu de données n'est pas versionné) :
 * [{ "id": "riz-poulet", "photo": "riz-poulet.jpg",
 *    "weighed": "180 g de riz et 120 g de poulet", "vague": "du riz et du poulet",
 *    "items": [{ "foodKey": "riz_blanc", "grams": 180 }, { "foodKey": "poulet_blanc", "grams": 120 }] }]
 * Photos : JPEG de 1 024 px au plus, comme en production. Les kcal réelles viennent du référentiel.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import Anthropic from '@anthropic-ai/sdk'

import { parseMealAnalysis } from '../functions/_meal-analysis/output.ts'
import { analyzeMealPhoto } from '../functions/_meal-photo/analyze.ts'
import { usageCostMicroUsd } from '../functions/_meal-photo/cost.ts'
import { parseMealPhotoRequest } from '../functions/_meal-photo/request.ts'
import { analyzeMealText } from '../functions/_meal-text/analyze.ts'
import { AI_MEAL_PHOTO_MODEL } from '../functions/_shared/anthropic.ts'
import type { AiMealItem } from '../src/lib/nutrition/ai-entry/contract.ts'
import expected from '../src/lib/nutrition/ai-entry/food-reference.expected.json'
import { resolveItemGrams } from '../src/lib/nutrition/ai-entry/match-items.ts'

type Meal = {
  id: string
  photo: string
  weighed: string
  vague: string
  items: { foodKey: string; grams: number }[]
}

const REPEATED_PHOTO_RUNS = 3
const MIN_MEALS = 30

const dirIndex = process.argv.indexOf('--dir')
const dir = dirIndex > 0 ? process.argv[dirIndex + 1] : undefined
if (!dir || !process.env.ANTHROPIC_API_KEY) {
  console.error('ANTHROPIC_API_KEY et --dir <dossier> sont nécessaires.')
  process.exit(2)
}

const client = new Anthropic()
const meals = JSON.parse(readFileSync(join(dir, 'meals.json'), 'utf8')) as Meal[]
const kcal100 = new Map(expected.map((entry) => [entry.key, entry.kcal100]))
let photoCost = 0
let photoCalls = 0

function kcalOf(items: AiMealItem[]) {
  return items.reduce((total, item) => {
    const density = (item.foodKey && kcal100.get(item.foodKey)) || item.kcal100Estimate || 0
    return total + (density * resolveItemGrams(item, null).grams) / 100
  }, 0)
}

async function fromText(text: string) {
  const raw = await analyzeMealText(client, { text, mealType: null })
  return parseMealAnalysis(raw, { photo: false, hasText: true })?.items ?? []
}

async function fromPhoto(meal: Meal) {
  const image = readFileSync(join(dir!, meal.photo)).toString('base64')
  const result = await analyzeMealPhoto(client, parseMealPhotoRequest({ image }))
  photoCost += usageCostMicroUsd(AI_MEAL_PHOTO_MODEL, result.usage)
  photoCalls += 1
  return parseMealAnalysis(result.raw, { photo: true, hasText: false })?.items ?? []
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
function median(values: number[]) {
  const sorted = [...values].sort((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

type Row = Record<
  | 'weighedError' | 'photoError' | 'photoBias' | 'photoVsWeighed' | 'spread'
  | 'expectedKeys' | 'foundKeys' | 'items' | 'withoutKey',
  number
>

const rows: Row[] = []
for (const meal of meals) {
  const truth = meal.items.reduce((sum, item) => sum + (kcal100.get(item.foodKey)! * item.grams) / 100, 0)
  const [weighed, vague, ...photos] = await Promise.all([
    fromText(meal.weighed),
    fromText(meal.vague),
    ...Array.from({ length: REPEATED_PHOTO_RUNS }, () => fromPhoto(meal)),
  ])
  const photoKcal = photos.map(kcalOf)
  const keys = new Set(photos[0]!.map((item) => item.foodKey))
  const weighedKcal = kcalOf(weighed!)
  rows.push({
    weighedError: Math.abs(weighedKcal - truth) / truth,
    photoError: Math.abs(photoKcal[0]! - truth) / truth,
    photoBias: (photoKcal[0]! - truth) / truth,
    photoVsWeighed: Math.abs(photoKcal[0]! - weighedKcal) / Math.max(1, weighedKcal),
    spread: (Math.max(...photoKcal) - Math.min(...photoKcal)) / Math.max(1, mean(photoKcal)),
    expectedKeys: meal.items.length,
    foundKeys: meal.items.filter((item) => keys.has(item.foodKey)).length,
    items: photos[0]!.length,
    withoutKey: photos[0]!.filter((item) => !item.foodKey).length,
  })
  console.log(
    `${meal.id.padEnd(28)} réel ${Math.round(truth)} · pesé ${Math.round(weighedKcal)} · vague ${Math.round(kcalOf(vague!))} · photo ${photoKcal.map(Math.round).join(' / ')}`,
  )
}

const total = (pick: (row: Row) => number) => rows.reduce((sum, row) => sum + pick(row), 0)
const bias = mean(rows.map((row) => row.photoBias))
/** Seuils de SPEC-ATH-022. */
const checks: [label: string, value: number, ok: boolean][] = [
  ['Bonne clé (≥ 90 %)', total((row) => row.foundKeys) / total((row) => row.expectedKeys), total((row) => row.foundKeys) >= 0.9 * total((row) => row.expectedKeys)],
  ['Sans clé (≤ 10 %)', total((row) => row.withoutKey) / Math.max(1, total((row) => row.items)), total((row) => row.withoutKey) <= 0.1 * total((row) => row.items)],
  ['Texte pesé, écart médian (≤ 5 %)', median(rows.map((row) => row.weighedError)), median(rows.map((row) => row.weighedError)) <= 0.05],
  ['Photo, écart moyen (≤ 25 %)', mean(rows.map((row) => row.photoError)), mean(rows.map((row) => row.photoError)) <= 0.25],
  ['Photo, biais moyen (±10 %)', bias, Math.abs(bias) <= 0.1],
  ['Photo / texte pesé, médiane (≤ 15 %)', median(rows.map((row) => row.photoVsWeighed)), median(rows.map((row) => row.photoVsWeighed)) <= 0.15],
  ['Même photo 3 fois, écart max (≤ 10 %)', Math.max(...rows.map((row) => row.spread)), rows.every((row) => row.spread <= 0.1)],
]
for (const [label, value, ok] of checks) console.log(`${ok ? 'OK' : 'KO'}  ${label} : ${(value * 100).toFixed(1)} %`)
console.log(`Coût moyen d'une photo : ${(photoCost / photoCalls / 1_000_000).toFixed(5)} $`)
if (meals.length < MIN_MEALS) console.warn(`Seulement ${meals.length} repas : ${MIN_MEALS} au minimum pour conclure.`)
process.exit(checks.every(([, , ok]) => ok) ? 0 : 1)
