import Button from '../../../components/ui/Button.jsx'
import { ADMIN_PAGE } from '../api/adminApi.js'

export default function Pager({ page, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / ADMIN_PAGE))
  if (pages <= 1) return null
  return (
    <nav aria-label="Pages" className="flex items-center justify-center gap-4">
      <Button variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
      <span className="text-sm">Page {page} of {pages}</span>
      <Button variant="secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
    </nav>
  )
}
