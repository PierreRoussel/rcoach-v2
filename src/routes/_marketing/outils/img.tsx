import { createFileRoute } from '@tanstack/react-router'

import { CalculatorToolPage } from '@/components/marketing/calculators/CalculatorToolPage'
import { ImgCalculatorForm } from '@/components/marketing/calculators/ImgCalculatorForm'
import { getCalculatorTool } from '@/content/marketing/calculators'

const tool = getCalculatorTool('img')

export const Route = createFileRoute('/_marketing/outils/img')({
  component: ImgCalculatorPage,
})

function ImgCalculatorPage() {
  return (
    <CalculatorToolPage tool={tool}>
      <ImgCalculatorForm />
    </CalculatorToolPage>
  )
}