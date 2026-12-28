import { useQuery } from '@tanstack/react-query'

import { useMyProfile } from '@/hooks/useProfile'
import { requestAdminKpi } from '@/lib/admin/admin-kpi-api'
import { appFunnelSchema } from '@/lib/admin/app-funnel'
import { resolveAdminMetricsDateRange, type AdminMetricsRange } from '@/lib/admin/metrics-range'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { isAdminProfile } from '@/lib/profile/roles'

export function useAdminAppFunnel(range: AdminMetricsRange) {
  const { nhost, isAuthenticated, user } = useAuth()
  const { data: profile } = useMyProfile()
  const { from, to } = resolveAdminMetricsDateRange(range)

  return useQuery({
    queryKey: ['admin-app-funnel', user?.id, from, to],
    enabled: isAuthenticated && Boolean(user?.id) && isAdminProfile(profile),
    queryFn: async () =>
      appFunnelSchema.parse(await requestAdminKpi<unknown>(nhost, { action: 'app_funnel', from, to })),
  })
}
