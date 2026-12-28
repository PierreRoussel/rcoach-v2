import { Link } from '@tanstack/react-router'
import { Camera, Images } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'

import { AiMealAddedFatQuestion } from '@/components/nutrition/ai-entry/AiMealAddedFatQuestion'
import { AiMealFoodSearchSheet } from '@/components/nutrition/ai-entry/AiMealFoodSearchSheet'
import { AiMealPhotoHero } from '@/components/nutrition/ai-entry/AiMealPhotoHero'
import { AiMealReviewList } from '@/components/nutrition/ai-entry/AiMealReviewList'
import { AiMealViewfinder } from '@/components/nutrition/ai-entry/AiMealViewfinder'
import { MealPhotoImage, type MealPhoto } from '@/components/nutrition/ai-entry/MealPhotoImage'
import { Button } from '@/components/ui/button'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { FullPageDialog } from '@/components/ui/full-page-dialog'
import { Textarea } from '@/components/ui/textarea'
import { EstimateNotice } from '@/design-system'
import {
  useAiMealUsageToday,
  useAnalyzeMealPhoto,
  useAnalyzeMealText,
  useMealPhotoQuota,
} from '@/hooks/useAiMealEntry'
import { useFoodMutations } from '@/hooks/useFoodFavorites'
import type { FoodSearchResult } from '@/hooks/useFoodSearch'
import { useMealLogMutations } from '@/hooks/useMealLogMutations'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import {
  MEAL_PHOTO_EMPTY_MESSAGE,
  MEAL_PHOTO_OFFLINE_MESSAGE,
  MealPhotoError,
  mealPhotoQuotaMessage,
  mealPhotoRemainingLabel,
} from '@/lib/nutrition/ai-entry/analyze-meal-photo'
import {
  AI_MEAL_QUOTA_MESSAGE,
  AI_MEAL_UNAVAILABLE_MESSAGE,
  AiMealEntryError,
} from '@/lib/nutrition/ai-entry/analyze-meal-text'
import { AI_MEAL_PHOTO_NOTE_MAX_LENGTH, AI_MEAL_TEXT_MAX_LENGTH } from '@/lib/nutrition/ai-entry/contract'
import {
  captureMealPhoto,
  isMealCameraSupported,
  mealCameraErrorMessage,
  openMealCamera,
  stopMealCamera,
} from '@/lib/nutrition/ai-entry/meal-camera'
import {
  buildAddedFatMatch,
  setMatchFood,
  setMatchGrams,
  setMatchQuickEntry,
  shouldAskAddedFat,
  summarizeAiMealMatches,
} from '@/lib/nutrition/ai-entry/match-items'
import type { AiMealMatch } from '@/lib/nutrition/ai-entry/types'
import { formatCalories } from '@/lib/nutrition/nutrient-math'
import type { PersonalFoodSearchCandidate } from '@/lib/nutrition/personal-food-search'
import type { Food, MealType } from '@/lib/nutrition/types'
import { describeActionError } from '@/lib/ui/query-error'

const PLACEHOLDER = "Ex. 150 g de riz, un blanc de poulet et une cuillère d'huile d'olive"

type AiMealEntrySheetProps = {
  /** Saisie par texte ou par photo ; la revue est la même. */
  mode?: 'text' | 'photo'
  open: boolean
  onOpenChange: (open: boolean) => void
  date: string
  mealType: MealType
  personalCandidates: PersonalFoodSearchCandidate[]
  onAdded: (result: { count: number; offline: boolean }) => void
  /** Photo bloquée : passer à « Décrire mon repas ». */
  onDescribeInstead?: () => void
}

function remainingLabel(remaining: number) {
  if (remaining === 0) return 'Plus aucune analyse aujourd’hui'
  return `${remaining} analyse${remaining > 1 ? 's' : ''} restante${remaining > 1 ? 's' : ''} aujourd’hui`
}

function pluralFoods(count: number) {
  return `${count} aliment${count > 1 ? 's' : ''}`
}

