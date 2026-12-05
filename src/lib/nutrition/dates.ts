export function toDateKey(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseDateKey(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function addDays(dateKey: string, days: number) {
  const date = parseDateKey(dateKey)
  date.setDate(date.getDate() + days)
  return toDateKey(date)
}

export function formatFrenchDateLabel(dateKey: string) {
  const date = parseDateKey(dateKey)
  const today = toDateKey(new Date())
  const yesterday = addDays(today, -1)
  const tomorrow = addDays(today, 1)

  if (dateKey === today) {
    return "Aujourd'hui"
  }
  if (dateKey === yesterday) {
    return 'Hier'
  }
  if (dateKey === tomorrow) {
    return 'Demain'
  }

  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date)
}

function capitalizeFirst(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

/** Two-line day header: "Aujourd'hui" / "Mercredi 2 décembre" (relative days), else weekday / date. */
export function formatFrenchDayHeader(dateKey: string) {
  const date = parseDateKey(dateKey)
  const label = formatFrenchDateLabel(dateKey)
  const isRelative = label === "Aujourd'hui" || label === 'Hier' || label === 'Demain'

  if (isRelative) {
    return {
      title: label,
      subtitle: capitalizeFirst(
        new Intl.DateTimeFormat('fr-FR', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        }).format(date),
      ),
    }
  }

  const sameYear = date.getFullYear() === new Date().getFullYear()

  return {
    title: capitalizeFirst(new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(date)),
    subtitle: new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'long',
      ...(sameYear ? {} : { year: 'numeric' as const }),
    }).format(date),
  }
}

export function buildDateWindow(centerDateKey: string, radius = 14) {
  const dates: string[] = []
  for (let offset = -radius; offset <= radius; offset += 1) {
    dates.push(addDays(centerDateKey, offset))
  }
  return dates
}
