import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../../auth/AuthContext.js'

vi.mock('../../messaging/components/MessageButton.jsx', () => ({ default: () => null }))
vi.mock('../api/offersApi.js', () => ({ listMyOffers: vi.fn(), getOfferHistory: vi.fn(), respondToOffer: vi.fn() }))
import * as api from '../api/offersApi.js'
import OfferDetailPage from './OfferDetailPage.jsx'

const offer = (over = {}) => ({
  offer_id: 'o1', product_id: 'p1', crop_name: 'Tomato', unit: 'kg', listed_price: 30, available_quantity: 400, quantity: 100, price_per_unit: 28,
  status: 'open', awaiting: 'farmer', round_count: 2, expires_at: new Date(Date.now() + 5 * 864e5).toISOString(),
  farmer_id: 'f1', farmer_name: 'Asha Rao', buyer_id: 'b1', buyer_name: 'Ravi Kumar', ...over,
})
const history = [
  { id: 1, actor_id: 'b1', action: 'offer', quantity: 100, price_per_unit: 25, note: 'Can you do 25?', created_at: new Date().toISOString() },
  { id: 2, actor_id: 'f1', action: 'counteroffer', quantity: 100, price_per_unit: 28, note: null, created_at: new Date().toISOString() },
]

function renderPage(role, over) {
  api.listMyOffers.mockResolvedValue([offer(over)])
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const id = role === 'farmer' ? 'f1' : 'b1'
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={{ loading: false, session: { user: { id } }, profile: { id, role, status: 'active', verification: 'verified', full_name: 'Me' }, role, profileError: false, retryProfile() {}, signOut() {} }}>
        <MemoryRouter initialEntries={['/x/offers/o1']}>
          <Routes><Route path="/x/offers/:id" element={<OfferDetailPage role={role} />} /></Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

describe('OfferDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getOfferHistory.mockResolvedValue(history)
    api.respondToOffer.mockResolvedValue('done')
  })

  it('shows the terms, the total and the history in the viewer\'s words', async () => {
    renderPage('buyer', { awaiting: 'buyer' })
    expect(await screen.findByText(/2,800/)).toBeInTheDocument()
    expect(await screen.findByText(/You offered/)).toBeInTheDocument()
    expect(screen.getByText(/Asha Rao countered with/)).toBeInTheDocument()
    expect(screen.getByText(/Can you do 25/)).toBeInTheDocument()
    expect(screen.getByText('Round 2 of 10', { exact: false })).toBeInTheDocument()
  })

  it('gives the farmer accept, counter and decline when it is their turn', async () => {
    renderPage('farmer', { awaiting: 'farmer' })
    expect(await screen.findByText('It is your turn to answer.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Accept/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Counter' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Decline' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Withdraw offer' })).not.toBeInTheDocument()
  })

  it('shows no answer buttons to the side that is waiting, but lets the buyer withdraw', async () => {
    renderPage('buyer', { awaiting: 'farmer' })
    expect(await screen.findByText('Waiting for Asha Rao.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Accept/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Withdraw offer' })).toBeInTheDocument()
  })

  it('the farmer cannot withdraw and sees nothing while waiting', async () => {
    renderPage('farmer', { awaiting: 'buyer' })
    expect(await screen.findByText('Waiting for Ravi Kumar.')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('accepting shows the total first and needs a confirming click', async () => {
    const user = renderPage('farmer', { awaiting: 'farmer' })
    await user.click(await screen.findByRole('button', { name: /Accept/ }))
    expect(screen.getByText(/The total is/)).toHaveTextContent('2,800')
    expect(screen.getByText(/reduces your stock/)).toBeInTheDocument()
    expect(api.respondToOffer).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Yes, accept' }))
    await waitFor(() => expect(api.respondToOffer).toHaveBeenCalledWith({ offerId: 'o1', action: 'accept' }))
    expect(await screen.findByText(/An order was created/)).toBeInTheDocument()
  })

  it('a counteroffer is checked against the stock and sent with the new terms', async () => {
    const user = renderPage('farmer', { awaiting: 'farmer' })
    await user.click(await screen.findByRole('button', { name: 'Counter' }))
    const qty = screen.getByLabelText('Quantity (kg)')
    await user.clear(qty)
    await user.type(qty, '999')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('Only 400 available')).toBeInTheDocument()
    expect(api.respondToOffer).not.toHaveBeenCalled()
    await user.clear(qty)
    await user.type(qty, '80')
    const price = screen.getByLabelText('Price per kg (₹)')
    await user.clear(price)
    await user.type(price, '29.5')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.respondToOffer).toHaveBeenCalledWith({ offerId: 'o1', action: 'counter', quantity: 80, price: 29.5, note: '' }))
  })

  it('the buyer\'s button says "Revise offer"', async () => {
    renderPage('buyer', { awaiting: 'buyer' })
    expect(await screen.findByRole('button', { name: 'Revise offer' })).toBeInTheDocument()
  })

  it('hides the counter option at the round limit', async () => {
    renderPage('farmer', { awaiting: 'farmer', round_count: 10 })
    expect(await screen.findByText(/limit of 10 rounds/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Counter' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Accept/ })).toBeInTheDocument()
  })

  it('declining and withdrawing need a confirming click', async () => {
    const user = renderPage('farmer', { awaiting: 'farmer' })
    await user.click(await screen.findByRole('button', { name: 'Decline' }))
    expect(api.respondToOffer).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Confirm decline' }))
    await waitFor(() => expect(api.respondToOffer).toHaveBeenCalledWith({ offerId: 'o1', action: 'reject', note: '' }))
  })

  it('withdraw by the buyer', async () => {
    const user = renderPage('buyer', { awaiting: 'farmer' })
    await user.click(await screen.findByRole('button', { name: 'Withdraw offer' }))
    await user.click(screen.getByRole('button', { name: 'Confirm withdraw' }))
    await waitFor(() => expect(api.respondToOffer).toHaveBeenCalledWith({ offerId: 'o1', action: 'withdraw' }))
  })

  it('closed negotiations offer no actions', async () => {
    renderPage('farmer', { status: 'accepted', awaiting: 'farmer' })
    expect(await screen.findByText('This negotiation is closed.')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('an expired negotiation offers no actions', async () => {
    renderPage('buyer', { status: 'expired', awaiting: 'buyer' })
    expect(await screen.findByText('This negotiation is closed.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Withdraw offer' })).not.toBeInTheDocument()
  })

  it('tells the user when the server reports the negotiation expired', async () => {
    api.respondToOffer.mockResolvedValue('expired')
    const user = renderPage('farmer', { awaiting: 'farmer' })
    await user.click(await screen.findByRole('button', { name: /Accept/ }))
    await user.click(screen.getByRole('button', { name: 'Yes, accept' }))
    expect(await screen.findByText('This negotiation has expired.')).toBeInTheDocument()
  })

  it('shows the database message when accepting is refused', async () => {
    api.respondToOffer.mockRejectedValue({ code: '23514', message: 'Not enough stock: only 50.00 kg are available.' })
    const user = renderPage('farmer', { awaiting: 'farmer' })
    await user.click(await screen.findByRole('button', { name: /Accept/ }))
    await user.click(screen.getByRole('button', { name: 'Yes, accept' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not enough stock')
  })

  it('keeps the counter form open and shows the message inside it when the counter is refused', async () => {
    api.respondToOffer.mockRejectedValue({ code: '23514', message: 'The maximum number of rounds is reached. Accept or decline.' })
    const user = renderPage('farmer', { awaiting: 'farmer' })
    await user.click(await screen.findByRole('button', { name: 'Counter' }))
    const price = screen.getByLabelText('Price per kg (₹)')
    await user.clear(price)
    await user.type(price, '29')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('maximum number of rounds')
    expect(screen.getByLabelText('Price per kg (₹)')).toHaveValue('29')
  })

  it('says so when the negotiation does not belong to the user', async () => {
    api.listMyOffers.mockResolvedValue([])
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <AuthContext.Provider value={{ loading: false, session: { user: { id: 'x' } }, profile: { id: 'x', role: 'buyer' }, role: 'buyer' }}>
          <MemoryRouter initialEntries={['/x/offers/zzz']}><Routes><Route path="/x/offers/:id" element={<OfferDetailPage role="buyer" />} /></Routes></MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>,
    )
    expect(await screen.findByText('This negotiation was not found.')).toBeInTheDocument()
  })
})
