import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../api/verificationApi.js', () => ({
  fetchQueue: vi.fn(),
  createProofLink: vi.fn(),
  decide: vi.fn(),
  removeProof: vi.fn(),
  markDeleted: vi.fn(),
  listUndeleted: vi.fn(),
}))
import * as api from '../api/verificationApi.js'
import AdminVerificationPage from './AdminVerificationPage.jsx'

const item = {
  request_id: 'req-1', profile_id: 'p-1', role: 'company', full_name: 'Contact Person', company_name: 'Green Agro Ltd',
  state: 'Andhra Pradesh', district: 'Kurnool', document_type: 'gst_certificate', registration_type: 'gst',
  registration_number: '37AAAAA0000A1Z5', document_path: 'p-1/cert.pdf', created_at: new Date().toISOString(),
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <AdminVerificationPage />
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

async function openFirst(user) {
  await user.click(await screen.findByRole('button', { name: 'Review' }))
}

describe('AdminVerificationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.fetchQueue.mockResolvedValue([item])
    api.decide.mockResolvedValue('p-1/cert.pdf')
    api.removeProof.mockResolvedValue()
    api.markDeleted.mockResolvedValue()
  })

  it('shows an empty state', async () => {
    api.fetchQueue.mockResolvedValue([])
    renderPage()
    expect(await screen.findByText('No requests are waiting.')).toBeInTheDocument()
  })

  it('lists requests and shows the company details for review', async () => {
    const user = renderPage()
    expect(await screen.findByText('Green Agro Ltd')).toBeInTheDocument()
    await openFirst(user)
    expect(screen.getByText('37AAAAA0000A1Z5')).toBeInTheDocument()
    expect(screen.getByText(/official government portal/)).toBeInTheDocument()
  })

  it('keeps Approve disabled until both checks are ticked', async () => {
    const user = renderPage()
    await openFirst(user)
    const approve = screen.getByRole('button', { name: 'Approve' })
    expect(approve).toBeDisabled()
    await user.click(screen.getByLabelText('Name matches the profile'))
    expect(approve).toBeDisabled()
    await user.click(screen.getByLabelText('Document looks genuine'))
    expect(approve).toBeEnabled()
  })

  it('opens the proof through a short-lived link, safely', async () => {
    api.createProofLink.mockResolvedValue('https://example.test/signed')
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const user = renderPage()
    await openFirst(user)
    await user.click(screen.getByRole('button', { name: /View document/ }))
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://example.test/signed', '_blank', 'noopener,noreferrer'))
    open.mockRestore()
  })

  it('approves, then deletes the file, then records the deletion, in that order', async () => {
    const order = []
    api.decide.mockImplementation(async () => (order.push('decide'), 'p-1/cert.pdf'))
    api.removeProof.mockImplementation(async () => order.push('remove'))
    api.markDeleted.mockImplementation(async () => order.push('mark'))
    const user = renderPage()
    await openFirst(user)
    await user.click(screen.getByLabelText('Name matches the profile'))
    await user.click(screen.getByLabelText('Document looks genuine'))
    await user.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(order).toEqual(['decide', 'remove', 'mark']))
    expect(api.decide).toHaveBeenCalledWith({ requestId: 'req-1', approve: true, reason: '' })
    expect(await screen.findByText('Approved.')).toBeInTheDocument()
  })

  it('will not reject without a reason', async () => {
    const user = renderPage()
    await openFirst(user)
    await user.click(screen.getByRole('button', { name: 'Reject' }))
    expect(await screen.findByText('Give a reason when rejecting.')).toBeInTheDocument()
    expect(api.decide).not.toHaveBeenCalled()
  })

  it('rejects with a reason and still deletes the file', async () => {
    const user = renderPage()
    await openFirst(user)
    await user.type(screen.getByLabelText('Reason (required to reject)'), 'Name does not match')
    await user.click(screen.getByRole('button', { name: 'Reject' }))
    await waitFor(() => expect(api.decide).toHaveBeenCalledWith({ requestId: 'req-1', approve: false, reason: 'Name does not match' }))
    await waitFor(() => expect(api.removeProof).toHaveBeenCalledWith('p-1/cert.pdf'))
  })

  it('warns when the decision is saved but the file could not be deleted', async () => {
    api.removeProof.mockRejectedValue(new Error('storage down'))
    const user = renderPage()
    await openFirst(user)
    await user.click(screen.getByLabelText('Name matches the profile'))
    await user.click(screen.getByLabelText('Document looks genuine'))
    await user.click(screen.getByRole('button', { name: 'Approve' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Delete pending documents')
    expect(api.markDeleted).not.toHaveBeenCalled()
  })

  it('does not claim success when the decision itself fails', async () => {
    api.decide.mockRejectedValue({ code: '42501', message: 'x' })
    const user = renderPage()
    await openFirst(user)
    await user.click(screen.getByLabelText('Name matches the profile'))
    await user.click(screen.getByLabelText('Document looks genuine'))
    await user.click(screen.getByRole('button', { name: 'Approve' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('not allowed')
    expect(api.removeProof).not.toHaveBeenCalled()
  })

  it('the cleanup button deletes leftover files', async () => {
    api.listUndeleted.mockResolvedValue([{ request_id: 'a', document_path: 'x/1.pdf' }, { request_id: 'b', document_path: 'x/2.pdf' }])
    const user = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Delete pending documents' }))
    expect(await screen.findByText(/Deleted 2 document/)).toBeInTheDocument()
    expect(api.removeProof).toHaveBeenCalledTimes(2)
    expect(api.markDeleted).toHaveBeenCalledTimes(2)
  })
})
