// Validates browser-side Supabase settings. Pure function so it can be tested.
// Only the public (anon / publishable) key may ever be used in the browser.

function jwtRole(token) {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const json = atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '='))
    return JSON.parse(json).role ?? null
  } catch {
    return null
  }
}

export function validateSupabaseEnv(env) {
  const url = env.VITE_SUPABASE_URL
  const key = env.VITE_SUPABASE_ANON_KEY

  if (!url || !key) {
    return {
      ok: false,
      reason: 'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env.local and fill both in.',
    }
  }

  let parsed
  try {
    parsed = new URL(url)
  } catch {
    return { ok: false, reason: 'VITE_SUPABASE_URL is not a valid URL.' }
  }

  const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
  if (parsed.protocol !== 'https:' && !isLocal) {
    return { ok: false, reason: 'VITE_SUPABASE_URL must use https (http is allowed only for localhost).' }
  }

  if (key.startsWith('sb_secret_') || jwtRole(key) === 'service_role') {
    return {
      ok: false,
      reason: 'This is a secret key. Never put it in the browser. Use the publishable (anon) key only.',
    }
  }

  return { ok: true, url: url.replace(/\/$/, ''), key }
}
