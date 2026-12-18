import { Link } from '@tanstack/react-router'
import { Check, ChevronsUpDown, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export type CoachClientOption = {
  id: string
  athleteId: string
  label: string
  secondary?: string | null
  /** Client actif sans compte athlète lié : visible mais non sélectionnable. */
  disabledReason?: string | null
}

type CoachClientComboboxProps = {
  clients: CoachClientOption[]
  value: string
  onChange: (athleteId: string) => void
  placeholder?: string
  emptyLabel?: string
  id?: string
}

export function CoachClientCombobox({
  clients,
  value,
  onChange,
  placeholder = 'Rechercher un client…',
  emptyLabel = 'Aucun client actif',
  id,
}: CoachClientComboboxProps) {
  const [open, setOpen] = useState(false)

  const selected = useMemo(
    () => clients.find((client) => Boolean(value) && client.athleteId === value) ?? null,
    [clients, value],
  )

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="soft"
          role="combobox"
          aria-expanded={open}
          aria-label="Client"
          className="h-12 w-full justify-between rounded-xl px-3 font-normal"
        >
          <span className={cn('truncate', !selected && 'text-text2')}>
            {selected?.label ?? 'Sélectionner un client…'}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[var(--radix-popover-trigger-width)] rounded-[16px] border-0 bg-surface p-0 shadow-none"
        align="start"
      >
        <Command className="rounded-[16px] bg-surface">
          <CommandInput placeholder={placeholder} />
          <CommandList>
            <CommandEmpty>
              {clients.length === 0 ? (
                // Aucun client du tout : le programme reste un brouillon, attribuable plus tard.
                <span className="flex flex-col items-center gap-2 px-3 text-text2" data-testid="coach-client-combobox-none">
                  <span>
                    Aucun client actif pour l’instant. Publiez le programme sans client : il restera
                    en brouillon, à attribuer dès qu’un client vous aura rejoint.
                  </span>
                  <Button variant="tonal" size="sm" asChild>
                    <Link to="/coach/clients">
                      <UserPlus className="size-4" />
                      Inviter un client
                    </Link>
                  </Button>
                </span>
              ) : (
                emptyLabel
              )}
            </CommandEmpty>
            <CommandGroup>
              {clients.map((client) => (
                <CommandItem
                  key={client.id}
                  value={`${client.label} ${client.secondary ?? ''} ${client.id}`}
                  disabled={Boolean(client.disabledReason)}
                  onSelect={() => {
                    if (client.disabledReason) return
                    // Re-sélectionner le client actif le retire (client optionnel).
                    onChange(value === client.athleteId ? '' : client.athleteId)
                    setOpen(false)
                  }}
                  className="gap-2 rounded-[12px]"
                >
                  <Check
                    className={cn(
                      'size-4 shrink-0',
                      value && value === client.athleteId ? 'opacity-100' : 'opacity-0',
                    )}
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-text">
                      {client.label}
                    </span>
                    {client.secondary || client.disabledReason ? (
                      <span className="block truncate text-[13px] text-text2">
                        {client.disabledReason ?? client.secondary}
                      </span>
                    ) : null}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
