import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../api/jobsApi.js', () => ({ listOpenJobs: vi.fn() }))
import * as api from '../api/jobsApi.js'
import JobBoardPage from './JobBoardPage.jsx'

const job = (n, over = {}) => ({ id: `j${n}`, title: `Job ${n} title`, job_type: 'seasonal', state: 'Andhra Pradesh', district: 'Kurnool', pay_amount: 600, pay_period: 'day', openings: 2, application_deadline: null, companies: { name: 'Green Agro', profiles: { avatar_path: null } }, ...over })

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><MemoryRouter><JobBoardPage /></MemoryRouter></QueryClientProvider>)
  return userEvent.setup()
}

describe('JobBoardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listOpenJobs.mockResolvedValue({ items: [job(1), job(2, { pay_amount: null })], total: 2 })
  })

  it('lists open jobs with company, type, place and pay', async () => {
    renderPage()
    expect(await screen.findByRole('link', { name: 'Job 1 title' })).toHaveAttribute('href', '/farmer/jobs/j1')
    expect(screen.getAllByText(/Green Agro/).length).toBeGreaterThan(0)
    expect(screen.getByText(/600.* per day/)).toBeInTheDocument()
    expect(screen.getByText(/Pay not stated/)).toBeInTheDocument()
  })

  it('searches with the chosen filters', async () => {
    const user = renderPage()
    await screen.findByText('Job 1 title')
    await user.type(screen.getByLabelText('Search by title'), 'harvest')
    await user.selectOptions(screen.getByLabelText('Job type'), 'contract')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(api.listOpenJobs).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'harvest', jobType: 'contract', page: 1 })))
  })

  it('shows an empty state', async () => {
    api.listOpenJobs.mockResolvedValue({ items: [], total: 0 })
    renderPage()
    expect(await screen.findByText('No open jobs found.')).toBeInTheDocument()
  })

  it('pages through the results', async () => {
    api.listOpenJobs.mockImplementation(async ({ page }) => ({ items: [job(page)], total: 30 }))
    const user = renderPage()
    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument()
  })
})
