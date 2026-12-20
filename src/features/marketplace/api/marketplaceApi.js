import { supabase } from '../../../lib/supabaseClient.js'

export const PAGE_SIZE = 12

function client() {
  if (!supabase) throw new Error('The app is not configured. Open /setup-check.')
  return supabase
}

// Makes user text safe inside a LIKE pattern.
export const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`)

// Works for visitors too: Row Level Security lets them read only active products.
export async function searchProducts({ crop, state, district, grade, minPrice, maxPrice, minQty, sort = 'newest', page = 1 } = {}) {
  let q = client()
    .from('products')
    .select('id, crop_name, variety, quantity_available, unit, quality_grade, expected_price, state, district, created_at, product_images(storage_path, sort_order)', { count: 'exact' })
    .eq('status', 'active')
  if (crop?.trim()) q = q.ilike('crop_name_norm', `%${escapeLike(crop.trim().toLowerCase())}%`)
  if (state) q = q.eq('state', state)
  if (district?.trim()) q = q.ilike('district', `%${escapeLike(district.trim())}%`)
  if (grade) q = q.eq('quality_grade', grade)
  if (minPrice !== '' && minPrice != null) q = q.gte('expected_price', Number(minPrice))
  if (maxPrice !== '' && maxPrice != null) q = q.lte('expected_price', Number(maxPrice))
  if (minQty !== '' && minQty != null) q = q.gte('quantity_available', Number(minQty))
  const order = { newest: ['created_at', false], price_asc: ['expected_price', true], price_desc: ['expected_price', false] }[sort] ?? ['created_at', false]
  q = q.order(order[0], { ascending: order[1] }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
  const { data, count, error } = await q
  if (error) throw error
  return { items: data, total: count ?? 0 }
}

export async function getPublicProduct(id) {
  const { data, error } = await client()
    .from('products')
    .select(
      'id, farmer_id, crop_name, variety, description, quantity_available, unit, quality_grade, expected_price, state, district, harvest_date, available_from, available_until, created_at, ' +
        'product_images(id, storage_path, sort_order), ' +
        'farmer_profiles(profile_id, experience_years, crops, skills, availability, profiles(full_name, avatar_path, verification, state, district))',
    )
    .eq('id', id)
    .eq('status', 'active')
    .maybeSingle()
  if (error) throw error
  return data
}

export async function searchFarmers({ state, availability, verifiedOnly, page = 1 } = {}) {
  let q = client()
    .from('farmer_profiles')
    .select('profile_id, experience_years, crops, skills, availability, profiles!inner(full_name, avatar_path, verification, state, district)', { count: 'exact' })
  if (state) q = q.eq('profiles.state', state)
  if (availability) q = q.eq('availability', availability)
  if (verifiedOnly) q = q.eq('profiles.verification', 'verified')
  q = q.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
  const { data, count, error } = await q
  if (error) throw error
  return { items: data, total: count ?? 0 }
}
