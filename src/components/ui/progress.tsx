

import * as React from "react";
import * as ProgressPrimitive from "@radix-ui/react-progress";

import { cn } from "@/lib/utils";

// Jauge : piste `surface2`, remplissage `accent-ui` (≥ 3:1 sur bg / surface / surface2 dans les deux
// thèmes et pour chaque accent, cf. contrast-guard.test.ts). Jamais le champagne CTA `primary`.

function Progress({
  className,
  indicatorClassName,
  trackStyle,
  indicatorStyle,
  value,
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Root> & {
  indicatorClassName?: string
  trackStyle?: React.CSSProperties
  indicatorStyle?: React.CSSProperties
}) {
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      className={cn(
        "bg-surface2 relative h-2 w-full overflow-hidden rounded-full",
        className,
      )}
      style={trackStyle}
      value={value}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className={cn("bg-accent-ui h-full w-full flex-1 transition-all", indicatorClassName)}
        style={{
          ...indicatorStyle,
          transform: `translateX(-${100 - (value || 0)}%)`,
        }}
      />
    </ProgressPrimitive.Root>
  );
}

export { Progress };
