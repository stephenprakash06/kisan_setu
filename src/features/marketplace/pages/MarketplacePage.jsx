import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import FormField from '../../../components/ui/FormField.jsx'
import Button from '../../../components/ui/Button.jsx'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import ProductCard from '../components/ProductCard.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { GRADES, INDIAN_STATES } from '../../../lib/options.js'
import { PAGE_SIZE, searchProducts } from '../api/marketplaceApi.js'

const EMPTY = { crop: '', state: '', district: '', grade: '', minPrice: '', maxPrice: '', minQty: '', sort: 'newest' }
const SORTS = [{ value: 'newest', label: 'Newest first' }, { value: 'price_asc', label: 'Price: low to high' }, { value: 'price_desc', label: 'Price: high to low' }]
const isBadNumber = (v) => v !== '' && !(Number.isFinite(Number(v)) && Number(v) >= 0)

// Open to everyone. Buying needs a login (checked on the product page and by the database).
export default function MarketplacePage() {
  const [draft, setDraft] = useState(EMPTY)
  const [filters, setFilters] = useState(EMPTY)
  const [page, setPage] = useState(1)
  const [formError, setFormError] = useState('')

  const results = useQuery({ queryKey: ['marketplace', filters, page], queryFn: () => searchProducts({ ...filters, page }), placeholderData: keepPreviousData })
  const set = (key) => (e) => setDraft({ ...draft, [key]: e.target.value })

  function apply(event) {
    event.preventDefault()
    if (isBadNumber(draft.minPrice) || isBadNumber(draft.maxPrice) || isBadNumber(draft.minQty)) {
      setFormError('Prices and quantity must be numbers of 0 or more.')
      return
    }
    setFormError('')
    setFilters(draft)
    setPage(1)
  }
  function clear() {
    setDraft(EMPTY)
    setFilters(EMPTY)
    setFormError('')
    setPage(1)
  }

  const total = results.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-3xl font-bold">Products</h1>
      <form onSubmit={apply} noValidate className="flex flex-col gap-3 rounded-xl border border-line p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label="Crop" value={draft.crop} onChange={set('crop')} registration={{}} placeholder="for example Tomato" />
          <div className="flex flex-col gap-1">
            <label htmlFor="f-state" className="text-sm font-medium">State</label>
            <select id="f-state" value={draft.state} onChange={set('state')} className="min-h-11 rounded-lg border border-[#9aa8a0] bg-white px-3 text-sm">
              <option value="">Any state</option>
              {INDIAN_STATES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <FormField label="District" value={draft.district} onChange={set('district')} registration={{}} />
          <div className="flex flex-col gap-1">
            <label htmlFor="f-grade" className="text-sm font-medium">Quality</label>
            <select id="f-grade" value={draft.grade} onChange={set('grade')} className="min-h-11 rounded-lg border border-[#9aa8a0] bg-white px-3 text-sm">
              <option value="">Any quality</option>
              {GRADES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
            </select>
          </div>
          <FormField label="Lowest price (₹)" inputMode="decimal" value={draft.minPrice} onChange={set('minPrice')} registration={{}} />
          <FormField label="Highest price (₹)" inputMode="decimal" value={draft.maxPrice} onChange={set('maxPrice')} registration={{}} />
          <FormField label="At least this quantity" inputMode="decimal" value={draft.minQty} onChange={set('minQty')} registration={{}} />
          <div className="flex flex-col gap-1">
            <label htmlFor="f-sort" className="text-sm font-medium">Sort by</label>
            <select id="f-sort" value={draft.sort} onChange={set('sort')} className="min-h-11 rounded-lg border border-[#9aa8a0] bg-white px-3 text-sm">
              {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
        </div>
        {formError && <Alert tone="error">{formError}</Alert>}
        <div className="flex gap-3">
          <Button type="submit">Search</Button>
          <Button type="button" variant="secondary" onClick={clear}>Clear</Button>
        </div>
      </form>

      {results.isPending && <Spinner />}
      {results.isError && <Alert tone="error">{friendlyDbError(results.error)}</Alert>}
      {results.isSuccess && (
        <>
          <p className="text-sm text-muted" aria-live="polite">{total === 0 ? 'No products found.' : `${total} product${total === 1 ? '' : 's'} found`}</p>
          {total === 0 && <div className="rounded-xl border border-line p-8 text-center text-muted">Try fewer filters or a different crop name.</div>}
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {results.data.items.map((p) => <ProductCard key={p.id} product={p} />)}
          </ul>
          {pages > 1 && (
            <nav aria-label="Pages" className="flex items-center justify-center gap-4">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span className="text-sm">Page {page} of {pages}</span>
              <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
            </nav>
          )}
        </>
      )}
    </section>
  )
}
