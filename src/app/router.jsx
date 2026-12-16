import { createBrowserRouter } from 'react-router-dom'
import PublicLayout from '../components/layout/PublicLayout.jsx'
import Landing from '../pages/Landing.jsx'
import NotFound from '../pages/NotFound.jsx'
import SetupCheck from '../pages/SetupCheck.jsx'

// Route guards (UX only) arrive in Phase 5. Real protection is in the database.
const routes = [
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: <Landing /> },
      // Development-only page that checks the Supabase connection.
      ...(import.meta.env.DEV ? [{ path: '/setup-check', element: <SetupCheck /> }] : []),
      { path: '*', element: <NotFound /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
