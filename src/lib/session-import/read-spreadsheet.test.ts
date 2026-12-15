import { describe, expect, it } from 'vitest'

import {
  assertSpreadsheetFile,
  buildRcoachTemplateCsv,
  detectRcoachTemplate,
  forwardFillFirstColumn,
  parseCsvText,
  parseRcoachTemplateRows,
  rowsToMarkdown,
} from '@/lib/session-import/read-spreadsheet'

describe('gabarit RCoach', () => {
  it('relit le gabarit téléchargeable sans perte', () => {
    const [sheet] = parseCsvText(buildRcoachTemplateCsv())
    const header = detectRcoachTemplate(sheet!.rows)
    expect(header).not.toBeNull()

    const { sessions, errors } = parseRcoachTemplateRows(sheet!.rows, header!)
    expect(errors).toEqual([])
    expect(sessions).toHaveLength(1)
    const [squat, bench, superset] = sessions[0]!.blocks

    expect(squat!.exercises[0]!.sets).toHaveLength(4)
    expect(squat!.exercises[0]!.sets[0]).toMatchObject({
      reps: 6,
      reps_max: 8,
      weight_kg: 100,
      rest_seconds: 150,
      target_rpe: 8,
      tempo: '3110',
    })
    expect(squat!.exercises[0]!.notes).toBe('Descente contrôlée')
    expect(bench!.exercises[0]!.sets.map((set) => set.weight_kg)).toEqual([70, 75, 80, 80])
    expect(superset!.kind).toBe('superset')
    expect(superset!.exercises.map((exercise) => exercise.raw_name)).toEqual(['Tractions', 'Pompes'])
    expect(superset!.exercises[0]!.sets[0]!.is_amrap).toBe(true)
  })

  it('sépare plusieurs séances par une ligne titre', () => {
    const rows = [
      ['Exercice', 'Séries', 'Reps'],
      ['Jour A', '', ''],
      ['Squat', '3', '5'],
      ['Jour B', '', ''],
      ['Soulevé de terre', '1', '5'],
    ]
    const { sessions } = parseRcoachTemplateRows(rows, detectRcoachTemplate(rows)!)
    expect(sessions.map((session) => session.title)).toEqual(['Jour A', 'Jour B'])
  })

  it('ne reconnaît pas un tableau libre', () => {
    expect(detectRcoachTemplate([['Mouvement', 'Volume'], ['Squat', '4x8']])).toBeNull()
  })
})

describe('fichiers', () => {
  it('refuse xlsm, xls et > 2 Mo', () => {
    expect(() => assertSpreadsheetFile({ name: 'a.xlsm', size: 10 })).toThrow(/macros/)
    expect(() => assertSpreadsheetFile({ name: 'a.xls', size: 10 })).toThrow(/xlsx/)
    expect(() => assertSpreadsheetFile({ name: 'a.xlsx', size: 3 * 1024 * 1024 })).toThrow(/2 Mo/)
    expect(() => assertSpreadsheetFile({ name: 'a.csv', size: 10 })).not.toThrow()
  })

  it('déplie les cellules fusionnées et produit du Markdown', () => {
    const rows = [
      ['Exercice', 'Série', 'Reps'],
      ['Squat', '1', '8'],
      ['', '2', '8'],
    ]
    expect(forwardFillFirstColumn(rows)[2]![0]).toBe('Squat')
    expect(rowsToMarkdown(rows)).toContain('| Squat | 2 | 8 |')
  })
})
