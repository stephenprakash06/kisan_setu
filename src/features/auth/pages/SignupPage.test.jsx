import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../api/authApi.js', () => ({ signUp: vi.fn() }))
import * as authApi from '../api/authApi.js'
import SignupPage from './SignupPage.jsx'

const setup = () => {
  render(
    <MemoryRouter>
      <SignupPage />
    </MemoryRouter>,
  )
  return userEvent.setup()
}

async function fillCommon(user) {
  await user.type(screen.getByLabelText('Full name'), 'Asha Rao')
  await user.type(screen.getByLabelText('Email'), 'asha@example.com')
  await user.type(screen.getByLabelText('Password'), 'Passw0rd1')
  await user.type(screen.getByLabelText('Confirm password'), 'Passw0rd1')
}

describe('SignupPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('offers farmer, buyer and company only', () => {
    setup()
    const labels = screen.getAllByRole('radio').map((r) => r.value)
    expect(labels).toEqual(['farmer', 'buyer', 'company'])
    expect(labels).not.toContain('admin')
  })

  it('shows errors and does not submit an empty form', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Choose how you will use KisanSetu')).toBeInTheDocument()
    expect(screen.getByText('Enter your full name')).toBeInTheDocument()
    expect(screen.getByText('Enter your email address')).toBeInTheDocument()
    expect(screen.queryByText(/expected string/)).not.toBeInTheDocument()
    expect(authApi.signUp).not.toHaveBeenCalled()
  })

  it('requires the consent box', async () => {
    const user = setup()
    await user.click(screen.getByRole('radio', { name: /Farmer/ }))
    await fillCommon(user)
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('You must accept this to create an account')).toBeInTheDocument()
    expect(authApi.signUp).not.toHaveBeenCalled()
  })

  it('shows the company name field only for companies', async () => {
    const user = setup()
    expect(screen.queryByLabelText('Company name')).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: /Company/ }))
    expect(screen.getByLabelText('Company name')).toBeInTheDocument()
  })

  it('submits a valid farmer and shows the check-email message', async () => {
    authApi.signUp.mockResolvedValue({ signedIn: false })
    const user = setup()
    await user.click(screen.getByRole('radio', { name: /Farmer/ }))
    await fillCommon(user)
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(authApi.signUp).toHaveBeenCalledTimes(1))
    expect(authApi.signUp.mock.calls[0][0]).toMatchObject({ role: 'farmer', fullName: 'Asha Rao', email: 'asha@example.com' })
    expect(await screen.findByText('Check your email')).toBeInTheDocument()
  })

  it('shows a safe message when sign-up fails', async () => {
    authApi.signUp.mockRejectedValue({ code: 'weak_password', message: 'raw server text' })
    const user = setup()
    await user.click(screen.getByRole('radio', { name: /Buyer/ }))
    await fillCommon(user)
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('too weak')
    expect(screen.queryByText(/raw server text/)).not.toBeInTheDocument()
  })
})
