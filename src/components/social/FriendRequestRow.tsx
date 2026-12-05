import { Check, X } from 'lucide-react'

import { UserAvatar } from '@/components/profile/UserAvatar'
import { Button } from '@/components/ui/button'

type FriendRequestRowProps = {
  displayName: string
  avatarUrl: string | null
  isPremium?: boolean
  subtitle?: string
  isResponding?: boolean
  onAccept: () => void
  onDecline: () => void
}

export function FriendRequestRow({
  displayName,
  avatarUrl,
  isPremium = false,
  subtitle = 'Souhaite vous ajouter en ami',
  isResponding = false,
  onAccept,
  onDecline,
}: FriendRequestRowProps) {
  return (
    <div className="flex items-center gap-3 rounded-[20px] bg-surface p-4">
      <UserAvatar
        displayName={displayName}
        avatarUrl={avatarUrl}
        isPremium={isPremium}
        size="lg"
      />

      <div className="min-w-0 flex-1">
        <p className="truncate font-bold text-foreground">{displayName}</p>
        <p className="text-xs text-text2">{subtitle}</p>
      </div>

      <div className="flex shrink-0 gap-2">
        <Button
          type="button"
          size="icon-tonal"
          variant="soft"
          aria-label={`Accepter ${displayName}`}
          disabled={isResponding}
          onClick={onAccept}
        >
          <Check className="size-4" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="soft"
          className="bg-surface2 text-destructive"
          aria-label={`Refuser ${displayName}`}
          disabled={isResponding}
          onClick={onDecline}
        >
          <X className="size-4" />
        </Button>
      </div>
    </div>
  )
}
