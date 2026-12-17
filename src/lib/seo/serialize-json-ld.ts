/**
 * Sérialise des données JSON-LD pour un `<script type="application/ld+json">` injecté en HTML.
 * `JSON.stringify` n'échappe pas `<`, `>` ni `&` : un nom d'exercice contenant `</script>`
 * fermerait le bloc et exécuterait du HTML arbitraire (prérendu compris). Les séquences
 * d'échappement Unicode restent du JSON valide et sont relues à l'identique par les moteurs.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
}
