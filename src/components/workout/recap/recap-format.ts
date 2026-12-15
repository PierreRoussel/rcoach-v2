import { format } from 'date-fns'
import { fr } from 'date-fns/locale'

import { goldOpacity, type RecapModel } from '@/lib/workout/recap-metrics'

import { RC } from './colors'

export function recordsHeadline(count: number) {
  if (count <= 0) return null
  if (count === 1) return 'Nouveau record !'
  return `${count} nouveaux records !`
}

export function recapDateLabel(iso: string) {
  const label = format(new Date(iso), 'EEE d MMM · HH:mm', { locale: fr })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function workRestWaffleCells(model: RecapModel) {
  return model.workRest.cells.map((cell) =>
    cell.hasWork
      ? cell.isRecord
        ? { color: RC.text, opacity: 1 }
        : { color: RC.gold, opacity: goldOpacity(cell.intensity) }
      : { color: RC.inset },
  )
}

