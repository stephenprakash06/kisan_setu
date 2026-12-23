import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../../auth/AuthContext.js'

vi.mock('../../messaging/components/MessageButton.jsx', () => ({ default: () => null }))
vi.mock('../api/hiringApi.js', () => ({
  listCompanyApplications: vi.fn(), setApplicationStatus: vi.fn(), listCompanyInvitations: vi.fn(), withdrawInvitation: vi.fn(),
  listMyApplications: vi.fn(), listMyInvitations: vi.fn(), respondToApplication: vi.fn(), respondToInvitation: vi.fn(),
  getFarmerPublic: vi.fn(), sendInvitation: vi.fn(), searchFarmers: vi.fn(),
}))
vi.mock('../../jobs/api/jobsApi.js', () => ({ listMyJobs: vi.fn() }))
import * as api from '../api/hiringApi.js'
import * as jobs from '../../jobs/api/jobsApi.js'
import CompanyApplicationsPage from './CompanyApplicationsPage.jsx'
import CompanyInvitationsPage from './CompanyInvitationsPage.jsx'
import FarmerApplicationsPage from './FarmerApplicationsPage.jsx'
import FarmerProfileViewPage from './FarmerProfileViewPage.jsx'
import CompanyFarmersPage from './CompanyFarmersPage.jsx'

function renderWith(ui, { role, path = '/', route = '/' } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const profile = role ? { id: 'u1', role, status: 'active', verification: 'verified', full_name: 'Me' } : null
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={{ loading: false, session: profile ? { user: { id: 'u1' } } : null, profile, role, profileError: false, retryProfile() {}, signOut() {} }}>
        <MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={ui} /></Routes></MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

const application = (id, status, over = {}) => ({
  application_id: id, job_id: 'j1', job_title: 'Harvest job', farmer_id: `f-${id}`, farmer_name: `Farmer ${id}`, farmer_avatar_path: null, farmer_state: 'Andhra Pradesh',
  farmer_district: 'Kurnool', experience_years: 8, crops: ['Tomato'], availability: 'available', status, source: 'applied', cover_note: `Note ${id}`, ...over,
})

describe('CompanyApplicationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listCompanyApplications.mockResolvedValue([application('new', 'submitted'), application('short', 'shortlisted'), application('off', 'offered'), application('hired', 'accepted'), application('no', 'rejected', { source: 'invited' })])
    api.setApplicationStatus.mockResolvedValue()
  })

  it('groups by stage with counts and shows the farmer details', async () => {
    renderWith(<CompanyApplicationsPage />, { role: 'company' })
    expect(await screen.findByRole('tab', { name: 'To review (2)' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Offers made (1)' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Hired (1)' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Farmer new' })).toHaveAttribute('href', '/company/farmers/f-new')
    expect(screen.getByText(/Note new/)).toBeInTheDocument()
  })

  it('offers only the allowed actions for each status', async () => {
    renderWith(<CompanyApplicationsPage />, { role: 'company' })
    const fresh = (await screen.findByText('Farmer new')).closest('li')
    const short = screen.getByText('Farmer short').closest('li')
    expect(within(fresh).getByRole('button', { name: 'Shortlist' })).toBeInTheDocument()
    expect(within(short).queryByRole('button', { name: 'Shortlist' })).not.toBeInTheDocument()
    expect(within(short).getByRole('button', { name: 'Make offer' })).toBeInTheDocument()
  })

  it('shortlists and makes offers', async () => {
    const user = renderWith(<CompanyApplicationsPage />, { role: 'company' })
    const fresh = (await screen.findByText('Farmer new')).closest('li')
    await user.click(within(fresh).getByRole('button', { name: 'Shortlist' }))
    await waitFor(() => expect(api.setApplicationStatus).toHaveBeenCalledWith({ applicationId: 'new', status: 'shortlisted' }))
    await user.click(within(screen.getByText('Farmer short').closest('li')).getByRole('button', { name: 'Make offer' }))
    await waitFor(() => expect(api.setApplicationStatus).toHaveBeenCalledWith({ applicationId: 'short', status: 'offered' }))
  })

  it('declines only after confirming', async () => {
    const user = renderWith(<CompanyApplicationsPage />, { role: 'company' })
    const fresh = (await screen.findByText('Farmer new')).closest('li')
    await user.click(within(fresh).getByRole('button', { name: 'Decline' }))
    expect(api.setApplicationStatus).not.toHaveBeenCalled()
    await user.click(within(fresh).getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(api.setApplicationStatus).toHaveBeenCalledWith({ applicationId: 'new', status: 'rejected' }))
  })

  it('shows no actions for hired or closed applications', async () => {
    const user = renderWith(<CompanyApplicationsPage />, { role: 'company' })
    await user.click(await screen.findByRole('tab', { name: 'Hired (1)' }))
    expect(within(screen.getByText('Farmer hired').closest('li')).queryByRole('button')).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Closed (1)' }))
    expect(screen.getByText('Invited by you')).toBeInTheDocument()
  })

  it('shows the database message when a change is refused', async () => {
    api.setApplicationStatus.mockRejectedValue({ code: '23514', message: 'This job is closed.' })
    const user = renderWith(<CompanyApplicationsPage />, { role: 'company' })
    await user.click(within((await screen.findByText('Farmer new')).closest('li')).getByRole('button', { name: 'Make offer' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This job is closed.')
  })
})

describe('CompanyInvitationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listCompanyInvitations.mockResolvedValue([
      { invitation_id: 'i1', farmer_id: 'f1', farmer_name: 'Asha', job_title: 'Job', status: 'pending', expires_at: new Date(Date.now() + 864e5).toISOString(), message: null },
      { invitation_id: 'i2', farmer_id: 'f2', farmer_name: 'Ravi', job_title: 'Job', status: 'declined', expires_at: new Date().toISOString(), message: 'Hi' },
    ])
    api.withdrawInvitation.mockResolvedValue()
  })

  it('withdraws a waiting invitation only after confirming', async () => {
    const user = renderWith(<CompanyInvitationsPage />, { role: 'company' })
    await user.click(await screen.findByRole('button', { name: 'Withdraw' }))
    expect(api.withdrawInvitation).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Confirm withdraw' }))
    await waitFor(() => expect(api.withdrawInvitation).toHaveBeenCalledWith({ invitationId: 'i1' }))
  })

  it('offers withdraw only for waiting invitations', async () => {
    renderWith(<CompanyInvitationsPage />, { role: 'company' })
    expect(await screen.findAllByRole('button', { name: 'Withdraw' })).toHaveLength(1)
  })
})

