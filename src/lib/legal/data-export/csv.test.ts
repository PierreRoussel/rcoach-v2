import { describe, expect, it } from 'vitest'

import { escapeCsvField, neutralizeFormula, toCsv } from '@/lib/legal/data-export/csv'

type Row = { name: string; value: number | null; ok?: boolean }

const columns = [
  { header: 'Nom', value: (row: Row) => row.name },
  { header: 'Valeur', value: (row: Row) => row.value },
  { header: 'OK', value: (row: Row) => row.ok },
]

describe('escapeCsvField', () => {
  it('laisse intact un champ simple', () => {
    expect(escapeCsvField('Développé couché', ',')).toBe('Développé couché')
  })

  it('entoure de guillemets un champ contenant le séparateur', () => {
    expect(escapeCsvField('Pâtes, riz', ',')).toBe('"Pâtes, riz"')
    expect(escapeCsvField('Pâtes, riz', ';')).toBe('Pâtes, riz')
    expect(escapeCsvField('a;b', ';')).toBe('"a;b"')
  })

  it('double les guillemets et protège les retours à la ligne', () => {
    expect(escapeCsvField('Yaourt "nature"', ',')).toBe('"Yaourt ""nature"""')
    expect(escapeCsvField('ligne 1\nligne 2', ',')).toBe('"ligne 1\nligne 2"')
  })

  it('préserve les espaces de bord en citant le champ', () => {
    expect(escapeCsvField(' squat', ',')).toBe('" squat"')
  })
})

describe('neutralizeFormula', () => {
  it('préfixe les textes interprétés comme formule par un tableur', () => {
    expect(neutralizeFormula('=HYPERLINK("x")')).toBe('\'=HYPERLINK("x")')
    expect(neutralizeFormula('+33')).toBe("'+33")
    expect(neutralizeFormula('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(neutralizeFormula('-cmd')).toBe("'-cmd")
  })

  it('laisse les nombres négatifs et le texte ordinaire', () => {
    expect(neutralizeFormula('-12')).toBe('-12')
    expect(neutralizeFormula('-0,5')).toBe('-0,5')
    expect(neutralizeFormula('-1+1')).toBe("'-1+1")
    expect(neutralizeFormula('-2*A1')).toBe("'-2*A1")
    expect(neutralizeFormula('-.5')).toBe("'-.5")
    expect(neutralizeFormula('Crème brûlée')).toBe('Crème brûlée')
  })
})

describe('toCsv', () => {
  const rows: Row[] = [
    { name: 'Crème fraîche', value: 12.5, ok: true },
    { name: 'Œuf; dur', value: null, ok: false },
  ]

  it('sérialise en-têtes et lignes avec CRLF, séparateur virgule par défaut', () => {
    expect(toCsv(rows, columns)).toBe(
      'Nom,Valeur,OK\r\nCrème fraîche,12.5,oui\r\nŒuf; dur,,non\r\n',
    )
  })

  it('format tableur français : point-virgule, virgule décimale et BOM', () => {
    const csv = toCsv(rows, columns, { separator: ';', decimalComma: true, bom: true })
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv.slice(1)).toBe(
      'Nom;Valeur;OK\r\nCrème fraîche;12,5;oui\r\n"Œuf; dur";;non\r\n',
    )
  })

  it("n'écrit que l'en-tête quand il n'y a aucune ligne", () => {
    expect(toCsv([], columns)).toBe('Nom,Valeur,OK\r\n')
  })

  it('écrit une cellule vide pour les nombres non finis', () => {
    expect(toCsv([{ name: 'x', value: Number.NaN }], columns)).toBe('Nom,Valeur,OK\r\nx,,\r\n')
  })
})
