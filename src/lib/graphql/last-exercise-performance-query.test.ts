import { parse, print, visit } from 'graphql'
import { describe, expect, it } from 'vitest'

import {
  GET_LAST_EXERCISE_PERFORMANCE,
  GET_LAST_EXERCISE_PERFORMANCE_FOR_EQUIPMENT,
} from '@/lib/graphql/operations'

/** Filtre `workout` du `where` racine, tel qu'envoyé à Hasura. */
function workoutFilter(query: string) {
  let filter = ''
  visit(parse(query), {
    ObjectField(node) {
      if (node.name.value === 'workout' && !filter && node.value.kind === 'ObjectValue') {
        const isOrder = node.value.fields.some((field) => field.name.value === 'started_at')
        if (!isOrder) filter = print(node.value)
      }
    },
  })
  return filter
}

describe('dernière performance : séances de la personne seulement', () => {
  it.each([
    ['par appareil', GET_LAST_EXERCISE_PERFORMANCE_FOR_EQUIPMENT],
    ['repli sans appareil', GET_LAST_EXERCISE_PERFORMANCE],
  ])('%s', (_label, query) => {
    expect(query).toContain('$userId: uuid!')
    expect(workoutFilter(query)).toMatch(/user_id: \{\s*_eq: \$userId\s*\}/)
    expect(workoutFilter(query)).toMatch(/ended_at: \{\s*_is_null: false\s*\}/)
  })
})
