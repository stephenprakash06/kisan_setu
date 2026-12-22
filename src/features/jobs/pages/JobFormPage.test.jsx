import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../../auth/AuthContext.js'

vi.mock('../api/jobsApi.js', () => ({ getMyCompany: vi.fn(), getMyJob: vi.fn(), createJob: vi.fn(), updateJob: vi.fn() }))
import * as api from '../api/jobsApi.js'
import JobFormPage from './JobFormPage.jsx'

const ListStub = () => <p>jobs list: {useLocation().state?.notice}</p>

function renderAt(path) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const profile = { id: 'c1', role: 'company', status: 'active', verification: 'verified', full_name: 'Company Contact' }
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={{ loading: false, session: { user: { id: 'c1' } }, profile, role: 'company', profileError: false, retryProfile() {}, signOut() {} }}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/company/jobs" element={<ListStub />} />
            <Route path="/company/jobs/new" element={<JobFormPage />} />
            <Route path="/company/jobs/:id/edit" element={<JobFormPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

async function fill(user) {
  await user.type(await screen.findByLabelText('Job title'), 'Seasonal harvest supervisor')
  await user.type(screen.getByLabelText('Description'), 'Supervise a harvest team for the season.')
}

describe('JobFormPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getMyCompany.mockResolvedValue({ id: 'co-1', name: 'Green Agro' })
    api.createJob.mockResolvedValue('job-1')
    api.updateJob.mockResolvedValue()
    api.getMyJob.mockResolvedValue({
      id: 'j1', title: 'Existing job title', description: 'An existing description', requirements: null, skills_required: ['Harvesting'], job_type: 'contract', state: 'Andhra Pradesh',
      district: null, pay_amount: 18000, pay_period: 'month', contract_terms: null, availability_required: null, openings: 3, start_date: null, application_deadline: null, status: 'open',
    })
  })

  it('shows plain messages for an empty form and saves nothing', async () => {
    const user = renderAt('/company/jobs/new')
    await user.click(await screen.findByRole('button', { name: 'Save job' }))
    expect(await screen.findByText('Enter a title of at least 5 characters')).toBeInTheDocument()
    expect(screen.getByText('Describe the job (at least 10 characters)')).toBeInTheDocument()
    expect(screen.queryByText(/expected string/)).not.toBeInTheDocument()
    expect(api.createJob).not.toHaveBeenCalled()
  })

  it('needs both pay amount and what it is for', async () => {
    const user = renderAt('/company/jobs/new')
    await fill(user)
    await user.type(screen.getByLabelText('Pay amount in ₹ (optional)'), '600')
    await user.click(screen.getByRole('button', { name: 'Save job' }))
    expect(await screen.findByText('Give both the pay amount and what it is for')).toBeInTheDocument()
    expect(api.createJob).not.toHaveBeenCalled()
  })

  it('creates a published job with the right row', async () => {
    const user = renderAt('/company/jobs/new')
    await fill(user)
    await user.type(screen.getByLabelText('Pay amount in ₹ (optional)'), '600')
    await user.selectOptions(screen.getByLabelText('Pay is'), 'day')
    await user.type(screen.getByLabelText('Skills wanted'), 'Harvesting, Packing')
    await user.click(screen.getByRole('button', { name: 'Save job' }))
    await waitFor(() => expect(api.createJob).toHaveBeenCalledTimes(1))
    const [companyId, row, publishNow] = api.createJob.mock.calls[0]
    expect(companyId).toBe('co-1')
    expect(row).toMatchObject({ title: 'Seasonal harvest supervisor', pay_amount: 600, pay_period: 'day', openings: 1, skills_required: ['Harvesting', 'Packing'], state: 'Andhra Pradesh', job_type: 'seasonal' })
    expect(publishNow).toBe(true)
    expect(await screen.findByText('jobs list: Job saved.')).toBeInTheDocument()
  })

  it('can save as a draft', async () => {
    const user = renderAt('/company/jobs/new')
    await fill(user)
    await user.click(screen.getByLabelText(/Publish now/))
    await user.click(screen.getByRole('button', { name: 'Save job' }))
    await waitFor(() => expect(api.createJob).toHaveBeenCalled())
    expect(api.createJob.mock.calls[0][2]).toBe(false)
  })

  it('shows the verification message when publishing is refused', async () => {
    api.createJob.mockRejectedValue({ code: '23514', message: 'Only verified companies can publish jobs' })
    const user = renderAt('/company/jobs/new')
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Save job' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Only verified companies can publish jobs')
  })

  it('loads an existing job and saves changes', async () => {
    const user = renderAt('/company/jobs/j1/edit')
    expect(await screen.findByDisplayValue('Existing job title')).toBeInTheDocument()
    expect(screen.getByDisplayValue('18000')).toBeInTheDocument()
    const title = screen.getByLabelText('Job title')
    await user.clear(title)
    await user.type(title, 'Renamed job title')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(api.updateJob).toHaveBeenCalledWith('j1', expect.objectContaining({ title: 'Renamed job title', openings: 3, pay_amount: 18000 })))
    expect(await screen.findByText('jobs list: Job updated.')).toBeInTheDocument()
  })
})
