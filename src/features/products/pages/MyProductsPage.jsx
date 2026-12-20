import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../auth/AuthContext.js'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import { publicUrl } from '../../media/api/mediaApi.js'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { formatINR, formatQty } from '../../../lib/format.js'
import { GRADES, PRODUCT_STATUS_LABEL } from '../../../lib/options.js'
import { listMyProducts, setProductStatus } from '../api/productsApi.js'

const FILTERS = [['all', 'All'], ['active', 'Active'], ['inactive', 'Inactive'], ['sold_out', 'Sold out'], ['archived', 'Archived']]
const gradeLabel = (v) => GRADES.find((g) => g.value === v)?.label ?? v
const badge = {
  active: 'bg-primary-tint text-primary',
  inactive: 'bg-surface text-muted border border-line',
  sold_out: 'bg-warn-bg text-warn',
  archived: 'bg-surface text-muted border border-line',
  removed: 'bg-danger-bg text-danger',
}
const btn = 'min-h-11 rounded-lg border border-primary px-3 text-sm text-primary'

export default function MyProductsPage() {
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  const location = useLocation()
  const [filter, setFilter] = useState('all')
  const [confirmId, setConfirmId] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(location.state?.notice ?? '')
  const verified = profile.verification === 'verified'

  const products = useQuery({ queryKey: ['my-products'], queryFn: listMyProducts })
  const change = useMutation({
    mutationFn: ({ id, status }) => setProductStatus(id, status),
    onSuccess: () => {
      setConfirmId(null)
      queryClient.invalidateQueries({ queryKey: ['my-products'] })
      queryClient.invalidateQueries({ queryKey: ['farmer-stats'] })
    },
    onError: (e) => {
      setConfirmId(null)
      setError(friendlyDbError(e))
    },
  })
  const act = (id, status) => {
    setError('')
    setNotice('')
    change.mutate({ id, status })
  }

  const all = products.data ?? []
  const shown = filter === 'all' ? all : all.filter((p) => p.status === filter)

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">My products</h1>
        {verified ? (
          <Link to="/farmer/products/new" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white">
            Add product
          </Link>
        ) : (
          <button disabled className="min-h-11 cursor-not-allowed rounded-lg bg-primary px-4 text-sm font-medium text-white opacity-50">
            Add product
          </button>
        )}
      </div>
      {!verified && (
        <Alert tone="info">
          Only verified farmers can add products.{' '}
          <Link to="/farmer/verification" className="font-medium underline">
            Open verification
          </Link>
        </Alert>
      )}
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      <div role="tablist" aria-label="Filter by status" className="flex flex-wrap gap-2">
        {FILTERS.map(([value, label]) => (
          <button
            key={value}
            role="tab"
            aria-selected={filter === value}
            onClick={() => setFilter(value)}
            className={`min-h-11 rounded-lg px-3 text-sm ${filter === value ? 'bg-primary text-white' : 'border border-line text-ink'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {products.isPending && <Spinner />}
      {products.isError && <Alert tone="error">{friendlyDbError(products.error)}</Alert>}
      {products.isSuccess && shown.length === 0 && (
        <div className="rounded-xl border border-line p-8 text-center text-muted">
          {all.length === 0 ? 'You have no products yet.' : 'No products with this status.'}
        </div>
      )}

      <ul className="flex flex-col gap-3">
        {shown.map((p) => {
          const first = [...(p.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0]
          const url = first && publicUrl('product-images', first.storage_path)
          return (
            <li key={p.id} className="flex flex-col gap-3 rounded-xl border border-line p-4 sm:flex-row sm:items-center">
              {url ? (
                <img src={url} alt="" className="h-20 w-28 shrink-0 rounded-lg object-cover" />
              ) : (
                <div aria-hidden="true" className="h-20 w-28 shrink-0 rounded-lg bg-primary-tint" />
              )}
              <div className="flex flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold">{p.crop_name}</h2>
                  <span className={`rounded-full px-3 py-0.5 text-xs font-medium ${badge[p.status]}`}>{PRODUCT_STATUS_LABEL[p.status]}</span>
                </div>
                <p className="text-sm text-muted">
                  {formatINR(p.expected_price)} per {p.unit} · {formatQty(p.quantity_available)} {p.unit} · {gradeLabel(p.quality_grade)} · {p.district}, {p.state}
                </p>
              </div>
              {p.status !== 'removed' && (
                <div className="flex flex-wrap gap-2">
                  {p.status !== 'archived' && (
                    <Link to={`/farmer/products/${p.id}/edit`} className={`${btn} inline-flex items-center`}>
                      Edit
                    </Link>
                  )}
                  {p.status === 'active' && (
                    <button className={btn} onClick={() => act(p.id, 'inactive')}>
                      Deactivate
                    </button>
                  )}
                  {(p.status === 'inactive' || p.status === 'sold_out') && (
                    <button className={btn} onClick={() => act(p.id, 'active')}>
                      Activate
                    </button>
                  )}
                  {p.status === 'archived' && (
                    <button className={btn} onClick={() => act(p.id, 'inactive')}>
                      Restore
                    </button>
                  )}
                  {p.status !== 'archived' &&
                    (confirmId === p.id ? (
                      <button className="min-h-11 rounded-lg bg-danger px-3 text-sm text-white" onClick={() => act(p.id, 'archived')}>
                        Confirm archive
                      </button>
                    ) : (
                      <button className="min-h-11 px-3 text-sm text-danger underline" onClick={() => setConfirmId(p.id)}>
                        Archive
                      </button>
                    ))}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
