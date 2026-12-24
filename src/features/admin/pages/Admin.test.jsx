import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../../auth/AuthContext.js'

vi.mock('../api/adminApi.js', () => ({
  ADMIN_PAGE: 20, getStats: vi.fn(), listUsers: vi.fn(), setAccountStatus: vi.fn(), revokeVerification: vi.fn(), removeAvatar: vi.fn(), getContact: vi.fn(),
  listConversationsOf: vi.fn(), readConversation: vi.fn(), listProducts: vi.fn(), removeProduct: vi.fn(), listJobs: vi.fn(), removeJob: vi.fn(),
  listOffers: vi.fn(), listOrders: vi.fn(), listReports: vi.fn(), resolveReport: vi.fn(), listAudit: vi.fn(),
}))
vi.mock('../../reports/api/reportsApi.js', () => ({ fileReport: vi.fn() }))
import * as api from '../api/adminApi.js'
import * as reports from '../../reports/api/reportsApi.js'
import ReportButton from '../../reports/components/ReportButton.jsx'
import AdminOverview from './AdminOverview.jsx'
import UsersPage from './UsersPage.jsx'
import ContentPage from './ContentPage.jsx'
import ActivityPage from './ActivityPage.jsx'
import ReportsPage from './ReportsPage.jsx'
import AuditLogPage from './AuditLogPage.jsx'

function renderUi(ui, auth) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={auth ?? { session: null, profile: null }}>
        <MemoryRouter>{ui}</MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}
const user = (over = {}) => ({ id: 'u1', role: 'farmer', status: 'active', verification: 'verified', full_name: 'Asha Rao', email: 'asha@example.com', district: 'Kurnool', state: 'Andhra Pradesh', has_picture: true, ...over })

beforeEach(() => vi.clearAllMocks())

describe('AdminOverview', () => {
  it('shows the counts as links', async () => {
    api.getStats.mockResolvedValue({ farmers: 10, pending_verifications: 2, open_reports: 1 })
    renderUi(<AdminOverview />)
    expect(await screen.findByRole('link', { name: /2 Pending verifications/ })).toHaveAttribute('href', '/admin/verification')
    expect(screen.getByRole('link', { name: /10 Farmers/ })).toHaveAttribute('href', '/admin/users')
  })
})

