import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../reports/components/ReportButton.jsx', () => ({ default: () => null }))
vi.mock('../api/jobsApi.js', () => ({ getOpenJob: vi.fn() }))
vi.mock('../../hiring/api/hiringApi.js', () => ({ listMyApplications: vi.fn(), applyToJob: vi.fn() }))
import * as jobs from '../api/jobsApi.js'
import * as hiring from '../../hiring/api/hiringApi.js'
import JobDetailPage from './JobDetailPage.jsx'

const job = {
  id: 'j1', title: 'Seasonal harvest supervisor', description: 'Supervise a harvest team.', requirements: 'Own transport', skills_required: ['Harvesting'], job_type: 'seasonal',
  state: 'Andhra Pradesh', district: 'Kurnool', pay_amount: 600, pay_period: 'day', contract_terms: null, availability_required: null, openings: 2, start_date: null, application_deadline: '2026-12-30',
  companies: { name: 'Green Agro', description: 'We grow things', state: 'Andhra Pradesh', district: 'Kurnool', website: 'https://example.com', contact_email: 'hr@example.com', contact_phone: null, profiles: { avatar_path: null } },
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/farmer/jobs/j1']}><Routes><Route path="/farmer/jobs/:id" element={<JobDetailPage />} /></Routes></MemoryRouter>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

describe('JobDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    jobs.getOpenJob.mockResolvedValue(job)
    hiring.listMyApplications.mockResolvedValue([])
    hiring.applyToJob.mockResolvedValue('app-1')
  })

  it('shows the job and the company, with a safe external link', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Seasonal harvest supervisor' })).toBeInTheDocument()
    expect(screen.getByText('Green Agro')).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'https://example.com' })
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
    expect(link).toHaveAttribute('target', '_blank')
  })

  it('applies with a note and says so', async () => {
    const user = renderPage()
    await user.type(await screen.findByLabelText('Message to the company (optional)'), 'I can start Monday')
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    await waitFor(() => expect(hiring.applyToJob).toHaveBeenCalledWith({ jobId: 'j1', note: 'I can start Monday' }))
    expect(await screen.findByText('Application sent.')).toBeInTheDocument()
  })

  it('shows the database message if applying is refused', async () => {
    hiring.applyToJob.mockRejectedValue({ code: '23514', message: 'The deadline for this job has passed.' })
    const user = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Apply' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('deadline for this job has passed')
  })

  it('shows the status instead of the form when already applied', async () => {
    hiring.listMyApplications.mockResolvedValue([{ application_id: 'a1', job_id: 'j1', status: 'shortlisted' }])
    renderPage()
    expect(await screen.findByText('Shortlisted')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Apply' })).not.toBeInTheDocument()
  })

  it('lets a farmer apply again after withdrawing', async () => {
    hiring.listMyApplications.mockResolvedValue([{ application_id: 'a1', job_id: 'j1', status: 'withdrawn' }])
    renderPage()
    expect(await screen.findByRole('button', { name: 'Apply' })).toBeInTheDocument()
  })

  it('says so when the job is closed or missing', async () => {
    jobs.getOpenJob.mockResolvedValue(null)
    renderPage()
    expect(await screen.findByText('Job not available')).toBeInTheDocument()
  })
})
