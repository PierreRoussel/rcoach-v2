import { lazy, Suspense, type ComponentType } from 'react'

import type { ActivityFormatDefinition } from '@/components/activity/formats/contract'
import { MatchFilm } from '@/components/activity/formats/match/drawings'
import { buildMatchResult, matchFieldsError, matchSummary, readMatch } from '@/components/activity/formats/match/logic'
import { defaultRules } from '@/components/activity/formats/match/rules'

/**
 * L'historique n'a besoin que de la vignette et du résumé. Les écrans arrivent en un seul morceau :
 * une fois le match lancé, la saisie finale est déjà là, même sans réseau.
 */
const load = () => import('@/components/activity/formats/match/screens')
type Screens = Awaited<ReturnType<typeof load>>

function screen<Props extends object>(pick: (screens: Screens) => ComponentType<Props>): ComponentType<Props> {
  const Screen = lazy(async () => ({ default: pick(await load()) as ComponentType<object> }))
  return function MatchScreen(props: Props) {
    return (
      <Suspense fallback={null}>
        <Screen {...props} />
      </Suspense>
    )
  }
}

export const matchFormat: ActivityFormatDefinition = {
  format: 'match',
  color: 'var(--fat)',
  Setup: screen((screens) => screens.Setup),
  hasSetup: (sportKey) => defaultRules(sportKey).kind !== 'goals',
  defaultSetup: (sportKey) => ({ ...defaultRules(sportKey) }),
  countdownSeconds: (setup) => (setup.kind === 'rounds' ? 10 : 0),
  Live: screen((screens) => screens.Live),
  LiveAction: screen((screens) => screens.LiveAction),
  Fields: screen((screens) => screens.Fields),
  fieldsError: matchFieldsError,
  Headline: screen((screens) => screens.Headline),
  Recap: screen((screens) => screens.Recap),
  Imprint: ({ activity, size }) => (
    <div style={{ width: size }}>
      <MatchFilm match={readMatch(activity)} />
    </div>
  ),
  buildResult: buildMatchResult,
  summary: matchSummary,
}
