import { describe, expect, it } from 'vitest'

import { LIST_MY_WORKOUT_TEMPLATES } from '@/lib/graphql/operations'

describe('LIST_MY_WORKOUT_TEMPLATES', () => {
  it('exclut les modèles système du catalogue (user_id NULL), lisibles via la permission catalogue', () => {
    expect(LIST_MY_WORKOUT_TEMPLATES).toMatch(/where:\s*\{\s*user_id:\s*\{\s*_is_null:\s*false\s*\}\s*\}/)
  })
})
