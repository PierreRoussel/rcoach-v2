import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { version } from 'react'
import { describe, expect, it } from 'vitest'

/** `vite.config.ts` retire du build les moteurs react-pdf des anciens React (23 et 31). */
describe('moteurs react-pdf retirés du build', () => {
  it('la version de React installée utilise le seul moteur gardé', () => {
    const [major, minor] = version.split('.').map(Number)
    expect(major > 19 || (major === 19 && minor >= 2)).toBe(true)
  })

  it('react-pdf choisit toujours entre les trois mêmes moteurs', () => {
    const require = createRequire(import.meta.url)
    const dir = path.dirname(require.resolve('@react-pdf/reconciler'))
    const source = readFileSync(path.join(dir, 'index.js'), 'utf8')
    expect(source.match(/reconciler-\d+(?=\.js)/g)).toEqual(['reconciler-31', 'reconciler-33', 'reconciler-23'])
  })
})
