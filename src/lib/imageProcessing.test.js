import { describe, expect, it } from 'vitest'
import { extensionForType, fitWithin, squareCrop, validateImageFile } from './imageProcessing.js'

describe('image helpers', () => {
  it('shrinks big pictures and never enlarges small ones', () => {
    expect(fitWithin(4000, 2000, 1280)).toEqual({ width: 1280, height: 640 })
    expect(fitWithin(1000, 3000, 1280)).toEqual({ width: 427, height: 1280 })
    expect(fitWithin(500, 400, 1280)).toEqual({ width: 500, height: 400 })
  })
  it('crops to a centred square', () => {
    expect(squareCrop(400, 200)).toEqual({ sx: 100, sy: 0, size: 200 })
    expect(squareCrop(200, 400)).toEqual({ sx: 0, sy: 100, size: 200 })
  })
  it('validates input files', () => {
    expect(validateImageFile({ type: 'image/png', size: 1000 })).toBe('')
    expect(validateImageFile({ type: 'application/pdf', size: 1000 })).not.toBe('')
    expect(validateImageFile({ type: 'image/png', size: 11 * 1024 * 1024 })).not.toBe('')
    expect(validateImageFile({ type: 'image/png', size: 0 })).not.toBe('')
  })
  it('maps types to extensions', () => {
    expect(extensionForType('image/webp')).toBe('webp')
    expect(extensionForType('image/jpeg')).toBe('jpg')
  })
})
