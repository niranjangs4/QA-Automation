'use client'

import { AlertTriangle, CheckCircle2, Info, LoaderCircle, X, XCircle } from 'lucide-react'
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

type ToastTone = 'success' | 'error' | 'warning' | 'info' | 'loading'
type ToastItem = { id: number; tone: ToastTone; title: string; message?: string }
type ToastInput = { title: string; message?: string; duration?: number }

type ToastApi = Record<ToastTone, (input: string | ToastInput) => void>
const ToastContext = createContext<ToastApi | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id))
  }, [])

  const notify = useCallback((tone: ToastTone, input: string | ToastInput) => {
    const value = typeof input === 'string' ? { title: input } : input
    const id = Date.now() + Math.floor(Math.random() * 1000)
    setItems([{ id, tone, title: value.title, message: value.message }])
    window.setTimeout(() => dismiss(id), value.duration ?? (tone === 'error' ? 6000 : tone === 'loading' ? 5000 : 4200))
  }, [dismiss])

  const api = useMemo<ToastApi>(() => ({
    success: (input) => notify('success', input),
    error: (input) => notify('error', input),
    warning: (input) => notify('warning', input),
    info: (input) => notify('info', input),
    loading: (input) => notify('loading', input),
  }), [notify])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed right-5 top-5 z-[300] flex w-[min(420px,calc(100vw-32px))] flex-col items-end gap-2.5" aria-live="polite" aria-atomic="false">
        {items.map((item) => <ToastCard key={item.id} item={item} onClose={() => dismiss(item.id)} />)}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside ToastProvider')
  return context
}

function ToastCard({ item, onClose }: { item: ToastItem; onClose: () => void }) {
  const themes = {
    success: { icon: CheckCircle2, color: '#22a06b' },
    error: { icon: XCircle, color: '#ff4b55' },
    warning: { icon: AlertTriangle, color: '#d99a12' },
    info: { icon: Info, color: '#22a06b' },
    loading: { icon: LoaderCircle, color: '#9ca3af' },
  }[item.tone]
  const Icon = themes.icon
  return (
    <div className="pointer-events-auto min-w-[200px] max-w-full rounded-[10px] border border-black/[0.04] bg-white px-3.5 py-3 shadow-[0_4px_16px_rgba(0,0,0,0.14)] animate-[toast-in_220ms_ease-out]">
      <div className="flex items-center gap-3">
        <Icon className={item.tone === 'loading' ? 'animate-spin' : ''} size={20} strokeWidth={2.5} style={{ color: themes.color }} />
        <div className="min-w-0 flex-1"><p className="text-[14px] font-semibold leading-5 text-[#3f3f46]">{item.title}</p>{item.message && <p className="mt-0.5 text-[12px] leading-[18px] text-[#71717a]">{item.message}</p>}</div>
        <button onClick={onClose} aria-label="Dismiss notification" className="grid size-6 shrink-0 place-items-center rounded-md text-[#a1a1aa] hover:bg-[#f4f4f5] hover:text-[#52525b]"><X size={14} /></button>
      </div>
    </div>
  )
}
