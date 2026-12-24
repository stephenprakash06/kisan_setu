import { supabase } from '../../../lib/supabaseClient.js'

export const ADMIN_PAGE = 20

function client() {
  if (!supabase) throw new Error('The app is not configured. Open /setup-check.')
  return supabase
}
const rpc = async (name, args) => {
  const { data, error } = await client().rpc(name, args)
  if (error) throw error
  return data
}
const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`)
const range = (q, page) => q.range((page - 1) * ADMIN_PAGE, page * ADMIN_PAGE - 1)

export const getStats = () => rpc('admin_dashboard_stats')

export async function listUsers({ search, role, status, page = 1 }) {
  const rows = await rpc('admin_list_users', { p_search: search || null, p_role: role || null, p_status: status || null, p_limit: ADMIN_PAGE, p_offset: (page - 1) * ADMIN_PAGE })
  return { items: rows, total: rows[0] ? Number(rows[0].total_count) : 0 }
}
export const setAccountStatus = ({ id, status, reason }) => rpc('admin_set_account_status', { p_profile_id: id, p_status: status, p_reason: reason || null })
export const revokeVerification = ({ id, reason }) => rpc('admin_revoke_verification', { p_profile_id: id, p_reason: reason })
export async function removeAvatar({ id, reason }) {
  const path = await rpc('admin_remove_avatar', { p_profile_id: id, p_reason: reason })
  const { error } = await client().storage.from('avatars').remove([path])
  if (error) throw error
}
export const getContact = (id) => rpc('admin_get_contact', { p_profile_id: id })
export const listConversationsOf = (id) => rpc('admin_list_conversations', { p_profile_id: id })
export const readConversation = (id) => rpc('admin_read_conversation', { p_conversation_id: id })

export async function listProducts({ search, status, page = 1 }) {
  let q = client().from('products').select('id, crop_name, status, expected_price, unit, district, state, created_at, farmer_profiles(profiles(full_name))', { count: 'exact' })
  if (search?.trim()) q = q.ilike('crop_name_norm', `%${escapeLike(search.trim().toLowerCase())}%`)
  if (status) q = q.eq('status', status)
  const { data, count, error } = await range(q.order('created_at', { ascending: false }), page)
  if (error) throw error
  return { items: data, total: count ?? 0 }
}
export const removeProduct = ({ id, reason }) => rpc('admin_remove_product', { p_product_id: id, p_reason: reason })

export async function listJobs({ search, status, page = 1 }) {
  let q = client().from('jobs').select('id, title, status, state, district, created_at, companies(name)', { count: 'exact' })
  if (search?.trim()) q = q.ilike('title', `%${escapeLike(search.trim())}%`)
  if (status) q = q.eq('status', status)
  const { data, count, error } = await range(q.order('created_at', { ascending: false }), page)
  if (error) throw error
  return { items: data, total: count ?? 0 }
}
export const removeJob = ({ id, reason }) => rpc('admin_remove_job', { p_job_id: id, p_reason: reason })

export const listOffers = () => rpc('admin_list_offers')
export const listOrders = () => rpc('admin_list_orders')
export const listReports = (status) => rpc('admin_list_reports', { p_status: status || null })
export const resolveReport = ({ id, status, note }) => rpc('admin_resolve_report', { p_report_id: id, p_status: status, p_note: note || null })

export async function listAudit({ page = 1 }) {
  const q = client().from('audit_logs').select('id, action, target_table, target_id, details, created_at, profiles(full_name)', { count: 'exact' })
  const { data, count, error } = await range(q.order('id', { ascending: false }), page)
  if (error) throw error
  return { items: data, total: count ?? 0 }
}
