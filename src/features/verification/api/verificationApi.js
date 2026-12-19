import { supabase } from '../../../lib/supabaseClient.js'

const BUCKET = 'verification-docs'
const EXTENSIONS = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' }

function client() {
  if (!supabase) throw new Error('The app is not configured. Open /setup-check.')
  return supabase
}

// ----- farmer and company -----
export async function uploadProof(userId, file) {
  const path = `${userId}/${crypto.randomUUID()}.${EXTENSIONS[file.type]}`
  const { error } = await client().storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false })
  if (error) throw error
  return path
}

export async function submitRequest({ documentType, documentPath, registrationType, registrationNumber }) {
  const { data, error } = await client().rpc('request_verification', {
    p_document_type: documentType,
    p_document_path: documentPath,
    p_registration_type: registrationType ?? null,
    p_registration_number: registrationNumber ?? null,
  })
  if (error) throw error
  return data
}

export async function listMyRequests() {
  const { data, error } = await client()
    .from('verification_requests')
    .select('id, status, document_type, registration_type, registration_number, reject_reason, created_at, reviewed_at')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

// ----- admin -----
export async function fetchQueue() {
  const { data, error } = await client().rpc('admin_verification_queue')
  if (error) throw error
  return data
}

export async function createProofLink(path) {
  const { data, error } = await client().storage.from(BUCKET).createSignedUrl(path, 60)
  if (error) throw error
  return data.signedUrl
}

// Returns the proof file path so the caller can delete the file.
export async function decide({ requestId, approve, reason }) {
  const { data, error } = await client().rpc('admin_decide_verification', {
    p_request_id: requestId,
    p_approve: approve,
    p_reason: reason ?? null,
  })
  if (error) throw error
  return data
}

export async function removeProof(path) {
  const { error } = await client().storage.from(BUCKET).remove([path])
  if (error) throw error
}

export async function markDeleted(requestId) {
  const { error } = await client().rpc('admin_mark_document_deleted', { p_request_id: requestId })
  if (error) throw error
}

export async function listUndeleted() {
  const { data, error } = await client().rpc('admin_undeleted_documents')
  if (error) throw error
  return data
}
