import { supabase } from '../../../lib/supabaseClient.js'

// Builds the public address of a stored picture. No network call is made.
export function publicUrl(bucket, path, version) {
  if (!supabase || !path) return null
  const url = supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
  return version ? `${url}?v=${encodeURIComponent(version)}` : url
}
