import { supabase } from '../../../lib/supabaseClient.js'

function client() {
  if (!supabase) throw new Error('The app is not configured. Open /setup-check.')
  return supabase
}
const rpc = async (name, args) => {
  const { data, error } = await client().rpc(name, args)
  if (error) throw error
  return data
}

export const applyToJob = ({ jobId, note }) => rpc('apply_to_job', { p_job_id: jobId, p_note: note || null })
export const setApplicationStatus = ({ applicationId, status }) => rpc('set_application_status', { p_application_id: applicationId, p_status: status })
// action: accept | withdraw
export const respondToApplication = ({ applicationId, action }) => rpc('respond_to_application', { p_application_id: applicationId, p_action: action })
export const sendInvitation = ({ jobId, farmerId, message }) => rpc('send_invitation', { p_job_id: jobId, p_farmer_id: farmerId, p_message: message || null })
// action: accept | decline. Returns 'done' or 'expired'.
export const respondToInvitation = ({ invitationId, action }) => rpc('respond_to_invitation', { p_invitation_id: invitationId, p_action: action })
export const withdrawInvitation = ({ invitationId }) => rpc('withdraw_invitation', { p_invitation_id: invitationId })
export const listMyApplications = () => rpc('list_my_applications')
export const listCompanyApplications = () => rpc('list_company_applications')
export const listMyInvitations = () => rpc('list_my_invitations')
export const listCompanyInvitations = () => rpc('list_company_invitations')

export async function searchFarmers({ state, district, crop, skill, minExperience, maxExperience, availability, verifiedOnly, page = 1, pageSize = 12 } = {}) {
  const rows = await rpc('search_farmers', {
    p_state: state || null, p_district: district || null, p_crop: crop || null, p_skill: skill || null,
    p_min_experience: minExperience === '' || minExperience == null ? null : Number(minExperience),
    p_max_experience: maxExperience === '' || maxExperience == null ? null : Number(maxExperience),
    p_availability: availability || null, p_verified_only: Boolean(verifiedOnly),
    p_limit: pageSize, p_offset: (page - 1) * pageSize,
  })
  return { items: rows, total: rows[0] ? Number(rows[0].total_count) : 0 }
}

// Everything on a public farmer card plus the profile text. Never the village or phone.
export async function getFarmerPublic(id) {
  const { data, error } = await client()
    .from('farmer_profiles')
    .select('profile_id, experience_years, bio, crops, skills, resources, availability, availability_note, profiles(full_name, avatar_path, verification, state, district)')
    .eq('profile_id', id)
    .maybeSingle()
  if (error) throw error
  return data
}
