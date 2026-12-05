import {
  AUTH_MARKETING_CONTENT,
  type AuthMarketingVariant,
} from '@/lib/auth/marketing'
import { cn } from '@/lib/utils'

type AuthMarketingHeroProps = {
  variant: AuthMarketingVariant
  className?: string
}

/** En-tête de marque centré (maquettes Connexion / Inscription) — médaillon + logo, pas d’illustration app. */
export function AuthMarketingHero({ variant, className }: AuthMarketingHeroProps) {
  const content = AUTH_MARKETING_CONTENT[variant]

  return (
    <div
      className={cn(
        'flex flex-col items-center gap-2.5 px-7 pb-7 pt-14 text-center',
        className,
      )}
    >
      <div
        className="flex size-14 items-center justify-center overflow-hidden rounded-full bg-surface2"
        aria-hidden
      >
        <img
          src="/logo.png"
          alt=""
          width={36}
          height={36}
          className="size-9 object-contain"
        />
      </div>

      <p className="mt-1.5 text-xs font-semibold tracking-[0.12em] text-brand-accent">
        {content.eyebrow}
      </p>
      <h1 className="m-0 max-w-[18rem] text-[28px] font-bold leading-[1.15] tracking-[-0.01em] text-foreground">
        {content.headline}
      </h1>
      <p className="m-0 max-w-xs text-sm leading-[1.45] text-text2">{content.description}</p>
    </div>
  )
}
