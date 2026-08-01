'use client'

import { FormEvent, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle, LockKeyhole, X } from 'lucide-react'
import { AuthSession, getStoredSession, login, primaryRole } from '@/lib/auth-api'

function routeForSession(session: AuthSession) {
  const role = primaryRole(session)
  if (role === 'super_admin' || role === 'company_admin') return '/organization'
  return '/chat'
}

export function LoginModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter()
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    const session = getStoredSession()
    if (session) {
      router.push(routeForSession(session))
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    window.setTimeout(() => dialogRef.current?.querySelector<HTMLInputElement>('input[name="email"]')?.focus(), 0)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose, router])

  if (!open) return null

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError(null)
    try {
      const session = await login(String(data.get('email') || ''), String(data.get('password') || ''))
      router.push(routeForSession(session))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#101828]/55 px-4 py-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wisdombridge-login-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose()
      }}
    >
      <div ref={dialogRef} className="w-full max-w-[460px] overflow-hidden rounded-lg bg-white text-[#172033] shadow-[0_24px_80px_rgba(16,24,40,0.28)]">
        <form onSubmit={submit} className="p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="grid size-12 place-items-center rounded-lg bg-[#edf5ff] text-[#205dae]">
                <LockKeyhole size={22} />
              </div>
              <h2 id="wisdombridge-login-title" className="mt-5 text-2xl font-bold text-[#152033]">Login</h2>
              <p className="mt-2 text-sm leading-6 text-[#667085]">Use your WisdomBridge or organization account to continue.</p>
            </div>
            <button type="button" onClick={onClose} disabled={busy} aria-label="Close login" className="grid size-10 shrink-0 place-items-center rounded-lg border border-[#d7deea] bg-white text-[#667085] shadow-sm hover:bg-[#f4f7fb] disabled:opacity-50">
              <X size={18} />
            </button>
          </div>

          {error && <div className="mt-5 rounded-lg border border-[#fecaca] bg-[#fff1f2] px-3.5 py-3 text-sm font-medium text-[#b42318]">{error}</div>}

          <div className="mt-6 grid gap-4">
            <label className="block text-sm font-semibold text-[#344054]">
              Email
              <input name="email" type="email" required autoComplete="email" className="mt-2 h-11 w-full rounded-lg border border-[#cfd8e6] bg-[#f8faff] px-3.5 text-[15px] outline-none transition focus:border-[#205dae] focus:bg-white focus:ring-2 focus:ring-[#d9e9ff]" />
            </label>
            <label className="block text-sm font-semibold text-[#344054]">
              Password
              <input name="password" type="password" required autoComplete="current-password" className="mt-2 h-11 w-full rounded-lg border border-[#cfd8e6] bg-[#f8faff] px-3.5 text-[15px] outline-none transition focus:border-[#205dae] focus:bg-white focus:ring-2 focus:ring-[#d9e9ff]" />
            </label>
          </div>

          <button disabled={busy} className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#205dae] px-4 text-sm font-bold text-white shadow-[0_10px_22px_rgba(32,93,174,0.24)] transition hover:bg-[#184f98] disabled:opacity-60">
            {busy && <LoaderCircle size={16} className="animate-spin" />}
            Sign in
          </button>
        </form>
      </div>
    </div>
  )
}
