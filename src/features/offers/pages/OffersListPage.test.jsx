import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../api/offersApi.js', () => ({ listMyOffers: vi.fn() }))
import * as api from '../api/offersApi.js'
import OffersListPage from './OffersListPage.jsx'

const o = (id, over) => ({ offer_id: id, product_id: 'p', crop_name: `Crop ${id}`, unit: 'kg', quantity: 10, price_per_unit: 20, status: 'open', awaiting: 'farmer', farmer_name: 'Asha', buyer_name: 'Ravi', ...over })

function renderPage(role) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><MemoryRouter><OffersListPage role={role} /></MemoryRouter></QueryClientProvider>)
}

describe('OffersListPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listMyOffers.mockResolvedValue([o('a', {}), o('b', { awaiting: 'buyer' }), o('c', { status: 'accepted' }), o('d', { status: 'expired' })])
  })

  it('groups negotiations by whose turn it is, with closed ones last', async () => {
    renderPage('farmer')
    expect(await screen.findByText('Waiting for you (1)')).toBeInTheDocument()
    expect(screen.getByText('Waiting for the other side (1)')).toBeInTheDocument()
    expect(screen.getByText('Closed (2)')).toBeInTheDocument()
  })

  it('links each negotiation to its page under the right role', async () => {
    renderPage('buyer')
    const links = await screen.findAllByRole('link', { name: 'Open' })
    expect(links[0]).toHaveAttribute('href', expect.stringMatching(/^\/buyer\/offers\//))
  })

  it('shows an empty state with a link to browse for buyers', async () => {
    api.listMyOffers.mockResolvedValue([])
    renderPage('buyer')
    expect(await screen.findByRole('link', { name: 'Browse products' })).toHaveAttribute('href', '/products')
  })
})