describe('UsersPage', () => {
  beforeEach(() => {
    api.listUsers.mockResolvedValue({ items: [user(), user({ id: 'a1', role: 'admin', full_name: 'The Admin' })], total: 2 })
    api.setAccountStatus.mockResolvedValue()
  })

  it('has no Manage button for admin accounts', async () => {
    renderUi(<UsersPage />)
    expect(await screen.findByText('The Admin')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Manage' })).toHaveLength(1)
  })

  it('suspends only with a reason', async () => {
    const u = renderUi(<UsersPage />)
    await u.click(await screen.findByRole('button', { name: 'Manage' }))
    await u.click(screen.getByRole('button', { name: 'Suspend' }))
    await u.click(screen.getByRole('button', { name: 'Confirm suspend' }))
    expect(await screen.findByText(/Give a reason/)).toBeInTheDocument()
    expect(api.setAccountStatus).not.toHaveBeenCalled()
    await u.type(screen.getByLabelText('Reason'), 'Fraud reports')
    await u.click(screen.getByRole('button', { name: 'Confirm suspend' }))
    await waitFor(() => expect(api.setAccountStatus).toHaveBeenCalledWith({ id: 'u1', status: 'suspended', reason: 'Fraud reports' }))
  })

  it('shows the database message when an action is refused', async () => {
    api.setAccountStatus.mockRejectedValue({ code: '23514', message: 'The account already has that status.' })
    const u = renderUi(<UsersPage />)
    await u.click(await screen.findByRole('button', { name: 'Manage' }))
    await u.click(screen.getByRole('button', { name: 'Suspend' }))
    await u.type(screen.getByLabelText('Reason'), 'reason here')
    await u.click(screen.getByRole('button', { name: 'Confirm suspend' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('already has that status')
  })

  it('reads private data only when asked, and says it is recorded', async () => {
    api.getContact.mockResolvedValue('6000000001')
    api.listConversationsOf.mockResolvedValue([{ conversation_id: 'c1', other_name: 'Ravi', message_count: 2 }])
    api.readConversation.mockResolvedValue([{ message_id: 1, sender_name: 'Ravi', body: 'Hello' }])
    const u = renderUi(<UsersPage />)
    await u.click(await screen.findByRole('button', { name: 'Manage' }))
    expect(screen.getByText(/recorded in the audit log/)).toBeInTheDocument()
    expect(api.getContact).not.toHaveBeenCalled()
    await u.click(screen.getByRole('button', { name: 'Show phone number' }))
    expect(await screen.findByText('6000000001')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Show conversations' }))
    await u.click(await screen.findByRole('button', { name: 'Read' }))
    expect(await screen.findByText('Hello')).toBeInTheDocument()
  })
})

describe('ContentPage', () => {
  it('removes a listing with a reason and offers nothing for removed ones', async () => {
    api.listProducts.mockResolvedValue({ items: [
      { id: 'p1', crop_name: 'Tomato', status: 'active', expected_price: 30, unit: 'kg', district: 'K', state: 'AP', farmer_profiles: { profiles: { full_name: 'Asha' } } },
      { id: 'p2', crop_name: 'Maize', status: 'removed', expected_price: 20, unit: 'kg', district: 'K', state: 'AP' },
    ], total: 2 })
    api.removeProduct.mockResolvedValue()
    const u = renderUi(<ContentPage kind="listings" />)
    await screen.findByText('Tomato')
    expect(screen.getAllByRole('button', { name: 'Remove listing' })).toHaveLength(1)
    await u.click(screen.getByRole('button', { name: 'Remove listing' }))
    await u.type(screen.getByLabelText('Reason'), 'Misleading')
    await u.click(screen.getByRole('button', { name: 'Confirm removal' }))
    await waitFor(() => expect(api.removeProduct).toHaveBeenCalledWith({ id: 'p1', reason: 'Misleading' }))
  })

  it('lists jobs', async () => {
    api.listJobs.mockResolvedValue({ items: [{ id: 'j1', title: 'Harvest job', status: 'open', state: 'AP', companies: { name: 'Green Agro' } }], total: 1 })
    renderUi(<ContentPage kind="jobs" />)
    expect(await screen.findByText('Harvest job')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove job' })).toBeInTheDocument()
  })
})

describe('ActivityPage', () => {
  it('switches between negotiations and orders', async () => {
    api.listOffers.mockResolvedValue([{ offer_id: 'o1', crop_name: 'Tomato', farmer_name: 'Asha', buyer_name: 'Ravi', quantity: 10, price_per_unit: 25, status: 'open' }])
    api.listOrders.mockResolvedValue([{ order_id: 'r1', crop_name: 'Chilli', farmer_name: 'Asha', buyer_name: 'Ravi', quantity: 5, total_amount: 500, status: 'cancelled', cancel_reason: 'Damaged' }])
    const u = renderUi(<ActivityPage />)
    expect(await screen.findByText('Tomato')).toBeInTheDocument()
    await u.click(screen.getByRole('tab', { name: 'Orders' }))
    expect(await screen.findByText('Cancelled: Damaged')).toBeInTheDocument()
  })
})

describe('ReportsPage', () => {
  const report = (over) => ({ report_id: 'r1', reporter_name: 'Ravi', target_type: 'product', target_id: 'p1', target_label: 'Tomato', reason: 'spam', status: 'open', created_at: new Date().toISOString(), ...over })
  beforeEach(() => {
    api.resolveReport.mockResolvedValue()
    api.removeProduct.mockResolvedValue()
  })

  it('resolves with a note and can remove the reported listing', async () => {
    api.listReports.mockResolvedValue([report()])
    const u = renderUi(<ReportsPage />)
    const row = (await screen.findByText('Listing: Tomato')).closest('li')
    await u.click(within(row).getByRole('button', { name: 'Resolve' }))
    await u.type(screen.getByLabelText('Reason'), 'Warned them')
    await u.click(screen.getByRole('button', { name: 'Confirm resolve' }))
    await waitFor(() => expect(api.resolveReport).toHaveBeenCalledWith({ id: 'r1', status: 'resolved', note: 'Warned them' }))
    await u.click(within(row).getByRole('button', { name: 'Remove listing' }))
    await u.type(screen.getByLabelText('Reason'), 'Fake item')
    await u.click(screen.getByRole('button', { name: 'Confirm removal' }))
    await waitFor(() => expect(api.removeProduct).toHaveBeenCalledWith({ id: 'p1', reason: 'Fake item' }))
  })

  it('starts an investigation, and closed reports have no actions', async () => {
    api.listReports.mockResolvedValue([report(), report({ report_id: 'r2', status: 'resolved', target_label: 'Old', resolution_note: 'done' })])
    const u = renderUi(<ReportsPage />)
    await u.click(await screen.findByRole('button', { name: 'Start investigating' }))
    await waitFor(() => expect(api.resolveReport).toHaveBeenCalledWith({ id: 'r1', status: 'investigating' }))
    expect(within(screen.getByText('Listing: Old').closest('li')).queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('AuditLogPage', () => {
  it('lists entries', async () => {
    api.listAudit.mockResolvedValue({ items: [{ id: 1, action: 'account_suspended', target_table: 'profiles', target_id: 'abcdefgh-1', details: { reason: 'Fraud' }, created_at: new Date().toISOString(), profiles: { full_name: 'The Admin' } }], total: 1 })
    renderUi(<AuditLogPage />)
    expect(await screen.findByText('account suspended')).toBeInTheDocument()
    expect(screen.getByText('Fraud')).toBeInTheDocument()
  })
})

describe('ReportButton', () => {
  const buyer = { session: { user: { id: 'b1' } }, profile: { id: 'b1', role: 'buyer' } }

  it('is hidden from visitors, admins and for yourself', () => {
    renderUi(<ReportButton type="user" targetId="x" />)
    renderUi(<ReportButton type="user" targetId="b1" />, buyer)
    renderUi(<ReportButton type="user" targetId="x" />, { session: {}, profile: { id: 'a', role: 'admin' } })
    expect(screen.queryByRole('button', { name: /Report this/ })).not.toBeInTheDocument()
  })

  it('needs a reason, then sends the report', async () => {
    reports.fileReport.mockResolvedValue()
    const u = renderUi(<ReportButton type="product" targetId="p1" />, buyer)
    await u.click(screen.getByRole('button', { name: 'Report this listing' }))
    await u.click(screen.getByRole('button', { name: 'Send report' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a reason')
    expect(reports.fileReport).not.toHaveBeenCalled()
    await u.selectOptions(screen.getByLabelText('Why are you reporting it?'), 'fraud')
    await u.click(screen.getByRole('button', { name: 'Send report' }))
    await waitFor(() => expect(reports.fileReport).toHaveBeenCalledWith({ reporterId: 'b1', type: 'product', targetId: 'p1', reason: 'fraud', details: '' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Thank you')
  })

  it('explains a repeated report', async () => {
    reports.fileReport.mockRejectedValue({ code: '23505' })
    const u = renderUi(<ReportButton type="job" targetId="j1" />, buyer)
    await u.click(screen.getByRole('button', { name: 'Report this job' }))
    await u.selectOptions(screen.getByLabelText('Why are you reporting it?'), 'spam')
    await u.click(screen.getByRole('button', { name: 'Send report' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('already have an open report')
  })
})
