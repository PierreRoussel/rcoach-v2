import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Plus, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'

import { AiMealEntrySheet } from '@/components/nutrition/ai-entry/AiMealEntrySheet'
import { FoodQuickActions, FoodSearchList, type FoodQuickAddState } from '@/components/nutrition/FoodSearchList'
import { FoodSearchRecentSuggestions } from '@/components/nutrition/FoodSearchRecentSuggestions'
import { PortionPickerSheet } from '@/components/nutrition/PortionPickerSheet'
import { SwipeableTabPanels } from '@/components/sessions/SwipeableTabPanels'
import { Input } from '@/components/ui/input'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Button } from '@/components/ui/button'
import { useFoodFavorites, useFoodFavoriteMutations, useFoodMutations } from '@/hooks/useFoodFavorites'
import { useFrequentFoods, type FrequentFood } from '@/hooks/useFrequentFoods'
import { useRecentFoods } from '@/hooks/useRecentFoods'
import {
  useFoodSearch,
  OFF_MIN_QUERY_LENGTH,
  mapOffDraftToFoodSearchResult,
  type FoodSearchResult,
} from '@/hooks/useFoodSearch'
import { useMealLogMutations } from '@/hooks/useMealLogMutations'
import { useDietAddBackNavigation } from '@/hooks/useDietMealBackNavigation'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useOverlayBackClose } from '@/hooks/useOverlayBackClose'
import { useBarcodeScanner } from '@/hooks/useBarcodeScanner'
import { TipCard } from '@/design-system'
import { useDismissibleTip } from '@/hooks/useDismissibleTip'
import { findFoodByBarcodeInDatabase } from '@/lib/nutrition/barcode-lookup'
import { cacheFood } from '@/lib/nutrition/offline-food'
import { resolveOffDraftFromBarcode } from '@/lib/nutrition/off-product-lookup'
import {
  mapFoodToSearchResult,
  resolveCreateFoodPrefill,
} from '@/lib/nutrition/food-search-result'
import {
  buildPersonalFoodSearchCandidates,
  mergePersonalFoodsIntoSearchResults,
} from '@/lib/nutrition/personal-food-search'
import { formatFrenchDateLabel, toDateKey } from '@/lib/nutrition/dates'
import { resolveQuickAddPortion } from '@/lib/nutrition/portion-options'
import {
  pushFoodSearchHistory,
  readFoodSearchHistory,
} from '@/lib/nutrition/food-search-history'
import type { PortionInput } from '@/lib/nutrition/nutrient-math'
import { MEAL_LABELS, type Food, type MealType } from '@/lib/nutrition/types'
import { cn } from '@/lib/utils'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { describeActionError } from '@/lib/ui/query-error'

const addSearchSchema = z.object({
  date: z.string().optional(),
  mealType: z.enum(['breakfast', 'lunch', 'snack', 'dinner']).optional(),
  /** Recherche déjà remplie (idées d'aliments). */
  q: z.string().max(80).optional(),
  tab: z.enum(['frequent', 'recent', 'favorites']).optional(),
  /** Ouvre directement la saisie assistée IA (« Décrire mon repas »). */
  ai: z.boolean().optional(),
  /** Ouvre directement la photo du repas. */
  aiPhoto: z.boolean().optional(),
})

type AddFoodTab = 'frequent' | 'recent' | 'favorites'

const QUICK_ADD_SUCCESS_MS = 1500
const OFFLINE_SAVED_MESSAGE = 'Enregistré localement. Synchronisation à la reconnexion.'
const SEARCH_HISTORY_DEBOUNCE_MS = 700
const SEARCH_BLUR_DELAY_MS = 150
const ADD_SEARCH_FOCUS_HISTORY_KEY = '__dietAddSearchFocus'

export const Route = createFileRoute('/app/diet/add')({
  validateSearch: addSearchSchema,
  component: AddFoodPage,
})

