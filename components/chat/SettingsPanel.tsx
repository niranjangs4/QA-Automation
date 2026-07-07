'use client'

import { useState } from 'react'
import { OrgSettings, TestPlatform, JiraConnection } from '@/lib/types'

interface Props {
  settings: OrgSettings
  connection: JiraConnection | null
  onChange: (settings: OrgSettings) => void
  onClose: () => void
  onDisconnect: () => void
  onConnect: (conn: JiraConnection) => void
}

const PLATFORMS: { value: TestPlatform; label: string }[] = [
  { value: 'web', label: 'Web' },
  { value: 'desktop', label: 'Desktop' },
  { value: 'mobile-android', label: 'Android' },
  { value: 'mobile-ios', label: 'iOS' },
]

export default function SettingsPanel({ settings, connection, onChange, onClose, onDisconnect, onConnect }: Props) {
  function set<K extends keyof OrgSettings>(key: K, value: OrgSettings[K]) {
    onChange({ ...settings, [key]: value })
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" style={{ background: 'rgba(11,28,48,0.35)' }} onClick={onClose}>
      <div
        className="w-full max-w-sm h-full flex flex-col"
        style={{ background: 'var(--surface-container-lowest, #fff)', boxShadow: '-8px 0 24px rgba(0,0,0,0.12)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid var(--outline-variant)' }}>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>
            Organization Settings
          </h2>
          <button onClick={onClose} className="p-1 rounded transition-colors" style={{ color: 'var(--outline)' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--surface-container-low, #eff4ff)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = '')}>
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {/* Jira Connection */}
          <JiraSection connection={connection} onConnect={onConnect} onDisconnect={onDisconnect} />

          {/* Self-healing */}
          <section className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', letterSpacing: '0.05em' }}>Self-Healing</p>
            <Toggle
              label="Auto-heal & re-run"
              hint="Re-execute healed scripts automatically without a review step."
              checked={settings.autoHeal}
              onChange={(v) => set('autoHeal', v)}
            />
            <Toggle
              label="Review healed scripts"
              hint="Show the repaired script for approval before committing."
              checked={settings.reviewHealedScripts}
              disabled={settings.autoHeal}
              onChange={(v) => set('reviewHealedScripts', v)}
            />
          </section>

          {/* Defaults */}
          <section className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', letterSpacing: '0.05em' }}>Defaults</p>

            <label className="block">
              <span className="text-xs font-medium" style={{ color: 'var(--on-surface-variant)' }}>Automation framework</span>
              <div className="mt-1 text-sm px-3 py-2 rounded" style={{ background: 'var(--surface)', border: '1px solid var(--outline-variant)', color: 'var(--on-surface)' }}>Playwright</div>
            </label>

            <label className="block">
              <span className="text-xs font-medium" style={{ color: 'var(--on-surface-variant)' }}>Default platform</span>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {PLATFORMS.map((p) => {
                  const active = settings.defaultPlatform === p.value
                  return (
                    <button
                      key={p.value}
                      onClick={() => set('defaultPlatform', p.value)}
                      className="text-xs py-1.5 rounded font-medium transition-colors"
                      style={{
                        background: active ? 'var(--primary)' : 'var(--surface)',
                        color: active ? '#fff' : 'var(--on-surface-variant)',
                        border: `1px solid ${active ? 'var(--primary)' : 'var(--outline-variant)'}`,
                      }}
                    >
                      {p.label}
                    </button>
                  )
                })}
              </div>
            </label>

            <label className="block">
              <span className="text-xs font-medium" style={{ color: 'var(--on-surface-variant)' }}>Default repository</span>
              <input
                value={settings.defaultRepo}
                onChange={(e) => set('defaultRepo', e.target.value)}
                placeholder="acme/qa-automation-suite"
                className="mt-1 w-full text-sm px-3 py-2 rounded outline-none"
                style={{ background: 'var(--surface)', border: '1px solid var(--outline-variant)', color: 'var(--on-surface)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}
              />
            </label>
          </section>
        </div>

        <div className="px-5 py-3" style={{ borderTop: '1px solid var(--outline-variant)' }}>
          <button onClick={onClose} className="w-full px-4 py-2 text-white text-sm font-medium rounded" style={{ background: 'var(--primary)' }}>Done</button>
        </div>
      </div>
    </div>
  )
}

// ── Jira Connection Section ──────────────────────────────────────────────────

function JiraSection({
  connection,
  onConnect,
  onDisconnect,
}: {
  connection: JiraConnection | null
  onConnect: (c: JiraConnection) => void
  onDisconnect: () => void
}) {
  const [baseUrl, setBaseUrl] = useState(connection?.baseUrl ?? '')
  const [email, setEmail] = useState(connection?.email ?? '')
  const [token, setToken] = useState('')
  const [projectKey, setProjectKey] = useState(connection?.projectKey ?? '')
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState('')

  const isEditing = !connection

  async function handleConnect() {
    if (!baseUrl.trim() || !email.trim() || !token.trim() || !projectKey.trim()) return
    setError('')
    setConnecting(true)
    await new Promise((r) => setTimeout(r, 900))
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
    <section className="space-y-3">
      <p className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', letterSpacing: '0.05em' }}>
        Jira Connection
      </p>

      {connection ? (
        /* ── Connected state ── */
        <div className="space-y-2">
          <div className="rounded px-3 py-2.5 space-y-1" style={{ background: 'var(--surface)', border: '1px solid var(--outline-variant)' }}>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: 'var(--primary)' }} />
              <span className="text-xs font-medium" style={{ color: 'var(--on-surface)' }}>Connected</span>
            </div>
            <p className="text-xs" style={{ color: 'var(--on-surface-variant)', fontFamily: 'var(--font-jetbrains-mono, monospace)', fontSize: '11px' }}>
              {connection.baseUrl}
            </p>
            <p className="text-xs" style={{ color: 'var(--outline)', fontSize: '11px' }}>
              {connection.email} · project {connection.projectKey}
            </p>
          </div>
          <button
            onClick={onDisconnect}
            className="text-xs font-medium transition-colors"
            style={{ color: 'var(--error)' }}
          >
            Disconnect
          </button>
        </div>
      ) : (
        /* ── Connect form ── */
        <div className="space-y-3">
          <div
            className="flex items-center gap-2 px-3 py-2 rounded text-xs"
            style={{ background: 'var(--surface-container-low, #eff4ff)', color: 'var(--on-surface-variant)', border: '1px solid var(--outline-variant)' }}
          >
            <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: 'var(--outline)' }}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Connect your Jira instance to start generating and running tests.
          </div>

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
            disabled={!baseUrl.trim() || !email.trim() || !token.trim() || !projectKey.trim() || connecting}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 text-white text-sm font-medium rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ background: 'var(--primary)', borderRadius: '0.25rem' }}
            onMouseEnter={(e) => { if (!isEditing || connecting) return; e.currentTarget.style.background = 'var(--primary-hover, #1a4f97)' }}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--primary)')}
          >
            {connecting ? (
              <>
                <span className="inline-block w-3.5 h-3.5 border-2 rounded-full animate-spin" style={{ borderColor: 'rgba(255,255,255,0.4)', borderTopColor: '#fff' }} />
                Connecting…
              </>
            ) : (
              <>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
                Connect
              </>
            )}
          </button>
        </div>
      )}
    </section>
  )
}

// ── Field helper ─────────────────────────────────────────────────────────────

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

// ── Toggle ────────────────────────────────────────────────────────────────────

function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1" style={{ opacity: disabled ? 0.5 : 1 }}>
      <div className="flex-1">
        <p className="text-sm" style={{ color: 'var(--on-surface)' }}>{label}</p>
        <p className="text-xs" style={{ color: 'var(--outline)', fontSize: '11px' }}>{hint}</p>
      </div>
      <button
        onClick={() => !disabled && onChange(!checked)}
        className="relative flex-shrink-0 w-9 h-5 rounded-full transition-colors mt-0.5"
        style={{ background: checked ? 'var(--primary)' : 'var(--outline-variant)', cursor: disabled ? 'not-allowed' : 'pointer' }}
      >
        <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all" style={{ left: checked ? '18px' : '2px' }} />
      </button>
    </div>
  )
}


