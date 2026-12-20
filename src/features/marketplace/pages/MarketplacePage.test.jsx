import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../api/marketplaceApi.js', () => ({ searchProducts: vi.fn(), PAGE_SIZE: 12 }))
import * as api from '../api/marketplaceApi.js'
import MarketplacePage from './MarketplacePage.jsx'

const item = (n) => ({ id: `p${n}`, crop_name: `Crop ${n}`, quantity_available: 100, unit: 'kg', quality_grade: 'grade_a', expected_price: 20 + n, state: 'Andhra Pradesh', district: 'Kurnool', product_images: [] })

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><MemoryRouter><MarketplacePage /></MemoryRouter></QueryClientProvider>)
  return userEvent.setup()
}

describe('MarketplacePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.searchProducts.mockResolvedValue({ items: [item(1), item(2)], total: 2 })
  })

  it('works without a login: lists products with links to their pages', async () => {
    renderPage()
    expect(await screen.findByText('Crop 1')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Crop 2' })).toHaveAttribute('href', '/products/p2')
    expect(screen.getByText('2 products found')).toBeInTheDocument()
    expect(api.searchProducts).toHaveBeenCalledWith(expect.objectContaining({ page: 1, sort: 'newest' }))
  })

  it('searches with the chosen filters and returns to page 1', async () => {
    const user = renderPage()
    await screen.findByText('Crop 1')
    await user.type(screen.getByLabelText('Crop'), 'Tomato')
    await user.selectOptions(screen.getByLabelText('State'), 'Andhra Pradesh')
    await user.type(screen.getByLabelText('Highest price (₹)'), '50')
    await user.selectOptions(screen.getByLabelText('Sort by'), 'price_asc')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(api.searchProducts).toHaveBeenLastCalledWith(expect.objectContaining({ crop: 'Tomato', state: 'Andhra Pradesh', maxPrice: '50', sort: 'price_asc', page: 1 })))
  })

  it('refuses a bad number in a filter without searching', async () => {
    const user = renderPage()
    await screen.findByText('Crop 1')
    const calls = api.searchProducts.mock.calls.length
    await user.type(screen.getByLabelText('Lowest price (₹)'), 'abc')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(await screen.findByText(/must be numbers/)).toBeInTheDocument()
    expect(api.searchProducts.mock.calls.length).toBe(calls)
  })

  it('clears the filters', async () => {
    const user = renderPage()
    await screen.findByText('Crop 1')
    await user.type(screen.getByLabelText('Crop'), 'Tomato')
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.getByLabelText('Crop')).toHaveValue('')
  })

  it('shows an empty state', async () => {
    api.searchProducts.mockResolvedValue({ items: [], total: 0 })
    renderPage()
    expect(await screen.findByText('Try fewer filters or a different crop name.')).toBeInTheDocument()
  })

  it('pages through results 12 at a time', async () => {
    api.searchProducts.mockImplementation(async ({ page }) => ({ items: [item(page)], total: 30 }))
    const user = renderPage()
    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument()
    expect(api.searchProducts).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
  })

  it('shows a safe error message', async () => {
    api.searchProducts.mockRejectedValue({ code: 'XX', message: 'boom' })
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong')
  })
})
