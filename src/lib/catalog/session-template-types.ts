export type CatalogSessionLevel = 'debutant' | 'intermediaire' | 'avance'

export type ManifestCatalogExercise = {
  name_fr: string
  muscle_group: string
}

export type ManifestCatalogSessionTemplate = {
  slug: string
  title_fr: string
  description_fr: string
  level: CatalogSessionLevel
  duration_minutes: number
  goal_tags: string[]
  exercises: ManifestCatalogExercise[]
}