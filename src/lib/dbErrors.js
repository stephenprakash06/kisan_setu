// Turns database and storage errors into short, safe messages.
// Messages written by our own database functions are already user-friendly and are shown as they are.
export function friendlyDbError(error) {
  const code = error?.code
  const message = String(error?.message ?? '')
  if (code === '42501') return 'You are not allowed to do that.'
  if ((code === '23514' || code === '54000') && !/violates|constraint/i.test(message)) return message
  if (/mime type|not supported/i.test(message)) return 'That file type is not allowed.'
  if (/maximum allowed size|too large|payload/i.test(message)) return 'The file is too large.'
  if (/already exists/i.test(message)) return 'That file was already uploaded. Please try again.'
  const generic = 'Something went wrong. Please try again.'
  if (import.meta.env.DEV) {
    console.error('Database error:', error)
    return `${generic} [Developer detail: ${[code, message].filter(Boolean).join(' | ') || 'no detail'}]`
  }
  return generic
}
