import { supabase } from '../../../lib/supabaseClient.js'

// Counts come from the same checked functions the pages use.
export async function getStats(role) {
  const empty = { activeListings: 0, waitingForYou: 0, openNegotiations: 0, confirmedOrders: 0, openJobs: 0, newApplications: 0, pendingInvitations: 0 }
  if (!supabase) return empty
  const call = async (name) => {
    const { data, error } = await supabase.rpc(name)
    if (error) throw error
    return data
  }
  if (role === 'company') {
    const [apps, invites, jobs] = await Promise.all([
      call('list_company_applications'),
      call('list_company_invitations'),
      supabase.from('jobs').select('id', { count: 'exact', head: true }).eq('status', 'open'),
    ])
    if (jobs.error) throw jobs.error
    return {
      ...empty,
      openJobs: jobs.count ?? 0,
      newApplications: apps.filter((a) => a.status === 'submitted').length,
      pendingInvitations: invites.filter((i) => i.status === 'pending').length,
    }
  }
  const [offers, orders] = await Promise.all([call('list_my_offers'), call('list_my_orders')])
  const open = offers.filter((o) => o.status === 'open')
  const me = role === 'farmer' ? 'farmer' : 'buyer'
  const stats = {
    ...empty,
    openNegotiations: open.length,
    waitingForYou: open.filter((o) => o.awaiting === me).length,
    confirmedOrders: orders.filter((o) => o.status === 'confirmed').length,
  }
  if (role === 'farmer') {
    const { count, error } = await supabase.from('products').select('id', { count: 'exact', head: true }).eq('status', 'active')
    if (error) throw error
    stats.activeListings = count ?? 0
  }
  return stats
}
