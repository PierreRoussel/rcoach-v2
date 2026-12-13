const PENDING_SLUG_KEY = 'rcoach-workout-generator-catalog-slug'
const IMPORT_TOAST_KEY = 'rcoach-workout-generator-import-toast'

export function storePendingCatalogSlug(slug: string): void {
  try {
    sessionStorage.setItem(PENDING_SLUG_KEY, slug)
  } catch {
    // sessionStorage indisponible
  }
}

export function readPendingCatalogSlug(): string | null {
  try {
    const value = sessionStorage.getItem(PENDING_SLUG_KEY)
    return value?.trim() ? value.trim() : null
  } catch {
    return null
  }
}

export function clearPendingCatalogSlug(): void {
  try {
    sessionStorage.removeItem(PENDING_SLUG_KEY)
  } catch {
    // ignore
  }
}

export function consumePendingCatalogSlug(): string | null {
  const slug = readPendingCatalogSlug()
  if (slug) {
    clearPendingCatalogSlug()
  }
  return slug
}

export function setCatalogImportToastMessage(message: string): void {
  try {
    sessionStorage.setItem(IMPORT_TOAST_KEY, message)
  } catch {
    // ignore
  }
}

export function consumeCatalogImportToastMessage(): string | null {
  try {
    const message = sessionStorage.getItem(IMPORT_TOAST_KEY)
    if (!message) {
      return null
    }
    sessionStorage.removeItem(IMPORT_TOAST_KEY)
    return message
  } catch {
    return null
  }
}