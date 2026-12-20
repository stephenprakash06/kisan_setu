import { describe, expect, it } from 'vitest'
import { makeOfferSchema, reasonSchema } from './offers.js'

const ok = (o, max = 100) => makeOfferSchema(max).safeParse(o).success
const field = (o, max = 100) => {
  const r = makeOfferSchema(max).safeParse(o)
  return r.success ? [] : r.error.issues.map((i) => i.path[0])
}

describe('offer schema', () => {
  it('accepts a normal offer', () => {
    expect(ok({ quantity: '40', price: '18.5' })).toBe(true)
  })
  it('needs a quantity and a price above zero', () => {
    expect(field({ quantity: '', price: '' })).toEqual(expect.arrayContaining(['quantity', 'price']))
    expect(field({ quantity: '0', price: '10' })).toContain('quantity')
    expect(field({ quantity: '5', price: '0' })).toContain('price')
    expect(field({ quantity: '-5', price: '10' })).toContain('quantity')
  })
  it('refuses more than the stock', () => {
    expect(field({ quantity: '101', price: '10' })).toContain('quantity')
    expect(ok({ quantity: '100', price: '10' })).toBe(true)
  })
  it('refuses text and too many decimals', () => {
    expect(field({ quantity: 'abc', price: '10' })).toContain('quantity')
    expect(field({ quantity: '5', price: '10.999' })).toContain('price')
  })
  it('limits the message length', () => {
    expect(field({ quantity: '5', price: '10', note: 'x'.repeat(501) })).toContain('note')
  })
  it('a cancel reason needs at least 3 characters', () => {
    expect(reasonSchema.safeParse('ab').success).toBe(false)
    expect(reasonSchema.safeParse('Crop damaged').success).toBe(true)
  })
})
