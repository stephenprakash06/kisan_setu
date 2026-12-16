import { useEffect, useState } from 'react'
import { envProblem, supabaseKey, supabaseUrl } from '../lib/supabaseClient.js'

// Development-only. Confirms the browser can reach the configured Supabase auth service.
export default function SetupCheck() {
  const [state, setState] = useState(envProblem ? 'config' : 'checking')

  useEffect(() => {
    if (envProblem) return
    fetch(`${supabaseUrl}/auth/v1/health`, { headers: { apikey: supabaseKey } })
      .then((r) => setState(r.ok ? 'ok' : 'error'))
      .catch(() => setState('error'))
  }, [])

  const messages = {
    checking: 'Checking the connection...',
    ok: 'Connected. The Supabase auth service answered.',
    error: 'Could not reach Supabase. Check that it is running (npm run db:start) and that the URL in .env.local is right.',
    config: envProblem,
  }

  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold">Setup check</h1>
      <p role="status" className={state === 'ok' ? 'text-primary' : 'text-muted'}>
        {messages[state]}
      </p>
    </section>
  )
}
