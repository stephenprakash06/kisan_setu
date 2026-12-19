// All sign-in related calls to Supabase live here. Screens never call Supabase directly.
import { supabase } from '../../../lib/supabaseClient.js'

function client() {
  if (!supabase) throw new Error('The app is not configured. Open /setup-check.')
  return supabase
}

export async function getSession() {
  if (!supabase) return null
  const { data } = await supabase.auth.getSession()
  return data.session
}

// Returns an unsubscribe function. The callback must only set state (no Supabase calls inside it).
export function onAuthChange(callback) {
  if (!supabase) return () => {}
  const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session))
  return () => data.subscription.unsubscribe()
}

export async function signUp({ email, password, fullName, role, companyName }) {
  const metadata = { role, full_name: fullName }
  if (role === 'company' && companyName) metadata.company_name = companyName
  const { data, error } = await client().auth.signUp({
    email,
    password,
    options: { data: metadata, emailRedirectTo: `${window.location.origin}/login` },
  })
  if (error) throw error
  // With email confirmation on there is no session yet. An already-registered address also
  // looks like this, so the screen shows the same neutral message in both cases.
  return { signedIn: Boolean(data.session) }
}

export async function signIn({ email, password }) {
  const { error } = await client().auth.signInWithPassword({ email, password })
  if (error) throw error
}

export async function signOut() {
  if (!supabase) return
  await supabase.auth.signOut()
}

export async function requestPasswordReset(email) {
  const { error } = await client().auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  })
  if (error) throw error
}

export async function updatePassword(password) {
  const { error } = await client().auth.updateUser({ password })
  if (error) throw error
}
