'use client'

import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { onAuthChange } from '@/lib/auth'
import type { User } from 'firebase/auth'

const AuthContext = createContext<{
  user:    User | null
  loading: boolean
}>({ user: null, loading: true })

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user,    setUser]    = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let unsub: (() => void) | undefined
    try {
      unsub = onAuthChange(u => {
        setUser(u)
        setLoading(false)
      })
    } catch (err) {
      console.error('[AuthProvider] Failed to subscribe to auth changes:', err)
      setLoading(false)
    }
    return () => {
      unsub?.()
    }
  }, [])

  const value = useMemo(() => ({ user, loading }), [user, loading])

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
