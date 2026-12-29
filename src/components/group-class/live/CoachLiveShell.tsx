import type { ReactNode } from 'react'

import { BackLink } from '@/components/group-class/class-ui'
import { PageHeader } from '@/design-system'

/** Écrans clairs du coach autour du cours : préparation et bilan. */
export function CoachLiveShell({
  sessionId,
  eyebrow,
  title,
  description,
  action,
  children,
}: {
  sessionId: string
  eyebrow: string
  title: string
  description?: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-[1400px] flex-col gap-4 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-6 md:px-8 md:pt-8">
      <BackLink to="/coach/classes/sessions/$sessionId" params={{ sessionId }} label="Séance" />
      <div className="flex items-end justify-between gap-4">
        <PageHeader eyebrow={eyebrow} title={title} description={description} className="min-w-0" />
        {action ? <div className="hidden shrink-0 md:block">{action}</div> : null}
      </div>
      {children}
      {action ? (
        <div className="sticky bottom-0 z-10 -mx-4 mt-auto bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
          {action}
        </div>
      ) : null}
    </main>
  )
}
