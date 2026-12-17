import {
  Activity,
  Building2,
  Dumbbell,
  Heart,
  Medal,
  Plus,
  Footprints,
  Scale,
  Sprout,
  Stethoscope,
  Timer,
  Trophy,
  UserRound,
  Zap,
} from 'lucide-react'
import { type KeyboardEvent, type ReactNode } from 'react'

import { Input } from '@/components/ui/input'
import { ChoiceCard, ChoiceChip } from '@/design-system'
import {
  ACQUISITION_CHANNELS,
  CLIENT_RANGES,
  COACH_TYPES,
  CURRENT_TOOLS,
  DELIVERY_FORMATS,
  MAX_SPECIALTIES,
  SPECIALTIES,
  TEXT_MAX,
  toggleSingle,
  toggleSpecialty,
  toggleTool,
  type OnboardingAnswers,
} from '@/lib/coach/coach-onboarding'
import { cn } from '@/lib/utils'

const SPECIALTY_ICONS = {
  prep: Zap,
  force: Dumbbell,
  recompo: Scale,
  running: Footprints,
  hiit: Timer,
  sante: Heart,
  reath: Activity,
  club: Trophy,
  autre: Plus,
} as const

const TYPE_ICONS = {
  indep: UserRound,
  salle: Building2,
  prep: Medal,
  sante: Stethoscope,
  lance: Sprout,
} as const

type FieldProps = {
  answers: OnboardingAnswers
  update: (patch: Partial<OnboardingAnswers>) => void
  onError?: (message: string | null) => void
}

/** Flèches : focus sur le choix voisin du groupe (radiogroup / group de checkbox). */
function moveFocus(event: KeyboardEvent<HTMLElement>) {
  const keys = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight']
  if (!keys.includes(event.key)) return
  const items = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"],[role="checkbox"]'),
  )
  const index = items.indexOf(document.activeElement as HTMLElement)
  if (index < 0) return
  const delta = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1
  items[(index + delta + items.length) % items.length]?.focus()
  event.preventDefault()
}

export function ChoiceGroup({
  kind,
  label,
  className,
  children,
}: {
  kind: 'radio' | 'checkbox'
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <div
      role={kind === 'radio' ? 'radiogroup' : 'group'}
      aria-label={label}
      onKeyDown={moveFocus}
      className={className}
    >
      {children}
    </div>
  )
}

export function FieldLabel({
  children,
  aside,
  htmlFor,
  id,
}: {
  children: ReactNode
  aside?: ReactNode
  htmlFor?: string
  id?: string
}) {
  const Comp = htmlFor ? 'label' : 'div'
  return (
    <div className="mb-2.5 flex items-baseline justify-between gap-3">
      <Comp id={id} htmlFor={htmlFor} className="text-sm font-bold text-foreground">
        {children}
      </Comp>
      {aside ? <span className="text-[13px] font-medium text-text3">{aside}</span> : null}
    </div>
  )
}

const inputClass =
  'h-14 rounded-2xl border-[1.5px] border-line px-[18px] text-[17px] placeholder:text-text3'

function Reveal({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        'col-span-full grid transition-[grid-template-rows,opacity,margin] duration-260 ease-[cubic-bezier(0.22,1,0.36,1)]',
        open ? 'mt-0.5 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
      )}
      aria-hidden={!open}
    >
      <div className="overflow-hidden p-1">{children}</div>
    </div>
  )
}

export function IdentityFields({ answers, update, invalid }: FieldProps & { invalid?: boolean }) {
  return (
    <div className="space-y-[18px]">
      <div>
        <FieldLabel htmlFor="ob-display-name">Nom affiché</FieldLabel>
        <Input
          id="ob-display-name"
          className={inputClass}
          value={answers.displayName}
          maxLength={TEXT_MAX}
          autoComplete="name"
          placeholder="Prénom Nom"
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? 'ob-error' : undefined}
          onChange={(e) => update({ displayName: e.target.value })}
        />
      </div>
      <div>
        <FieldLabel htmlFor="ob-business" aside="Facultatif">
          Nom de votre structure
        </FieldLabel>
        <Input
          id="ob-business"
          className={inputClass}
          value={answers.businessName}
          maxLength={TEXT_MAX}
          autoComplete="organization"
          placeholder="Ex. Studio Kinetic"
          onChange={(e) => update({ businessName: e.target.value })}
        />
      </div>
    </div>
  )
}

