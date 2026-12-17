import { cn } from '@/lib/utils'

/** Micro-célébration : cercle + coche qui se dessinent (statique en reduced-motion). */
export function DrawCheck({ className }: { className?: string }) {
  return (
    <div
      className={cn('grid size-16 place-items-center rounded-full bg-soft-secondary', className)}
      aria-hidden
    >
      <svg
        viewBox="0 0 40 40"
        className="size-8 text-sage"
        fill="none"
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle className="ob-draw-circle" cx="20" cy="20" r="18" strokeWidth={2} opacity={0.35} />
        <path className="ob-draw-path" d="M12.5 20.5l5 5 10-11" />
      </svg>
    </div>
  )
}
