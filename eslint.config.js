import js from '@eslint/js'
import globals from 'globals'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

/** Garde les options d'une règle mais ramène `error` à `warn` (`off` reste `off`). */
function downgradeToWarn(setting) {
  const [level, ...options] = Array.isArray(setting) ? setting : [setting]
  return level === 'off' || level === 0 ? 'off' : ['warn', ...options]
}

export default defineConfig([
  // Artefacts générés (build web, assets copiés par Capacitor, builds Gradle des plugins).
  globalIgnores([
    'dist',
    'dev-dist',
    'android/**/build',
    'android/app/src/main/assets',
    'packages/*/android/build',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
      jsxA11y.flatConfigs.recommended,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      // Convention : un nom préfixé par `_` signale un paramètre/une variable
      // volontairement ignoré(e) (signatures imposées, omission par déstructuration).
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
      // Dette suivie : règles « React Compiler » d'eslint-plugin-react-hooks v6/v7.
      // Le code existant les enfreint à de nombreux endroits (setState dans un effet,
      // lecture de ref pendant le rendu…) ; les corriger implique de réécrire de la
      // logique d'état. Passées en warn pour garder le lint bloquant sur le reste,
      // à résorber progressivement fichier par fichier.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/use-memo': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
      // Fast refresh : n'impacte que le HMR en dev. Les fichiers qui exportent un
      // composant + un hook/helper (providers, variantes shadcn/cva) restent en warn.
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
      // Accessibilité (SPEC-A11Y-002) : règles recommandées de jsx-a11y en warn au
      // départ — les avertissements restants sont de la dette suivie ; à repasser en
      // error une fois résorbés. Les violations réelles à l'exécution sont bloquées
      // par l'audit axe-core des e2e (`e2e/a11y/axe.spec.ts`).
      ...Object.fromEntries(
        Object.entries(jsxA11y.flatConfigs.recommended.rules).map(([rule, setting]) => [
          rule,
          downgradeToWarn(setting),
        ]),
      ),
      // `<label>` qui enveloppe le champ du design system (`Input`) : association valide.
      'jsx-a11y/label-has-associated-control': ['warn', { controlComponents: ['Input'] }],
      // Zone défilante nommée (`role="region"`) focalisable pour le clavier (WCAG 2.1.1,
      // règle axe `scrollable-region-focusable`).
      'jsx-a11y/no-noninteractive-tabindex': ['warn', { tags: [], roles: ['tabpanel', 'region'] }],
    },
  },
  {
    // Fichiers de routes TanStack Router : exportent `Route` (createFileRoute) et
    // déclarent leurs composants localement ; le plugin router gère le découpage.
    files: ['src/routes/**/*.{ts,tsx}'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
])
