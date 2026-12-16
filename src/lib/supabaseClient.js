import { createClient } from '@supabase/supabase-js'
import { validateSupabaseEnv } from './env.js'

// The only place the Supabase client is created. Anon key only.
const result = validateSupabaseEnv(import.meta.env)

export const envProblem = result.ok ? null : result.reason
export const supabaseUrl = result.ok ? result.url : null
export const supabaseKey = result.ok ? result.key : null
export const supabase = result.ok
  ? createClient(result.url, result.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null
