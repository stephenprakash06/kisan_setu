import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../../auth/AuthContext.js'

vi.mock('../api/profileApi.js', () => ({ getCompany: vi.fn(), saveCompany: vi.fn(), saveAvatar: vi.fn(), removeAvatar: vi.fn() }))
import * as api from '../api/profileApi.js'
import CompanyProfilePage from './CompanyProfilePage.jsx'

const me = { id: 'c1', role: 'company', status: 'active', verification: 'verified', full_name: 'Contact', avatar_path: null, updated_at: '2026-01-01' }

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={{ loading: false, session: { user: { id: 'c1' } }, profile: me, role: 'company', profileError: false, retryProfile() {}, signOut() {} }}>
        <CompanyProfilePage />
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

describe('CompanyProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getCompany.mockResolvedValue({ profile: me, company: { id: 'co', name: 'Green Agro', description: null, state: 'Andhra Pradesh', district: null, address: null, website: null, contact_email: null, contact_phone: null } })
    api.saveCompany.mockResolvedValue()
  })

  it('loads and saves the company', async () => {
    const user = renderPage()
    await user.type(await screen.findByLabelText('Website'), 'https://green.example')
    await user.click(screen.getByRole('button', { name: 'Save company profile' }))
    await waitFor(() => expect(api.saveCompany).toHaveBeenCalledWith('c1', expect.objectContaining({ name: 'Green Agro', website: 'https://green.example', description: null })))
    expect(await screen.findByText('Company profile saved.')).toBeInTheDocument()
  })

  it('refuses a website without https', async () => {
    const user = renderPage()
    await user.type(await screen.findByLabelText('Website'), 'http://green.example')
    await user.click(screen.getByRole('button', { name: 'Save company profile' }))
    expect(await screen.findByText('The website must start with https://')).toBeInTheDocument()
    expect(api.saveCompany).not.toHaveBeenCalled()
  })
})
