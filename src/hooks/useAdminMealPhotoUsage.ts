import { useQuery } from '@tanstack/react-query'

import { useMyProfile } from '@/hooks/useProfile'
import { requestAdminKpi } from '@/lib/admin/admin-kpi-api'
import { mealPhotoUsageSchema } from '@/lib/admin/meal-photo-usage'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { isAdminProfile } from '@/lib/profile/roles'

export function useAdminMealPhotoUsage() {
  const { nhost, isAuthenticated, user } = useAuth()
  const { data: profile } = useMyProfile()

  return useQuery({
    queryKey: ['admin-meal-photo-usage', user?.id],
    enabled: isAuthenticated && Boolean(user?.id) && isAdminProfile(profile),
    queryFn: async () =>
      mealPhotoUsageSchema.parse(await requestAdminKpi<unknown>(nhost, { action: 'meal_photo_usage' })),
  })
}
