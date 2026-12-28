import { AdminChartSectionHeader } from '@/components/admin/AdminChartCard'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { useAdminClientErrors } from '@/hooks/useAdminClientErrors'
import { describeClientError } from '@/lib/admin/client-errors'

export function AdminClientErrorsCard() {
  const { data, isLoading, isError } = useAdminClientErrors()

  return (
    <Card className="rounded-2xl border-border" data-testid="admin-client-errors">
      <CardHeader>
        <AdminChartSectionHeader
          title="Erreurs de l’app"
          description="Erreurs non gérées des 30 derniers jours, les plus récentes d’abord."
          tooltip="Erreurs identiques regroupées, web et Android. Les messages sont nettoyés : textes cités, nombres, adresses et identifiants sont masqués. Chaque erreur est comptée au plus une fois par chargement de l’app."
        />
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : isError ? (
          <p className="text-sm text-destructive">Suivi des erreurs indisponible.</p>
        ) : !data?.length ? (
          <p className="text-sm text-muted-foreground">Aucune erreur signalée.</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {data.map((entry) => (
              <li key={entry.fingerprint} className="space-y-1 py-3 first:pt-0 last:pb-0">
                <p className="break-words text-sm font-medium text-foreground">{entry.message}</p>
                <p className="break-words text-xs text-muted-foreground">{describeClientError(entry)}</p>
                {entry.stack ? (
                  <details className="text-xs text-muted-foreground">
                    <summary className="cursor-pointer py-1">Pile d’appels</summary>
                    <pre className="whitespace-pre-wrap break-words rounded-xl bg-muted/30 p-3 font-mono">
                      {entry.stack}
                    </pre>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
