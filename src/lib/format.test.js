import { describe, expect, it } from 'vitest'
import { formatINR, formatQty, initialsOf } from './format.js'

describe('format', () => {
  it('formats rupees and quantities', () => {
    expect(formatINR(1234.5)).toContain('₹')
    expect(formatINR(1234.5)).toContain('1,234.50')
    expect(formatQty(1200)).toBe('1,200')
  })
  it('makes initials', () => {
    expect(initialsOf('Demo Farmer 1')).toBe('DF')
    expect(initialsOf('raju')).toBe('R')
    expect(initialsOf('')).toBe('?')
  })
})
