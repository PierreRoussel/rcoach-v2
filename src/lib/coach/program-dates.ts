/** Date (midi) d'une séance de programme. Pur : partagé avec les functions Nhost. */
export function scheduledDateForSession(
  startDateIso: string | null | undefined,
  weekIndex: number,
  dayOfWeek: number,
): Date | null {
  if (!startDateIso) {
    return null
  }

  const start = new Date(`${startDateIso}T12:00:00`)
  if (Number.isNaN(start.getTime())) {
    return null
  }

  const startMondayOffset = (start.getDay() + 6) % 7
  const date = new Date(start)
  date.setDate(
    start.getDate() - startMondayOffset + weekIndex * 7 + dayOfWeek,
  )
  return date
}
