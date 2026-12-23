import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../api/notificationsApi.js', () => ({ unreadCount: vi.fn(), listNotifications: vi.fn(), markNotificationRead: vi.fn(), markAllNotificationsRead: vi.fn() }))
import * as api from '../api/notificationsApi.js'
import NotificationsPage from './NotificationsPage.jsx'
import NotificationBell from '../components/NotificationBell.jsx'

const n = (id, over = {}) => ({ id, type: 'offer_received', title: `Title ${id}`, body: 'Body', link_path: '/farmer/offers/o1', read_at: null, created_at: new Date().toISOString(), ...over })

function renderUi(ui) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/n']}>
        <Routes>
          <Route path="/n" element={ui} />
          <Route path="/farmer/offers/:id" element={<p>offer page</p>} />
          <Route path="/dashboard" element={<p>dashboard</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

describe('NotificationBell', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows the number of unread notifications', async () => {
    api.unreadCount.mockResolvedValue(3)
    renderUi(<NotificationBell role="farmer" />)
    const link = await screen.findByRole('link', { name: 'Notifications, 3 unread' })
    expect(link).toHaveAttribute('href', '/farmer/notifications')
  })

  it('shows no number when nothing is unread', async () => {
    api.unreadCount.mockResolvedValue(0)
    renderUi(<NotificationBell role="farmer" />)
    expect(await screen.findByRole('link', { name: 'Notifications' })).toBeInTheDocument()
  })
})

describe('NotificationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listNotifications.mockResolvedValue([n('a'), n('b', { read_at: 'x', link_path: null })])
    api.markNotificationRead.mockResolvedValue()
    api.markAllNotificationsRead.mockResolvedValue()
  })

  it('opens the linked page and marks the notification read', async () => {
    const user = renderUi(<NotificationsPage />)
    await user.click(await screen.findByRole('button', { name: /Title a/ }))
    await waitFor(() => expect(api.markNotificationRead).toHaveBeenCalledWith('a'))
    expect(await screen.findByText('offer page')).toBeInTheDocument()
  })

  it('never leaves the site through a bad link', async () => {
    api.listNotifications.mockResolvedValue([n('a', { link_path: '//evil.example' })])
    const user = renderUi(<NotificationsPage />)
    await user.click(await screen.findByRole('button', { name: /Title a/ }))
    expect(await screen.findByText('dashboard')).toBeInTheDocument()
  })

  it('marks all as read', async () => {
    const user = renderUi(<NotificationsPage />)
    await user.click(await screen.findByRole('button', { name: 'Mark all as read' }))
    await waitFor(() => expect(api.markAllNotificationsRead).toHaveBeenCalled())
  })

  it('shows an empty state', async () => {
    api.listNotifications.mockResolvedValue([])
    renderUi(<NotificationsPage />)
    expect(await screen.findByText('No notifications yet.')).toBeInTheDocument()
  })
})
