'use client'

import { useState } from 'react'
import { JiraConnection } from '@/lib/types'
import { useToast } from '@/components/ui/ToastProvider'

interface Props {
  onConnect: (conn: JiraConnection) => void
}

export default function ConnectScreen({ onConnect }: Props) {
  const toast = useToast()
  const [baseUrl, setBaseUrl] = useState('')
  const [email, setEmail] = useState('')
  const [token, setToken] = useState('')
  const [projectKey, setProjectKey] = useState('')
  const [connecting, setConnecting] = useState(false)

  const valid = baseUrl.trim() && email.trim() && token.trim() && projectKey.trim()

  async function handleConnect() {
    if (!valid || connecting) return
    setConnecting(true)
    if (token.trim().length < 6) {
      const message = 'That API token looks too short. Please paste a valid Jira API token.'
      toast.warning({ title: 'Check your API token', message })
      setConnecting(false)
      return
    }
	try {
	  const response = await fetch('/api/v1/templates/connectors/test-connection', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
		  provider: 'jira',
		  jira: {
			base_url: baseUrl.trim(),
			email: email.trim(),
			api_token: token.trim(),
			project_key: projectKey.trim().toUpperCase(),
		  },
		}),
	  })
	  if (!response.ok) {
		const result = await response.json().catch(() => ({}))
		throw new Error(result.error || 'Unable to verify Jira connection.')
	  }
	} catch (error) {
	  const message = error instanceof Error ? error.message : 'Unable to verify Jira connection.'
	  toast.error({ title: 'Connection failed', message })
	  setConnecting(false)
	  return
	}
    setConnecting(false)
    toast.success({ title: 'Jira connected', message: `Project ${projectKey.trim().toUpperCase()} is ready to use.` })
    onConnect({
      baseUrl: baseUrl.trim().replace(/\/$/, ''),
      email: email.trim(),
		apiToken: token.trim(),
      projectKey: projectKey.trim().toUpperCase(),
      connected: true,
    })
  }

  return (
    <div className="flex h-screen items-center justify-center px-4" style={{ background: 'radial-gradient(circle at 18% 16%,rgba(246,216,150,.35),transparent 25rem),radial-gradient(circle at 82% 12%,rgba(140,118,232,.23),transparent 28rem),linear-gradient(145deg,#f7f9fe,#f2f0fb)' }}>
      <div
        className="w-full max-w-md shadow-emerald overflow-hidden"
        style={{ background: 'rgba(255,255,255,.92)', border: '1px solid #dfe5ee', borderRadius: '1.25rem', boxShadow: '0 24px 60px rgba(50,71,112,.13)', backdropFilter: 'blur(14px)' }}
      >
        {/* Branding header */}
        <div className="px-6 pt-7 pb-5 text-center" style={{ borderBottom: '1px solid var(--surface-container-low, #eff4ff)' }}>
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-3" style={{ background: 'linear-gradient(145deg,#205dae,#795fdf)', boxShadow: '0 10px 22px rgba(72,82,190,.25)' }}>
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
			hint="Stored only in this browser session and sent only to verify Jira requests."
          />
          <Field label="Project Key" value={projectKey} onChange={setProjectKey} placeholder="PROJ" mono />

          <button
            onClick={handleConnect}
            disabled={!valid || connecting}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-white text-sm font-medium rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ background: 'linear-gradient(110deg,#205dae,#7459dd)', borderRadius: '0.75rem', boxShadow: '0 8px 18px rgba(72,82,190,.2)' }}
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
