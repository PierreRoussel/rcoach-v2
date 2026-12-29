import { Home, LayoutList, ListOrdered, Menu, SlidersHorizontal, Smartphone, Trash2, CircleCheckBig, Volume2 } from 'lucide-react'

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { SessionView } from '@/lib/workout/session-view'

type SessionMenuProps = {
  view: SessionView
  disabled?: boolean
  onViewChange: (view: SessionView) => void
  voice: boolean
  /** Absent quand l'appareil n'a pas de voix. */
  onVoiceChange?: (enabled: boolean) => void
  onAdjust?: () => void
  onOpenList?: () => void
  onHome: () => void
  onFinish?: () => void
  onCancel: () => void
}

const item = 'min-h-11 text-[15px]'

/** Menu de séance, commun aux deux vues. */
export function SessionMenu({ view, disabled, onViewChange, voice, onVoiceChange, onAdjust, onOpenList, onHome, onFinish, onCancel }: SessionMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label="Menu de la séance"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-foreground outline-none transition-transform active:scale-[0.97] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus disabled:opacity-50 motion-reduce:active:scale-100"
        >
          <Menu className="size-5" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="text-xs text-text2">Affichage</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={view} onValueChange={(next) => onViewChange(next as SessionView)}>
          <DropdownMenuRadioItem value="simple" className={item}>
            <Smartphone className="size-4" aria-hidden />
            Vue simplifiée
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="full" className={item}>
            <LayoutList className="size-4" aria-hidden />
            Vue complète
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        {onVoiceChange ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem checked={voice} onCheckedChange={onVoiceChange} className={item}>
              <Volume2 className="size-4" aria-hidden />
              Annonces vocales
            </DropdownMenuCheckboxItem>
          </>
        ) : null}
        <DropdownMenuSeparator />
        {onOpenList ? (
          <DropdownMenuItem className={item} onClick={onOpenList}>
            <ListOrdered className="size-4" aria-hidden />
            Tous les exercices
          </DropdownMenuItem>
        ) : null}
        {onAdjust ? (
          <DropdownMenuItem className={item} onClick={onAdjust}>
            <SlidersHorizontal className="size-4" aria-hidden />
            Ajuster la séance
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem className={item} onClick={onHome}>
          <Home className="size-4" aria-hidden />
          Accueil
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {onFinish ? (
          <DropdownMenuItem className={item} onClick={onFinish}>
            <CircleCheckBig className="size-4" aria-hidden />
            Terminer la séance
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem variant="destructive" className={item} onClick={onCancel}>
          <Trash2 className="size-4" aria-hidden />
          Abandonner la séance
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
