import { supabase } from '../../../lib/supabaseClient.js'

const COLUMN = { user: 'reported_user_id', product: 'reported_product_id', job: 'reported_job_id' }

export async function fileReport({ reporterId, type, targetId, reason, details }) {
  if (!supabase) throw new Error('The app is not configured. Open /setup-check.')
  const { error } = await supabase.from('reports').insert({ reporter_id: reporterId, [COLUMN[type]]: targetId, reason, details: details || null })
  if (error) throw error
}
