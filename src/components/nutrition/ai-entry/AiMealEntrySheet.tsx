import { useState } from 'react'

import { AiMealFoodSearchSheet } from '@/components/nutrition/ai-entry/AiMealFoodSearchSheet'
import { AiMealReviewList } from '@/components/nutrition/ai-entry/AiMealReviewList'
import { Button } from '@/components/ui/button'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { FullPageDialog } from '@/components/ui/full-page-dialog'
import { Textarea } from '@/components/ui/textarea'
import { EstimateNotice } from '@/design-system'
import { useAiMealUsageToday, useAnalyzeMealText } from '@/hooks/useAiMealEntry'
import { useFoodMutations } from '@/hooks/useFoodFavorites'
import type { FoodSearchResult } from '@/hooks/useFoodSearch'
import { useMealLogMutations } from '@/hooks/useMealLogMutations'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import {
  AI_MEAL_QUOTA_MESSAGE,
  AI_MEAL_UNAVAILABLE_MESSAGE,
  AiMealEntryError,
} from '@/lib/nutrition/ai-entry/analyze-meal-text'
import { AI_MEAL_TEXT_MAX_LENGTH } from '@/lib/nutrition/ai-entry/contract'
import {
  setMatchFood,
  setMatchGrams,
  setMatchQuickEntry,
  summarizeAiMealMatches,
} from '@/lib/nutrition/ai-entry/match-items'
import type { AiMealMatch } from '@/lib/nutrition/ai-entry/types'
import { formatCalories } from '@/lib/nutrition/nutrient-math'
import type { PersonalFoodSearchCandidate } from '@/lib/nutrition/personal-food-search'
import type { Food, MealType } from '@/lib/nutrition/types'
import { describeActionError } from '@/lib/ui/query-error'

const PLACEHOLDER = "Ex. 150 g de riz, un blanc de poulet et une cuillère d'huile d'olive"

type AiMealEntrySheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  date: string
  mealType: MealType
  personalCandidates: PersonalFoodSearchCandidate[]
  onAdded: (result: { count: number; offline: boolean }) => void
}

function remainingLabel(remaining: number) {
  if (remaining === 0) return 'Plus aucune analyse aujourd’hui'
  return `${remaining} analyse${remaining > 1 ? 's' : ''} restante${remaining > 1 ? 's' : ''} aujourd’hui`
}

function pluralFoods(count: number) {
  return `${count} aliment${count > 1 ? 's' : ''}`
}