function AddFoodPage() {
  const navigate = useNavigate({ from: '/app/diet/add' })
  const search = Route.useSearch()
  const date = search.date ?? toDateKey(new Date())
  const mealType = (search.mealType ?? 'breakfast') as MealType
  const activeTab = search.tab ?? 'frequent'
  const aiEntryOpen = search.ai === true
  const aiPhotoOpen = search.aiPhoto === true

  useDietAddBackNavigation(date, mealType)

  const searchInputRef = useRef<HTMLInputElement>(null)
  const searchBlurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const quickAddResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [query, setQuery] = useState(search.q ?? '')
  const [searchFocused, setSearchFocused] = useState(false)
  const setSearchFocusOpen = useOverlayBackClose(
    searchFocused,
    (open) => {
      if (searchBlurTimerRef.current) {
        clearTimeout(searchBlurTimerRef.current)
        searchBlurTimerRef.current = null
      }

      setSearchFocused(open)

      if (!open) {
        searchInputRef.current?.blur()
      }
    },
    ADD_SEARCH_FOCUS_HISTORY_KEY,
  )
  const [recentSearches, setRecentSearches] = useState<string[]>([])
  const [searchOffExternally, setSearchOffExternally] = useState(false)
  const [selectedFood, setSelectedFood] = useState<Food | null>(null)
  const [selectedPortion, setSelectedPortion] = useState<PortionInput | null>(null)
  const [quickAddState, setQuickAddState] = useState<FoodQuickAddState>(null)
  const [pinnedFrequentFoods, setPinnedFrequentFoods] = useState<FrequentFood[] | null>(null)
  const [feedback, setFeedback] = useState<{
    text: string
    variant: 'success' | 'error'
  } | null>(null)

  const trimmedQuery = query.trim()
  const createFoodPrefill = resolveCreateFoodPrefill(trimmedQuery)
  const debouncedQuery = useDebouncedValue(trimmedQuery, SEARCH_HISTORY_DEBOUNCE_MS)
  const isBrowsingCatalog = trimmedQuery.length < 2
  const shouldLoadMealLogFoods = true
  const shouldLoadFavorites =
    isBrowsingCatalog && (activeTab === 'favorites' || activeTab === 'recent')

  const { results, isLoading, canTriggerOffSearch, hasSearchedLocalCatalog } = useFoodSearch(query, true, {
    searchOffExternally,
  })
  const { data: favorites = [] } = useFoodFavorites({
    enabled: shouldLoadFavorites || !isBrowsingCatalog,
  })
  const { data: frequentFoods = [] } = useFrequentFoods(20, {
    enabled: shouldLoadMealLogFoods,
  })
  const { data: recentFoods = [] } = useRecentFoods(20, {
    enabled: shouldLoadMealLogFoods,
  })
  const { toggleFavorite } = useFoodFavoriteMutations()
  const { ensureOffFood } = useFoodMutations()
  const { addEntry } = useMealLogMutations()
  const { requestScan, scanner } = useBarcodeScanner()
  const quickAddTip = useDismissibleTip('diet-quick-add')
  const { nhost, user } = useAuth()
  const userId = user?.id ?? 'offline'

  useEffect(() => {
    setSearchOffExternally(false)
  }, [trimmedQuery])

  useEffect(() => {
    return () => {
      if (quickAddResetTimerRef.current) {
        clearTimeout(quickAddResetTimerRef.current)
      }
      if (searchBlurTimerRef.current) {
        clearTimeout(searchBlurTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (debouncedQuery.length < 2) {
      return
    }

    setRecentSearches(pushFoodSearchHistory(userId, debouncedQuery))
  }, [debouncedQuery, userId])

  function clearQuickAddResetTimer() {
    if (quickAddResetTimerRef.current) {
      clearTimeout(quickAddResetTimerRef.current)
      quickAddResetTimerRef.current = null
    }
  }

  function scheduleQuickAddReset() {
    clearQuickAddResetTimer()
    quickAddResetTimerRef.current = setTimeout(() => {
      setQuickAddState(null)
      quickAddResetTimerRef.current = null
    }, QUICK_ADD_SUCCESS_MS)
  }

  useEffect(() => {
    if (frequentFoods.length > 0 && pinnedFrequentFoods === null) {
      setPinnedFrequentFoods(frequentFoods)
    }
  }, [frequentFoods, pinnedFrequentFoods])

  const favoriteFoodIds = useMemo(
    () => new Set(favorites.map((favorite) => favorite.food_id)),
    [favorites],
  )

  const favoriteResults = useMemo<FoodSearchResult[]>(
    () => favorites.map((favorite) => mapFoodToSearchResult(favorite.food)),
    [favorites],
  )

  const frequentResults = useMemo<FoodSearchResult[]>(() => {
    const ordered = pinnedFrequentFoods ?? frequentFoods
    const freshByFoodId = new Map(frequentFoods.map((item) => [item.food.id, item]))

    return ordered.map((item) => {
      const fresh = freshByFoodId.get(item.food.id)
      return mapFoodToSearchResult(fresh?.food ?? item.food, fresh?.portion ?? item.portion)
    })
  }, [frequentFoods, pinnedFrequentFoods])

  const recentResults = useMemo<FoodSearchResult[]>(
    () => recentFoods.map((item) => mapFoodToSearchResult(item.food, item.portion)),
    [recentFoods],
  )

  const personalFoodSearchCandidates = useMemo(
    () => buildPersonalFoodSearchCandidates(recentFoods, frequentFoods),
    [frequentFoods, recentFoods],
  )

  const searchResults = useMemo(
    () => mergePersonalFoodsIntoSearchResults(results, trimmedQuery, personalFoodSearchCandidates),
    [personalFoodSearchCandidates, results, trimmedQuery],
  )

  const handleToggleFavorite = (result: FoodSearchResult) => {
    if (!result.food) {
      return
    }

    const favorite = favorites.find((item) => item.food_id === result.food!.id)
    void toggleFavorite.mutateAsync({
      foodId: result.food.id,
      favoriteId: favorite?.id,
    })
  }

  const browseTabs = useMemo(
    () => [
      {
        id: 'frequent' as const,
        label: 'Fréquents',
        panel: (
          <FoodSearchList
            results={frequentResults}
            favoriteFoodIds={favoriteFoodIds}
            onSelect={(result) => void handleSelect(result)}
            onQuickAdd={(result) => void handleQuickAdd(result)}
            quickAddState={quickAddState}
            onToggleFavorite={handleToggleFavorite}
            emptyTitle="Rien ici pour l'instant"
            emptyLabel="Vos aliments fréquents apparaîtront ici après quelques ajouts."
          />
        ),
      },
      {
        id: 'recent' as const,
        label: 'Récents',
        panel: (
          <FoodSearchList
            results={recentResults}
            favoriteFoodIds={favoriteFoodIds}
            onSelect={(result) => void handleSelect(result)}
            onQuickAdd={(result) => void handleQuickAdd(result)}
            quickAddState={quickAddState}
            onToggleFavorite={handleToggleFavorite}
            emptyTitle="Rien ici pour l'instant"
            emptyLabel="Vos derniers aliments journalisés apparaîtront ici."
          />
        ),
      },
      {
        id: 'favorites' as const,
        label: 'Favoris',
        panel: (
          <FoodSearchList
            results={favoriteResults}
            favoriteFoodIds={favoriteFoodIds}
            onSelect={(result) => void handleSelect(result)}
            onQuickAdd={(result) => void handleQuickAdd(result)}
            quickAddState={quickAddState}
            onToggleFavorite={handleToggleFavorite}
            emptyTitle="Rien ici pour l'instant"
            emptyLabel="Aucun favori. Touchez l'étoile sur un aliment pour l'ajouter ici."
          />
        ),
      },
    ],
    [favoriteFoodIds, favoriteResults, frequentResults, quickAddState, recentResults, favorites],
  )

  const handleBrowseTabChange = (nextTab: AddFoodTab) => {
    void navigate({
      search: (current) => ({
        ...current,
        tab: nextTab,
      }),
      replace: true,
    })
  }

  async function resolveFood(result: FoodSearchResult) {
    if (result.food) {
      return result.food
    }

    if (result.offDraft) {
      return ensureOffFood(result.offDraft)
    }

    return null
  }

  async function handleSelect(result: FoodSearchResult) {
    setFeedback(null)
    const food = await resolveFood(result)
    if (!food) {
      setFeedback({ text: 'Impossible de charger cet aliment.', variant: 'error' })
      return
    }

    setSelectedFood(food)
    setSelectedPortion(result.quickAddPortion ?? null)
  }

  async function handleQuickAdd(result: FoodSearchResult) {
    setFeedback(null)
    clearQuickAddResetTimer()
    setQuickAddState({ foodId: result.id, status: 'adding' })

    try {
      const food = await resolveFood(result)
      if (!food) {
        setFeedback({ text: 'Impossible de charger cet aliment.', variant: 'error' })
        setQuickAddState(null)
        return
      }

      const addResult = await addEntry.mutateAsync({
        loggedDate: date,
        mealType,
        food,
        portion: resolveQuickAddPortion(food, result.quickAddPortion).portion,
      })

      if (addResult.offline) {
        setFeedback({ text: OFFLINE_SAVED_MESSAGE, variant: 'success' })
      }

      setQuickAddState({ foodId: result.id, status: 'success' })
      scheduleQuickAddReset()
    } catch (error) {
      setQuickAddState(null)
      setFeedback({
        text: describeActionError(error, "Impossible d'ajouter cet aliment."),
        variant: 'error',
      })
    }
  }

  function handleSearchFocus() {
    if (searchBlurTimerRef.current) {
      clearTimeout(searchBlurTimerRef.current)
      searchBlurTimerRef.current = null
    }

    setSearchFocusOpen(true)
    setRecentSearches(readFoodSearchHistory(userId))
  }

  function handleSearchBlur() {
    searchBlurTimerRef.current = setTimeout(() => {
      setSearchFocusOpen(false)
      searchBlurTimerRef.current = null
    }, SEARCH_BLUR_DELAY_MS)
  }

  function handleRecentSearchSelect(value: string) {
    setQuery(value)
    searchInputRef.current?.focus()
  }

  const showRecentSearches =
    searchFocused && trimmedQuery.length < 2 && recentSearches.length > 0

  const isSearchActive = searchFocused || trimmedQuery.length > 0
  const topBarMode = searchFocused ? 'hidden' : isSearchActive ? 'compact' : 'full'

  function setAiEntryOpen(open: boolean) {
    void navigate({
      search: (current) => ({ ...current, ai: open ? true : undefined }),
      replace: !open,
    })
  }

  function setAiPhotoOpen(open: boolean) {
    void navigate({
      search: (current) => ({ ...current, aiPhoto: open ? true : undefined }),
      replace: !open,
    })
  }

  function handleAiMealAdded({ offline }: { offline: boolean }) {
    if (offline) {
      toast(OFFLINE_SAVED_MESSAGE)
    }
    void navigate({
      to: '/app/diet/meals/$mealType',
      params: { mealType },
      search: { date },
      replace: true,
    })
  }

  async function handleScan() {
    setFeedback(null)

    try {
      const barcode = await requestScan()
      if (!barcode) {
        return
      }

      const existingFood = await findFoodByBarcodeInDatabase(nhost, barcode)
      if (existingFood) {
        await cacheFood(existingFood)
        await handleSelect(mapFoodToSearchResult(existingFood, undefined, user?.id))
        return
      }

      const draft = await resolveOffDraftFromBarcode(nhost, barcode)
      if (draft) {
        await handleSelect(mapOffDraftToFoodSearchResult(draft))
        return
      }

      void navigate({
        to: '/app/diet/foods/new',
        search: { date, mealType, barcode, mode: 'barcode' },
      })
    } catch (scanError) {
      setFeedback({
        text:
          describeActionError(scanError, 'Scan code-barres impossible.'),
        variant: 'error',
      })
    }
  }

  return (
    <div
      className="diet-add-page space-y-5"
      data-search-active={isSearchActive ? 'true' : undefined}
    >
      <div className={cn('diet-add-page__topbar', `diet-add-page__topbar--${topBarMode}`)}>
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="icon" className="shrink-0" asChild>
            <Link
              to="/app/diet/meals/$mealType"
              params={{ mealType }}
              search={{ date }}
              replace
              aria-label="Retour au repas"
            >
              <ArrowLeft className="size-5" />
            </Link>
          </Button>
          <div
            className={cn(
              'min-w-0 flex-1 overflow-hidden transition-[max-width,opacity] duration-300 ease-out',
              isSearchActive ? 'max-w-0 opacity-0' : 'max-w-full opacity-100',
            )}
            aria-hidden={isSearchActive}
          >
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
              {MEAL_LABELS[mealType]} · {formatFrenchDateLabel(date)}
            </p>
            <h1 className="mt-0.5 mb-1 text-[28px] leading-[1.15] font-bold tracking-[-0.01em] text-foreground">
              Ajouter un aliment
            </h1>
            <p className="text-sm leading-[1.45] text-text2">
              Recherchez un aliment ou parcourez vos listes.
            </p>
          </div>
        </div>
      </div>

      <div className="diet-add-page__search space-y-2">
        <label htmlFor="food-search" className="block text-[13px] font-semibold text-foreground">
          Rechercher
        </label>
        <div
          className="relative"
          onPointerDown={() => {
            if (!searchFocused) {
              handleSearchFocus()
            }
          }}
        >
          <Search
            className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-text2"
            aria-hidden
          />
          <Input
            id="food-search"
            ref={searchInputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onFocus={handleSearchFocus}
            onBlur={handleSearchBlur}
            placeholder="Nom, marque ou code-barres"
            className={cn('pl-[46px] font-normal', query.length > 0 && 'pr-11')}
          />
          {query.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute top-1/2 right-2 size-9 -translate-y-1/2 text-text2 hover:text-foreground"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setQuery('')
                searchInputRef.current?.focus()
              }}
              aria-label="Effacer la recherche"
            >
              <X className="size-4" />
            </Button>
          ) : null}
        </div>
        {showRecentSearches ? (
          <FoodSearchRecentSuggestions
            queries={recentSearches}
            onSelect={handleRecentSearchSelect}
          />
        ) : null}
      </div>

      <div
        className="diet-add-page__collapse"
        data-collapsed={isSearchActive ? 'true' : 'false'}
      >
        <div className="diet-add-page__collapse-inner">
          <FoodQuickActions
            date={date}
            mealType={mealType}
            onScan={() => void handleScan()}
            onDescribe={() => setAiEntryOpen(true)}
            onPhoto={() => setAiPhotoOpen(true)}
          />
        </div>
      </div>

      {canTriggerOffSearch ? (
        <Button
          type="button"
          variant="tonal"
          className="min-h-12 w-full"
          onClick={() => setSearchOffExternally(true)}
        >
          Rechercher dans Open Food Facts
        </Button>
      ) : null}

      {feedback ? (
        <FeedbackMessage variant={feedback.variant}>{feedback.text}</FeedbackMessage>
      ) : null}

      {trimmedQuery.length < 2 ? (
        <div className="space-y-3">
          <SwipeableTabPanels
            value={activeTab}
            onChange={handleBrowseTabChange}
            tabs={browseTabs}
          />
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-foreground">
            Résultats pour « {trimmedQuery} »
          </p>
          {searchResults.length > 0 && quickAddTip.visible ? (
            <TipCard onDismiss={quickAddTip.dismiss} data-testid="tip-diet-quick-add">
              Astuce : touchez « + » pour ajouter la portion habituelle en un geste, ou
              l&apos;aliment pour choisir la quantité.
            </TipCard>
          ) : null}
          <FoodSearchList
            results={searchResults}
            favoriteFoodIds={favoriteFoodIds}
            onSelect={(result) => void handleSelect(result)}
            onQuickAdd={(result) => void handleQuickAdd(result)}
            quickAddState={quickAddState}
            onToggleFavorite={handleToggleFavorite}
            emptyLabel={
              isLoading
                ? 'Recherche en cours…'
                : 'Créez-le en quelques secondes : il sera disponible pour vos prochains repas.'
            }
            emptyTitle={isLoading ? undefined : 'Aucun aliment trouvé'}
            emptyAction={
              !isLoading && createFoodPrefill ? (
                <Button
                  variant="tonal"
                  className="min-h-12 w-full rounded-3xl px-4 text-sm font-semibold"
                  asChild
                >
                  <Link
                    to="/app/diet/foods/new"
                    search={{ date, mealType, ...createFoodPrefill }}
                    data-testid="food-search-create-from-query"
                  >
                    <Plus className="size-[18px]" strokeWidth={1.75} />
                    <span className="truncate">
                      {createFoodPrefill.mode === 'barcode'
                        ? 'Créer avec ce code-barres'
                        : `Créer « ${createFoodPrefill.name} »`}
                    </span>
                  </Link>
                </Button>
              ) : null
            }
          />
        </div>
      )}

      {trimmedQuery.length >= OFF_MIN_QUERY_LENGTH &&
      !isLoading &&
      hasSearchedLocalCatalog &&
      searchResults.length === 0 ? (
        <p className="px-1 text-center text-xs text-muted-foreground">
          Aucun aliment local trouvé. Open Food Facts est consulté automatiquement à partir de{' '}
          {OFF_MIN_QUERY_LENGTH} caractères si le catalogue local est vide.
        </p>
      ) : null}

      <PortionPickerSheet
        open={Boolean(selectedFood)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedFood(null)
            setSelectedPortion(null)
          }
        }}
        food={selectedFood}
        initialPortion={selectedPortion ?? undefined}
        isSubmitting={addEntry.isPending}
        onConfirm={(portion) => {
          if (!selectedFood) {
            return
          }

          void addEntry
            .mutateAsync({
              loggedDate: date,
              mealType,
              food: selectedFood,
              portion,
            })
            .then((result) => {
              setSelectedFood(null)
              if (result.offline) {
                // La page change juste après : un message local serait perdu.
                toast(OFFLINE_SAVED_MESSAGE)
              }
              void navigate({
                to: '/app/diet/meals/$mealType',
                params: { mealType },
                search: { date },
                replace: true,
              })
            })
            .catch((error: Error) =>
              setFeedback({ text: error.message, variant: 'error' }),
            )
        }}
      />

      <AiMealEntrySheet
        open={aiEntryOpen}
        onOpenChange={setAiEntryOpen}
        date={date}
        mealType={mealType}
        personalCandidates={personalFoodSearchCandidates}
        onAdded={handleAiMealAdded}
      />

      <AiMealEntrySheet
        mode="photo"
        open={aiPhotoOpen}
        onOpenChange={setAiPhotoOpen}
        date={date}
        mealType={mealType}
        personalCandidates={personalFoodSearchCandidates}
        onAdded={handleAiMealAdded}
        onDescribeInstead={() =>
          void navigate({
            search: (current) => ({ ...current, aiPhoto: undefined, ai: true }),
            replace: true,
          })
        }
      />

      {scanner}
    </div>
  )
}
