import { supabase } from '../../../lib/supabaseClient.js'

function client() {
  if (!supabase) throw new Error('The app is not configured. Open /setup-check.')
  return supabase
}

export async function submitOffer({ productId, quantity, price, note }) {
  const { data, error } = await client().rpc('submit_offer', { p_product_id: productId, p_quantity: quantity, p_price: price, p_note: note || null })
  if (error) throw error
  return data
}

// action: accept | reject | counter | withdraw. Returns 'done' or 'expired'.
export async function respondToOffer({ offerId, action, quantity, price, note }) {
  const { data, error } = await client().rpc('respond_to_offer', {
    p_offer_id: offerId, p_action: action, p_quantity: quantity ?? null, p_price: price ?? null, p_note: note || null,
  })
  if (error) throw error
  return data
}

export async function listMyOffers() {
  const { data, error } = await client().rpc('list_my_offers')
  if (error) throw error
  return data
}

export async function getOfferHistory(offerId) {
  const { data, error } = await client()
    .from('offer_history')
    .select('id, actor_id, action, quantity, price_per_unit, note, created_at')
    .eq('offer_id', offerId)
    .order('id')
  if (error) throw error
  return data
}

export async function listMyOrders() {
  const { data, error } = await client().rpc('list_my_orders')
  if (error) throw error
  return data
}

// action: complete | cancel (cancel needs a reason)
export async function updateOrderStatus({ orderId, action, reason }) {
  const { error } = await client().rpc('update_order_status', { p_order_id: orderId, p_action: action, p_reason: reason || null })
  if (error) throw error
}
