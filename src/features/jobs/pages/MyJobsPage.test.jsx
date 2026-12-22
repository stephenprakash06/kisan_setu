import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../../auth/AuthContext.js'

vi.mock('../api/jobsApi.js', () => ({ listMyJobs: vi.fn(), setJobStatus: vi.fn() }))
vi.mock('../../hiring/api/hiringApi.js', () => ({ listCompanyApplications: vi.fn() }))
import * as api from '../api/jobsApi.js'
import * as hiring from '../../hiring/api/hiringApi.js'
import MyJobsPage from './MyJobsPage.jsx'

const job = (id, status, over = {}) => ({ id, title: `Job ${id} title`, job_type: 'seasonal', state: 'Andhra Pradesh', district: 'Kurnool', openings: 2, status, ...over })

function renderPage(verification = 'verified') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const profile = { id: 'c1', role: 'company', status: 'active', verification, full_name: 'Company Contact' }
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={{ loading: false, session: { user: { id: 'c1' } }, profile, role: 'company', profileError: false, retryProfile() {}, signOut() {} }}>
        <MemoryRouter><MyJobsPage /></MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

describe('MyJobsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listMyJobs.mockResolvedValue([job('a', 'open'), job('b', 'draft'), job('c', 'closed'), job('d', 'removed')])
    api.setJobStatus.mockResolvedValue()
    hiring.listCompanyApplications.mockResolvedValue([{ job_id: 'a', status: 'submitted' }, { job_id: 'a', status: 'accepted' }, { job_id: 'b', status: 'submitted' }])
  })

  it('shows an empty state', async () => {
    api.listMyJobs.mockResolvedValue([])
    renderPage()
    expect(await screen.findByText('You have not added any jobs yet.')).toBeInTheDocument()
  })

  it('shows application counts per job', async () => {
    renderPage()
    const row = (await screen.findByText('Job a title')).closest('li')
    expect(within(row).getByText(/2 applications \(1 new, 1 hired\)/)).toBeInTheDocument()
  })

  it('tells an unverified company that publishing needs verification', async () => {
    renderPage('unverified')
    expect(await screen.findByText(/only verified companies can publish/)).toBeInTheDocument()
  })

  it('offers the right action for each status', async () => {
    renderPage()
    const rowOf = async (t) => (await screen.findByText(t)).closest('li')
    expect(within(await rowOf('Job a title')).getByRole('button', { name: 'Close' })).toBeInTheDocument()
    expect(within(await rowOf('Job b title')).getByRole('button', { name: 'Publish' })).toBeInTheDocument()
    expect(within(await rowOf('Job c title')).getByRole('button', { name: 'Reopen' })).toBeInTheDocument()
    expect(within(await rowOf('Job d title')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('publishes a draft and closes an open job', async () => {
    const user = renderPage()
    const draft = (await screen.findByText('Job b title')).closest('li')
    await user.click(within(draft).getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(api.setJobStatus).toHaveBeenCalledWith('b', 'open'))
    const open = screen.getByText('Job a title').closest('li')
    await user.click(within(open).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(api.setJobStatus).toHaveBeenCalledWith('a', 'closed'))
  })

  it('shows the database message when publishing is refused', async () => {
    api.setJobStatus.mockRejectedValue({ code: '23514', message: 'Only verified companies can publish jobs' })
    const user = renderPage('unverified')
    const draft = (await screen.findByText('Job b title')).closest('li')
    await user.click(within(draft).getByRole('button', { name: 'Publish' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Only verified companies can publish jobs')
  })

  it('filters by status', async () => {
    const user = renderPage()
    await screen.findByText('Job a title')
    await user.click(screen.getByRole('tab', { name: 'Drafts' }))
    expect(screen.getByText('Job b title')).toBeInTheDocument()
    expect(screen.queryByText('Job a title')).not.toBeInTheDocument()
  })
})
