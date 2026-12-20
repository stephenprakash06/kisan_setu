import { supabase } from '../../../lib/supabaseClient.js'

// Counts come from the same checked functions the offer and order pages use.
export async function getStats(role) {
  const empty = { activeListings: 0, waitingForYou: 0, openNegotiations: 0, confirmedOrders: 0 }
  if (!supabase) return empty
  const [offers, orders] = await Promise.all([supabase.rpc('list_my_offers'), supabase.rpc('list_my_orders')])
  if (offers.error) throw offers.error
  if (orders.error) throw orders.error
  const open = offers.data.filter((o) => o.status === 'open')
  const me = role === 'farmer' ? 'farmer' : 'buyer'
  const stats = {
    ...empty,
    openNegotiations: open.length,
    waitingForYou: open.filter((o) => o.awaiting === me).length,
    confirmedOrders: orders.data.filter((o) => o.status === 'confirmed').length,
  }
  if (role === 'farmer') {
    const { count, error } = await supabase.from('products').select('id', { count: 'exact', head: true }).eq('status', 'active')
    if (error) throw error
    stats.activeListings = count ?? 0
  }
  return stats
}
