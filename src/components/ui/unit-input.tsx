import * as React from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type UnitInputProps = React.ComponentProps<"input"> & {
  /** Texte secondaire affiché à droite du champ (ex. « g / 100 g »). */
  unit?: string;
  /** Contenu à droite après l'unité (ex. icône d'alerte). */
  trailing?: React.ReactNode;
  wrapperClassName?: string;
};

/** Champ maquette : 52 px, r16, contour line-strong, fond surface, unité text2 à droite. */
function UnitInput({ unit, trailing, wrapperClassName, className, ...props }: UnitInputProps) {
  return (
    <div
      className={cn(
        "flex min-h-[52px] items-center gap-2 rounded-2xl border border-line-strong bg-surface px-4",
        "focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-focus",
        "has-[[aria-invalid=true]]:border-destructive",
        wrapperClassName,
      )}
    >
      <Input
        className={cn(
          "h-auto min-h-0 flex-1 rounded-none border-0 bg-transparent p-0 text-base font-normal focus-visible:outline-none",
          className,
        )}
        {...props}
      />
      {unit ? <span className="shrink-0 text-sm text-text2">{unit}</span> : null}
      {trailing}
    </div>
  );
}

export { UnitInput };
