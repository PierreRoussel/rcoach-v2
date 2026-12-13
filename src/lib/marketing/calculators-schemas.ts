import { z } from 'zod'

export const anthropometricSchema = z.object({
  sex: z.enum(['male', 'female'], {
    error: 'Choisissez un sexe.',
  }),
  age: z.coerce
    .number({ error: 'Âge invalide.' })
    .int('Âge en années entières.')
    .min(15, 'Âge minimum : 15 ans.')
    .max(100, 'Âge maximum : 100 ans.'),
  heightCm: z.coerce
    .number({ error: 'Taille invalide.' })
    .min(100, 'Taille minimum : 100 cm.')
    .max(250, 'Taille maximum : 250 cm.'),
  weightKg: z.coerce
    .number({ error: 'Poids invalide.' })
    .min(30, 'Poids minimum : 30 kg.')
    .max(300, 'Poids maximum : 300 kg.'),
})

export const dejFormSchema = anthropometricSchema.extend({
  activityLevel: z.enum(['sedentary', 'light', 'moderate', 'active', 'very_active'], {
    error: 'Choisissez un niveau d’activité.',
  }),
})

export type AnthropometricFormValues = z.infer<typeof anthropometricSchema>
export type DejFormValues = z.infer<typeof dejFormSchema>

export function fieldErrorsFromZod(error: z.ZodError) {
  const map: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path[0]
    if (typeof key === 'string' && !map[key]) {
      map[key] = issue.message
    }
  }
  return map
}