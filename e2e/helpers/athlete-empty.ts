import type { Page } from '@playwright/test'

import { mockEmptyAccountReads } from './empty-account'

/**
 * Lectures laissées réelles pour un athlète neuf : profil (onboarding terminé), abonnement,
 * langue, catalogues publics (exercices, aliments, séances, badges). Tout le reste — séances,
 * modèles, repas, pesées, objectifs, amis, coach, fil — est vidé.
 */
const KEEP_REAL =
  /^(GetMyProfile\w*|GetMySubscription|GetMyAuthUserLocale|GetMyAuthProviders|GetAiUsageToday|ListAllExercises|ListPublicExercises\w*|ListExercise(CatalogChanges|ImportAliases|MergeMap\w*)|GetExerciseContent|List(Active|All)BadgeDefinitions|ListFoodPortionTypes|GetFoodBy\w+|GetFoodsByBarcodeVariants|Search(Community)?FoodsByTokens|SearchCommunityFoods|ListCatalogBrowse|ListPublishedCatalogSessionTemplates|GetCatalogSessionTemplateBySlug)$/

/**
 * Athlète au premier lancement : aucune séance, aucun repas, aucune pesée, aucun objectif,
 * aucun ami, sans coach. Aucune écriture (mutations interceptées) et aucun compte créé.
 */
export async function mockFreshAthlete(page: Page): Promise<void> {
  await mockEmptyAccountReads(page, { keepReal: KEEP_REAL })
}
