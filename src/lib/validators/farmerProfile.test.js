import { describe, expect, it } from 'vitest'
import { farmerProfileSchema, toFarmerProfilePayload } from './farmerProfile.js'

const valid = {
  fullName: 'Asha Rao', phone: '9876543210', state: 'Andhra Pradesh', district: 'Kurnool', village: '', experienceYears: '8',
  crops: 'Tomato, Maize, tomato', skills: 'Drip irrigation', resources: '', bio: '', availability: 'available', availabilityNote: '',
}
const bad = (o, f) => {
  const r = farmerProfileSchema.safeParse(o)
  return !r.success && r.error.issues.some((i) => i.path[0] === f)
}

describe('farmerProfileSchema', () => {
  it('accepts a valid profile', () => {
    expect(farmerProfileSchema.safeParse(valid).success).toBe(true)
  })
  it('phone is optional but must be a valid Indian mobile', () => {
    expect(farmerProfileSchema.safeParse({ ...valid, phone: '' }).success).toBe(true)
    for (const phone of ['12345', '5876543210', '98765432101', 'abcdefghij']) expect(bad({ ...valid, phone }, 'phone')).toBe(true)
  })
  it('experience must be a whole number from 0 to 70', () => {
    expect(bad({ ...valid, experienceYears: '71' }, 'experienceYears')).toBe(true)
    expect(bad({ ...valid, experienceYears: '2.5' }, 'experienceYears')).toBe(true)
    expect(bad({ ...valid, experienceYears: '-1' }, 'experienceYears')).toBe(true)
    expect(farmerProfileSchema.safeParse({ ...valid, experienceYears: '' }).success).toBe(true)
  })
  it('state must come from the list', () => {
    expect(bad({ ...valid, state: 'Atlantis' }, 'state')).toBe(true)
  })
  it('builds the payload with tag lists, nulls and a numeric experience', () => {
    const p = toFarmerProfilePayload(farmerProfileSchema.parse(valid))
    expect(p.farmer.crops).toEqual(['Tomato', 'Maize'])
    expect(p.farmer.experience_years).toBe(8)
    expect(p.farmer.bio).toBe(null)
    expect(p.profile.village).toBe(null)
    expect(p.phone).toBe('9876543210')
    expect(toFarmerProfilePayload(farmerProfileSchema.parse({ ...valid, phone: '' })).phone).toBe(null)
  })
})
