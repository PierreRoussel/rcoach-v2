import { createFileRoute } from '@tanstack/react-router'

import { GoalsPage } from '@/components/goals/GoalsPage'

type GoalsSearch = {
  previewWeightGoalReached?: boolean
  previewWeightGoalSetup?: 'lose' | 'gain' | null
  previewWeightMilestone?: number | null
}

export const Route = createFileRoute('/app/goals/')({
  validateSearch: (search: Record<string, unknown>): GoalsSearch => {
    const previewWeightGoalSetupRaw = search.previewWeightGoalSetup
    const previewWeightGoalSetup: 'lose' | 'gain' | null =
      previewWeightGoalSetupRaw === 'lose' || previewWeightGoalSetupRaw === 'gain'
        ? previewWeightGoalSetupRaw
        : null

    const previewWeightMilestoneRaw = search.previewWeightMilestone
    const previewWeightMilestoneParsed =
      typeof previewWeightMilestoneRaw === 'number'
        ? previewWeightMilestoneRaw
        : typeof previewWeightMilestoneRaw === 'string'
          ? Number.parseInt(previewWeightMilestoneRaw, 10)
          : null
    const previewWeightMilestone =
      previewWeightMilestoneParsed != null &&
      Number.isFinite(previewWeightMilestoneParsed) &&
      previewWeightMilestoneParsed >= 1
        ? previewWeightMilestoneParsed
        : null

    return {
      previewWeightGoalReached:
        search.previewWeightGoalReached === '1' ||
        search.previewWeightGoalReached === 1 ||
        search.previewWeightGoalReached === true,
      previewWeightGoalSetup,
      previewWeightMilestone,
    }
  },
  component: AppGoalsPage,
})

function AppGoalsPage() {
  const {
    previewWeightGoalReached,
    previewWeightGoalSetup,
    previewWeightMilestone,
  } = Route.useSearch()

  return (
    <div className="space-y-4">
      <GoalsPage
        previewWeightGoalReached={previewWeightGoalReached ?? false}
        previewWeightGoalSetup={previewWeightGoalSetup ?? null}
        previewWeightMilestone={previewWeightMilestone ?? null}
      />
    </div>
  )
}
