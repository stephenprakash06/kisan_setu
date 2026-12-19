import { describe, expect, it } from 'vitest'
import { safeRedirect } from './safeRedirect.js'

describe('safeRedirect', () => {
  it('keeps internal paths', () => {
    expect(safeRedirect('/farmer/products?x=1')).toBe('/farmer/products?x=1')
  })
  it('falls back for outside addresses and tricks', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil', 'javascript:alert(1)', '', null, undefined, 5]) {
      expect(safeRedirect(bad)).toBe('/dashboard')
    }
  })
})
