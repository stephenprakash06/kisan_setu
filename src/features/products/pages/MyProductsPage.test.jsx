import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../../auth/AuthContext.js'

vi.mock('../api/productsApi.js', () => ({ listMyProducts: vi.fn(), setProductStatus: vi.fn() }))
import * as api from '../api/productsApi.js'
import MyProductsPage from './MyProductsPage.jsx'

const product = (over) => ({
  id: 'p1', crop_name: 'Tomato', quantity_available: 400, unit: 'kg', quality_grade: 'grade_a', expected_price: 30,
  state: 'Andhra Pradesh', district: 'Kurnool', status: 'active', product_images: [], ...over,
})

function renderPage(verification = 'verified') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const profile = { id: 'f1', role: 'farmer', status: 'active', verification, full_name: 'Farmer One' }
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={{ loading: false, session: { user: { id: 'f1' } }, profile, role: 'farmer', profileError: false, retryProfile() {}, signOut() {} }}>
        <MemoryRouter>
          <MyProductsPage />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

describe('MyProductsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listMyProducts.mockResolvedValue([
      product(),
      product({ id: 'p2', crop_name: 'Maize', status: 'inactive' }),
      product({ id: 'p3', crop_name: 'Chilli', status: 'sold_out', quantity_available: 0 }),
      product({ id: 'p4', crop_name: 'Banana', status: 'archived' }),
      product({ id: 'p5', crop_name: 'Cotton', status: 'removed' }),
    ])
    api.setProductStatus.mockResolvedValue()
  })

  it('shows an empty state', async () => {
    api.listMyProducts.mockResolvedValue([])
    renderPage()
    expect(await screen.findByText('You have no products yet.')).toBeInTheDocument()
  })

  it('lists products with price, quantity and status', async () => {
    renderPage()
    expect(await screen.findByText('Tomato')).toBeInTheDocument()
    expect(screen.getAllByText(/₹30.00 per kg/).length).toBeGreaterThan(0)
    expect(within(screen.getByText('Chilli').closest('li')).getByText('Sold out')).toBeInTheDocument()
    expect(screen.getByText('Removed by admin')).toBeInTheDocument()
  })

  it('filters by status', async () => {
    const user = renderPage()
    await screen.findByText('Tomato')
    await user.click(screen.getByRole('tab', { name: 'Inactive' }))
    expect(screen.getByText('Maize')).toBeInTheDocument()
    expect(screen.queryByText('Tomato')).not.toBeInTheDocument()
  })

  it('lets a verified farmer add products', async () => {
    renderPage('verified')
    expect(await screen.findByRole('link', { name: 'Add product' })).toHaveAttribute('href', '/farmer/products/new')
  })

  it('disables adding for unverified farmers and points to verification', async () => {
    renderPage('unverified')
    expect(await screen.findByRole('button', { name: 'Add product' })).toBeDisabled()
    expect(screen.getByRole('link', { name: 'Open verification' })).toHaveAttribute('href', '/farmer/verification')
  })

  it('deactivates a listing', async () => {
    const user = renderPage()
    const row = (await screen.findByText('Tomato')).closest('li')
    await user.click(within(row).getByRole('button', { name: 'Deactivate' }))
    await waitFor(() => expect(api.setProductStatus).toHaveBeenCalledWith('p1', 'inactive'))
  })

  it('archives only after a second confirming click', async () => {
    const user = renderPage()
    const row = (await screen.findByText('Tomato')).closest('li')
    await user.click(within(row).getByRole('button', { name: 'Archive' }))
    expect(api.setProductStatus).not.toHaveBeenCalled()
    await user.click(within(row).getByRole('button', { name: 'Confirm archive' }))
    await waitFor(() => expect(api.setProductStatus).toHaveBeenCalledWith('p1', 'archived'))
  })

  it('restores an archived listing as inactive', async () => {
    const user = renderPage()
    const row = (await screen.findByText('Banana')).closest('li')
    await user.click(within(row).getByRole('button', { name: 'Restore' }))
    await waitFor(() => expect(api.setProductStatus).toHaveBeenCalledWith('p4', 'inactive'))
  })

  it('offers no actions on a listing removed by an admin', async () => {
    renderPage()
    const row = (await screen.findByText('Cotton')).closest('li')
    expect(within(row).queryByRole('button')).not.toBeInTheDocument()
    expect(within(row).queryByRole('link')).not.toBeInTheDocument()
  })

  it('shows the database message when activating is refused', async () => {
    api.setProductStatus.mockRejectedValue({ code: '23514', message: 'Only verified farmers can list products' })
    const user = renderPage()
    const row = (await screen.findByText('Maize')).closest('li')
    await user.click(within(row).getByRole('button', { name: 'Activate' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Only verified farmers can list products')
  })
})