/** Saisie d'un repas en une phrase ou en photo : analyse IA → revue → ajout au créneau. */
export function AiMealEntrySheet({
  mode = 'text',
  open,
  onOpenChange,
  date,
  mealType,
  personalCandidates,
  onAdded,
  onDescribeInstead,
}: AiMealEntrySheetProps) {
  const isPhoto = mode === 'photo'
  const isOnline = useOnlineStatus()
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState<MealPhoto | null>(null)
  const [note, setNote] = useState('')
  const [oilFood, setOilFood] = useState<Food | null>(null)
  const [fatAnswered, setFatAnswered] = useState(false)
  const [matches, setMatches] = useState<AiMealMatch[] | null>(null)
  const [message, setMessage] = useState<{ text: string; variant: 'error' | 'success' } | null>(null)
  const [searchKey, setSearchKey] = useState<string | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [isEnlarged, setIsEnlarged] = useState(false)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [isCameraReady, setIsCameraReady] = useState(false)
  const [isOpeningCamera, setIsOpeningCamera] = useState(false)
  const [isCameraBlocked, setIsCameraBlocked] = useState(false)
  const [isFromCamera, setIsFromCamera] = useState(false)

  const usage = useAiMealUsageToday(open && isOnline && !isPhoto)
  const photoQuota = useMealPhotoQuota(open && isOnline && isPhoto)
  const analyzeText = useAnalyzeMealText(personalCandidates)
  const analyzePhoto = useAnalyzeMealPhoto(personalCandidates)
  const { addEntry, addQuickEntry } = useMealLogMutations()
  const { ensureOffFood } = useFoodMutations()

  const remaining = usage.data ?? null
  const quota = photoQuota.data ?? null
  const quotaReached = isPhoto ? quota?.remaining === 0 : remaining === 0
  const trimmed = text.trim()
  const isAnalyzing = analyzeText.isPending || analyzePhoto.isPending
  const canAnalyze =
    isOnline && !quotaReached && !isAnalyzing && (isPhoto ? photo !== null : trimmed.length > 0)
  const summary = summarizeAiMealMatches(matches ?? [])
  const searchMatch = matches?.find((match) => match.key === searchKey) ?? null

  /** Change à chaque fermeture : une analyse terminée trop tard est ignorée. */
  const photoSessionRef = useRef(0)
  const photoUrl = photo?.url
  // La photo ne reste qu'en mémoire : libérée dès qu'elle est remplacée ou que l'écran se ferme.
  useEffect(() => {
    if (!photoUrl) return
    return () => URL.revokeObjectURL(photoUrl)
  }, [photoUrl])

  // La caméra s'éteint dès que la photo est prise ou que l'écran se ferme.
  useEffect(() => {
    if (!stream) return
    const handleEnded = () => setStream(null)
    const tracks = stream.getVideoTracks()
    tracks.forEach((track) => track.addEventListener('ended', handleEnded))
    return () => {
      tracks.forEach((track) => track.removeEventListener('ended', handleEnded))
      stopMealCamera(stream)
    }
  }, [stream])

  function resetPhoto() {
    setPhoto(null)
    setStream(null)
    setIsCameraBlocked(false)
    setNote('')
    setIsEnlarged(false)
  }

  function handleOpenChange(next: boolean) {
    if (!next) {
      setMessage(null)
      if (isPhoto) {
        photoSessionRef.current += 1
        resetPhoto()
        setMatches(null)
      }
    }
    onOpenChange(next)
  }

  function showPhoto(file: File, fromCamera: boolean) {
    setMessage(null)
    setStream(null)
    setIsFromCamera(fromCamera)
    setPhoto({ file, url: URL.createObjectURL(file), rotation: 0 })
  }

  function handlePhotoFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // Vidé pour pouvoir reprendre le même fichier.
    event.target.value = ''
    if (file) showPhoto(file, false)
  }

  async function openCamera() {
    // Caméra en direct impossible ou déjà refusée : appareil photo du téléphone, ou fichiers.
    if (!isMealCameraSupported() || isCameraBlocked) {
      cameraInputRef.current?.click()
      return
    }
    setMessage(null)
    setIsCameraReady(false)
    setIsOpeningCamera(true)
    const session = photoSessionRef.current
    try {
      const opened = await openMealCamera()
      if (session !== photoSessionRef.current) {
        stopMealCamera(opened)
        return
      }
      setStream(opened)
    } catch (error) {
      if (session !== photoSessionRef.current) return
      setIsCameraBlocked(true)
      setMessage({ text: mealCameraErrorMessage(error), variant: 'error' })
    } finally {
      setIsOpeningCamera(false)
    }
  }

  async function takePhoto() {
    const video = videoRef.current
    const session = photoSessionRef.current
    const file = video ? await captureMealPhoto(video) : null
    if (file && session === photoSessionRef.current) showPhoto(file, true)
  }

  function updateMatch(key: string, update: (match: AiMealMatch) => AiMealMatch) {
    setMatches((current) => current?.map((match) => (match.key === key ? update(match) : match)) ?? null)
  }

  async function handleAnalyze() {
    setMessage(null)
    const session = photoSessionRef.current
    try {
      const result =
        isPhoto && photo
          ? await analyzePhoto.mutateAsync({ ...photo, note, mealType, isOnline })
          : await analyzeText.mutateAsync({ text: trimmed, mealType, isOnline })
      if (session !== photoSessionRef.current) return
      if (result.matches.length === 0) {
        setMessage({
          text: isPhoto ? MEAL_PHOTO_EMPTY_MESSAGE : "Je n'ai reconnu aucun aliment.",
          variant: 'error',
        })
        return
      }
      setOilFood(result.oilFood)
      setFatAnswered(false)
      setMatches(result.matches)
    } catch (error) {
      if (session !== photoSessionRef.current) return
      // Le texte, ou la photo et sa précision, restent affichés : aucune saisie perdue.
      setMessage({
        text:
          error instanceof AiMealEntryError || error instanceof MealPhotoError
            ? error.message
            : AI_MEAL_UNAVAILABLE_MESSAGE,
        variant: 'error',
      })
    }
  }

  function handleAddedFat(grams: number | null) {
    setFatAnswered(true)
    if (grams !== null) {
      setMatches((current) => (current ? [...current, buildAddedFatMatch(grams, oilFood)] : current))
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
      resetPhoto()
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
  /** Blocage connu avant même l'analyse (le message d'une analyse échouée prime). */
  const photoBlock = message
    ? null
    : !isOnline
      ? MEAL_PHOTO_OFFLINE_MESSAGE
      : quotaReached
        ? mealPhotoQuotaMessage(quota)
        : photoQuota.error instanceof MealPhotoError
          ? photoQuota.error.message
          : null

  return (
    <>
      <FullPageDialog
        open={open}
        onOpenChange={handleOpenChange}
        title={reviewing ? 'Vérifie ton repas' : isPhoto ? 'Photo du repas' : 'Décrire mon repas'}
        description={
          reviewing
            ? 'Ajuste les aliments et les quantités avant de les ajouter.'
            : isPhoto
              ? photo
                ? 'Vérifie que toute l’assiette est visible.'
                : 'Prends ton assiette en photo pour estimer les calories.'
              : 'Écris ou dicte ton repas en une phrase.'
        }
        hero={
          photo ? (
            <AiMealPhotoHero
              photo={photo}
              compact={reviewing}
              isAnalyzing={isAnalyzing}
              onEnlarge={() => setIsEnlarged(true)}
              onRotate={() =>
                setPhoto((current) => current && { ...current, rotation: (current.rotation + 90) % 360 })
              }
              onRetake={() => {
                setMessage(null)
                setPhoto(null)
                if (isFromCamera) void openCamera()
              }}
            />
          ) : undefined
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
                {isPhoto ? 'Nouvelle analyse (1 photo)' : 'Modifier le texte'}
              </Button>
            </div>
          ) : isPhoto && !photo ? (
            quotaReached && onDescribeInstead ? (
              <Button type="button" variant="pill" onClick={onDescribeInstead}>
                Décrire mon repas
              </Button>
            ) : (
              <div className="space-y-3">
                <Button
                  type="button"
                  variant="pill"
                  disabled={isOpeningCamera || (stream !== null && !isCameraReady)}
                  onClick={() => void (stream ? takePhoto() : openCamera())}
                  data-testid="ai-meal-photo-shutter"
                >
                  <Camera className="size-5" aria-hidden />
                  {isOpeningCamera ? 'Ouverture…' : stream ? 'Capturer' : 'Prendre une photo'}
                </Button>
                <Button
                  type="button"
                  variant="soft"
                  className="min-h-12 w-full"
                  onClick={() => galleryInputRef.current?.click()}
                >
                  <Images className="size-[18px]" aria-hidden />
                  Choisir une image
                </Button>
              </div>
            )
          ) : (
            <Button
              type="button"
              variant="pill"
              disabled={!canAnalyze}
              onClick={() => void handleAnalyze()}
              data-testid="ai-meal-analyze"
            >
              {isAnalyzing ? 'Analyse…' : 'Analyser'}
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
              {!fatAnswered && shouldAskAddedFat(matches) ? (
                <AiMealAddedFatQuestion onAnswer={handleAddedFat} />
              ) : null}
              <EstimateNotice />
            </>
          ) : isPhoto ? (
            <>
              {photoBlock ? <FeedbackMessage variant="error">{photoBlock}</FeedbackMessage> : null}
              {photo ? (
                <div className="space-y-2">
                  <label htmlFor="ai-meal-photo-note" className="block text-[13px] font-semibold text-foreground">
                    Précision (facultatif)
                  </label>
                  <Textarea
                    id="ai-meal-photo-note"
                    value={note}
                    maxLength={AI_MEAL_PHOTO_NOTE_MAX_LENGTH}
                    disabled={isAnalyzing}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="Ex. 200 g de riz, 1 cuillère d’huile"
                    rows={1}
                    className="min-h-14 rounded-2xl border-line-strong bg-surface p-4 text-base md:text-base"
                  />
                </div>
              ) : (
                <AiMealViewfinder
                  disabled={quotaReached || isOpeningCamera || (stream !== null && !isCameraReady)}
                  stream={stream}
                  videoRef={videoRef}
                  onOpenCamera={() => void openCamera()}
                  onReady={() => setIsCameraReady(true)}
                  onCapture={() => void takePhoto()}
                />
              )}
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handlePhotoFile}
                aria-label="Appareil photo"
                data-testid="ai-meal-photo-camera"
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoFile}
                aria-label="Galerie"
                data-testid="ai-meal-photo-gallery"
              />
              <p aria-live="polite" className="sr-only">
                {isAnalyzing ? 'Analyse de la photo en cours.' : ''}
              </p>
              <p className="text-xs text-text3">
                Ta photo est envoyée à un service d’IA tiers pour analyse. Elle n’est pas conservée par RCoach.
              </p>
              {isOnline && quota ? (
                <p className="text-center text-sm tabular-nums text-text2" data-testid="ai-meal-photo-remaining">
                  {mealPhotoRemainingLabel(quota)}
                </p>
              ) : null}
              {(photoBlock || message) && onDescribeInstead ? (
                <div className="space-y-3">
                  {/* Sans photo et quota atteint, cette action est déjà le bouton principal. */}
                  {photo || !quotaReached ? (
                    <Button type="button" variant="tonal" className="min-h-12 w-full" onClick={onDescribeInstead}>
                      Décrire mon repas
                    </Button>
                  ) : null}
                  {quotaReached && quota && !quota.isPremium ? (
                    <Button variant="soft" className="min-h-12 w-full" asChild>
                      <Link to="/app/premium">Voir l’offre Premium</Link>
                    </Button>
                  ) : null}
                </div>
              ) : null}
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

      <FullPageDialog
        open={isEnlarged && photo !== null}
        onOpenChange={setIsEnlarged}
        title="Ta photo"
        closeLabel="Retour"
      >
        {photo ? (
          <div className="h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-7rem)]">
            <MealPhotoImage photo={photo} fit="contain" />
          </div>
        ) : null}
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
