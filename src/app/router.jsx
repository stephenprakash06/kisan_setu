import { createBrowserRouter } from 'react-router-dom'
import PublicLayout from '../components/layout/PublicLayout.jsx'
import DashboardShell from '../components/layout/DashboardShell.jsx'
import Landing from '../pages/Landing.jsx'
import NotFound from '../pages/NotFound.jsx'
import SetupCheck from '../pages/SetupCheck.jsx'
import { Forbidden, NoProfile, Suspended } from '../pages/StatusPages.jsx'
import LoginPage from '../features/auth/pages/LoginPage.jsx'
import SignupPage from '../features/auth/pages/SignupPage.jsx'
import ForgotPasswordPage from '../features/auth/pages/ForgotPasswordPage.jsx'
import ResetPasswordPage from '../features/auth/pages/ResetPasswordPage.jsx'
import DashboardHome from '../features/dashboard/DashboardHome.jsx'
import { GuestOnly, RedirectByRole, RequireAuth, RequireRole } from '../routes/guards/guards.jsx'

const dashboard = (role) => ({
  element: <RequireRole roles={[role]} />,
  children: [{ element: <DashboardShell />, children: [{ path: `/${role}`, element: <DashboardHome /> }] }],
})

export const routes = [
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: <Landing /> },
      { element: <GuestOnly />, children: [{ path: '/login', element: <LoginPage /> }, { path: '/signup', element: <SignupPage /> }] },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/forbidden', element: <Forbidden /> },
      { path: '/suspended', element: <Suspended /> },
      { path: '/no-profile', element: <NoProfile /> },
      { element: <RequireAuth />, children: [{ path: '/dashboard', element: <RedirectByRole /> }] },
      ...(import.meta.env.DEV ? [{ path: '/setup-check', element: <SetupCheck /> }] : []),
      { path: '*', element: <NotFound /> },
    ],
  },
  dashboard('farmer'),
  dashboard('buyer'),
  dashboard('company'),
  dashboard('admin'),
]

export const router = createBrowserRouter(routes)
