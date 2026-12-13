import { createFileRoute } from '@tanstack/react-router'

import { BmrCalculatorForm } from '@/components/marketing/calculators/BmrCalculatorForm'
import { CalculatorToolPage } from '@/components/marketing/calculators/CalculatorToolPage'
import { getCalculatorTool } from '@/content/marketing/calculators'

const tool = getCalculatorTool('bmr')

export const Route = createFileRoute('/_marketing/outils/bmr')({
  component: BmrCalculatorPage,
})

function BmrCalculatorPage() {
  return (
    <CalculatorToolPage tool={tool}>
      <BmrCalculatorForm />
    </CalculatorToolPage>
  )
}