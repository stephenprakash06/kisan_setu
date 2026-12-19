import { supabase } from '../../../lib/supabaseClient.js'

// Reads only the caller's own account state through a database function.
export async function getMyProfile() {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('get_my_profile')
  if (error) throw error
  return data?.[0] ?? null
}
