import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../../auth/AuthContext.js'

vi.mock('../api/messagingApi.js', () => ({
  listConversations: vi.fn(), listMessages: vi.fn(), sendMessage: vi.fn(), markConversationRead: vi.fn(),
  startConversation: vi.fn(), startConversationAboutJob: vi.fn(),
}))
import * as api from '../api/messagingApi.js'
import MessagesPage from './MessagesPage.jsx'
import MessageRedirect from './MessageRedirect.jsx'
import MessageButton from '../components/MessageButton.jsx'

const conversation = { conversation_id: 'c1', other_id: 'f1', other_name: 'Asha Rao', other_avatar_path: null, other_role: 'farmer', last_message: 'Yes', unread_count: 2 }
const msg = (id, sender, body, read_at = null) => ({ id, sender_id: sender, body, created_at: new Date().toISOString(), read_at })

function renderAt(path, ui, { role = 'buyer' } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={{ loading: false, session: { user: { id: 'me' } }, profile: { id: 'me', role, full_name: 'Me' }, role }}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/buyer/messages" element={ui} />
            <Route path="/buyer/messages/:id" element={ui} />
            <Route path="/messages/:id" element={ui} />
            <Route path="/farmer/messages/:id" element={<p>farmer thread</p>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

describe('MessagesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listConversations.mockResolvedValue([conversation])
    api.listMessages.mockResolvedValue([msg(1, 'f1', 'Hello'), msg(2, 'me', 'Is it available?', 'x')])
    api.sendMessage.mockResolvedValue()
    api.markConversationRead.mockResolvedValue()
  })

  it('lists conversations with unread counts and links', async () => {
    renderAt('/buyer/messages', <MessagesPage role="buyer" />)
    const link = await screen.findByRole('link', { name: /Asha Rao/ })
    expect(link).toHaveAttribute('href', '/buyer/messages/c1')
    expect(link).toHaveTextContent('2 unread')
  })

  it('shows an empty state', async () => {
    api.listConversations.mockResolvedValue([])
    renderAt('/buyer/messages', <MessagesPage role="buyer" />)
    expect(await screen.findByText(/No conversations yet/)).toBeInTheDocument()
  })

  it('shows the thread as plain text and marks unread messages read', async () => {
    api.listMessages.mockResolvedValue([msg(1, 'f1', '<img src=x onerror=alert(1)>')])
    renderAt('/buyer/messages/c1', <MessagesPage role="buyer" />)
    expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeInTheDocument()
    expect(document.querySelector('img[src="x"]')).toBeNull()
    await waitFor(() => expect(api.markConversationRead).toHaveBeenCalledWith('c1'))
  })

  it('does not mark anything read when nothing is unread', async () => {
    api.listMessages.mockResolvedValue([msg(1, 'f1', 'Hello', 'x'), msg(2, 'me', 'Hi')])
    renderAt('/buyer/messages/c1', <MessagesPage role="buyer" />)
    await screen.findByText('Hello')
    expect(api.markConversationRead).not.toHaveBeenCalled()
  })

  it('sends a trimmed message and clears the box', async () => {
    const user = renderAt('/buyer/messages/c1', <MessagesPage role="buyer" />)
    const box = await screen.findByLabelText(/Your message/)
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    await user.type(box, '  See you Monday  ')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.sendMessage).toHaveBeenCalledWith({ conversationId: 'c1', senderId: 'me', body: 'See you Monday' }))
    await waitFor(() => expect(box).toHaveValue(''))
  })

  it('sends with Ctrl+Enter, never an empty message', async () => {
    const user = renderAt('/buyer/messages/c1', <MessagesPage role="buyer" />)
    const box = await screen.findByLabelText(/Your message/)
    await user.type(box, '   {Control>}{Enter}{/Control}')
    expect(api.sendMessage).not.toHaveBeenCalled()
    await user.type(box, 'ok{Control>}{Enter}{/Control}')
    await waitFor(() => expect(api.sendMessage).toHaveBeenCalledTimes(1))
  })

  it('keeps the text and explains when sending is refused', async () => {
    api.sendMessage.mockRejectedValue({ code: '54000', message: 'You are sending messages too fast. Wait a minute.' })
    const user = renderAt('/buyer/messages/c1', <MessagesPage role="buyer" />)
    const box = await screen.findByLabelText(/Your message/)
    await user.type(box, 'hello')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('too fast')
    expect(box).toHaveValue('hello')
  })

  it('says when a conversation is not the user\'s', async () => {
    renderAt('/buyer/messages/nope', <MessagesPage role="buyer" />)
    expect(await screen.findByText('This conversation was not found.')).toBeInTheDocument()
  })

  it('sends notification links to the right dashboard', async () => {
    renderAt('/messages/c1', <MessageRedirect />, { role: 'farmer' })
    expect(await screen.findByText('farmer thread')).toBeInTheDocument()
  })
})

describe('MessageButton', () => {
  beforeEach(() => vi.clearAllMocks())

  it('starts a conversation with a person and opens it', async () => {
    api.startConversation.mockResolvedValue('c9')
    api.listConversations.mockResolvedValue([])
    const user = renderAt('/buyer/messages', <MessageButton role="farmer" otherId="p1" />)
    await user.click(screen.getByRole('button', { name: 'Message' }))
    await waitFor(() => expect(api.startConversation).toHaveBeenCalledWith('p1'))
    expect(await screen.findByText('farmer thread')).toBeInTheDocument()
  })

  it('uses the job when writing to a company', async () => {
    api.startConversationAboutJob.mockResolvedValue('c9')
    const user = renderAt('/buyer/messages', <MessageButton role="farmer" jobId="j1" label="Message company" />)
    await user.click(screen.getByRole('button', { name: 'Message company' }))
    await waitFor(() => expect(api.startConversationAboutJob).toHaveBeenCalledWith('j1'))
  })

  it('shows the database message when a conversation is not allowed', async () => {
    api.startConversation.mockRejectedValue({ code: '23514', message: 'You can message someone only after an offer, application or invitation between you.' })
    const user = renderAt('/buyer/messages', <MessageButton role="buyer" otherId="p1" />)
    await user.click(screen.getByRole('button', { name: 'Message' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('only after an offer')
  })
})
