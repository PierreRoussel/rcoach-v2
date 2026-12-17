/**
 * P1-07 — évaluation de l'extraction IA sur le corpus (texte, tableaux, photos).
 * Les messages sont construits par buildUserContent, comme en production.
 * Usage : ANTHROPIC_API_KEY=... npx tsx scripts/eval-session-import.ts [--min 0.85]
 * À relancer à chaque changement de prompt ou de modèle ; échoue sous le seuil.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import Anthropic from '@anthropic-ai/sdk'

import { SESSION_IMPORT_OUTPUT_SCHEMA, SESSION_IMPORT_SYSTEM_PROMPT } from '../functions/_session-import/prompt.ts'
import { modelForSource, type SessionImportRequest } from '../functions/_session-import/request.ts'
import { buildUserContent } from '../functions/_session-import/user-content.ts'
import { SESSION_IMPORT_EVAL_CORPUS } from '../src/lib/session-import/eval/corpus.ts'
import { scoreExtraction, summarizeScores, type CaseScore } from '../src/lib/session-import/eval/score-extraction.ts'
import { importedSessionListSchema } from '../src/lib/session-import/schema.ts'

const minIndex = process.argv.indexOf('--min')
const minScore = minIndex > 0 ? Number(process.argv[minIndex + 1]) : 0.85

if (!process.env.ANTHROPIC_API_KEY) {
  console.error('ANTHROPIC_API_KEY manquant.')
  process.exit(2)
}

const client = new Anthropic()
const model = modelForSource()
const scores: CaseScore[] = []

const evalDir = join(dirname(fileURLToPath(import.meta.url)), '../src/lib/session-import/eval')

function requestFor(evalCase: (typeof SESSION_IMPORT_EVAL_CORPUS)[number]): SessionImportRequest {
  if (evalCase.source === 'image') {
    return { source: 'image', images: [readFileSync(join(evalDir, evalCase.input)).toString('base64')] }
  }
  return { source: evalCase.source, text: evalCase.input }
}

for (const evalCase of SESSION_IMPORT_EVAL_CORPUS) {
  const response = await client.beta.messages.create({
    model,
    max_tokens: 16000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SESSION_IMPORT_OUTPUT_SCHEMA } },
    system: SESSION_IMPORT_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildUserContent(requestFor(evalCase)) }],
  } as Anthropic.Beta.MessageCreateParamsNonStreaming)
  const text = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('')
  const parsed = importedSessionListSchema.safeParse(JSON.parse(text || '{}'))
  const score = parsed.success
    ? scoreExtraction(evalCase, parsed.data.sessions)
    : { id: evalCase.id, score: 0, sessionsOk: false, exercises: [] }
  scores.push(score)
  console.log(`${evalCase.id.padEnd(24)} ${score.score.toFixed(2)}${score.sessionsOk ? '' : ' (nb séances ≠)'}`)
}

const summary = summarizeScores(scores)
console.log(JSON.stringify({ model, ...summary }, null, 2))
process.exit(summary.meanScore >= minScore ? 0 : 1)
