import { Link, type LinkProps } from '@tanstack/react-router'
import {
  ArrowLeft,
  CalendarDays,
  Info,
  MapPin,
  Minus,
  Plus,
  Radio,
  Signal,
  Video,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'

import { DisplayExerciseName } from '@/components/workout/DisplayExerciseName'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { LEVEL_LABELS, initials, slotDay, slotHours } from '@/lib/group-class/labels'
import { hidesClassPayment } from '@/lib/group-class/payment'
import type { ProgramLine } from '@/lib/group-class/program'
import type { GroupClassLevel } from '@/lib/group-class/types'
import { cn } from '@/lib/utils'

export const CARD = 'flex min-w-0 flex-col gap-3.5 rounded-[20px] bg-surface p-5'

export function BackLink({ label, ...link }: LinkProps & { label: string }) {
  return (
    <Link
      {...link}
      className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus"
    >
      <ArrowLeft className="size-5" strokeWidth={1.75} aria-hidden />
      {label}
    </Link>
  )
}

/** Ligne d'information : icône, texte fort, précision. */
export function InfoRow({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon
  title: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="flex items-start gap-3 text-[15px] leading-snug">
      <Icon className="mt-px size-5 shrink-0 text-accent-ui" strokeWidth={1.75} aria-hidden />
      <div className="min-w-0 flex-1 break-words">
        <p className="font-bold">{title}</p>
        {children ? <div className="text-[13px] text-text2">{children}</div> : null}
      </div>
    </div>
  )
}

const NOTICE_TONES = {
  default: { box: 'bg-surface2', icon: 'text-brand-accent' },
  warning: { box: 'bg-soft-peach', icon: 'text-flame' },
  success: { box: 'bg-soft-secondary', icon: 'text-sage' },
} as const

export function Notice({
  icon: Icon = Info,
  title,
  tone = 'default',
  children,
  role = 'status',
}: {
  icon?: LucideIcon
  title?: ReactNode
  tone?: keyof typeof NOTICE_TONES
  children?: ReactNode
  role?: 'status' | 'alert'
}) {
  return (
    <div role={role} className={cn('flex items-start gap-2.5 rounded-[12px] px-3.5 py-3', NOTICE_TONES[tone].box)}>
      <Icon className={cn('mt-px size-5 shrink-0', NOTICE_TONES[tone].icon)} strokeWidth={1.75} aria-hidden />
      <div className="min-w-0 flex-1 text-sm leading-snug">
        {title ? <p className="font-bold">{title}</p> : null}
        {children ? <div>{children}</div> : null}
      </div>
    </div>
  )
}

export function PersonAvatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-full bg-surface2 text-sm font-bold text-brand-accent',
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}

/** Grande pastille d'état : réservé, publié, en attente, impasse. */
export function StatusHero({
  icon: Icon,
  title,
  children,
  tone = 'success',
}: {
  icon: LucideIcon
  title: string
  children?: ReactNode
  tone?: 'success' | 'neutral'
}) {
  return (
    <div className="flex flex-col items-center gap-2.5 pt-3 pb-1 text-center">
      <span
        className={cn(
          'flex size-[72px] items-center justify-center rounded-full',
          tone === 'success' ? 'bg-soft-secondary text-sage' : 'bg-surface text-accent-ui',
        )}
      >
        <Icon className="size-8" strokeWidth={2} aria-hidden />
      </span>
      <h1 className="text-[28px] leading-[1.15] font-bold tracking-[-0.01em]">{title}</h1>
      {children ? <div className="text-[15px] text-text2">{children}</div> : null}
    </div>
  )
}

/** Écran sans suite possible ici : ce qui se passe, et quoi faire. */
export function DeadEnd({
  icon: Icon,
  eyebrow,
  title,
  children,
}: {
  icon: LucideIcon
  eyebrow?: string
  title: string
  children?: ReactNode
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3.5 px-3 py-10 text-center">
      <span className="flex size-[88px] items-center justify-center rounded-full bg-surface text-accent-ui">
        <Icon className="size-9" strokeWidth={1.5} aria-hidden />
      </span>
      {eyebrow ? (
        <p className="text-xs font-bold tracking-[0.12em] text-brand-accent uppercase">{eyebrow}</p>
      ) : null}
      <h1 className="text-[28px] leading-[1.15] font-bold">{title}</h1>
      {children ? <div className="text-[15px] text-text2">{children}</div> : null}
    </div>
  )
}

type SessionInfo = {
  starts_at: string
  ends_at: string
  time_zone: string
  venue: string
  venue_address: string
  live?: boolean
}

