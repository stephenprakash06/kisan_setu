import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../../auth/AuthContext.js'

vi.mock('../api/profileApi.js', () => ({ getBuyerProfile: vi.fn(), saveBuyerProfile: vi.fn(), saveAvatar: vi.fn(), removeAvatar: vi.fn() }))
import * as api from '../api/profileApi.js'
import BuyerProfilePage from './BuyerProfilePage.jsx'

const me = { id: 'b1', role: 'buyer', status: 'active', verification: 'unverified', full_name: 'Ravi Kumar', avatar_path: null, updated_at: '2026-01-01' }
const loaded = { profile: { id: 'b1', full_name: 'Ravi Kumar', avatar_path: null, state: 'Andhra Pradesh', district: 'Guntur', updated_at: '2026-01-01' }, buyer: { buyer_type: 'retailer', business_name: 'Ravi Traders', about: null, interested_crops: ['Tomato'] }, phone: '' }

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={{ loading: false, session: { user: { id: 'b1' } }, profile: me, role: 'buyer', profileError: false, retryProfile() {}, signOut() {} }}>
        <BuyerProfilePage />
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return userEvent.setup({ applyAccept: false })
}

describe('BuyerProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getBuyerProfile.mockResolvedValue(loaded)
    api.saveBuyerProfile.mockResolvedValue()
  })

  it('loads and saves the profile', async () => {
    const user = renderPage()
    expect(await screen.findByDisplayValue('Ravi Traders')).toBeInTheDocument()
    const crops = screen.getByLabelText('Crops you want to buy')
    await user.clear(crops)
    await user.type(crops, 'Chilli, Maize')
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    await waitFor(() => expect(api.saveBuyerProfile).toHaveBeenCalledTimes(1))
    const payload = api.saveBuyerProfile.mock.calls[0][1]
    expect(payload.buyer.interested_crops).toEqual(['Chilli', 'Maize'])
    expect(payload.buyer.buyer_type).toBe('retailer')
    expect(payload.phone).toBe(null)
    expect(await screen.findByText('Profile saved.')).toBeInTheDocument()
  })

  it('refuses a bad phone number', async () => {
    const user = renderPage()
    await user.type(await screen.findByLabelText('Mobile number'), '123')
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(await screen.findByText(/10-digit Indian mobile number/)).toBeInTheDocument()
    expect(api.saveBuyerProfile).not.toHaveBeenCalled()
  })
})
