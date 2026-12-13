import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form'
import { redirectToAppleSignIn } from '@/lib/auth/pkce-flow'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { cn } from '@/lib/utils'

function AppleIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={cn('size-5', className)}
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        fill="currentColor"
        d="M16.37 12.55c-.03-2.16 1.76-3.2 1.84-3.25-1.01-1.47-2.58-1.67-3.13-1.69-1.33-.14-2.6.78-3.28.78-.69 0-1.74-.76-2.87-.74-1.47.02-2.83.86-3.59 2.18-1.54 2.66-.39 6.59 1.1 8.75.73 1.06 1.6 2.24 2.73 2.2 1.1-.05 1.52-.71 2.85-.71 1.32 0 1.7.71 2.86.69 1.18-.02 1.93-1.08 2.65-2.14.84-1.22 1.18-2.41 1.2-2.47-.03-.01-2.29-.88-2.32-3.48zM14.5 6.4c.6-.73 1.01-1.75.9-2.77-.87.04-1.93.58-2.55 1.3-.56.65-1.05 1.7-.92 2.7.97.08 1.97-.49 2.57-1.23z"
      />
    </svg>
  )
}

type AppleSignInButtonProps = {
  className?: string
  disabled?: boolean
}

export function AppleSignInButton({
  className,
  disabled = false,
}: AppleSignInButtonProps) {
  const { nhost } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleClick() {
    setError(null)
    setIsSubmitting(true)

    try {
      await redirectToAppleSignIn(nhost)
    } catch (caught) {
      const fallback = 'Connexion Apple impossible. Réessayez plus tard.'
      const message =
        caught instanceof Error && caught.message.trim().length > 0
          ? caught.message
          : fallback
      if (import.meta.env.DEV) {
        console.error('[OAuth] Apple sign-in failed', caught)
      }
      setError(message.length <= 160 ? message : fallback)
      setIsSubmitting(false)
    }
  }

  return (
    <div className={cn('space-y-4', className)}>
      <Button
        type="button"
        variant="tonal"
        className="min-h-[52px] w-full rounded-[26px] bg-foreground text-[15px] font-semibold text-background hover:bg-foreground/90"
        disabled={isSubmitting || disabled}
        onClick={() => void handleClick()}
      >
        <AppleIcon />
        {isSubmitting ? 'Redirection...' : 'Continuer avec Apple'}
      </Button>
      {error ? <FormMessage>{error}</FormMessage> : null}
    </div>
  )
}
