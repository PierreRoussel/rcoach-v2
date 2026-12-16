import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  isLineEquipmentSchemaAvailable,
  resetLineEquipmentSchemaCache,
} from '@/lib/graphql/line-equipment-schema'
import {
  isPrescriptionLineSchemaAvailable,
  requestWithPrescriptionLineFallback,
  resetPrescriptionLineSchemaCache,
  stripPrescriptionLineSelection,
  stripPrescriptionLineVariables,
} from '@/lib/graphql/prescription-line-schema'
import { reprobeSchemaFlags } from '@/lib/graphql/schema-fallback-reprobe'

const QUERY = `
  query Q {
    coach_prescription_exercises {
      id
      equipment
      tracking_mode
      exercise {
        id
        equipment
      }
    }
  }
`

const MISSING = new Error(
  "field 'equipment' not found in type: 'coach_prescription_exercises'",
)

beforeEach(() => {
  resetPrescriptionLineSchemaCache()
  resetLineEquipmentSchemaCache()
})

describe('prescription-line-schema', () => {
  it('retire les champs de ligne, garde ceux du catalogue', () => {
    const stripped = stripPrescriptionLineSelection(QUERY)
    expect(stripped).not.toMatch(/tracking_mode/)
    expect(stripped).toMatch(/exercise \{\s+id\s+equipment/)
  })

  it('retire les clés des lignes de prescription seulement', () => {
    const variables = stripPrescriptionLineVariables({
      object: {
        equipment: 'keep-me',
        coach_prescription_exercises: {
          data: [{ exercise_id: 'a', equipment: 'dumbbell', tracking_mode: 'auto' }],
        },
      },
    })
    expect(variables).toEqual({
      object: { equipment: 'keep-me', coach_prescription_exercises: { data: [{ exercise_id: 'a' }] } },
    })
  })

  it('base actuelle : repli, drapeau dédié, drapeau ligne intact', async () => {
    const run = vi.fn().mockRejectedValueOnce(MISSING).mockResolvedValue({ ok: true })
    await expect(requestWithPrescriptionLineFallback(run, QUERY)).resolves.toEqual({ ok: true })
    expect(run).toHaveBeenCalledTimes(2)
    expect(run.mock.calls[1]![0]).not.toMatch(/tracking_mode/)
    expect(isPrescriptionLineSchemaAvailable()).toBe(false)
    expect(isLineEquipmentSchemaAvailable()).toBe(true)
  })

  it('revérification : colonne apparue → requête complète, drapeau true', async () => {
    const run = vi.fn().mockRejectedValueOnce(MISSING).mockResolvedValue({})
    await requestWithPrescriptionLineFallback(run, QUERY)
    reprobeSchemaFlags()
    await requestWithPrescriptionLineFallback(run, QUERY)
    expect(run.mock.calls[2]![0]).toMatch(/tracking_mode/)
    expect(isPrescriptionLineSchemaAvailable()).toBe(true)
  })

  it('revérification : colonne toujours absente → une seule requête rejouée', async () => {
    const run = vi.fn().mockRejectedValueOnce(MISSING).mockResolvedValueOnce({})
    await requestWithPrescriptionLineFallback(run, QUERY)
    reprobeSchemaFlags()
    run.mockRejectedValueOnce(MISSING).mockResolvedValueOnce({})
    await requestWithPrescriptionLineFallback(run, QUERY)
    expect(run).toHaveBeenCalledTimes(4)
    expect(isPrescriptionLineSchemaAvailable()).toBe(false)
  })

  it('autre erreur : remonte', async () => {
    const run = vi.fn().mockRejectedValue(new Error('boom'))
    await expect(requestWithPrescriptionLineFallback(run, QUERY)).rejects.toThrow('boom')
  })
})
