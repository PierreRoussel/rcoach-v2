/** Sports mesurables par GPS, et la vitesse (km/h) au-delà de laquelle un point est une erreur. */
const MAX_SPEEDS: Record<string, number> = {
  running: 30,
  trail: 30,
  walking: 30,
  hiking: 30,
  cycling: 100,
  skating: 60,
  cross_country_ski: 60,
  kayak: 60,
}

export const isGpsSport = (sportKey: string) => Object.hasOwn(MAX_SPEEDS, sportKey)

/** En m/s. */
export const maxSpeed = (sportKey: string) => (MAX_SPEEDS[sportKey] ?? 60) / 3.6
