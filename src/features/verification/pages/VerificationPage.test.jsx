import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../../auth/AuthContext.js'

vi.mock('../api/verificationApi.js', () => ({
  listMyRequests: vi.fn(),
  uploadProof: vi.fn(),
  submitRequest: vi.fn(),
}))
import * as api from '../api/verificationApi.js'
import VerificationPage from './VerificationPage.jsx'

function renderPage(profile) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const auth = { loading: false, session: { user: { id: profile.id } }, profile, role: profile.role, profileError: false, retryProfile() {}, signOut() {} }
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={auth}>
        <VerificationPage />
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return userEvent.setup({ applyAccept: false })
}

const farmer = (verification) => ({ id: 'f-1', role: 'farmer', status: 'active', verification, full_name: 'Farmer One' })
const company = (verification) => ({ id: 'c-1', role: 'company', status: 'active', verification, full_name: 'Company Contact' })
const pdf = (size = 2000) => new File([new Uint8Array(size)], 'proof.pdf', { type: 'application/pdf' })

describe('VerificationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listMyRequests.mockResolvedValue([])
  })

  it('shows the form to an unverified farmer, with the privacy note', async () => {
    renderPage(farmer('unverified'))
    expect(await screen.findByLabelText('Document type')).toBeInTheDocument()
    expect(screen.getByText(/deleted after review/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Registration number')).not.toBeInTheDocument()
  })

  it('shows a registration number field to companies', async () => {
    renderPage(company('unverified'))
    expect(await screen.findByLabelText('Registration number')).toBeInTheDocument()
  })

  it('shows "under review" and no form while pending', async () => {
    renderPage(farmer('pending'))
    expect(await screen.findByText(/under review/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Document type')).not.toBeInTheDocument()
  })

  it('thanks a verified user and shows no form', async () => {
    renderPage(farmer('verified'))
    expect(await screen.findByText('You are verified. Thank you.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Document type')).not.toBeInTheDocument()
  })

  it('shows the rejection reason and lets the user resubmit', async () => {
    api.listMyRequests.mockResolvedValue([{ id: 'r1', status: 'rejected', reject_reason: 'Photo was unreadable', created_at: new Date().toISOString() }])
    renderPage(farmer('rejected'))
    expect(await screen.findByText(/Photo was unreadable/)).toBeInTheDocument()
    expect(screen.getByLabelText('Document type')).toBeInTheDocument()
  })

  it('blocks the form after 3 requests in 30 days', async () => {
    const now = new Date().toISOString()
    api.listMyRequests.mockResolvedValue([1, 2, 3].map((n) => ({ id: `r${n}`, status: 'rejected', reject_reason: 'x', created_at: now })))
    renderPage(farmer('rejected'))
    expect(await screen.findByText(/3 requests in the last 30 days/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Document type')).not.toBeInTheDocument()
  })

  it('shows plain messages when a company submits an empty form', async () => {
    const user = renderPage(company('unverified'))
    await user.click(await screen.findByRole('button', { name: 'Send for review' }))
    expect(await screen.findByText('Choose a document type')).toBeInTheDocument()
    expect(screen.getByText('Enter the registration number')).toBeInTheDocument()
    expect(screen.queryByText(/expected string/)).not.toBeInTheDocument()
  })

  it('refuses a wrong file type or a big file without uploading', async () => {
    const user = renderPage(farmer('unverified'))
    await user.selectOptions(await screen.findByLabelText('Document type'), 'land_record')
    await user.upload(screen.getByLabelText('Document file'), new File(['x'], 'a.html', { type: 'text/html' }))
    await user.click(screen.getByRole('button', { name: 'Send for review' }))
    expect(await screen.findByText('Use a PDF, JPEG or PNG file')).toBeInTheDocument()
    await user.upload(screen.getByLabelText('Document file'), pdf(5 * 1024 * 1024 + 10))
    await user.click(screen.getByRole('button', { name: 'Send for review' }))
    expect(await screen.findByText('The file must be 5 MB or smaller')).toBeInTheDocument()
    expect(api.uploadProof).not.toHaveBeenCalled()
  })

  it('uploads the file, then sends the request, for a farmer', async () => {
    api.uploadProof.mockResolvedValue('f-1/abc.pdf')
    api.submitRequest.mockResolvedValue('req-1')
    const user = renderPage(farmer('unverified'))
    await user.selectOptions(await screen.findByLabelText('Document type'), 'land_record')
    await user.upload(screen.getByLabelText('Document file'), pdf())
    await user.click(screen.getByRole('button', { name: 'Send for review' }))
    await waitFor(() => expect(api.submitRequest).toHaveBeenCalledTimes(1))
    expect(api.uploadProof.mock.calls[0][0]).toBe('f-1')
    expect(api.submitRequest.mock.calls[0][0]).toEqual({ documentType: 'land_record', documentPath: 'f-1/abc.pdf', registrationType: null, registrationNumber: null })
    expect(await screen.findByText(/administrator will review/)).toBeInTheDocument()
  })

  it('rejects a bad registration number before uploading', async () => {
    const user = renderPage(company('unverified'))
    await user.selectOptions(await screen.findByLabelText('Document type'), 'gst_certificate')
    await user.type(screen.getByLabelText('Registration number'), 'WRONG')
    await user.upload(screen.getByLabelText('Document file'), pdf())
    await user.click(screen.getByRole('button', { name: 'Send for review' }))
    expect(await screen.findByText(/usual format/)).toBeInTheDocument()
    expect(api.uploadProof).not.toHaveBeenCalled()
  })

  it('sends the registration type and number for a company', async () => {
    api.uploadProof.mockResolvedValue('c-1/cert.pdf')
    api.submitRequest.mockResolvedValue('req-2')
    const user = renderPage(company('unverified'))
    await user.selectOptions(await screen.findByLabelText('Document type'), 'gst_certificate')
    await user.type(screen.getByLabelText('Registration number'), '37aaaaa0000a1z5')
    await user.upload(screen.getByLabelText('Document file'), pdf())
    await user.click(screen.getByRole('button', { name: 'Send for review' }))
    await waitFor(() => expect(api.submitRequest).toHaveBeenCalledTimes(1))
    expect(api.submitRequest.mock.calls[0][0]).toMatchObject({ documentType: 'gst_certificate', registrationType: 'gst', registrationNumber: '37AAAAA0000A1Z5' })
  })

  it('shows the database message when the request is refused', async () => {
    api.uploadProof.mockResolvedValue('f-1/abc.pdf')
    api.submitRequest.mockRejectedValue({ code: '54000', message: 'You can send at most 3 requests in 30 days. Please try again later.' })
    const user = renderPage(farmer('unverified'))
    await user.selectOptions(await screen.findByLabelText('Document type'), 'land_record')
    await user.upload(screen.getByLabelText('Document file'), pdf())
    await user.click(screen.getByRole('button', { name: 'Send for review' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('at most 3 requests')
  })
})
