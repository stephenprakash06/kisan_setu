// Only allow redirects to a path inside this site. Blocks open-redirect tricks.
export function safeRedirect(path, fallback = '/dashboard') {
  if (typeof path !== 'string') return fallback
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return fallback
  return path
}
