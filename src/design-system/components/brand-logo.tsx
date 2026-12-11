import { cn } from '@/lib/utils'

/**
 * Logos vectoriels générés par `npm run generate:brand-assets` (carré plein, arrondi en CSS).
 * Crème en thème clair, Obsidienne en thème sombre (classe `.dark` sur la racine).
 */
const BRAND_LOGOS = [
  { src: '/logo-light.svg', visibility: 'block [.dark_&]:hidden' },
  { src: '/logo.svg', visibility: 'hidden [.dark_&]:block' },
] as const

type BrandLogoProps = {
  compact?: boolean
  className?: string
  imageClassName?: string
}

export function BrandLogo({ compact = false, className, imageClassName }: BrandLogoProps) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      {BRAND_LOGOS.map(({ src, visibility }) => (
        <img
          key={src}
          src={src}
          alt="RCoach"
          width={32}
          height={32}
          className={cn('size-8 shrink-0 rounded-xl object-cover', visibility, imageClassName)}
        />
      ))}
      {!compact ? (
        <div>
          <div className="font-display text-base leading-none font-black text-foreground">
            RCoach
          </div>
          <div className="font-data text-[10px] tracking-widest text-muted-foreground uppercase">
            Sport & nutrition
          </div>
        </div>
      ) : null}
    </div>
  )
}