/** Saisie d'un repas en une phrase : analyse IA → revue → ajout au créneau. */
export function AiMealEntrySheet({
  open,
  onOpenChange,
  date,
  mealType,
  personalCandidates,
  onAdded,
}: AiMealEntrySheetProps) {
  const isOnline = useOnlineStatus()
  const [text, setText] = useState('')
  const [matches, setMatches] = useState<AiMealMatch[] | null>(null)
  const [message, setMessage] = useState<{ text: string; variant: 'error' | 'success' } | null>(null)
  const [searchKey, setSearchKey] = useState<string | null>(null)
  const [isAdding, setIsAdding] = useState(false)

  const usage = useAiMealUsageToday(open && isOnline)
  const analyze = useAnalyzeMealText(personalCandidates)
  const { addEntry, addQuickEntry } = useMealLogMutations()
  const { ensureOffFood } = useFoodMutations()

  const remaining = usage.data ?? null
  const quotaReached = remaining === 0
  const trimmed = text.trim()
  const canAnalyze = isOnline && !quotaReached && trimmed.length > 0 && !analyze.isPending
  const summary = summarizeAiMealMatches(matches ?? [])
  const searchMatch = matches?.find((match) => match.key === searchKey) ?? null

  function updateMatch(key: string, update: (match: AiMealMatch) => AiMealMatch) {
    setMatches((current) => current?.map((match) => (match.key === key ? update(match) : match)) ?? null)
  }

  async function handleAnalyze() {
    setMessage(null)
    try {
      const result = await analyze.mutateAsync({ text: trimmed, mealType, isOnline })
      if (result.matches.length === 0) {
        setMessage({ text: "Je n'ai reconnu aucun aliment.", variant: 'error' })
        return
      }
      setMatches(result.matches)
    } catch (error) {
      // Le texte reste dans le champ : aucune saisie perdue.
      setMessage({
        text: error instanceof AiMealEntryError ? error.message : AI_MEAL_UNAVAILABLE_MESSAGE,
        variant: 'error',
      })
    }
  }

  async function handlePickResult(result: FoodSearchResult) {
    if (!searchKey) return
    const food: Food | null = result.food ?? (result.offDraft ? await ensureOffFood(result.offDraft) : null)
    if (food) updateMatch(searchKey, (match) => setMatchFood(match, food))
    setSearchKey(null)
  }

  async function handleAdd() {
    if (!matches) return
    setIsAdding(true)
    setMessage(null)
    let added = 0
    let offline = false
    const remainingMatches = [...matches]

    try {
      for (const match of matches) {
        if (!match.selected || (!match.food && !match.quickEntry) || (match.food && match.grams <= 0)) continue
        const result = match.food
          ? await addEntry.mutateAsync({
              loggedDate: date,
              mealType,
              food: match.food,
              portion: { mode: 'grams', quantityG: match.grams },
            })
          : await addQuickEntry.mutateAsync({
              loggedDate: date,
              mealType,
              name: `${match.item.label} (estimation IA)`,
              calories: match.kcal,
              carbsG: 0,
              proteinG: 0,
              fatG: 0,
            })
        offline ||= result.offline
        added += 1
        remainingMatches.splice(remainingMatches.indexOf(match), 1)
      }
      setMatches(null)
      setText('')
      onAdded({ count: added, offline })
    } catch (error) {
      // Lignes déjà ajoutées retirées : un nouvel essai ne crée pas de doublon.
      setMatches(remainingMatches)
      setMessage({
        text: describeActionError(error, "Impossible d'ajouter ces aliments."),
        variant: 'error',
      })
    } finally {
      setIsAdding(false)
    }
  }

  const reviewing = matches !== null

  return (
    <>
      <FullPageDialog
        open={open}
        onOpenChange={(next) => {
          if (!next) setMessage(null)
          onOpenChange(next)
        }}
        title={reviewing ? 'Vérifie ton repas' : 'Décrire mon repas'}
        description={
          reviewing
            ? 'Ajuste les aliments et les quantités avant de les ajouter.'
            : 'Écris ou dicte ton repas en une phrase.'
        }
        footer={
          reviewing ? (
            <div className="space-y-3">
              <Button
                type="button"
                variant="pill"
                disabled={summary.count === 0 || isAdding}
                onClick={() => void handleAdd()}
                data-testid="ai-meal-add"
              >
                {isAdding
                  ? 'Ajout…'
                  : `Ajouter (${pluralFoods(summary.count)} · ${formatCalories(summary.kcal)} kcal)`}
              </Button>
              <Button type="button" variant="soft" className="min-h-12 w-full" onClick={() => setMatches(null)}>
                Modifier le texte
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="pill"
              disabled={!canAnalyze}
              onClick={() => void handleAnalyze()}
              data-testid="ai-meal-analyze"
            >
              {analyze.isPending ? 'Analyse…' : 'Analyser'}
            </Button>
          )
        }
      >
        <div className="space-y-4">
          {message ? <FeedbackMessage variant={message.variant}>{message.text}</FeedbackMessage> : null}

          {reviewing ? (
            <>
              <AiMealReviewList
                matches={matches}
                date={date}
                mealType={mealType}
                onToggle={(key, selected) => updateMatch(key, (match) => ({ ...match, selected }))}
                onGramsChange={(key, grams) => updateMatch(key, (match) => setMatchGrams(match, grams))}
                onPickFood={(key, food) => updateMatch(key, (match) => setMatchFood(match, food))}
                onSearch={setSearchKey}
                onQuickEntry={(key) => updateMatch(key, setMatchQuickEntry)}
              />
              <EstimateNotice />
            </>
          ) : (
            <>
              <label htmlFor="ai-meal-text" className="block text-[13px] font-semibold text-foreground">
                Ton repas
              </label>
              <Textarea
                id="ai-meal-text"
                value={text}
                maxLength={AI_MEAL_TEXT_MAX_LENGTH}
                onChange={(event) => setText(event.target.value)}
                placeholder={PLACEHOLDER}
                rows={4}
                className="min-h-32 rounded-2xl border-line-strong bg-surface p-4 text-base md:text-base"
              />
              <p className="text-xs text-text3">
                Ton texte est envoyé à un service d’IA tiers pour analyse. Il n’est pas conservé.
              </p>
              {!isOnline ? (
                <FeedbackMessage variant="error">
                  Hors ligne : l’analyse IA a besoin d’une connexion. Ajoute tes aliments manuellement.
                </FeedbackMessage>
              ) : quotaReached ? (
                <FeedbackMessage variant="error">{AI_MEAL_QUOTA_MESSAGE}</FeedbackMessage>
              ) : null}
              {isOnline && remaining !== null ? (
                <p className="text-center text-sm tabular-nums text-text2" data-testid="ai-meal-remaining">
                  {remainingLabel(remaining)}
                </p>
              ) : null}
            </>
          )}
        </div>
      </FullPageDialog>

      <AiMealFoodSearchSheet
        key={searchKey ?? 'closed'}
        open={Boolean(searchMatch)}
        initialQuery={searchMatch?.item.searchQuery ?? ''}
        onOpenChange={(next) => {
          if (!next) setSearchKey(null)
        }}
        onSelect={(result) => void handlePickResult(result)}
      />
    </>
  )
}
