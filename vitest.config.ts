import path from 'node:path'

import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'functions/_billing/**/*.test.ts', 'functions/_session-import/**/*.test.ts', 'functions/_meal-text/**/*.test.ts', 'functions/_coach/**/*.test.ts'],
  },
})
