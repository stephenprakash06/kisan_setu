import { supabase } from '../../../lib/supabaseClient.js'
import { PAGE_SIZE } from '../../marketplace/api/marketplaceApi.js'

function client() {
  if (!supabase) throw new Error('The app is not configured. Open /setup-check.')
  return supabase
}
const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`)

// ----- company -----
export async function getMyCompany(userId) {
  const { data, error } = await client().from('companies').select('id, name').eq('owner_id', userId).single()
  if (error) throw error
  return data
}

const JOB_COLUMNS = 'id, title, description, requirements, skills_required, job_type, state, district, pay_amount, pay_period, contract_terms, availability_required, openings, start_date, application_deadline, status, created_at'

export async function listMyJobs() {
  const { data, error } = await client().from('jobs').select(JOB_COLUMNS).order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function getMyJob(id) {
  const { data, error } = await client().from('jobs').select(JOB_COLUMNS).eq('id', id).single()
  if (error) throw error
  return data
}

export async function createJob(companyId, row, publishNow) {
  const { data, error } = await client().from('jobs').insert({ ...row, company_id: companyId, status: publishNow ? 'open' : 'draft' }).select('id').single()
  if (error) throw error
  return data.id
}

export async function updateJob(id, row) {
  const { error } = await client().from('jobs').update(row).eq('id', id)
  if (error) throw error
}

export async function setJobStatus(id, status) {
  const { error } = await client().from('jobs').update({ status }).eq('id', id)
  if (error) throw error
}

// ----- farmers: the job board (only open jobs of active companies are visible to them) -----
export async function listOpenJobs({ q, state, jobType, page = 1 } = {}) {
  let query = client()
    .from('jobs')
    .select('id, title, job_type, state, district, pay_amount, pay_period, openings, application_deadline, created_at, companies(name, owner_id, profiles(avatar_path))', { count: 'exact' })
    .eq('status', 'open')
  if (q?.trim()) query = query.ilike('title', `%${escapeLike(q.trim())}%`)
  if (state) query = query.eq('state', state)
  if (jobType) query = query.eq('job_type', jobType)
  query = query.order('created_at', { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
  const { data, count, error } = await query
  if (error) throw error
  return { items: data, total: count ?? 0 }
}

export async function getOpenJob(id) {
  const { data, error } = await client()
    .from('jobs')
    .select(`${JOB_COLUMNS}, companies(name, description, state, district, website, contact_email, contact_phone, owner_id, profiles(avatar_path))`)
    .eq('id', id)
    .eq('status', 'open')
    .maybeSingle()
  if (error) throw error
  return data
}
