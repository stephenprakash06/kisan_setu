import { supabase } from '../../../lib/supabaseClient.js'
import { extensionForType } from '../../../lib/imageProcessing.js'

function client() {
  if (!supabase) throw new Error('The app is not configured. Open /setup-check.')
  return supabase
}

const COLUMNS =
  'id, crop_name, variety, description, quantity_available, unit, quality_grade, expected_price, state, district, village, ' +
  'harvest_date, available_from, available_until, status, created_at, product_images(id, storage_path, sort_order)'

// Row Level Security makes these return only the signed-in farmer's own products.
export async function listMyProducts() {
  const { data, error } = await client().from('products').select(COLUMNS).order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function getProduct(id) {
  const { data, error } = await client().from('products').select(COLUMNS).eq('id', id).single()
  if (error) throw error
  return data
}

export async function createProduct(farmerId, row, publishNow = true) {
  const { data, error } = await client()
    .from('products')
    .insert({ ...row, farmer_id: farmerId, status: publishNow ? 'active' : 'inactive' })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

export async function updateProduct(id, row) {
  const { error } = await client().from('products').update(row).eq('id', id)
  if (error) throw error
}

export async function setProductStatus(id, status) {
  const { error } = await client().from('products').update({ status }).eq('id', id)
  if (error) throw error
}

// Offers on the farmer's own product (readable by them). Used to lock crop name and unit.
export async function countOffers(productId) {
  const { count, error } = await client().from('offers').select('id', { count: 'exact', head: true }).eq('product_id', productId)
  if (error) throw error
  return count ?? 0
}

export async function uploadProductImage(farmerId, productId, blob, sortOrder) {
  const db = client()
  const path = `${farmerId}/${productId}/${crypto.randomUUID()}.${extensionForType(blob.type)}`
  const up = await db.storage.from('product-images').upload(path, blob, { contentType: blob.type, upsert: false })
  if (up.error) throw up.error
  const row = await db.from('product_images').insert({ product_id: productId, storage_path: path, sort_order: sortOrder })
  if (row.error) {
    await db.storage.from('product-images').remove([path])
    throw row.error
  }
  return path
}

export async function removeProductImage(image) {
  const db = client()
  const row = await db.from('product_images').delete().eq('id', image.id)
  if (row.error) throw row.error
  await db.storage.from('product-images').remove([image.storage_path])
}
