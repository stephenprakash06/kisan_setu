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

export const startConversation = (otherId) => rpc('start_conversation', { p_other: otherId })
export const startConversationAboutJob = (jobId) => rpc('start_conversation_about_job', { p_job_id: jobId })
export const listConversations = () => rpc('list_my_conversations')
export const markConversationRead = (id) => rpc('mark_conversation_read', { p_conversation_id: id })

// The latest 100 messages, oldest first.
export async function listMessages(conversationId) {
  const { data, error } = await client()
    .from('messages')
    .select('id, sender_id, body, created_at, read_at')
    .eq('conversation_id', conversationId)
    .order('id', { ascending: false })
    .limit(100)
  if (error) throw error
  return data.reverse()
}

export async function sendMessage({ conversationId, senderId, body }) {
  const { error } = await client().from('messages').insert({ conversation_id: conversationId, sender_id: senderId, body })
  if (error) throw error
}
