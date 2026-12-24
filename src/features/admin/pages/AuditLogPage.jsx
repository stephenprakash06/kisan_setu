import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import Pager from '../components/Pager.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { listAudit } from '../api/adminApi.js'

export default function AuditLogPage() {
  const [page, setPage] = useState(1)
  const log = useQuery({ queryKey: ['admin-audit', page], queryFn: () => listAudit({ page }), placeholderData: keepPreviousData })
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Audit log</h1>
      <p className="text-sm text-muted">Administrator actions and looks at private data. Entries cannot be edited or deleted.</p>
      {log.isPending && <Spinner />}
      {log.isError && <Alert tone="error">{friendlyDbError(log.error)}</Alert>}
      {log.isSuccess && log.data.total === 0 && <p className="text-muted">No entries yet.</p>}
      {log.isSuccess && log.data.total > 0 && (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-muted"><th className="p-2">When</th><th className="p-2">Admin</th><th className="p-2">Action</th><th className="p-2">Record</th><th className="p-2">Reason</th></tr></thead>
            <tbody>
              {log.data.items.map((e) => (
                <tr key={e.id} className="border-t border-line">
                  <td className="p-2">{new Date(e.created_at).toLocaleString()}</td>
                  <td className="p-2">{e.profiles?.full_name ?? 'Unknown'}</td>
                  <td className="p-2">{e.action.replaceAll('_', ' ')}</td>
                  <td className="p-2">{e.target_table}{e.target_id ? ` ${String(e.target_id).slice(0, 8)}` : ''}</td>
                  <td className="p-2">{e.details?.reason ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} total={log.data?.total ?? 0} onPage={setPage} />
    </section>
  )
}
