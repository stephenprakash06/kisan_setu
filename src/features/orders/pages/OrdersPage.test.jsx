import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../messaging/components/MessageButton.jsx', () => ({ default: () => null }))
vi.mock('../../offers/api/offersApi.js', () => ({ listMyOrders: vi.fn(), updateOrderStatus: vi.fn() }))
import * as api from '../../offers/api/offersApi.js'
import OrdersPage from './OrdersPage.jsx'

const order = (over = {}) => ({
  order_id: 'r1', offer_id: 'o1', product_id: 'p1', crop_name: 'Tomato', unit: 'kg', quantity: 100, agreed_price_per_unit: 28, total_amount: 2800,
  status: 'confirmed', cancel_reason: null, farmer_id: 'f1', farmer_name: 'Asha Rao', buyer_id: 'b1', buyer_name: 'Ravi Kumar', created_at: new Date().toISOString(), ...over,
})

function renderPage(role = 'farmer') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><OrdersPage role={role} /></QueryClientProvider>)
  return userEvent.setup()
}

describe('OrdersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listMyOrders.mockResolvedValue([order(), order({ order_id: 'r2', status: 'completed' }), order({ order_id: 'r3', status: 'cancelled', cancel_reason: 'Crop was damaged' })])
    api.updateOrderStatus.mockResolvedValue()
  })

  it('shows an empty state', async () => {
    api.listMyOrders.mockResolvedValue([])
    renderPage()
    expect(await screen.findByText(/You have no orders yet/)).toBeInTheDocument()
  })

  it('shows the agreed price, quantity, total and the other party', async () => {
    renderPage('farmer')
    const rows = await screen.findAllByRole('listitem')
    expect(within(rows[0]).getByText(/2,800/)).toBeInTheDocument()
    expect(within(rows[0]).getByText(/Buyer: Ravi Kumar/)).toBeInTheDocument()
    expect(screen.getByText(/Reason: Crop was damaged/)).toBeInTheDocument()
  })

  it('shows the farmer\'s name to a buyer', async () => {
    renderPage('buyer')
    expect((await screen.findAllByText(/Farmer: Asha Rao/)).length).toBeGreaterThan(0)
  })

  it('only open orders have actions', async () => {
    renderPage()
    const rows = await screen.findAllByRole('listitem')
    expect(within(rows[0]).getByRole('button', { name: 'Mark completed' })).toBeInTheDocument()
    expect(within(rows[1]).queryByRole('button')).not.toBeInTheDocument()
    expect(within(rows[2]).queryByRole('button')).not.toBeInTheDocument()
  })

  it('marks an order completed', async () => {
    const user = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Mark completed' }))
    await waitFor(() => expect(api.updateOrderStatus).toHaveBeenCalledWith({ orderId: 'r1', action: 'complete' }))
    expect(await screen.findByText('Order marked as completed.')).toBeInTheDocument()
  })

  it('cancelling needs a reason and a confirming click', async () => {
    const user = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Cancel order' }))
    await user.click(screen.getByRole('button', { name: 'Confirm cancel' }))
    expect(await screen.findByText(/Give a reason/)).toBeInTheDocument()
    expect(api.updateOrderStatus).not.toHaveBeenCalled()
    await user.type(screen.getByLabelText('Reason for cancelling'), 'Crop was damaged')
    await user.click(screen.getByRole('button', { name: 'Confirm cancel' }))
    await waitFor(() => expect(api.updateOrderStatus).toHaveBeenCalledWith({ orderId: 'r1', action: 'cancel', reason: 'Crop was damaged' }))
  })

  it('keep order closes the cancel form', async () => {
    const user = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Cancel order' }))
    await user.click(screen.getByRole('button', { name: 'Keep order' }))
    expect(screen.getByRole('button', { name: 'Mark completed' })).toBeInTheDocument()
  })

  it('shows the database message if the change is refused', async () => {
    api.updateOrderStatus.mockRejectedValue({ code: '23514', message: 'This order is already closed.' })
    const user = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Mark completed' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('already closed')
  })
})