export function SpecialtyField({ answers, update, onError, shortcuts }: FieldProps & { shortcuts?: boolean }) {
  return (
    <div>
      <div className="mb-2.5 flex justify-end">
        <span className="text-[13px] font-semibold text-text3 tabular-nums" aria-live="polite">
          <b className="text-foreground">{answers.specialties.length}</b> / {MAX_SPECIALTIES} sélectionnés
        </span>
      </div>
      <ChoiceGroup kind="checkbox" label="Spécialités" className="grid gap-2 sm:grid-cols-2 sm:gap-2.5">
        {SPECIALTIES.map((item, index) => (
          <ChoiceCard
            key={item.id}
            role="checkbox"
            label={item.label}
            icon={SPECIALTY_ICONS[item.id]}
            shortcut={shortcuts ? index + 1 : undefined}
            selected={answers.specialties.includes(item.id)}
            onToggle={() => {
              const result = toggleSpecialty(answers.specialties, item.id)
              update({ specialties: result.value })
              onError?.(result.error)
            }}
          />
        ))}
        <Reveal open={answers.specialties.includes('autre')}>
          <Input
            className={inputClass}
            aria-label="Précisez votre spécialité"
            placeholder="Précisez votre spécialité"
            maxLength={TEXT_MAX}
            tabIndex={answers.specialties.includes('autre') ? 0 : -1}
            value={answers.specialtyOther}
            onChange={(e) => update({ specialtyOther: e.target.value })}
          />
        </Reveal>
      </ChoiceGroup>
    </div>
  )
}

export function CoachTypeField({ answers, update, shortcuts }: FieldProps & { shortcuts?: boolean }) {
  return (
    <ChoiceGroup kind="radio" label="Type de coach" className="grid gap-2 sm:gap-2.5">
      {COACH_TYPES.map((item, index) => (
        <ChoiceCard
          key={item.id}
          role="radio"
          label={item.label}
          hint={item.hint}
          icon={TYPE_ICONS[item.id]}
          shortcut={shortcuts ? index + 1 : undefined}
          selected={answers.coachType === item.id}
          onToggle={() => update({ coachType: toggleSingle(answers.coachType, item.id) })}
        />
      ))}
    </ChoiceGroup>
  )
}

export function DeliveryField({ answers, update }: FieldProps) {
  return (
    <div>
      <FieldLabel id="ob-delivery-label">Vous suivez vos clients…</FieldLabel>
      <ChoiceGroup kind="radio" label="Format de suivi" className="grid grid-cols-3 gap-2">
        {DELIVERY_FORMATS.map((item) => (
          <ChoiceChip
            key={item.id}
            role="radio"
            label={item.label}
            className="px-1.5 text-sm sm:px-[18px] sm:text-[15px]"
            selected={answers.deliveryFormat === item.id}
            onToggle={() => update({ deliveryFormat: toggleSingle(answers.deliveryFormat, item.id) })}
          />
        ))}
      </ChoiceGroup>
    </div>
  )
}

export function ActivityFields({ answers, update }: FieldProps) {
  return (
    <div className="space-y-6 sm:space-y-[30px]">
      <div>
        <FieldLabel>Clients suivis par mois</FieldLabel>
        <ChoiceGroup kind="radio" label="Clients par mois" className="flex flex-wrap gap-2">
          {CLIENT_RANGES.map((item) => (
            <ChoiceChip
              key={item.id}
              role="radio"
              label={item.label}
              selected={answers.monthlyClients === item.id}
              onToggle={() => update({ monthlyClients: toggleSingle(answers.monthlyClients, item.id) })}
            />
          ))}
        </ChoiceGroup>
      </div>
      <div>
        <FieldLabel aside="Plusieurs choix possibles">Vous utilisez aujourd’hui</FieldLabel>
        <ChoiceGroup kind="checkbox" label="Outils actuels" className="flex flex-wrap gap-2">
          {CURRENT_TOOLS.map((item) => (
            <ChoiceChip
              key={item.id}
              role="checkbox"
              label={item.label}
              selected={answers.tools.includes(item.id)}
              onToggle={() => update({ tools: toggleTool(answers.tools, item.id) })}
            />
          ))}
        </ChoiceGroup>
      </div>
    </div>
  )
}

export function ChannelField({ answers, update, shortcuts }: FieldProps & { shortcuts?: boolean }) {
  return (
    <ChoiceGroup kind="radio" label="Canal de découverte" className="grid gap-2 sm:grid-cols-2 sm:gap-2.5">
      {ACQUISITION_CHANNELS.map((item, index) => (
        <ChoiceCard
          key={item.id}
          role="radio"
          label={item.label}
          shortcut={shortcuts ? index + 1 : undefined}
          selected={answers.channel === item.id}
          onToggle={() => update({ channel: toggleSingle(answers.channel, item.id) })}
        />
      ))}
      <Reveal open={answers.channel === 'autre'}>
        <Input
          className={inputClass}
          aria-label="Précisez"
          placeholder="Dites-nous en un mot"
          maxLength={TEXT_MAX}
          tabIndex={answers.channel === 'autre' ? 0 : -1}
          value={answers.channelOther}
          onChange={(e) => update({ channelOther: e.target.value })}
        />
      </Reveal>
    </ChoiceGroup>
  )
}
