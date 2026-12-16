import { describe, expect, it } from 'vitest'
import { validateSupabaseEnv } from './env.js'

const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
const jwt = (role) => `${b64({ alg: 'HS256' })}.${b64({ role })}.signature`

describe('validateSupabaseEnv', () => {
  it('accepts a normal anon key over https', () => {
    const r = validateSupabaseEnv({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_ANON_KEY: jwt('anon') })
    expect(r.ok).toBe(true)
  })
  it('accepts a publishable key and local http', () => {
    const r = validateSupabaseEnv({ VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'sb_publishable_abc' })
    expect(r.ok).toBe(true)
  })
  it('rejects missing values', () => {
    expect(validateSupabaseEnv({}).ok).toBe(false)
  })
  it('rejects a service-role JWT', () => {
    const r = validateSupabaseEnv({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_ANON_KEY: jwt('service_role') })
    expect(r.ok).toBe(false)
  })
  it('rejects a secret key', () => {
    const r = validateSupabaseEnv({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_ANON_KEY: 'sb_secret_abc' })
    expect(r.ok).toBe(false)
  })
  it('rejects http for non-local hosts', () => {
    const r = validateSupabaseEnv({ VITE_SUPABASE_URL: 'http://example.com', VITE_SUPABASE_ANON_KEY: jwt('anon') })
    expect(r.ok).toBe(false)
  })
})
