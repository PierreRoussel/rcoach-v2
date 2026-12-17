/**
 * Code-barres saisi à la main (étiquette abîmée, caméra refusée) : chiffres seuls,
 * EAN-8 / UPC-A / EAN-13 / GTIN-14. Renvoie null si le format est invalide.
 */
export function normalizeManualBarcode(input: string): string | null {
  const digits = input.replace(/[\s-]/g, '')
  if (!/^\d+$/.test(digits)) return null
  if (![8, 12, 13, 14].includes(digits.length)) return null
  return digits
}
