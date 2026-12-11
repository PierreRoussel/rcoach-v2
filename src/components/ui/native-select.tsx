import * as React from 'react'

import { cn } from '@/lib/utils'

/** Native select; Android option contrast is handled in base.css. */
function NativeSelect({
  className,
  ...props
}: React.ComponentProps<'select'>) {
  return (
    <select
      data-slot="native-select"
      className={cn(
        'flex h-9 w-full min-w-0 rounded-xl border border-line-strong bg-input-background px-3 text-sm text-foreground outline-none transition-[background-color,border-color]',
        'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus',
        'disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  )
}

export { NativeSelect }
