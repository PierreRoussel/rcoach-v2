import path from 'node:path'

import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      // Plugins Capacitor locaux : tests sans `npm run build` préalable du package (dist/ ignoré).
      '@rcoach/capacitor-activity-tracker': path.resolve(
        __dirname,
        './packages/capacitor-activity-tracker/src/index.ts',
      ),
      '@rcoach/capacitor-health-connect': path.resolve(
        __dirname,
        './packages/capacitor-health-connect/src/index.ts',
      ),
      '@rcoach/capacitor-session-notification': path.resolve(
        __dirname,
        './packages/capacitor-session-notification/src/index.ts',
      ),
      '@rcoach/capacitor-wear-bridge': path.resolve(
        __dirname,
        './packages/capacitor-wear-bridge/src/index.ts',
      ),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'functions/_billing/**/*.test.ts', 'functions/_session-import/**/*.test.ts', 'functions/_meal-text/**/*.test.ts', 'functions/_meal-photo/**/*.test.ts', 'functions/_coach/**/*.test.ts', 'functions/_agent/**/*.test.ts', 'functions/_account/**/*.test.ts', 'functions/_exercise/**/*.test.ts', 'functions/_funnel/**/*.test.ts', 'functions/_errors/**/*.test.ts', 'functions/_group-class/**/*.test.ts', 'functions/_social/**/*.test.ts'],
  },
})
