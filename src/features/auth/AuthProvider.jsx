import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AuthContext } from './AuthContext.js'
import * as authApi from './api/authApi.js'
import { getMyProfile } from '../profiles/api/profileApi.js'

// session: undefined while loading, null when signed out.
export default function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState(undefined)

  useEffect(() => {
    let active = true
    authApi.getSession().then((s) => active && setSession(s))
    const unsubscribe = authApi.onAuthChange((s) => active && setSession(s))
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const userId = session?.user?.id ?? null
  const profileQuery = useQuery({
    queryKey: ['my-profile', userId],
    queryFn: getMyProfile,
    enabled: Boolean(userId),
    retry: false,
    staleTime: 60_000,
  })

  const signOut = useCallback(async () => {
    await authApi.signOut()
    queryClient.clear()
  }, [queryClient])

  const sessionLoading = session === undefined
  const { data, isPending, isError, refetch } = profileQuery

  const value = useMemo(
    () => ({
      loading: sessionLoading || (Boolean(userId) && isPending),
      session: session ?? null,
      profile: data ?? null,
      role: data?.role ?? null,
      profileError: isError,
      retryProfile: refetch,
      signOut,
    }),
    [sessionLoading, userId, isPending, session, data, isError, refetch, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
