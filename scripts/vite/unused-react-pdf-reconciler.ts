/**
 * Remplace, au build, les moteurs que `@react-pdf/reconciler` garde pour React < 19.2.
 * La version installée choisit `reconciler-33` : les deux autres n'étaient jamais exécutés.
 */
export default function unusedReactPdfReconciler(): never {
  throw new Error('Export PDF : moteur react-pdf retiré du build pour cette version de React (vite.config.ts)')
}
