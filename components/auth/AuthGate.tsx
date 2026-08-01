'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { AuthSession, getStoredSession, primaryRole } from '@/lib/auth-api'

const PUBLIC_PATHS = new Set(['/'])

function homeFor(session: AuthSession) {
  const role = primaryRole(session)
  return role === 'super_admin' || role === 'company_admin' ? '/organization' : '/chat'
}

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [session, setSession] = useState<AuthSession | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const syncSession = () => {
      setSession(getStoredSession())
      setReady(true)
    }
    const frame = window.requestAnimationFrame(syncSession)
    window.addEventListener('wisdombridge:auth-changed', syncSession)
    window.addEventListener('storage', syncSession)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('wisdombridge:auth-changed', syncSession)
      window.removeEventListener('storage', syncSession)
    }
  }, [])

  const isPublicPath = PUBLIC_PATHS.has(pathname)
  const isRetiredPath = pathname === '/preferences'

  useEffect(() => {
    if (!ready) return
    if (!session && !isPublicPath) {
      router.replace('/')
      return
    }
    if (session && isRetiredPath) router.replace(homeFor(session))
  }, [isPublicPath, isRetiredPath, pathname, ready, router, session])

  if (isPublicPath) return <>{children}</>
  if (!ready || !session || isRetiredPath) return <div className="h-screen bg-[#f4f6fb]" />

  return <>{children}</>
}
