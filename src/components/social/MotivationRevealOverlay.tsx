import { useEffect, useState, type ReactNode } from 'react'
import { Heart, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  useMarkMotivationRead,
  useMarkMotivationReplySeen,
  useReplyMotivation,
} from '@/hooks/useFriends'
import {
  MAX_MOTIVATION_MESSAGE_LENGTH,
  normalizeMotivationMessage,
} from '@/lib/social/motivation-presets'
import type { MotivationNotification } from '@/lib/social/motivation-notifications'
import { cn } from '@/lib/utils'
import { describeActionError } from '@/lib/ui/query-error'

type MotivationRevealOverlayProps = {
  notification: MotivationNotification | null
  onClose: () => void
}

function animationClass(
  presetKey: MotivationNotification['motivation']['preset_key'],
  emoji: string,
): string {
  if (presetKey === 'fire' || emoji.includes('🔥')) {
    return 'animate-motivation-bounce'
  }
  if (presetKey === 'muscle' || emoji.includes('💪')) {
    return 'animate-motivation-pulse'
  }
  if (presetKey === 'clap' || emoji.includes('👏')) {
    return 'animate-motivation-pop'
  }
  return 'animate-motivation-pop'
}

export function MotivationRevealOverlay({
  notification,
  onClose,
}: MotivationRevealOverlayProps) {
  const markRead = useMarkMotivationRead()
  const markReplySeen = useMarkMotivationReplySeen()
  const replyMotivation = useReplyMotivation()
  const [replyMessage, setReplyMessage] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function handleClose() {
    if (!notification) return
    const { motivation, kind } = notification
    if (kind === 'received' && !motivation.read_at) {
      await markRead.mutateAsync(motivation.id)
    }

    if (kind === 'heart_reply' && !motivation.sender_reply_seen_at) {
      await markReplySeen.mutateAsync(motivation.id)
    }

    onClose()
  }

  // Échap ferme, comme les autres écrans de célébration.
  useEffect(() => {
    if (!notification) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') void handleClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notification])

  if (!notification) {
    return null
  }

  const { motivation, kind } = notification

  async function handleReply() {
    setError(null)

    try {
      const normalized = replyMessage.trim()
        ? normalizeMotivationMessage(replyMessage)
        : undefined

      await replyMotivation.mutateAsync({
        motivationId: motivation.id,
        replyMessage: normalized,
      })
      onClose()
      setReplyMessage('')
    } catch (replyError) {
      setError(
        describeActionError(replyError, 'Impossible d’envoyer votre réponse.'),
      )
    }
  }

  if (kind === 'heart_reply') {
    const friendName = motivation.recipient?.display_name ?? 'Un ami'

    return (
      <MotivationShell onClose={() => void handleClose()}>
        <p id={TITLE_ID} className="text-sm text-text2">
          {friendName} répond à votre emoji
        </p>
        <div className="my-6 text-7xl leading-none animate-motivation-pulse">❤️</div>
        <p className="font-display text-xl font-black text-foreground">
          {motivation.reply_message?.trim() || 'Merci pour l’encouragement !'}
        </p>
        <p className="mt-3 text-sm text-text2">
          Votre emoji envoyé : {motivation.emoji}
        </p>

        <Button
          type="button"
          variant="pill"
          className="mt-6 w-full"
          onClick={() => void handleClose()}
        >
          Fermer
        </Button>
      </MotivationShell>
    )
  }

  return (
    <MotivationShell onClose={() => void handleClose()}>
      <p id={TITLE_ID} className="text-sm text-text2">
        {motivation.sender?.display_name ?? 'Un ami'} vous envoie
      </p>
      <div
        className={cn(
          'my-6 text-7xl leading-none',
          animationClass(motivation.preset_key, motivation.emoji),
        )}
      >
        {motivation.emoji}
      </div>
      <p className="font-display text-xl font-black text-foreground">{motivation.message}</p>

      <div className="mt-6 space-y-3">
        <Input
          value={replyMessage}
          maxLength={MAX_MOTIVATION_MESSAGE_LENGTH}
          placeholder="Répondre avec un mot (facultatif)"
          onChange={(event) => setReplyMessage(event.target.value)}
        />
        <Button
          type="button"
          variant="pill"
          className="w-full"
          disabled={replyMotivation.isPending}
          onClick={() => void handleReply()}
        >
          <Heart className="size-4 fill-current" aria-hidden />
          {replyMotivation.isPending ? 'Envoi…' : 'Répondre avec un cœur'}
        </Button>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    </MotivationShell>
  )
}

const TITLE_ID = 'motivation-reveal-title'

/** Plein écran `bg` uni + carte `surface` (règle 36 : pas de voile, d'ombre ni de contour). */
function MotivationShell({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-bg p-4 animate-in fade-in duration-200 motion-reduce:animate-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby={TITLE_ID}
      data-testid="motivation-reveal"
    >
      <div className="relative w-full max-w-sm rounded-[20px] bg-surface p-6 text-center animate-in zoom-in-95 duration-300 motion-reduce:animate-none">
        <button
          type="button"
          className="absolute right-2 top-2 grid size-11 place-items-center rounded-full text-text2 hover:bg-surface2 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus"
          aria-label="Fermer"
          onClick={onClose}
        >
          <X className="size-4" aria-hidden />
        </button>
        {children}
      </div>
    </div>
  )
}
