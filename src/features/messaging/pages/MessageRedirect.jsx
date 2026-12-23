import { Navigate, useParams } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext.js'
import Spinner from '../../../components/feedback/Spinner.jsx'

// Notifications link to /messages/<id>; send each role to its own dashboard page.
export default function MessageRedirect() {
  const { id } = useParams()
  const { role, loading } = useAuth()
  if (loading) return <Spinner />
  return <Navigate to={role && role !== 'admin' ? `/${role}/messages/${id}` : '/dashboard'} replace />
}
