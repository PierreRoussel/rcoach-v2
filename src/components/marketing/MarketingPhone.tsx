import { cn } from '@/lib/utils'

type MarketingPhoneProps = {
  src: string
  alt: string
  className?: string
  /** Perspective tilt / float variant */
  pose?: 'hero' | 'left' | 'mid' | 'right'
  priority?: boolean
}

export function MarketingPhone({
  src,
  alt,
  className,
  pose = 'hero',
  priority = false,
}: MarketingPhoneProps) {
  return (
    <div className={cn('marketing-phone-stage mx-auto w-full', className)}>
      <div
        className={cn(
          'marketing-phone-shell',
          pose === 'hero' && 'marketing-phone-shell--hero',
          pose === 'left' && 'marketing-phone-shell--left',
          pose === 'mid' && 'marketing-phone-shell--mid',
          pose === 'right' && 'marketing-phone-shell--right',
        )}
      >
        <div className="marketing-phone-frame">
          <img
            src={src}
            alt={alt}
            width={1080}
            height={1920}
            decoding="async"
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
          />
        </div>
      </div>
    </div>
  )
}
