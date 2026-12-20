import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../../auth/AuthContext.js'

vi.mock('../api/marketplaceApi.js', () => ({ getPublicProduct: vi.fn() }))
vi.mock('../../offers/api/offersApi.js', () => ({ listMyOffers: vi.fn(), submitOffer: vi.fn() }))
import * as market from '../api/marketplaceApi.js'
import * as offers from '../../offers/api/offersApi.js'
import ProductDetailPage from './ProductDetailPage.jsx'

const product = {
  id: 'p1', farmer_id: 'farmer-1', crop_name: 'Tomato', variety: null, description: 'Fresh', quantity_available: 400, unit: 'kg', quality_grade: 'grade_a', expected_price: 30,
  state: 'Andhra Pradesh', district: 'Kurnool', harvest_date: null, available_from: null, available_until: null, product_images: [],
  farmer_profiles: { profile_id: 'farmer-1', experience_years: 8, crops: ['Tomato'], skills: [], availability: 'available', profiles: { full_name: 'Asha Rao', avatar_path: null, verification: 'verified', state: 'Andhra Pradesh', district: 'Kurnool' } },
}
const guest = { loading: false, session: null, profile: null, role: null }
const as = (role, id = 'user-1') => ({ loading: false, session: { user: { id } }, profile: { id, role, status: 'active', verification: 'verified', full_name: 'Someone' }, role })

function renderPage(auth) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={{ profileError: false, retryProfile() {}, signOut() {}, ...auth }}>
        <MemoryRouter initialEntries={['/products/p1']}>
          <Routes>
            <Route path="/products/:id" element={<ProductDetailPage />} />
            <Route path="/buyer/offers/:id" element={<p>offer page</p>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

describe('ProductDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    market.getPublicProduct.mockResolvedValue(product)
    offers.listMyOffers.mockResolvedValue([])
    offers.submitOffer.mockResolvedValue('offer-1')
  })

  it('shows the product and the farmer card to a visitor, without private details', async () => {
    renderPage(guest)
    expect(await screen.findByRole('heading', { name: 'Tomato' })).toBeInTheDocument()
    expect(screen.getByText('Asha Rao')).toBeInTheDocument()
    expect(screen.getByText('Verified')).toBeInTheDocument()
    expect(screen.queryByText(/Village/i)).not.toBeInTheDocument()
  })

  it('asks a visitor to log in and keeps the way back to this product', async () => {
    renderPage(guest)
    const link = await screen.findByRole('link', { name: 'Log in' })
    expect(link).toHaveAttribute('href', '/login')
    expect(screen.queryByRole('button', { name: 'Send offer' })).not.toBeInTheDocument()
  })

  it('tells a farmer or company only buyers can offer, and owners about their own listing', async () => {
    renderPage(as('farmer'))
    expect(await screen.findByText('Only buyers can make offers.')).toBeInTheDocument()
  })

  it('tells the owner it is their own listing', async () => {
    renderPage(as('farmer', 'farmer-1'))
    expect(await screen.findByText('This is your own listing.')).toBeInTheDocument()
  })

  it('shows the offer form to a buyer, prefilled with the listed price', async () => {
    renderPage(as('buyer'))
    expect(await screen.findByRole('button', { name: 'Send offer' })).toBeInTheDocument()
    expect(screen.getByLabelText('Price per kg (₹)')).toHaveValue('30')
  })

  it('refuses a quantity above the stock without sending', async () => {
    const user = renderPage(as('buyer'))
    await user.type(await screen.findByLabelText('Quantity (kg)'), '500')
    await user.click(screen.getByRole('button', { name: 'Send offer' }))
    expect(await screen.findByText('Only 400 available')).toBeInTheDocument()
    expect(offers.submitOffer).not.toHaveBeenCalled()
  })

  it('sends a valid offer and opens the negotiation', async () => {
    const user = renderPage(as('buyer'))
    await user.type(await screen.findByLabelText('Quantity (kg)'), '100')
    const price = screen.getByLabelText('Price per kg (₹)')
    await user.clear(price)
    await user.type(price, '25')
    expect(screen.getByText(/2,500/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Send offer' }))
    await waitFor(() => expect(offers.submitOffer).toHaveBeenCalledWith({ productId: 'p1', quantity: 100, price: 25, note: '' }))
    expect(await screen.findByText('offer page')).toBeInTheDocument()
  })

  it('shows the database message if the offer is refused', async () => {
    offers.submitOffer.mockRejectedValue({ code: '23514', message: 'You already have an open negotiation on this product.' })
    const user = renderPage(as('buyer'))
    await user.type(await screen.findByLabelText('Quantity (kg)'), '10')
    await user.click(screen.getByRole('button', { name: 'Send offer' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('already have an open negotiation')
  })

  it('points to the existing negotiation instead of showing the form', async () => {
    offers.listMyOffers.mockResolvedValue([{ offer_id: 'o9', product_id: 'p1', status: 'open' }])
    renderPage(as('buyer'))
    expect(await screen.findByRole('link', { name: 'View it' })).toHaveAttribute('href', '/buyer/offers/o9')
    expect(screen.queryByRole('button', { name: 'Send offer' })).not.toBeInTheDocument()
  })

  it('shows "not available" for a missing or hidden product', async () => {
    market.getPublicProduct.mockResolvedValue(null)
    renderPage(guest)
    expect(await screen.findByText('Product not available')).toBeInTheDocument()
  })
})
