import type { ReactNode } from 'react'

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { cn } from '@/lib/utils'

type ProgramBuilderSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  /** Keep the title for screen readers only (content renders its own heading). */
  hideHeader?: boolean
  children: ReactNode
}

/**
 * Bottom sheet used by the program builder below `lg` (one panel at a time,
 * rule 31). Swipe-to-close stays on the handle; the body scrolls freely.
 */
export function ProgramBuilderSheet({
  open,
  onOpenChange,
  title,
  description,
  hideHeader = false,
  children,
}: ProgramBuilderSheetProps) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        className={cn(
          'h-[92dvh] rounded-t-[28px] bg-surface',
          'data-[vaul-drawer-direction=bottom]:mt-0 data-[vaul-drawer-direction=bottom]:max-h-[92dvh]',
          'data-[vaul-drawer-direction=bottom]:rounded-t-[28px] data-[vaul-drawer-direction=bottom]:border-t-0',
        )}
      >
        <DrawerHeader className={cn('shrink-0 px-5 pb-2 pt-3 text-left', hideHeader && 'sr-only')}>
          <DrawerTitle className="text-xl font-bold text-text">{title}</DrawerTitle>
          {description ? (
            <DrawerDescription className="text-[13px] text-text2">{description}</DrawerDescription>
          ) : null}
        </DrawerHeader>
        <div
          data-vaul-no-drag
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2"
        >
          {children}
        </div>
      </DrawerContent>
    </Drawer>
  )
}
