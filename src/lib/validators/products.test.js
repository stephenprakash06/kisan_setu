import { describe, expect, it } from 'vitest'
import { productSchema, toProductRow } from './products.js'

const valid = {
  cropName: 'Tomato', variety: '', description: '', quantityAvailable: '400', unit: 'kg', qualityGrade: 'grade_a',
  expectedPrice: '30', state: 'Andhra Pradesh', district: 'Kurnool', village: '',
}
const issues = (o) => {
  const r = productSchema.safeParse(o)
  return r.success ? [] : r.error.issues.map((i) => i.path[0])
}

describe('productSchema', () => {
  it('accepts a normal product and turns numbers into numbers', () => {
    const r = productSchema.safeParse(valid)
    expect(r.success).toBe(true)
    expect(r.data.quantityAvailable).toBe(400)
    expect(r.data.expectedPrice).toBe(30)
  })
  it('requires crop, quantity, price and district', () => {
    expect(issues({ ...valid, cropName: '', quantityAvailable: '', expectedPrice: '', district: '' })).toEqual(
      expect.arrayContaining(['cropName', 'quantityAvailable', 'expectedPrice', 'district']),
    )
  })
  it('price must be above zero, quantity may be zero', () => {
    expect(issues({ ...valid, expectedPrice: '0' })).toContain('expectedPrice')
    expect(issues({ ...valid, expectedPrice: '-5' })).toContain('expectedPrice')
    expect(issues({ ...valid, quantityAvailable: '0' })).toEqual([])
    expect(issues({ ...valid, quantityAvailable: '-1' })).toContain('quantityAvailable')
  })
  it('rejects text and too many decimals', () => {
    expect(issues({ ...valid, expectedPrice: 'abc' })).toContain('expectedPrice')
    expect(issues({ ...valid, expectedPrice: '10.555' })).toContain('expectedPrice')
    expect(issues({ ...valid, expectedPrice: '10.55' })).toEqual([])
  })
  it('rejects values outside the lists', () => {
    expect(issues({ ...valid, unit: 'barrel' })).toContain('unit')
    expect(issues({ ...valid, qualityGrade: 'platinum' })).toContain('qualityGrade')
    expect(issues({ ...valid, state: 'Atlantis' })).toContain('state')
  })
  it('checks the availability dates', () => {
    expect(issues({ ...valid, availableFrom: '2026-05-10', availableUntil: '2026-05-01' })).toContain('availableUntil')
    expect(issues({ ...valid, availableFrom: '2026-05-01', availableUntil: '2026-05-10' })).toEqual([])
  })
  it('maps to database columns and blanks to null', () => {
    const row = toProductRow(productSchema.parse({ ...valid, variety: '  Roma ', village: '' }))
    expect(row).toMatchObject({ crop_name: 'Tomato', variety: 'Roma', village: null, quantity_available: 400, expected_price: 30, quality_grade: 'grade_a', harvest_date: null })
  })
})
