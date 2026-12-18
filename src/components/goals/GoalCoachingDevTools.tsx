import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useGoalCoachingDevTools } from '@/components/goals/goal-coaching-dev-context'

export function GoalCoachingDevTools() {
  const devTools = useGoalCoachingDevTools()
  const [status, setStatus] = useState<string | null>(null)

  if (!import.meta.env.DEV || !devTools) {
    return null
  }

  return (
    <Card className="gap-4 border-0 p-5">
      <CardHeader className="p-0">
        <CardTitle className="text-base font-bold">
          Dev · Coaching stagnation
        </CardTitle>
        <CardDescription className="text-sm text-text2">
          Simuler le parcours coaching objectif poids (environnement local).
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2 p-0">
        <Button
          type="button"
          size="sm"
          variant="tonal"
          onClick={() => {
            setStatus('Prompt ouvert')
            devTools.forcePrompt()
          }}
        >
          Forcer le prompt
        </Button>
        <Button
          type="button"
          size="sm"
          variant="tonal"
          onClick={() => {
            devTools.resetDevState()
            setStatus('Snooze / session réinitialisés')
          }}
        >
          Reset snooze / session
        </Button>
        {status ? <p className="w-full text-xs text-text2">{status}</p> : null}
      </CardContent>
    </Card>
  )
}
