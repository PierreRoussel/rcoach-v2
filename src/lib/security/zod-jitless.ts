/**
 * Zod compile ses schémas avec `new Function` et teste cette possibilité au premier
 * `parse` : la CSP du site (`public/_headers`, sans `unsafe-eval`) le signale à chaque
 * visite. On coupe ce mode sur le web ; les schémas restent interprétés, même résultat.
 *
 * Passe par la configuration globale de Zod, lue au premier `parse`, pour ne pas ajouter
 * la bibliothèque au bundle initial. À importer en tête de `main.tsx`.
 * L'application Android n'envoie pas ces en-têtes : elle garde la compilation.
 */
export function disableZodJit(target: typeof globalThis = globalThis) {
  const scope = target as { __zod_globalConfig?: { jitless?: boolean } }
  // Modifié sur place : Zod garde une référence vers cet objet s'il est chargé avant.
  scope.__zod_globalConfig ??= {}
  scope.__zod_globalConfig.jitless = true
}

if (import.meta.env.VITE_BUILD_TARGET !== 'android') {
  disableZodJit()
}
