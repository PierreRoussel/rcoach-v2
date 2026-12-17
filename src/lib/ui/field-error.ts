/** Id du message d'erreur associé à un champ (référencé par `aria-describedby`). */
export function fieldErrorId(fieldId: string): string {
  return `${fieldId}-error`
}

/**
 * Props ARIA à poser sur le champ : `aria-invalid` et lien vers le message d'erreur,
 * pour que le lecteur d'écran dise pourquoi le champ est invalide (WCAG 3.3.1).
 */
export function fieldErrorProps(
  fieldId: string,
  error: string | null | undefined,
): { 'aria-invalid': boolean; 'aria-describedby': string | undefined } {
  return {
    'aria-invalid': Boolean(error),
    'aria-describedby': error ? fieldErrorId(fieldId) : undefined,
  }
}
