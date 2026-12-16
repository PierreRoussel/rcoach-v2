import { describe, expect, it } from 'vitest'

import {
  LIST_MY_WORKOUT_TEMPLATES,
  LIST_MY_WORKOUT_TEMPLATES_LEGACY,
} from '@/lib/graphql/operations'

describe('LIST_MY_WORKOUT_TEMPLATES', () => {
  it('filtre par scope et exclut les modèles système du catalogue (user_id NULL), lisibles via la permission catalogue', () => {
    expect(LIST_MY_WORKOUT_TEMPLATES).toMatch(/user_id:\s*\{\s*_is_null:\s*false\s*\}/)
    expect(LIST_MY_WORKOUT_TEMPLATES).toMatch(/scope:\s*\{\s*_eq:\s*\$scope\s*\}/)
    expect(LIST_MY_WORKOUT_TEMPLATES_LEGACY).not.toMatch(/scope:\s*\{/)
    expect(LIST_MY_WORKOUT_TEMPLATES_LEGACY).toMatch(/user_id:\s*\{\s*_is_null:\s*false\s*\}/)
  })
})
