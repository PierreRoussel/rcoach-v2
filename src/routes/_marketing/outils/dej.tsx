import { createFileRoute } from '@tanstack/react-router'

import { CalculatorToolPage } from '@/components/marketing/calculators/CalculatorToolPage'
import { DejCalculatorForm } from '@/components/marketing/calculators/DejCalculatorForm'
import { getCalculatorTool } from '@/content/marketing/calculators'

const tool = getCalculatorTool('dej')

export const Route = createFileRoute('/_marketing/outils/dej')({
  component: DejCalculatorPage,
})

function DejCalculatorPage() {
  return (
    <CalculatorToolPage tool={tool}>
      <DejCalculatorForm />
    </CalculatorToolPage>
  )
}