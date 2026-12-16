/**
 * P1-07 — corpus d'évaluation de l'import IA (texte, tableaux, photos ;
 * images synthétiques dans eval/images/, régénérables par
 * scripts/generate-session-import-eval-images.py). Toute régression remontée par
 * un utilisateur doit devenir un cas ici (sans données personnelles).
 */
import type { EvalCase } from './score-extraction'

export const SESSION_IMPORT_EVAL_CORPUS: EvalCase[] = [
  {
    id: 'text-basic-fr',
    source: 'text',
    input: 'Séance pecs\nDéveloppé couché 4x8 80kg\nÉcarté haltères 3x12 14kg\nDips 3x10',
    expected: [
      {
        exercises: [
          { name: 'Développé couché', sets: 4, reps: 8, weightKg: 80 },
          { name: 'Écarté', sets: 3, reps: 12, weightKg: 14 },
          { name: 'Dips', sets: 3, reps: 10 },
        ],
      },
    ],
  },
  {
    id: 'text-two-days',
    source: 'text',
    input: 'Jour A\nSquat 5x5 100kg\nFentes 3x10\n\nJour B\nSoulevé de terre 3x5 120kg\nTractions 4x6',
    expected: [
      { exercises: [{ name: 'Squat', sets: 5, reps: 5, weightKg: 100 }, { name: 'Fentes', sets: 3, reps: 10 }] },
      { exercises: [{ name: 'Soulevé de terre', sets: 3, reps: 5, weightKg: 120 }, { name: 'Tractions', sets: 4, reps: 6 }] },
    ],
  },
  {
    id: 'text-english-lb',
    source: 'text',
    input: 'Push day\nBench press 3 sets of 10 @ 135 lb\nOverhead press 3x8',
    expected: [
      { exercises: [{ name: 'Bench press', sets: 3, reps: 10 }, { name: 'Overhead press', sets: 3, reps: 8 }] },
    ],
  },
  {
    id: 'text-superset',
    source: 'text',
    input: 'Superset :\nA1 Curl biceps 3x12 12kg\nA2 Extension triceps poulie 3x12 20kg',
    expected: [
      {
        exercises: [
          { name: 'Curl', sets: 3, reps: 12, weightKg: 12 },
          { name: 'Extension triceps', sets: 3, reps: 12, weightKg: 20 },
        ],
      },
    ],
  },
  {
    id: 'table-basic',
    source: 'table',
    input:
      '| Exercice | Séries | Reps | Charge |\n|---|---|---|---|\n| Presse à cuisses | 4 | 10 | 150 |\n| Leg curl | 3 | 12 | 40 |',
    expected: [
      {
        exercises: [
          { name: 'Presse', sets: 4, reps: 10, weightKg: 150 },
          { name: 'Leg curl', sets: 3, reps: 12, weightKg: 40 },
        ],
      },
    ],
  },
  {
    id: 'image-notebook-legs',
    source: 'image',
    input: 'images/notebook-legs.jpg',
    expected: [
      {
        exercises: [
          { name: 'Squat', sets: 4, reps: 6, weightKg: 110 },
          { name: 'Presse', sets: 3, reps: 12, weightKg: 200 },
          { name: 'Leg curl', sets: 3, reps: 10, weightKg: 45 },
          { name: 'Mollets', sets: 4, reps: 15 },
        ],
      },
    ],
  },
  {
    id: 'image-whiteboard-wod',
    source: 'image',
    input: 'images/whiteboard-wod.jpg',
    expected: [
      {
        exercises: [
          { name: 'Tractions', sets: 5, reps: 5 },
          { name: 'Pompes', sets: 5, reps: 20 },
          { name: 'Gainage', sets: 3 },
        ],
      },
    ],
  },
  {
    id: 'image-spreadsheet-shoulders',
    source: 'image',
    input: 'images/spreadsheet-shoulders.jpg',
    expected: [
      {
        exercises: [
          { name: 'Développé militaire', sets: 4, reps: 8, weightKg: 40 },
          { name: 'Élévations latérales', sets: 3, reps: 15, weightKg: 8 },
          { name: 'Face pull', sets: 3, reps: 15, weightKg: 25 },
        ],
      },
    ],
  },
]
