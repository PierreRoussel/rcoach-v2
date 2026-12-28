import { useQuery } from '@tanstack/react-query'

import { useMyProfile } from '@/hooks/useProfile'
import { requestAdminKpi } from '@/lib/admin/admin-kpi-api'
import { clientErrorsSchema } from '@/lib/admin/client-errors'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { isAdminProfile } from '@/lib/profile/roles'

export function useAdminClientErrors() {
  const { nhost, isAuthenticated, user } = useAuth()
  const { data: profile } = useMyProfile()

  return useQuery({
    queryKey: ['admin-client-errors', user?.id],
    enabled: isAuthenticated && Boolean(user?.id) && isAdminProfile(profile),
    queryFn: async () =>
      clientErrorsSchema.parse(await requestAdminKpi<unknown>(nhost, { action: 'client_errors' })),
  })
}
