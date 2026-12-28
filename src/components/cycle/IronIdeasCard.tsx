import { Link } from '@tanstack/react-router'
import { X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { setPrivate } from '@/lib/cycle/private-store'
import { useCycleView } from '@/lib/cycle/view'
import { getMealTypeForNow } from '@/lib/nutrition/meal-for-time'

const FOODS = ['Lentilles', 'Pois chiches', 'Tofu', 'Bœuf', 'Moules']

export function IronIdeasCard({ date }: { date: string }) {
  const { visible, heavy, today, ironHiddenOn } = useCycleView()
  if (!visible || !heavy || ironHiddenOn === today) return null
  return (
    <section className="flex flex-col gap-3 rounded-[20px] bg-surface p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="m-0 text-base font-bold">Idées riches en fer</h2>
          <p className="mt-1 mb-0 text-sm leading-[1.45] text-text2">
            Un fruit riche en vitamine C aide à l’absorber. Le thé la réduit.
          </p>
        </div>
        <Button size="icon-tonal" variant="ghost" className="-mt-1 -mr-1 text-foreground" aria-label="Masquer cette carte" onClick={() => void setPrivate({ ironHiddenOn: today })}>
          <X className="size-5" strokeWidth={1.75} />
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {FOODS.map((food) => (
          <Link key={food} to="/app/diet/add" search={{ date, mealType: getMealTypeForNow(), q: food }} className="inline-flex min-h-11 items-center rounded-full bg-surface2 px-4 text-sm font-semibold text-foreground no-underline">
            {food}
          </Link>
        ))}
      </div>
      <p className="m-0 text-xs text-text2">Ne convient pas en cas d’excès de fer connu.</p>
    </section>
  )
}
