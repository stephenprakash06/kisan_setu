const tones = {
  error: 'bg-danger-bg text-danger border-danger',
  success: 'bg-primary-tint text-primary border-primary',
  info: 'bg-surface text-ink border-line',
}

export default function Alert({ tone = 'info', children }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-4 py-3 text-sm ${tones[tone]}`}>
      {children}
    </div>
  )
}
