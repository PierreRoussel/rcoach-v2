import { useState } from 'react'
import { X } from 'lucide-react'

import { CARD, Notice, SwitchRow } from '@/components/group-class/class-ui'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useGroupClassAdminAccess } from '@/hooks/useCoachGroupClasses'
import { describeCoachError } from '@/lib/group-class/errors'

/** Ouverture progressive des cours collectifs : quelques coachs d'abord, puis tous. */
export function AdminGroupClassAccessCard() {
  const { query, update } = useGroupClassAdminAccess(true)
  const [email, setEmail] = useState('')
  const settings = query.data
  const error = update.error ?? query.error

  return (
    <section className={CARD} data-testid="admin-group-class-access">
      <div>
        <h2 className="text-base font-bold">Cours collectifs</h2>
        <p className="text-[13px] text-text2">
          Un coach sans accès voit la page Cours, sans pouvoir publier. Les administrateurs publient toujours.
        </p>
      </div>
      {settings ? (
        <>
          <SwitchRow
            id="group-class-open"
            label="Ouvert à tous les coachs"
            checked={settings.open_to_all}
            disabled={update.isPending}
            onChange={(openToAll) => update.mutate({ openToAll })}
          />
          {settings.open_to_all ? null : (
            <>
              {settings.pilots.length > 0 ? (
                <ul aria-label="Coachs pilotes">
                  {settings.pilots.map((pilot) => (
                    <li key={pilot.email} className="flex min-h-14 items-center gap-3 border-t border-line">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-bold">{pilot.name}</span>
                        <span className="block truncate text-[13px] text-text2">{pilot.email}</span>
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="bg-transparent"
                        aria-label={`Retirer l’accès de ${pilot.name}`}
                        disabled={update.isPending}
                        onClick={() => update.mutate({ email: pilot.email, allowed: false })}
                      >
                        <X className="size-[18px]" aria-hidden />
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-text2">Aucun coach pilote pour l’instant.</p>
              )}
              <form
                className="flex flex-col gap-2 sm:flex-row"
                onSubmit={(event) => {
                  event.preventDefault()
                  update.mutate(
                    { email: email.trim(), allowed: true },
                    { onSuccess: () => setEmail('') },
                  )
                }}
              >
                <Input
                  type="email"
                  required
                  value={email}
                  aria-label="Email du coach"
                  placeholder="Email du coach"
                  onChange={(event) => setEmail(event.target.value)}
                />
                <Button type="submit" variant="tonal" className="h-[52px] shrink-0 px-6" disabled={update.isPending}>
                  Donner l’accès
                </Button>
              </form>
            </>
          )}
        </>
      ) : null}
      {error ? (
        <Notice role="alert" tone="warning">
          {describeCoachError(error)}
        </Notice>
      ) : null}
    </section>
  )
}
