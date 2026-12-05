import { cn } from '@/lib/utils'

type PageHeaderProps = {
  eyebrow?: string
  title: string
  description?: string
  className?: string
}

export function PageHeader({
  eyebrow,
  title,
  description,
  className,
}: PageHeaderProps) {
  return (
    <div className={cn('space-y-1', className)}>
      {eyebrow ? (
        <p className="text-xs font-semibold tracking-[0.12em] text-brand-accent uppercase">
          {eyebrow}
        </p>
      ) : null}
      <h1 className="text-[28px] leading-[1.15] font-bold tracking-[-0.01em] text-foreground">
        {title}
      </h1>
      {description ? (
        <p className="text-sm leading-relaxed text-text2">
          {description}
        </p>
      ) : null}
    </div>
  )
}
