import { Camera } from 'lucide-react'

import { FeedbackMessage } from '@/components/ui/feedback-message'
import { StatCard } from '@/design-system'
import { useAdminMealPhotoUsage } from '@/hooks/useAdminMealPhotoUsage'
import { describeMealPhotoUsage } from '@/lib/admin/meal-photo-usage'

export function AdminMealPhotoUsageCard() {
  const { data, isLoading } = useAdminMealPhotoUsage()
  const summary = data ? describeMealPhotoUsage(data) : null

  return (
    <div className="space-y-2" data-testid="admin-meal-photo-usage">
      <StatCard
        icon={<Camera className="size-4" />}
        label="Photos de repas (mois)"
        value={summary?.spending ?? (isLoading ? '…' : 'Indisponible')}
        sub={summary?.details}
        tone="accent"
      />
      {summary?.nearBudget ? (
        <FeedbackMessage variant="error">
          Plus de 80 % du plafond mensuel est dépensé. À 100 %, l’analyse photo se met en pause.
        </FeedbackMessage>
      ) : null}
    </div>
  )
}
