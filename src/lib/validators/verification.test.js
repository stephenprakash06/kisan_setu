import { describe, expect, it } from 'vitest'
import { companyRequestSchema, farmerRequestSchema, registrationTypeFor, validateProofFile } from './verification.js'

const file = (type, size = 1000) => ({ type, size })

describe('validateProofFile', () => {
  it('accepts pdf, jpeg and png', () => {
    for (const t of ['application/pdf', 'image/jpeg', 'image/png']) expect(validateProofFile(file(t))).toBe('')
  })
  it('refuses other types, empty and oversize files', () => {
    expect(validateProofFile(file('text/html'))).not.toBe('')
    expect(validateProofFile(file('image/webp'))).not.toBe('')
    expect(validateProofFile(file('application/pdf', 5 * 1024 * 1024 + 1))).not.toBe('')
    expect(validateProofFile(file('application/pdf', 0))).not.toBe('')
    expect(validateProofFile(null)).not.toBe('')
  })
})

describe('request schemas', () => {
  it('farmer needs a farmer document type', () => {
    expect(farmerRequestSchema.safeParse({ documentType: 'land_record' }).success).toBe(true)
    expect(farmerRequestSchema.safeParse({ documentType: 'gst_certificate' }).success).toBe(false)
    expect(farmerRequestSchema.safeParse({}).success).toBe(false)
  })
  it('company numbers must match their certificate format', () => {
    const ok = (documentType, registrationNumber) => companyRequestSchema.safeParse({ documentType, registrationNumber }).success
    expect(ok('gst_certificate', '37AAAAA0000A1Z5')).toBe(true)
    expect(ok('gst_certificate', '37aaaaa0000a1z5')).toBe(true)
    expect(ok('gst_certificate', 'NOT-A-GSTIN')).toBe(false)
    expect(ok('udyam_certificate', 'UDYAM-AP-01-0000001')).toBe(true)
    expect(ok('udyam_certificate', '37AAAAA0000A1Z5')).toBe(false)
    expect(ok('cin_certificate', 'U12345AP2020PTC123456')).toBe(true)
    expect(ok('cin_certificate', 'U123')).toBe(false)
    expect(ok('land_record', '37AAAAA0000A1Z5')).toBe(false)
  })
  it('maps certificates to registration types', () => {
    expect(registrationTypeFor('gst_certificate')).toBe('gst')
    expect(registrationTypeFor('land_record')).toBe(null)
  })
})
