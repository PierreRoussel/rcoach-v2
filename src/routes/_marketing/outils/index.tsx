import { createFileRoute } from '@tanstack/react-router'

import { CalculatorsHubView } from '@/components/marketing/calculators/CalculatorsHubView'

export const Route = createFileRoute('/_marketing/outils/')({
  component: CalculatorsHubPage,
})

function CalculatorsHubPage() {
  return <CalculatorsHubView />
}