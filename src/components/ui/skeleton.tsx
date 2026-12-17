import { cn } from "@/lib/utils";

/**
 * Bloc de chargement neutre (rule 35/36 : pas d'effet décoratif en couleur de marque).
 * Sur un fond déjà `surface2`, surcharger avec `bg-line`.
 */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn(
        "bg-surface2 animate-pulse rounded-md motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
