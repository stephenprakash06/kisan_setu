import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../auth/AuthContext.js'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import FarmerCard from '../components/FarmerCard.jsx'
import OfferForm from '../../offers/components/OfferForm.jsx'
import { gradeLabel } from '../../../lib/options.js'
import { publicUrl } from '../../media/api/mediaApi.js'
import { listMyOffers, submitOffer } from '../../offers/api/offersApi.js'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { formatINR, formatQty } from '../../../lib/format.js'
import { getPublicProduct } from '../api/marketplaceApi.js'
import ReportButton from '../../reports/components/ReportButton.jsx'

function OfferPanel({ product }) {
  const { loading, session, profile } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const isBuyer = profile?.role === 'buyer'
  const mine = useQuery({ queryKey: ['my-offers'], queryFn: listMyOffers, enabled: isBuyer })

  if (loading) return <Spinner />
  if (!session) {
    return (
      <Alert tone="info">
        Log in as a buyer to make an offer.{' '}
        <Link to="/login" state={{ from: location.pathname }} className="font-medium underline">Log in</Link> or{' '}
        <Link to="/signup" className="font-medium underline">create an account</Link>.
      </Alert>
    )
  }
  if (!isBuyer) {
    return <Alert tone="info">{profile?.id === product.farmer_id ? 'This is your own listing.' : 'Only buyers can make offers.'}</Alert>
  }
  if (mine.isPending) return <Spinner />
  const open = (mine.data ?? []).find((o) => o.product_id === product.id && o.status === 'open')
  if (open) {
    return <Alert tone="info">You already have an open negotiation on this product. <Link to={`/buyer/offers/${open.offer_id}`} className="font-medium underline">View it</Link></Alert>
  }
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
      <h2 className="text-lg font-semibold">Make an offer</h2>
      <p className="text-sm text-muted">The farmer can accept, decline or answer with a different price. Nothing is bought until someone accepts.</p>
      <OfferForm
        unit={product.unit}
        maxQuantity={Number(product.quantity_available)}
        defaults={{ price: String(product.expected_price) }}
        submitLabel="Send offer"
        onSubmit={async ({ quantity, price, note }) => {
          const id = await submitOffer({ productId: product.id, quantity, price, note })
          queryClient.invalidateQueries({ queryKey: ['my-offers'] })
          navigate(`/buyer/offers/${id}`)
        }}
      />
    </div>
  )
}

export default function ProductDetailPage() {
  const { id } = useParams()
  const product = useQuery({ queryKey: ['public-product', id], queryFn: () => getPublicProduct(id) })

  if (product.isPending) return <Spinner />
  if (product.isError) return <Alert tone="error">{friendlyDbError(product.error)}</Alert>
  const p = product.data
  if (!p) {
    return (
      <section className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold">Product not available</h1>
        <p className="text-muted">This product is not for sale right now.</p>
        <Link to="/products" className="text-primary underline">Back to products</Link>
      </section>
    )
  }
  const images = [...(p.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order)
  return (
    <section className="flex flex-col gap-5">
      <Link to="/products" className="text-sm text-primary underline">Back to products</Link>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          {images.length > 0 ? (
            images.map((img, i) => <img key={img.id} src={publicUrl('product-images', img.storage_path)} alt={i === 0 ? p.crop_name : ''} className="w-full rounded-xl object-cover" />)
          ) : (
            <div aria-hidden="true" className="h-64 rounded-xl bg-primary-tint" />
          )}
        </div>
        <div className="flex flex-col gap-4">
          <div>
            <h1 className="text-3xl font-bold">{p.crop_name}</h1>
            {p.variety && <p className="text-muted">{p.variety}</p>}
          </div>
          <p className="text-2xl font-semibold text-primary">{formatINR(p.expected_price)} per {p.unit}</p>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted">Available</dt><dd>{formatQty(p.quantity_available)} {p.unit}</dd>
            <dt className="text-muted">Quality</dt><dd>{gradeLabel(p.quality_grade)}</dd>
            <dt className="text-muted">Location</dt><dd>{p.district}, {p.state}</dd>
            {p.harvest_date && (<><dt className="text-muted">Harvested</dt><dd>{p.harvest_date}</dd></>)}
            {p.available_from && (<><dt className="text-muted">Available from</dt><dd>{p.available_from}</dd></>)}
            {p.available_until && (<><dt className="text-muted">Available until</dt><dd>{p.available_until}</dd></>)}
          </dl>
          {p.description && <p className="whitespace-pre-line text-sm">{p.description}</p>}
          {p.farmer_profiles && (
            <div>
              <h2 className="mb-2 text-sm font-medium text-muted">Sold by</h2>
              <ul><FarmerCard farmer={p.farmer_profiles} /></ul>
            </div>
          )}
          <OfferPanel product={p} />
          <ReportButton type="product" targetId={p.id} />
        </div>
      </div>
    </section>
  )
}
