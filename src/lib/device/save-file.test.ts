import { describe, expect, it } from 'vitest'

import { bytesToBase64 } from '@/lib/device/save-file'

describe('bytesToBase64', () => {
  it('encode comme Buffer, y compris au-delà d’un bloc de 32 Ko', () => {
    const bytes = new Uint8Array(70_000).map((_, index) => index % 251)
    expect(bytesToBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'))
  })

  it('encode un tableau vide', () => {
    expect(bytesToBase64(new Uint8Array())).toBe('')
  })
})
