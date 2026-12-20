import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../../auth/AuthContext.js'

vi.mock('../api/profileApi.js', () => ({
  getFarmerProfile: vi.fn(), saveFarmerProfile: vi.fn(), saveAvatar: vi.fn(), removeAvatar: vi.fn(),
}))
vi.mock('../../../lib/imageProcessing.js', async (orig) => ({ ...(await orig()), processAvatar: vi.fn(async () => new Blob(['x'], { type: 'image/webp' })) }))
import * as api from '../api/profileApi.js'
import FarmerProfilePage from './FarmerProfilePage.jsx'

const me = { id: 'f1', role: 'farmer', status: 'active', verification: 'verified', full_name: 'Asha Rao', avatar_path: null, updated_at: '2026-01-01' }
const loaded = {
  profile: { id: 'f1', full_name: 'Asha Rao', avatar_path: null, state: 'Andhra Pradesh', district: 'Kurnool', village: 'Demo Village', updated_at: '2026-01-01' },
  farmer: { experience_years: 8, bio: null, crops: ['Tomato', 'Maize'], skills: ['Drip irrigation'], resources: [], availability: 'available', availability_note: null },
  phone: '9876543210',
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={{ loading: false, session: { user: { id: 'f1' } }, profile: me, role: 'farmer', profileError: false, retryProfile() {}, signOut() {} }}>
        <FarmerProfilePage />
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return userEvent.setup({ applyAccept: false })
}

describe('FarmerProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getFarmerProfile.mockResolvedValue(loaded)
    api.saveFarmerProfile.mockResolvedValue()
  })

  it('loads the saved values into the form', async () => {
    renderPage()
    expect(await screen.findByDisplayValue('Asha Rao')).toBeInTheDocument()
    expect(screen.getByDisplayValue('9876543210')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Tomato, Maize')).toBeInTheDocument()
    expect(screen.getByDisplayValue('8')).toBeInTheDocument()
  })

  it('explains what is public and what is private', async () => {
    renderPage()
    expect(await screen.findByText(/phone number is private/)).toBeInTheDocument()
  })

  it('saves edited values, turning comma lists into lists', async () => {
    const user = renderPage()
    const crops = await screen.findByLabelText('Crops you grow')
    await user.clear(crops)
    await user.type(crops, 'Chilli, Cotton, chilli')
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    await waitFor(() => expect(api.saveFarmerProfile).toHaveBeenCalledTimes(1))
    const [userId, payload] = api.saveFarmerProfile.mock.calls[0]
    expect(userId).toBe('f1')
    expect(payload.farmer.crops).toEqual(['Chilli', 'Cotton'])
    expect(payload.farmer.experience_years).toBe(8)
    expect(payload.phone).toBe('9876543210')
    expect(await screen.findByText('Profile saved.')).toBeInTheDocument()
  })

  it('refuses a bad phone number without saving', async () => {
    const user = renderPage()
    const phone = await screen.findByLabelText('Mobile number')
    await user.clear(phone)
    await user.type(phone, '12345')
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(await screen.findByText(/10-digit Indian mobile number/)).toBeInTheDocument()
    expect(api.saveFarmerProfile).not.toHaveBeenCalled()
  })

  it('removes the phone number when the field is cleared', async () => {
    const user = renderPage()
    await user.clear(await screen.findByLabelText('Mobile number'))
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    await waitFor(() => expect(api.saveFarmerProfile).toHaveBeenCalled())
    expect(api.saveFarmerProfile.mock.calls[0][1].phone).toBe(null)
  })

  it('shows a safe message when saving fails', async () => {
    api.saveFarmerProfile.mockRejectedValue({ code: '23514', message: 'new row violates check constraint "x"' })
    const user = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Save profile' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong')
  })

  it('uploads a new picture after resizing it', async () => {
    api.saveAvatar.mockResolvedValue('f1/avatar.webp')
    const user = renderPage()
    await screen.findByDisplayValue('Asha Rao')
    await user.upload(screen.getByLabelText('Change picture'), new File([new Uint8Array(1000)], 'me.png', { type: 'image/png' }))
    await waitFor(() => expect(api.saveAvatar).toHaveBeenCalledTimes(1))
    expect(api.saveAvatar.mock.calls[0][0]).toBe('f1')
  })

  it('refuses a picture of the wrong type', async () => {
    const user = renderPage()
    await screen.findByDisplayValue('Asha Rao')
    await user.upload(screen.getByLabelText('Change picture'), new File(['x'], 'me.pdf', { type: 'application/pdf' }))
    expect(await screen.findByText('Use a JPEG, PNG or WebP picture')).toBeInTheDocument()
    expect(api.saveAvatar).not.toHaveBeenCalled()
  })
})
