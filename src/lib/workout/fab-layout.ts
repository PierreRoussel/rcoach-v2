export const SAFE_AREA_BOTTOM =
  'var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px))'

/** Height of the sticky bottom nav (84px) + safe area. */
export const APP_BOTTOM_NAV_OFFSET = `calc(84px + ${SAFE_AREA_BOTTOM})`

export const WORKOUT_FAB_BOTTOM_OFFSET = `calc(84px + ${SAFE_AREA_BOTTOM} + 0.75rem)`
