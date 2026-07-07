'use client'

import { useState } from 'react'
import { JiraConnection } from '@/lib/types'

interface Props {
  onConnect: (conn: JiraConnection) => void
}

export default function ConnectScreen({ onConnect }: Props) {
  const [baseUrl, setBaseUrl] = useState('')
  const [email, setEmail] = useState('')
  const [token, setToken] = useState('')
  const [projectKey, setProjectKey] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState('')

  const valid = baseUrl.trim() && email.trim() && token.trim() && projectKey.trim()

  async function handleConnect() {
    if (!valid || connecting) return
    setError('')
    setConnecting(true)
    await new Promise((r) => setTimeout(r, 900))
    // Demo: any non-empty token "connects". The token is never persisted.
    if (token.trim().length < 6) {
      setError('That API token looks too short. Please paste a valid Jira API token.')
      setConnecting(false)
      return
    }
    setConnecting(false)
    onConnect({
      baseUrl: baseUrl.trim().replace(/\/$/, ''),
      email: email.trim(),
      projectKey: projectKey.trim().toUpperCase(),
      connected: true,
    })
  }

  return (
    <div className="flex h-screen items-center justify-center px-4" style={{ background: 'var(--surface)' }}>
      <div
        className="w-full max-w-md shadow-emerald overflow-hidden"
        style={{ background: 'var(--surface-container-lowest, #fff)', border: '1px solid var(--outline-variant)', borderRadius: '0.75rem' }}
      >
        {/* Branding header */}
        <div className="px-6 pt-7 pb-5 text-center" style={{ borderBottom: '1px solid var(--surface-container-low, #eff4ff)' }}>
          <div className="w-12 h-12 rounded-xl flex items-center justify-center mx-auto mb-3" style={{ background: 'var(--primary)' }}>
            <svg className="w-6 h-6 text-white" viewBox="0 0 24 24" fill="currentColor">
              <path d="M9 3H5a2 2 0 00-2 2v4m6-6h10a2 2 0 012 2v4M9 3v18m0 0h10a2 2 0 002-2V9M9 21H5a2 2 0 01-2-2V9m0 0h18" />
            </svg>
          </div>
          <h1 className="text-lg font-semibold" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>
            Connect to QA-360
          </h1>
          <p className="text-xs mt-1" style={{ color: 'var(--outline)' }}>
            Connect your Jira instance to begin. We operate only on the projects you authorize.
          </p>
        </div>

        {/* Form */}
        <div className="px-6 py-5 space-y-3.5">
          <Field label="Jira Base URL" value={baseUrl} onChange={setBaseUrl} placeholder="https://acme.atlassian.net" mono />
          <Field label="Account Email" value={email} onChange={setEmail} placeholder="you@acme.com" />
          <Field
            label="API Token"
            value={token}
            onChange={setToken}
            placeholder="••••••••••••••••"
            type="password"
            hint="Stored only in this browser session and never sent anywhere in this demo."
          />
          <Field label="Project Key" value={projectKey} onChange={setProjectKey} placeholder="PROJ" mono />

          {error && (
            <div className="text-xs px-3 py-2 rounded" style={{ background: 'var(--error-container, #ffdad6)', color: 'var(--on-error-container, #93000a)' }}>
              {error}
            </div>
          )}

          <button
            onClick={handleConnect}
            disabled={!valid || connecting}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-white text-sm font-medium rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ background: 'var(--primary)', borderRadius: '0.375rem' }}
            onMouseEnter={(e) => { if (valid && !connecting) e.currentTarget.style.background = 'var(--primary-hover, #1a4f97)' }}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--primary)')}
          >
            {connecting ? (
              <>
                <span className="inline-block w-4 h-4 border-2 rounded-full animate-spin" style={{ borderColor: 'rgba(255,255,255,0.4)', borderTopColor: '#fff' }} />
                Connecting…
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
                Connect securely
              </>
            )}
          </button>

          <div className="flex items-center gap-1.5 justify-center text-xs" style={{ color: 'var(--outline)' }}>
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
            Least-privilege, read-scoped access
          </div>
        </div>
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  mono,
  hint,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
  mono?: boolean
  hint?: string
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium" style={{ color: 'var(--on-surface-variant)' }}>{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1 w-full text-sm px-3 py-2 rounded outline-none transition-all"
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--outline-variant)',
          color: 'var(--on-surface)',
          fontFamily: mono ? 'var(--font-jetbrains-mono, monospace)' : undefined,
        }}
        onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--primary)'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(32,93,174,0.1)' }}
        onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--outline-variant)'; e.currentTarget.style.boxShadow = '' }}
      />
      {hint && <span className="text-xs mt-1 block" style={{ color: 'var(--outline)', fontSize: '11px' }}>{hint}</span>}
    </label>
  )
}
