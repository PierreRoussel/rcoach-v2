/** Écrans où une annonce plein écran peut s'ouvrir : jamais pendant une saisie ou une séance. */
const ANNOUNCEMENT_PATHS = new Set(['/app', '/app/goals', '/app/diet'])

export function isAnnouncementPath(pathname: string) {
  return ANNOUNCEMENT_PATHS.has(pathname.replace(/\/$/, ''))
}

export function hasOpenDialog() {
  return document.querySelector('[role="dialog"], [role="alertdialog"]') != null
}
