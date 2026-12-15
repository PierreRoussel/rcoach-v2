import { useTheme } from '@/design-system'
import { MARKETING_PHONE_SHOTS, marketingPhoneShotSrc } from '@/lib/seo/site'
import { cn } from '@/lib/utils'

type AppScreenshotProps = {
  /** Index dans {@link MARKETING_PHONE_SHOTS} (0–3). */
  shot?: number
  /** Image personnalisée (prioritaire sur `shot`). */
  src?: string
  alt: string
  caption?: string
  className?: string
}

export function AppScreenshot({ shot = 0, src, alt, caption, className }: AppScreenshotProps) {
  const { colorMode } = useTheme()
  const fallback = MARKETING_PHONE_SHOTS[shot] ?? MARKETING_PHONE_SHOTS[0]
  const imageSrc = src ?? marketingPhoneShotSrc(fallback, colorMode)
  const imageAlt = alt || fallback.alt

  return (
    <figure
      className={cn(
        'not-prose my-8 flex flex-col items-center gap-3 rounded-2xl bg-surface2 px-4 py-6',
        className,
      )}
    >
      <img
        src={imageSrc}
        alt={imageAlt}
        width={280}
        height={560}
        loading="lazy"
        decoding="async"
        className="mx-auto h-auto w-full max-w-[280px] rounded-xl"
      />
      {caption ? (
        <figcaption className="max-w-md text-center text-sm text-muted-foreground">{caption}</figcaption>
      ) : null}
    </figure>
  )
}