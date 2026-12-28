import { AdminChartSectionHeader } from '@/components/admin/AdminChartCard'
import { AdminDataTable } from '@/components/admin/AdminDataTable'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { useAdminAppFunnel } from '@/hooks/useAdminAppFunnel'
import { buildAppFunnelRows } from '@/lib/admin/app-funnel'
import type { AdminMetricsRange } from '@/lib/admin/metrics-range'

export function AdminAppFunnelCard({ range }: { range: AdminMetricsRange }) {
  const { data, isLoading, isError } = useAdminAppFunnel(range)

  return (
    <Card className="rounded-2xl border-border" data-testid="admin-app-funnel">
      <CardHeader>
        <AdminChartSectionHeader
          title="Arrivée dans l’app"
          description="De la première ouverture à la première séance, par installation."
          tooltip="Chaque étape est comptée une fois par installation, le jour où elle est reçue. Les pourcentages rapportent l’étape aux premières ouvertures de la période. Mesure anonyme : les robots de test de Google Play peuvent être comptés."
        />
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : isError ? (
          <p className="text-sm text-destructive">Mesure de l’arrivée indisponible.</p>
        ) : (
          <AdminDataTable
            className="[&_table]:min-w-0"
            rows={buildAppFunnelRows(data ?? [])}
            getRowKey={(row) => row.step}
            columns={[
              { id: 'step', header: 'Étape', cell: (row) => row.label },
              { id: 'android', header: 'Android', cell: (row) => row.android },
              { id: 'web', header: 'Web', cell: (row) => row.web },
            ]}
          />
        )}
      </CardContent>
    </Card>
  )
}