describe('FarmerApplicationsPage', () => {
  const invite = (status) => ({ invitation_id: `i-${status}`, job_title: `Invited ${status}`, company_name: 'Green Agro', message: 'Join us', status, expires_at: new Date(Date.now() + 864e5).toISOString() })
  const app = (id, status) => ({ application_id: id, job_title: `Job ${id}`, job_type: 'seasonal', company_name: 'Green Agro', job_state: 'Andhra Pradesh', job_district: null, status, source: 'applied' })

  beforeEach(() => {
    vi.clearAllMocks()
    api.listMyInvitations.mockResolvedValue([invite('pending'), invite('expired')])
    api.listMyApplications.mockResolvedValue([app('a', 'offered'), app('b', 'submitted'), app('c', 'accepted'), app('d', 'rejected')])
    api.respondToInvitation.mockResolvedValue('done')
    api.respondToApplication.mockResolvedValue('done')
  })

  it('answers invitations only while they are waiting', async () => {
    const user = renderWith(<FarmerApplicationsPage />, { role: 'farmer' })
    const waiting = (await screen.findByText('Invited pending')).closest('li')
    expect(within(screen.getByText('Invited expired').closest('li')).queryByRole('button')).not.toBeInTheDocument()
    await user.click(within(waiting).getByRole('button', { name: 'Accept' }))
    await waitFor(() => expect(api.respondToInvitation).toHaveBeenCalledWith({ invitationId: 'i-pending', action: 'accept' }))
    expect(await screen.findByText('You accepted the invitation.')).toBeInTheDocument()
  })

  it('declines an invitation', async () => {
    const user = renderWith(<FarmerApplicationsPage />, { role: 'farmer' })
    await user.click(within((await screen.findByText('Invited pending')).closest('li')).getByRole('button', { name: 'Decline' }))
    await waitFor(() => expect(api.respondToInvitation).toHaveBeenCalledWith({ invitationId: 'i-pending', action: 'decline' }))
  })

  it('says when an invitation has expired on the server', async () => {
    api.respondToInvitation.mockResolvedValue('expired')
    const user = renderWith(<FarmerApplicationsPage />, { role: 'farmer' })
    await user.click(within((await screen.findByText('Invited pending')).closest('li')).getByRole('button', { name: 'Accept' }))
    expect(await screen.findByText('This invitation has expired.')).toBeInTheDocument()
  })

  it('accepts a job offer', async () => {
    const user = renderWith(<FarmerApplicationsPage />, { role: 'farmer' })
    await user.click(await screen.findByRole('button', { name: 'Accept offer' }))
    await waitFor(() => expect(api.respondToApplication).toHaveBeenCalledWith({ applicationId: 'a', action: 'accept' }))
    expect(await screen.findByText(/Congratulations/)).toBeInTheDocument()
  })

  it('withdraws after confirming, and offers nothing for finished applications', async () => {
    const user = renderWith(<FarmerApplicationsPage />, { role: 'farmer' })
    const row = (await screen.findByText('Job b')).closest('li')
    await user.click(within(row).getByRole('button', { name: 'Withdraw' }))
    expect(api.respondToApplication).not.toHaveBeenCalled()
    await user.click(within(row).getByRole('button', { name: 'Confirm withdraw' }))
    await waitFor(() => expect(api.respondToApplication).toHaveBeenCalledWith({ applicationId: 'b', action: 'withdraw' }))
    for (const t of ['Job c', 'Job d']) expect(within(screen.getByText(t).closest('li')).queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('FarmerProfileViewPage', () => {
  const farmer = { profile_id: 'f1', experience_years: 8, bio: 'I grow tomatoes', crops: ['Tomato'], skills: ['Drip irrigation'], resources: [], availability: 'available', availability_note: null, profiles: { full_name: 'Asha Rao', avatar_path: null, verification: 'verified', state: 'Andhra Pradesh', district: 'Kurnool' } }
  const view = (role) => renderWith(<FarmerProfileViewPage />, { role, path: '/farmers/f1', route: '/farmers/:id' })

  beforeEach(() => {
    vi.clearAllMocks()
    api.getFarmerPublic.mockResolvedValue(farmer)
    api.sendInvitation.mockResolvedValue('inv')
    jobs.listMyJobs.mockResolvedValue([{ id: 'j1', title: 'Harvest job', status: 'open' }, { id: 'j2', title: 'Draft job', status: 'draft' }])
  })

  it('shows the public profile without private details', async () => {
    view(null)
    expect(await screen.findByRole('heading', { name: 'Asha Rao' })).toBeInTheDocument()
    expect(screen.getByText('I grow tomatoes')).toBeInTheDocument()
    expect(screen.queryByText(/Village|Phone|Mobile/i)).not.toBeInTheDocument()
    expect(screen.queryByText('Invite to a job')).not.toBeInTheDocument()
  })

  it('has no invite panel for farmers or buyers', async () => {
    view('buyer')
    await screen.findByRole('heading', { name: 'Asha Rao' })
    expect(screen.queryByText('Invite to a job')).not.toBeInTheDocument()
  })

  it('lets a company invite to one of its open jobs only', async () => {
    const user = view('company')
    const select = await screen.findByLabelText('Job')
    expect(within(select).getByRole('option', { name: 'Harvest job' })).toBeInTheDocument()
    expect(within(select).queryByRole('option', { name: 'Draft job' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Send invitation' }))
    expect(await screen.findByText('Choose a job first.')).toBeInTheDocument()
    expect(api.sendInvitation).not.toHaveBeenCalled()
    await user.selectOptions(select, 'j1')
    await user.type(screen.getByLabelText('Message (optional)'), 'Join us')
    await user.click(screen.getByRole('button', { name: 'Send invitation' }))
    await waitFor(() => expect(api.sendInvitation).toHaveBeenCalledWith({ jobId: 'j1', farmerId: 'f1', message: 'Join us' }))
    expect(await screen.findByText('Invitation sent.')).toBeInTheDocument()
  })
})

describe('Find farmers', () => {
  const card = { profile_id: 'f1', full_name: 'Asha Rao', avatar_path: null, verification: 'verified', state: 'Andhra Pradesh', district: 'Kurnool', experience_years: 8, crops: ['Tomato'], skills: [], availability: 'available' }

  beforeEach(() => {
    vi.clearAllMocks()
    api.searchFarmers.mockResolvedValue({ items: [card], total: 1 })
  })

  it('links cards to the company view and sends the filters', async () => {
    const user = renderWith(<CompanyFarmersPage />, { role: 'company' })
    expect(await screen.findByRole('link', { name: 'Asha Rao' })).toHaveAttribute('href', '/company/farmers/f1')
    await user.type(screen.getByLabelText('Crop'), 'tomato')
    await user.type(screen.getByLabelText('Least years of experience'), '5')
    await user.click(screen.getByLabelText('Verified farmers only'))
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(api.searchFarmers).toHaveBeenLastCalledWith(expect.objectContaining({ crop: 'tomato', minExperience: '5', verifiedOnly: true, page: 1 })))
  })

  it('refuses a bad experience number', async () => {
    const user = renderWith(<CompanyFarmersPage />, { role: 'company' })
    await screen.findByRole('link', { name: 'Asha Rao' })
    const calls = api.searchFarmers.mock.calls.length
    await user.type(screen.getByLabelText('Most years of experience'), 'abc')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(await screen.findByText(/whole number of years/)).toBeInTheDocument()
    expect(api.searchFarmers.mock.calls.length).toBe(calls)
  })
})
