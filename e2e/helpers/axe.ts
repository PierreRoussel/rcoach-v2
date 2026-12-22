import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

/** Règles WCAG 2.1 niveaux A et AA (SPEC-A11Y-001). */
export const WCAG21_AA_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

/**
 * Exclusion ciblée d'une règle axe sur un sélecteur précis, toujours justifiée.
 * Jamais de désactivation globale d'une règle : uniquement l'élément concerné.
 */
export type AxeExclusion = { rule: string; selector: string; reason: string }

type AxeViolation = {
  id: string
  impact?: string | null
  help: string
  nodes: Array<{ target: unknown[]; failureSummary?: string }>
}

function isExcluded(rule: string, target: unknown[], exclusions: AxeExclusion[]): boolean {
  const selector = target.map(String).join(' ')
  return exclusions.some((exclusion) => exclusion.rule === rule && selector.includes(exclusion.selector))
}

/** Résumé lisible des violations (règle, impact, cibles) pour le message d'échec. */
function describeViolations(violations: AxeViolation[]): string {
  return violations
    .map((violation) => {
      const nodes = violation.nodes
        .slice(0, 5)
        .map((node) => `    - ${node.target.map(String).join(' ')}\n      ${node.failureSummary?.replace(/\n/g, ' ') ?? ''}`)
        .join('\n')
      return `[${violation.impact ?? '?'}] ${violation.id} — ${violation.help} (${violation.nodes.length})\n${nodes}`
    })
    .join('\n')
}

/**
 * Analyse axe-core de la page (WCAG 2.1 A/AA) et échoue sur toute violation non
 * couverte par une exclusion ciblée. `scope` : sélecteur CSS du seul bloc à analyser.
 */
export async function expectNoAxeViolations(
  page: Page,
  exclusions: AxeExclusion[] = [],
  scope?: string,
): Promise<void> {
  const builder = new AxeBuilder({ page }).withTags(WCAG21_AA_TAGS)
  if (scope) builder.include(scope)
  const results = await builder.analyze()
  const violations = (results.violations as AxeViolation[])
    .map((violation) => ({
      ...violation,
      nodes: violation.nodes.filter((node) => !isExcluded(violation.id, node.target, exclusions)),
    }))
    .filter((violation) => violation.nodes.length > 0)
  expect(violations, describeViolations(violations)).toEqual([])
}
