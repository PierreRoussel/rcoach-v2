import { Link, type LinkProps } from '@tanstack/react-router'
import { ArrowLeft, Lock } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'

export function CycleHeader({ title, back, action }: { title: string; back: LinkProps['to']; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Button variant="ghost" size="icon" className="bg-surface" aria-label="Retour" asChild>
        <Link to={back}><ArrowLeft className="size-5" strokeWidth={1.75} aria-hidden /></Link>
      </Button>
      <div className="min-w-0 flex-1">
        <h1 className="m-0 text-2xl leading-tight font-bold tracking-[-0.01em]">{title}</h1>
        <p className="m-0 flex items-center gap-1.5 text-[13px] text-text2">
          <Lock className="size-3.5 text-sage" strokeWidth={2} aria-hidden /> Sur ce téléphone seulement
        </p>
      </div>
      {action}
    </div>
  )
}
