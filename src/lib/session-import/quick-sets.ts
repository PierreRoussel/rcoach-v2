import type { TemplateSetDraft } from '@/hooks/useWorkoutTemplates'
import { parseSessionText } from '@/lib/session-import/parse-text'
import { importedSetToTemplateSet } from '@/lib/session-import/to-template-draft'

/**
 * Saisie rapide des séries d'un exercice (« 4x8 », « 4×8-12 », « 5x5 100 kg », « 3x10 @ 60 ») :
 * réutilise le parseur de l'import de séance. `null` si la saisie n'est pas comprise.
 */
export function parseQuickSetScheme(
  raw: string,
  defaultRestSeconds: number,
): TemplateSetDraft[] | null {
  const text = raw.trim().replace(/×/g, 'x').replace(/(\d)\s*[xX*]\s*(\d)/g, '$1x$2')
  if (!/^\d+x\d+/.test(text)) return null
  const session = parseSessionText(`Exercice ${text}`)
  const exercise = session.blocks[0]?.exercises[0]
  if (!exercise || exercise.sets.length === 0 || session.blocks.length !== 1) return null
  if (session.unparsed_lines.length > 0) return null
  return exercise.sets.map((set, index) =>
    importedSetToTemplateSet(set, index, defaultRestSeconds),
  )
}