/** Date et lieu d'une séance, barrés si elle est annulée. */
export function SessionInfoRows({
  session,
  online,
  onlineNote,
  cancelled = false,
}: {
  session: SessionInfo
  online: boolean
  onlineNote?: string
  cancelled?: boolean
}) {
  return (
    <>
      <InfoRow
        icon={CalendarDays}
        title={cancelled ? <s>{slotDay(session)}</s> : slotDay(session)}
      >
        {cancelled ? <s>{slotHours(session)}</s> : slotHours(session)}
      </InfoRow>
      {session.venue || session.venue_address ? (
        <InfoRow icon={MapPin} title={session.venue || session.venue_address}>
          {session.venue ? session.venue_address : null}
        </InfoRow>
      ) : null}
      {online ? (
        <InfoRow icon={session.live ? Radio : Video} title={session.live ? 'En direct dans RCoach' : 'En visio'}>
          {onlineNote}
        </InfoRow>
      ) : null}
    </>
  )
}

export function LevelRow({ level }: { level: GroupClassLevel | null }) {
  return level ? <InfoRow icon={Signal} title={LEVEL_LABELS[level]} /> : null
}

/** `direct` : le coach a donné un lien ou une consigne de paiement. */
export function PriceRow({
  price,
  session,
  direct = false,
  required = false,
}: {
  price: string | null
  session: { online: boolean; capacity: number }
  direct?: boolean
  required?: boolean
}) {
  return price && !hidesClassPayment(session) ? (
    <InfoRow icon={Wallet} title={price}>
      {session.online || direct ? 'À régler directement au coach' : 'À régler sur place'}
      {session.online && required ? ', avant le cours' : ''}
    </InfoRow>
  ) : null
}

export function SwitchRow({
  id,
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  id: string
  label: string
  hint?: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}) {
  return (
    <div className="flex min-h-11 items-center gap-3">
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="block text-[15px] font-bold">
          {label}
        </label>
        {hint ? (
          <p id={`${id}-hint`} className="text-[13px] leading-snug text-text2">
            {hint}
          </p>
        ) : null}
      </div>
      <Switch
        id={id}
        className="dark:data-[state=unchecked]:bg-switch-background"
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        aria-describedby={hint ? `${id}-hint` : undefined}
      />
    </div>
  )
}

/** Compteur borné, modifiable au clavier. */
export function NumberStepper({
  id,
  value,
  onChange,
  min,
  max,
  label,
  invalid,
}: {
  id: string
  value: number
  onChange: (value: number) => void
  min: number
  max: number
  label: string
  invalid?: boolean
}) {
  const clamp = (next: number) => Math.min(max, Math.max(min, next))
  return (
    <div
      className={cn(
        'flex h-[52px] items-center rounded-2xl border bg-surface px-1',
        invalid ? 'border-destructive' : 'border-line-strong',
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="bg-transparent"
        aria-label={`${label} : moins`}
        disabled={value <= min}
        onClick={() => onChange(clamp(value - 1))}
      >
        <Minus className="size-[18px]" aria-hidden />
      </Button>
      <input
        id={id}
        inputMode="numeric"
        value={value || ''}
        aria-invalid={invalid || undefined}
        onChange={(event) => onChange(Number(event.target.value.replace(/\D/g, '').slice(0, 3)))}
        onBlur={() => onChange(clamp(value))}
        className="h-11 w-full min-w-0 flex-1 rounded-xl bg-transparent text-center text-base font-bold tabular-nums outline-none focus-visible:outline-3 focus-visible:outline-focus"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="bg-transparent"
        aria-label={`${label} : plus`}
        disabled={value >= max}
        onClick={() => onChange(clamp(value + 1))}
      >
        <Plus className="size-[18px]" aria-hidden />
      </Button>
    </div>
  )
}

/** Contenu prévu par le coach. Jamais présenté comme réalisé. */
export function ProgramCard({ lines, hint }: { lines: ProgramLine[]; hint: string }) {
  if (lines.length === 0) return null
  return (
    <section className={CARD} aria-labelledby="group-class-program">
      <div>
        <h2 id="group-class-program" className="text-base font-bold">
          Au programme
        </h2>
        <p className="text-[13px] text-text2">{hint}</p>
      </div>
      <ul className="flex flex-col gap-2.5">
        {lines.map((line, index) => (
          <li key={index} className="flex items-baseline justify-between gap-3">
            <DisplayExerciseName name={line.name} exerciseId={line.exerciseId} className="min-w-0 text-[15px] font-semibold" />
            <span className="shrink-0 text-sm text-text2">{line.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

