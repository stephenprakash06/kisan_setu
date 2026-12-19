import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AuthContext } from '../../features/auth/AuthContext.js'
import { GuestOnly, RedirectByRole, RequireRole } from './guards.jsx'

const base = { loading: false, session: null, profile: null, role: null, profileError: false, retryProfile() {}, signOut() {} }
const farmer = { id: '1', role: 'farmer', status: 'active', verification: 'unverified', full_name: 'F' }

function renderAt(path, auth) {
  return render(
    <AuthContext.Provider value={{ ...base, ...auth }}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<p>login page</p>} />
          <Route path="/forbidden" element={<p>forbidden page</p>} />
          <Route path="/suspended" element={<p>suspended page</p>} />
          <Route path="/no-profile" element={<p>no profile page</p>} />
          <Route path="/farmer" element={<p>farmer area</p>} />
          <Route path="/dashboard" element={<RedirectByRole />} />
          <Route element={<RequireRole roles={['buyer']} />}>
            <Route path="/buyer" element={<p>buyer area</p>} />
          </Route>
          <Route element={<RequireRole roles={['farmer']} />}>
            <Route path="/farmer-only" element={<p>farmer only area</p>} />
          </Route>
          <Route element={<GuestOnly />}>
            <Route path="/signup" element={<p>signup page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('route guards', () => {
  it('sends visitors to log in', () => {
    renderAt('/buyer', {})
    expect(screen.getByText('login page')).toBeInTheDocument()
  })
  it('blocks a farmer from a buyer area', () => {
    renderAt('/buyer', { session: { user: { id: '1' } }, profile: farmer, role: 'farmer' })
    expect(screen.getByText('forbidden page')).toBeInTheDocument()
  })
  it('lets the right role in', () => {
    renderAt('/farmer-only', { session: { user: { id: '1' } }, profile: farmer, role: 'farmer' })
    expect(screen.getByText('farmer only area')).toBeInTheDocument()
  })
  it('sends a suspended account to the suspended page', () => {
    renderAt('/farmer-only', { session: { user: { id: '1' } }, profile: { ...farmer, status: 'suspended' }, role: 'farmer' })
    expect(screen.getByText('suspended page')).toBeInTheDocument()
  })
  it('sends a login without a profile to the no-profile page', () => {
    renderAt('/farmer-only', { session: { user: { id: '1' } }, profile: null })
    expect(screen.getByText('no profile page')).toBeInTheDocument()
  })
  it('shows a retry option when the account cannot be loaded', () => {
    renderAt('/farmer-only', { session: { user: { id: '1' } }, profileError: true })
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
  it('redirects /dashboard by role', () => {
    renderAt('/dashboard', { session: { user: { id: '1' } }, profile: farmer, role: 'farmer' })
    expect(screen.getByText('farmer area')).toBeInTheDocument()
  })
  it('keeps signed-in users away from the signup page', () => {
    renderAt('/signup', { session: { user: { id: '1' } }, profile: farmer, role: 'farmer' })
    expect(screen.getByText('farmer area')).toBeInTheDocument()
  })
  it('shows nothing protected while loading', () => {
    renderAt('/farmer-only', { loading: true })
    expect(screen.queryByText('farmer only area')).not.toBeInTheDocument()
  })
})
