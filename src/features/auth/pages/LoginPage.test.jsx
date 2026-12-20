import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../api/authApi.js', () => ({ signIn: vi.fn() }))
import * as authApi from '../api/authApi.js'
import LoginPage from './LoginPage.jsx'

function setup(from) {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state: from ? { from } : undefined }]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<p>dashboard page</p>} />
        <Route path="/farmer/products" element={<p>products page</p>} />
      </Routes>
    </MemoryRouter>,
  )
  return userEvent.setup()
}

describe('LoginPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows plain messages when the form is empty', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('Enter your email address')).toBeInTheDocument()
    expect(screen.getByText('Enter your password')).toBeInTheDocument()
    expect(authApi.signIn).not.toHaveBeenCalled()
  })

  it('shows a friendly message for wrong credentials', async () => {
    authApi.signIn.mockRejectedValue({ code: 'invalid_credentials' })
    const user = setup()
    await user.type(screen.getByLabelText('Email'), 'a@example.com')
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.')
  })

  it('goes to the dashboard after login', async () => {
    authApi.signIn.mockResolvedValue()
    const user = setup()
    await user.type(screen.getByLabelText('Email'), 'a@example.com')
    await user.type(screen.getByLabelText('Password'), 'whatever1')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('dashboard page')).toBeInTheDocument()
  })

  it('returns to the page the visitor came from, only if it is internal', async () => {
    authApi.signIn.mockResolvedValue()
    const user = setup('/farmer/products')
    await user.type(screen.getByLabelText('Email'), 'a@example.com')
    await user.type(screen.getByLabelText('Password'), 'whatever1')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    await waitFor(() => expect(screen.getByText('products page')).toBeInTheDocument())
  })

  it('ignores an outside address as the return page', async () => {
    authApi.signIn.mockResolvedValue()
    const user = setup('https://evil.example')
    await user.type(screen.getByLabelText('Email'), 'a@example.com')
    await user.type(screen.getByLabelText('Password'), 'whatever1')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('dashboard page')).toBeInTheDocument()
  })
})
