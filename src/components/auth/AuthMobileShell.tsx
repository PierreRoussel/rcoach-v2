import type { ReactNode } from 'react'

import { AuthMarketingHero } from '@/components/auth/AuthMarketingHero'
import {
  AUTH_MARKETING_CONTENT,
  type AuthMarketingVariant,
} from '@/lib/auth/marketing'
import { cn } from '@/lib/utils'

type AuthMobileShellProps = {
  variant?: AuthMarketingVariant
  title?: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  className?: string
}

export function AuthMobileShell({
  variant = 'recovery',
  title,
  description,
  children,
  footer,
  className,
}: AuthMobileShellProps) {
  const marketing = AUTH_MARKETING_CONTENT[variant]
  const sheetTitle = title ?? marketing.sheetTitle
  const sheetDescription = description

  return (
    <div className="flex min-h-svh flex-col bg-bg text-foreground">
      <AuthMarketingHero variant={variant} />

      <main
        className={cn(
          'mt-auto flex flex-1 flex-col gap-4 rounded-t-[28px] bg-surface px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-7',
          className,
        )}
      >
        <div className="space-y-1">
          <h2 className="m-0 text-xl font-bold text-foreground">{sheetTitle}</h2>
          {sheetDescription ? (
            <p className="text-sm text-text2">{sheetDescription}</p>
          ) : null}
        </div>

        {children}
        {footer ? <div className="mt-1">{footer}</div> : null}
      </main>
    </div>
  )
}
