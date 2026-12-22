import { describe, expect, it } from 'vitest'
import { companySchema, toCompanyRow } from './company.js'

const valid = { name: 'Green Agro Ltd', description: '', state: 'Andhra Pradesh', district: 'Kurnool', address: '', website: 'https://example.com', contactEmail: 'hr@example.com', contactPhone: '9876543210' }
const bad = (o, f) => {
  const r = companySchema.safeParse(o)
  return !r.success && r.error.issues.some((i) => i.path[0] === f)
}

describe('companySchema', () => {
  it('accepts a valid company and empty optional fields', () => {
    expect(companySchema.safeParse(valid).success).toBe(true)
    expect(companySchema.safeParse({ ...valid, website: '', contactEmail: '', contactPhone: '' }).success).toBe(true)
  })
  it('the website must be https', () => {
    expect(bad({ ...valid, website: 'http://example.com' }, 'website')).toBe(true)
    expect(bad({ ...valid, website: 'javascript:alert(1)' }, 'website')).toBe(true)
  })
  it('checks the email and phone', () => {
    expect(bad({ ...valid, contactEmail: 'nope' }, 'contactEmail')).toBe(true)
    expect(bad({ ...valid, contactPhone: '12345' }, 'contactPhone')).toBe(true)
  })
  it('needs a name', () => expect(bad({ ...valid, name: ' ' }, 'name')).toBe(true))
  it('blank optional fields become nulls', () => {
    expect(toCompanyRow(companySchema.parse({ ...valid, website: '', address: '' }))).toMatchObject({ website: null, address: null, name: 'Green Agro Ltd' })
  })
})
