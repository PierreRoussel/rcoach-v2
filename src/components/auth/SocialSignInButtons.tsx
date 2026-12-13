import { Capacitor } from '@capacitor/core'

import { AppleSignInButton } from '@/components/auth/AppleSignInButton'
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton'
import { cn } from '@/lib/utils'

type SocialSignInButtonsProps = {
  className?: string
  disabled?: boolean
}

export function SocialSignInButtons({
  className,
  disabled = false,
}: SocialSignInButtonsProps) {
  const appleFirst = Capacitor.getPlatform() === 'ios'

  return (
    <div className={cn('space-y-3', className)}>
      {appleFirst ? (
        <>
          <AppleSignInButton disabled={disabled} />
          <GoogleSignInButton disabled={disabled} showDivider={false} />
        </>
      ) : (
        <>
          <GoogleSignInButton disabled={disabled} showDivider={false} />
          <AppleSignInButton disabled={disabled} />
        </>
      )}
      <div className="flex items-center gap-3 text-[13px] text-text2">
        <span className="h-px flex-1 bg-line" aria-hidden />
        <span>ou</span>
        <span className="h-px flex-1 bg-line" aria-hidden />
      </div>
    </div>
  )
}
