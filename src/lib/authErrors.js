// Turns auth errors into short, safe messages. Visitors never see raw server details.
// While developing (npm run dev only) the real cause is added in brackets and logged to the console.
const MESSAGES = {
  invalid_credentials: 'Email or password is incorrect.',
  email_not_confirmed: 'Please confirm your email first. Check your inbox for the link.',
  over_request_rate_limit: 'Too many attempts. Please wait a few minutes and try again.',
  over_email_send_rate_limit: 'Too many emails were requested. Please wait a few minutes and try again.',
  weak_password: 'That password is too weak. Use at least 8 characters with letters and digits.',
  same_password: 'Choose a password different from your old one.',
  signup_disabled: 'Sign-up is currently closed.',
}

export function friendlyAuthError(error) {
  if (MESSAGES[error?.code]) return MESSAGES[error.code]
  const generic = 'Something went wrong. Please try again.'
  if (import.meta.env.DEV) {
    console.error('Auth error:', error)
    const detail = [error?.code, error?.status, error?.message].filter(Boolean).join(' | ')
    return `${generic} [Developer detail: ${detail || 'no detail'}]`
  }
  return generic
}
