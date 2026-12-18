import { Star } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { useFoodFavorites, useFoodFavoriteMutations } from '@/hooks/useFoodFavorites'
import { cn } from '@/lib/utils'
import { vibrateSoftTick } from '@/lib/workout/timer-haptics'

type FoodFavoriteButtonProps = {
  foodId: string
  className?: string
}

export function FoodFavoriteButton({ foodId, className }: FoodFavoriteButtonProps) {
  const { data: favorites = [] } = useFoodFavorites()
  const { toggleFavorite } = useFoodFavoriteMutations()
  const favorite = favorites.find((item) => item.food_id === foodId)
  const isFavorite = Boolean(favorite)

  async function handleToggle() {
    try {
      await toggleFavorite.mutateAsync({ foodId, favoriteId: favorite?.id })
      vibrateSoftTick()
      toast(isFavorite ? 'Retiré des favoris' : 'Ajouté aux favoris', { duration: 2000 })
    } catch {
      toast.error('Favori non enregistré. Réessayez.')
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={cn('shrink-0 rounded-full', className)}
      disabled={toggleFavorite.isPending}
      aria-label={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
      aria-pressed={isFavorite}
      data-testid="food-favorite-button"
      onClick={() => void handleToggle()}
    >
      <Star className={cn('size-4', isFavorite && 'fill-brand-accent text-brand-accent')} />
    </Button>
  )
}
