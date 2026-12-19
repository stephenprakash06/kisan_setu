import { describe, expect, it } from 'vitest'
import { loginSchema, resetSchema, signupSchema } from './auth.js'

const valid = {
  role: 'farmer',
  fullName: 'Asha Rao',
  email: 'Asha@Example.com',
  password: 'Passw0rd1',
  confirmPassword: 'Passw0rd1',
  consent: true,
}
const fails = (obj, field) => {
  const r = signupSchema.safeParse(obj)
  return !r.success && r.error.issues.some((i) => i.path[0] === field)
}

describe('signupSchema', () => {
  it('accepts a valid farmer and lowercases the email', () => {
    const r = signupSchema.safeParse(valid)
    expect(r.success).toBe(true)
    expect(r.data.email).toBe('asha@example.com')
  })
  it('never accepts admin as a role', () => {
    expect(fails({ ...valid, role: 'admin' }, 'role')).toBe(true)
  })
  it('requires a role', () => {
    expect(fails({ ...valid, role: undefined }, 'role')).toBe(true)
  })
  it('requires consent', () => {
    expect(fails({ ...valid, consent: false }, 'consent')).toBe(true)
  })
  it('rejects weak or mismatched passwords', () => {
    expect(fails({ ...valid, password: 'short1', confirmPassword: 'short1' }, 'password')).toBe(true)
    expect(fails({ ...valid, password: 'allletters', confirmPassword: 'allletters' }, 'password')).toBe(true)
    expect(fails({ ...valid, confirmPassword: 'Different1' }, 'confirmPassword')).toBe(true)
  })
  it('needs a company name only for companies', () => {
    expect(fails({ ...valid, role: 'company' }, 'companyName')).toBe(true)
    expect(signupSchema.safeParse({ ...valid, role: 'company', companyName: 'Green Agro' }).success).toBe(true)
    expect(signupSchema.safeParse(valid).success).toBe(true)
  })
})

describe('other schemas', () => {
  it('login needs an email and a password', () => {
    expect(loginSchema.safeParse({ email: 'nope', password: 'x' }).success).toBe(false)
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true)
  })
  it('reset needs matching strong passwords', () => {
    expect(resetSchema.safeParse({ password: 'Passw0rd1', confirmPassword: 'Passw0rd1' }).success).toBe(true)
    expect(resetSchema.safeParse({ password: 'Passw0rd1', confirmPassword: 'nope' }).success).toBe(false)
  })
})
