import { Search } from 'lucide-react'
import { useRef, useState } from 'react'

import { FoodSearchList } from '@/components/nutrition/FoodSearchList'
import { FullPageDialog } from '@/components/ui/full-page-dialog'
import { Input } from '@/components/ui/input'
import { useFoodSearch, type FoodSearchResult } from '@/hooks/useFoodSearch'

type AiMealFoodSearchSheetProps = {
  open: boolean
  initialQuery: string
  onOpenChange: (open: boolean) => void
  onSelect: (result: FoodSearchResult) => void
}

/** Recherche catalogue pour remplacer l'aliment proposé (remonté via `key` à chaque ligne). */
export function AiMealFoodSearchSheet({ open, initialQuery, onOpenChange, onSelect }: AiMealFoodSearchSheetProps) {
  const [query, setQuery] = useState(initialQuery)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const { results, isLoading } = useFoodSearch(query, open)

  return (
    <FullPageDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Choisir un aliment"
      closeLabel="Retour"
      initialFocusRef={searchInputRef}
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-text2" aria-hidden />
          <Input
            ref={searchInputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Nom ou marque"
            aria-label="Rechercher un aliment"
            className="pl-[46px] font-normal"
          />
        </div>
        <FoodSearchList
          results={results}
          onSelect={onSelect}
          emptyLabel={isLoading ? 'Recherche en cours…' : 'Aucun résultat pour cette recherche.'}
        />
      </div>
    </FullPageDialog>
  )
}
