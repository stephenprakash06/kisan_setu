import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../features/auth/api/authApi.js', () => ({
  getSession: vi.fn().mockResolvedValue(null),
  onAuthChange: vi.fn(() => () => {}),
  signOut: vi.fn(),
}))
import App from './App.jsx'

describe('App', () => {
  it('shows the home page with sign-up links for visitors', async () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'KisanSetu', level: 1 })).toBeInTheDocument()
    expect(await screen.findAllByRole('link', { name: 'Log in' })).not.toHaveLength(0)
  })
})
