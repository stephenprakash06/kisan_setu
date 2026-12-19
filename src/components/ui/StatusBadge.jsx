const styles = {
  verified: 'bg-primary-tint text-primary',
  pending: 'bg-warn-bg text-warn',
  rejected: 'bg-danger-bg text-danger',
  unverified: 'bg-surface text-muted border border-line',
}
const labels = { verified: 'Verified', pending: 'Under review', rejected: 'Rejected', unverified: 'Not verified' }

export default function StatusBadge({ status }) {
  return (
    <span className={`inline-block rounded-full px-3 py-0.5 text-xs font-medium ${styles[status] ?? styles.unverified}`}>
      {labels[status] ?? labels.unverified}
    </span>
  )
}
