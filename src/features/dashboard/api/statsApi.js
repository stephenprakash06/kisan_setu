import { supabase } from '../../../lib/supabaseClient.js'

async function count(table, filters) {
  let q = supabase.from(table).select('id', { count: 'exact', head: true })
  for (const [col, val] of Object.entries(filters)) q = q.eq(col, val)
  const { count: n, error } = await q
  if (error) throw error
  return n ?? 0
}

export async function getFarmerStats() {
  if (!supabase) return { activeListings: 0, openOffers: 0, confirmedOrders: 0 }
  const [activeListings, openOffers, confirmedOrders] = await Promise.all([
    count('products', { status: 'active' }),
    count('offers', { status: 'open' }),
    count('orders', { status: 'confirmed' }),
  ])
  return { activeListings, openOffers, confirmedOrders }
}
