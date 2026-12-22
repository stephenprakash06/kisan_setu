import { supabase } from '../../../lib/supabaseClient.js'

function client() {
  if (!supabase) throw new Error('The app is not configured. Open /setup-check.')
  return supabase
}

// Reads only the caller's own account state through a database function.
export async function getMyProfile() {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('get_my_profile')
  if (error) throw error
  return data?.[0] ?? null
}

export async function getFarmerProfile(userId) {
  const db = client()
  const [profile, farmer, contact] = await Promise.all([
    db.from('profiles').select('id, full_name, avatar_path, state, district, village, updated_at').eq('id', userId).single(),
    db.from('farmer_profiles').select('experience_years, bio, crops, skills, resources, availability, availability_note').eq('profile_id', userId).single(),
    db.from('profile_contacts').select('phone').eq('profile_id', userId).maybeSingle(),
  ])
  for (const r of [profile, farmer, contact]) if (r.error) throw r.error
  return { profile: profile.data, farmer: farmer.data, phone: contact.data?.phone ?? '' }
}

// payload comes from toFarmerProfilePayload(). Saved one part at a time; the first failure stops and is reported.
export async function saveFarmerProfile(userId, { profile, farmer, phone }) {
  const db = client()
  const a = await db.from('profiles').update(profile).eq('id', userId)
  if (a.error) throw a.error
  const b = await db.from('farmer_profiles').update(farmer).eq('profile_id', userId)
  if (b.error) throw b.error
  const c = phone
    ? await db.from('profile_contacts').upsert({ profile_id: userId, phone }, { onConflict: 'profile_id' })
    : await db.from('profile_contacts').delete().eq('profile_id', userId)
  if (c.error) throw c.error
}

// The picture always lives at <user id>/avatar.webp, so replacing it overwrites the old file.
export async function saveAvatar(userId, blob) {
  const db = client()
  const path = `${userId}/avatar.webp`
  const up = await db.storage.from('avatars').upload(path, blob, { contentType: blob.type, upsert: true })
  if (up.error) throw up.error
  const row = await db.from('profiles').update({ avatar_path: path }).eq('id', userId)
  if (row.error) throw row.error
  return path
}

export async function removeAvatar(userId) {
  const db = client()
  const row = await db.from('profiles').update({ avatar_path: null }).eq('id', userId)
  if (row.error) throw row.error
  await db.storage.from('avatars').remove([`${userId}/avatar.webp`])
}

export async function getBuyerProfile(userId) {
  const db = client()
  const [profile, buyer, contact] = await Promise.all([
    db.from('profiles').select('id, full_name, avatar_path, state, district, updated_at').eq('id', userId).single(),
    db.from('buyer_profiles').select('buyer_type, business_name, about, interested_crops').eq('profile_id', userId).single(),
    db.from('profile_contacts').select('phone').eq('profile_id', userId).maybeSingle(),
  ])
  for (const r of [profile, buyer, contact]) if (r.error) throw r.error
  return { profile: profile.data, buyer: buyer.data, phone: contact.data?.phone ?? '' }
}

export async function saveBuyerProfile(userId, { profile, buyer, phone }) {
  const db = client()
  const a = await db.from('profiles').update(profile).eq('id', userId)
  if (a.error) throw a.error
  const b = await db.from('buyer_profiles').update(buyer).eq('profile_id', userId)
  if (b.error) throw b.error
  const c = phone
    ? await db.from('profile_contacts').upsert({ profile_id: userId, phone }, { onConflict: 'profile_id' })
    : await db.from('profile_contacts').delete().eq('profile_id', userId)
  if (c.error) throw c.error
}

export async function getCompany(userId) {
  const db = client()
  const [profile, company] = await Promise.all([
    db.from('profiles').select('id, full_name, avatar_path, updated_at').eq('id', userId).single(),
    db.from('companies').select('id, name, description, state, district, address, website, contact_email, contact_phone').eq('owner_id', userId).single(),
  ])
  for (const r of [profile, company]) if (r.error) throw r.error
  return { profile: profile.data, company: company.data }
}

export async function saveCompany(userId, row) {
  const { error } = await client().from('companies').update(row).eq('owner_id', userId)
  if (error) throw error
}
