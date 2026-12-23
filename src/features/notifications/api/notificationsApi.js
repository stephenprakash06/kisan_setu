import { supabase } from '../../../lib/supabaseClient.js'

// Row Level Security returns only the signed-in user's own notifications.
export async function unreadCount() {
  if (!supabase) return 0
  const { count, error } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null)
  if (error) throw error
  return count ?? 0
}

export async function listNotifications() {
  if (!supabase) return []
  const { data, error } = await supabase.from('notifications').select('id, type, title, body, link_path, read_at, created_at').order('created_at', { ascending: false }).limit(50)
  if (error) throw error
  return data
}

export async function markNotificationRead(id) {
  const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id)
  if (error) throw error
}

export async function markAllNotificationsRead() {
  const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null)
  if (error) throw error
}
