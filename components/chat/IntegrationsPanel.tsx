'use client'

import { useEffect, useMemo, useState } from 'react'
import { INTEGRATIONS, IntegrationDefinition, IntegrationKey } from '@/lib/integrations'

const IntegrationIcons: Record<IntegrationKey, React.FC<{ size?: number }>> = {
  jira: ({ size = 40 }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#0052CC" />
      <path d="M16.4 6.4C13 10 10.4 12.8 10.4 16c0 1.8.7 3.4 1.8 4.6L16.4 25l4.2-4.4c1.1-1.2 1.8-2.8 1.8-4.6 0-3.2-2.6-6-6-9.6z" fill="white" opacity="0.4"/>
      <path d="M16.4 6.4l-4 4.2c.8.9 1.3 2 1.3 3.4 0 1.4-.5 2.6-1.3 3.5L16.4 22l4.2-4.5c.8-.9 1.3-2.1 1.3-3.5 0-1.4-.5-2.6-1.3-3.5l-4.2-4.1z" fill="white"/>
    </svg>
  ),
  xray: ({ size = 40 }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#1868DB" />
      <path d="M9 9l5.5 7L9 23h3.5l3.5-4.8L20 23h3.5l-5.5-7L23 9h-3.5l-3 4.2L13.5 9H9z" fill="white"/>
    </svg>
  ),
  github: ({ size = 40 }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#24292F" />
      <path fillRule="evenodd" clipRule="evenodd" d="M16 6C10.477 6 6 10.477 6 16c0 4.418 2.865 8.166 6.839 9.49.5.092.682-.217.682-.482 0-.237-.009-.868-.013-1.703-2.782.605-3.369-1.342-3.369-1.342-.454-1.155-1.11-1.462-1.11-1.462-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.268 2.75 1.026A9.578 9.578 0 0116 10.836c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.026 2.747-1.026.546 1.377.202 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.578.688.48C23.137 24.162 26 20.416 26 16c0-5.523-4.477-10-10-10z" fill="white"/>
    </svg>
  ),
  functionize: ({ size = 40 }) => (
    <img
      src="https://cdn.prod.website-files.com/5eb9845c1d37d7efad64e226/69f224c8bf3611fc4a37d826_fz-fav-32.png"
      alt="Functionize"
      width={size}
      height={size}
      className="rounded-md"
      referrerPolicy="no-referrer"
    />
  ),
  postqode: ({ size = 40 }) => (
    <img
      src="https://postqode.ai/favicon.svg"
      alt="PostQode"
      width={size}
      height={size}
      className="rounded-md"
      referrerPolicy="no-referrer"
    />
  ),
  saucelabs: ({ size = 40 }) => (
    <img
      src="https://saucelabs.com/images/logo-small.svg"
      alt="Sauce Labs"
      width={size}
      height={size}
      className="rounded-md"
      referrerPolicy="no-referrer"
    />
  ),
  playwright: ({ size = 40 }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#2EAD33" />
      <circle cx="11" cy="12" r="4" fill="white" opacity="0.9"/>
      <circle cx="21" cy="12" r="4" fill="white" opacity="0.9"/>
      <circle cx="16" cy="21" r="4" fill="white"/>
      <circle cx="11" cy="12" r="1.5" fill="#2EAD33"/>
      <circle cx="21" cy="12" r="1.5" fill="#2EAD33"/>
      <circle cx="16" cy="21" r="1.5" fill="#2EAD33"/>
    </svg>
  ),
  jenkins: ({ size = 40 }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#D33833" />
      <ellipse cx="16" cy="13" rx="7" ry="8" fill="#F0D6B7"/>
      <ellipse cx="16" cy="11" rx="4.5" ry="3" fill="#C8A97E"/>
      <circle cx="13.5" cy="13" r="1" fill="#3D2B1F"/>
      <circle cx="18.5" cy="13" r="1" fill="#3D2B1F"/>
      <path d="M13.5 16.5c.5.8 1.2 1.3 2.5 1.3s2-.5 2.5-1.3" stroke="#3D2B1F" strokeWidth="0.8" strokeLinecap="round" fill="none"/>
      <rect x="12" y="21" width="8" height="4" rx="2" fill="#F0D6B7"/>
    </svg>
  ),
  cypress: ({ size = 40 }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#1B1E2E" />
      <path d="M16 7a9 9 0 100 18A9 9 0 0016 7zm0 2a7 7 0 110 14A7 7 0 0116 9z" fill="#69D3A7"/>
      <path d="M21.5 13.5a6 6 0 00-9.5 1" stroke="#69D3A7" strokeWidth="2" strokeLinecap="round" fill="none"/>
      <circle cx="16" cy="16" r="2" fill="#69D3A7"/>
    </svg>
  ),
  selenium: ({ size = 40 }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#43B02A" />
      <path d="M8 16a8 8 0 0116 0" stroke="white" strokeWidth="2.5" strokeLinecap="round" fill="none"/>
      <path d="M10 20a7 7 0 0012 0" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none"/>
      <circle cx="16" cy="16" r="2.5" fill="white"/>
    </svg>
  ),
  gitlab: ({ size = 40 }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#FC6D26" />
      <path d="M16 24l4.5-13.5h-9L16 24z" fill="white"/>
      <path d="M11.5 10.5L8 20l3.5-9.5z" fill="white" opacity="0.6"/>
      <path d="M20.5 10.5L24 20l-3.5-9.5z" fill="white" opacity="0.6"/>
      <path d="M8 20l3.5-9.5 4.5 13.5L8 20z" fill="white" opacity="0.8"/>
      <path d="M24 20l-3.5-9.5L16 24l8-4z" fill="white" opacity="0.8"/>
    </svg>
  ),
}

type ConnectionInfo = {
  connected: boolean
  connectedAt: number
  accountLabel?: string
}

interface Props {
  connectedMap: Partial<Record<IntegrationKey, ConnectionInfo>>
  onConnect: (integrationKey: IntegrationKey, values: Record<string, string>) => void
  onDisconnect: (integrationKey: IntegrationKey) => void
}

type ConnectStatus = 'idle' | 'validating' | 'authenticating' | 'verifying' | 'success' | 'failed'

type ExplorePlatform = 'web' | 'android' | 'ios'
type ScriptLanguage = 'playwright-python' | 'playwright-typescript'
type ExploreStep = 'stories' | 'cases' | 'script-options' | 'scripts' | 'executing' | 'results'

type ExploreStory = {
  key: string
  title: string
  status: 'To Do' | 'In Progress' | 'In Review'
  priority: 'High' | 'Medium' | 'Low'
}

type ExploreTestCase = {
  id: string
  title: string
  existing: boolean
  description?: string | null
  story_key?: string | null
  extracted_context?: {
    url?: string | null
    preconditions: string[]
    steps: string[]
    expected_results: string[]
  } | null
  extraction_error?: string | null
  jira_key?: string | null
  jira_synced?: boolean
  sync_error?: string | null
}

type StoryExtraction = {
  story_key: string
  story_title: string
  url?: string | null
  preconditions: string[]
  steps: string[]
  expected_results: string[]
}

type GeneratedScript = {
  id: string
  testCaseId: string
  language: ScriptLanguage
  platform: ExplorePlatform
  code: string
  isLoading?: boolean
}

type BackendStoryCasesResponse = {
  existing_cases: ExploreTestCase[]
  generated_cases: ExploreTestCase[]
  story_contexts: StoryExtraction[]
  backend_logs: string[]
}

type LinkedCasesJobStartResponse = {
  job_id: string
}

type LinkedCasesJobStatusResponse = {
  job_id: string
  status: 'running' | 'completed' | 'failed'
  logs: string[]
  result?: BackendStoryCasesResponse | null
  error?: string | null
}

type BackendScriptResponse = {
  id: string
  test_case_id: string
  language: ScriptLanguage
  platform: ExplorePlatform
  code: string
}

type BackendExecutionRecord = {
  execution_id: string
  status: 'running' | 'completed'
  scripts: Array<{ script_id: string; test_case_id: string; status: 'queued' | 'running' | 'passed' | 'failed' }>
  logs: string[]
}

type BackendExecutionSummary = {
  execution_id: string
  total: number
  passed: number
  failed: number
  status: 'running' | 'completed'
  scripts: Array<{ script_id: string; test_case_id: string; status: 'queued' | 'running' | 'passed' | 'failed' }>
  logs: string[]
}

type AgentPlannerResponse = {
  markdown_plan: string
  plan_items: string[]
  saved_path: string
}

type AgentGeneratorResponse = {
  generated_tests: BackendScriptResponse[]
  tests_path: string
}

type AgentHealerPatch = {
  test_name: string
  patch_summary: string
  action: 'updated-locator' | 'added-wait' | 'data-fix' | 'skipped'
}

type AgentHealerResponse = {
  patches: AgentHealerPatch[]
  status: 'healed' | 'needs-review'
}

type PlaywrightAdapterStatus = {
  transport: 'stdio' | 'sse'
  host: string
  port: number
  server_url?: string | null
  running: boolean
  pid?: number | null
  agents_initialized: boolean
  agents: string[]
  last_error?: string | null
}

const BACKEND_BASE_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8001'

async function backendRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(`${BACKEND_BASE_URL}${path}`, {
    ...init,
    cache: 'no-store',
    headers,
  })

  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const body = await res.json() as { detail?: string }
      if (body?.detail) detail = body.detail
    } catch {
      // ignore JSON parse issues and keep default message
    }
    throw new Error(detail)
  }

  return res.json() as Promise<T>
}

function toActionError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : fallback
  if (!raw) return fallback

  if (raw.toLowerCase().includes('ai extraction failed')) {
    return `AI story extraction failed. ${raw}`
  }

  return raw
}

function extractionFailureStoryKey(message: string): string | null {
  const match = message.match(/for\s+([A-Z][A-Z0-9_]+-\d+)/i)
  return match ? match[1].toUpperCase() : null
}

export default function IntegrationsPanel({ connectedMap, onConnect, onDisconnect }: Props) {
  const [selectedKey, setSelectedKey] = useState<IntegrationKey | null>(null)
  const selectedIntegration = useMemo(
    () => INTEGRATIONS.find((integration) => integration.key === selectedKey) ?? null,
    [selectedKey]
  )

  return (
    <div className="h-full overflow-y-auto px-6 py-6">
      {selectedIntegration ? (
        <IntegrationConfig
          integration={selectedIntegration}
          existingConnection={connectedMap[selectedIntegration.key]}
          onBack={() => setSelectedKey(null)}
          onConnect={(values) => onConnect(selectedIntegration.key, values)}
          onDisconnect={() => onDisconnect(selectedIntegration.key)}
        />
      ) : (
        <IntegrationsHome
          connectedMap={connectedMap}
          onSelect={setSelectedKey}
          onDisconnect={onDisconnect}
        />
      )}
    </div>
  )
}

function IntegrationsHome({
  connectedMap,
  onSelect,
  onDisconnect,
}: {
  connectedMap: Partial<Record<IntegrationKey, ConnectionInfo>>
  onSelect: (key: IntegrationKey) => void
  onDisconnect: (integrationKey: IntegrationKey) => void
}) {
  return (
    <section className="max-w-6xl mx-auto">
      <div className="mb-6">
        <h2
          className="text-2xl font-bold"
          style={{ color: '#1a1c1e', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}
        >
          Integrations
        </h2>
        <p className="text-sm mt-1" style={{ color: '#5e6674' }}>
          Connect the applications listed in the landing page Integrations section.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {INTEGRATIONS.map((integration) => {
          const isConnected = Boolean(connectedMap[integration.key]?.connected)
          const Icon = IntegrationIcons[integration.key]
          return (
            <div
              key={integration.key}
              onClick={() => onSelect(integration.key)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelect(integration.key)
                }
              }}
              role="button"
              tabIndex={0}
              className="text-left p-5 rounded-2xl border transition-all hover:-translate-y-0.5"
              style={{
                background: '#ffffff',
                borderColor: '#d9e2f0',
                boxShadow: '0 4px 14px rgba(32,93,174,0.08)',
                minHeight: '168px',
              }}
            >
              <div className="h-full flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Icon size={46} />
                    <div>
                      <p className="text-base font-semibold" style={{ color: '#1a1c1e' }}>{integration.name}</p>
                      <p className="text-sm" style={{ color: '#6e7785' }}>{integration.desc}</p>
                    </div>
                  </div>
                  <span
                    className="text-[11px] sm:text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap leading-none"
                    style={{
                      background: isConnected ? 'rgba(46,173,51,0.14)' : 'rgba(114,119,131,0.14)',
                      color: isConnected ? '#1f8f2f' : '#5f6775',
                    }}
                  >
                    {isConnected ? 'CONNECTED' : 'DISCONNECTED'}
                  </span>
                </div>

                <p className="text-xs mt-4" style={{ color: '#546071' }}>
                  Securely connect and validate credentials before enabling data sync.
                </p>

                <div className="mt-auto pt-4 flex items-center justify-between">
                  <span className="text-xs" style={{ color: '#798394' }}>
                    {integration.fields.length} field{integration.fields.length === 1 ? '' : 's'} required
                  </span>
                  {isConnected ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        onDisconnect(integration.key)
                      }}
                      className="text-xs font-semibold px-2.5 py-1 rounded-md"
                      style={{ background: 'rgba(186,26,26,0.12)', color: '#ba1a1a' }}
                    >
                      Disconnect
                    </button>
                  ) : (
                    <span className="text-xs font-semibold" style={{ color: '#205dae' }}>
                      Connect →
                    </span>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function IntegrationConfig({
  integration,
  existingConnection,
  onBack,
  onConnect,
  onDisconnect,
}: {
  integration: IntegrationDefinition
  existingConnection?: ConnectionInfo
  onBack: () => void
  onConnect: (values: Record<string, string>) => void
  onDisconnect: () => void
}) {
  const [values, setValues] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<ConnectStatus>('idle')
  const [message, setMessage] = useState('')
  const [showExplore, setShowExplore] = useState(false)

  const connectLabel =
    status === 'validating' ? 'Validating…'
      : status === 'authenticating' ? 'Authenticating…'
        : status === 'verifying' ? 'Verifying…'
          : 'Connect'

  function updateValue(fieldKey: string, value: string) {
    setValues((prev) => ({ ...prev, [fieldKey]: value }))
    if (errors[fieldKey]) {
      const nextErrors = { ...errors }
      delete nextErrors[fieldKey]
      setErrors(nextErrors)
    }
  }

  function validateForm(): Record<string, string> {
    const formErrors: Record<string, string> = {}
    for (const field of integration.fields) {
      const rawValue = values[field.key] ?? ''
      const value = rawValue.trim()

      if (field.required && !value) {
        formErrors[field.key] = `${field.label} is required.`
        continue
      }
      if (!value) continue

      if (field.type === 'email' && !/^\S+@\S+\.\S+$/.test(value)) {
        formErrors[field.key] = 'Enter a valid email address.'
      }

      if (field.type === 'url') {
        try {
          const url = new URL(value)
          if (!['http:', 'https:'].includes(url.protocol)) {
            formErrors[field.key] = 'URL must start with http:// or https://.'
          }
        } catch {
          formErrors[field.key] = 'Enter a valid URL.'
        }
      }

      if (field.minLength && value.length < field.minLength) {
        formErrors[field.key] = `${field.label} must be at least ${field.minLength} characters.`
      }
    }
    return formErrors
  }

  async function handleConnect() {
    setStatus('validating')
    setMessage('')

    await wait(240)
    const formErrors = validateForm()
    if (Object.keys(formErrors).length > 0) {
      setErrors(formErrors)
      setStatus('failed')
      setMessage('Please fix the validation errors before connecting.')
      return
    }

    setErrors({})
    setStatus('authenticating')
    await wait(620)

    if (Object.values(values).some((value) => value.toLowerCase().includes('invalid'))) {
      setStatus('failed')
      setMessage(`Unable to authenticate with ${integration.name}. Check your credentials and try again.`)
      return
    }

    setStatus('verifying')
    await wait(460)

    if (Object.values(values).some((value) => value.includes('example.invalid'))) {
      setStatus('failed')
      setMessage('Verification failed. The target server is not reachable.')
      return
    }

    onConnect(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()])))
    setStatus('success')
    setMessage(`${integration.name} connected successfully.`)
  }

  const currentlyConnected = Boolean(existingConnection?.connected)
  const Icon = IntegrationIcons[integration.key]

  if (showExplore && currentlyConnected) {
    return (
      <ExploreIntegrationFlow
        integrationName={integration.name}
        onBack={() => setShowExplore(false)}
      />
    )
  }

  return (
    <section className="max-w-3xl mx-auto">
      <button
        onClick={onBack}
        className="text-sm font-medium mb-4"
        style={{ color: '#205dae' }}
      >
        ← Back to Integrations
      </button>

      <div
        className="rounded-2xl p-5 border"
        style={{ background: '#ffffff', borderColor: '#d9e2f0', boxShadow: '0 3px 14px rgba(32,93,174,0.08)' }}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <Icon size={42} />
            <div>
            <h3 className="text-xl font-bold" style={{ color: '#1a1c1e', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>
              {integration.name} Configuration
            </h3>
            <p className="text-sm mt-1" style={{ color: '#6e7785' }}>{integration.desc}</p>
            </div>
          </div>
          <span
            className="text-[11px] sm:text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap leading-none"
            style={{
              background: currentlyConnected ? 'rgba(46,173,51,0.14)' : 'rgba(114,119,131,0.14)',
              color: currentlyConnected ? '#1f8f2f' : '#5f6775',
            }}
          >
            {currentlyConnected ? 'CONNECTED' : 'DISCONNECTED'}
          </span>
        </div>

        <div className="space-y-3">
          {integration.fields.map((field) => {
            const value = values[field.key] ?? ''
            const error = errors[field.key]
            return (
              <label key={field.key} className="block">
                <span className="text-xs font-medium" style={{ color: '#566070' }}>{field.label}</span>
                <input
                  type={field.type ?? 'text'}
                  value={value}
                  onChange={(e) => updateValue(field.key, e.target.value)}
                  placeholder={field.placeholder}
                  className="mt-1 w-full text-sm px-3 py-2 rounded-md outline-none"
                  style={{
                    background: '#f9fbff',
                    border: `1px solid ${error ? '#ba1a1a' : '#ccd6e6'}`,
                    color: '#1a1c1e',
                  }}
                />
                {error && (
                  <span className="text-xs mt-1 block" style={{ color: '#ba1a1a' }}>{error}</span>
                )}
              </label>
            )
          })}
        </div>

        {message && (
          <div
            className="mt-4 text-sm px-3 py-2 rounded-md"
            style={{
              background: status === 'success' ? 'rgba(34,152,95,0.12)' : 'rgba(186,26,26,0.12)',
              color: status === 'success' ? '#1e7d52' : '#ba1a1a',
            }}
          >
            {message}
          </div>
        )}

        {(currentlyConnected || status === 'success') && (
          <div
            className="mt-4 rounded-lg px-4 py-3 flex items-center justify-between gap-3"
            style={{ background: '#eef5ff', border: '1px solid #d5e4fb' }}
          >
            <div>
              <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>
                Ready to explore user stories and build automation?
              </p>
              <p className="text-xs mt-0.5" style={{ color: '#5e6674' }}>
                Open the guided flow to search stories, fetch linked tests, generate scripts and execute.
              </p>
            </div>
            <button
              onClick={() => setShowExplore(true)}
              className="px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold text-white"
              style={{ background: '#205dae' }}
            >
              Explore
            </button>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          {currentlyConnected && (
            <button
              onClick={onDisconnect}
              className="px-5 py-2 rounded-lg text-sm font-semibold"
              style={{ background: 'rgba(186,26,26,0.12)', color: '#ba1a1a' }}
            >
              Disconnect
            </button>
          )}
          <button
            onClick={handleConnect}
            disabled={status === 'validating' || status === 'authenticating' || status === 'verifying'}
            className="px-5 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60 disabled:cursor-not-allowed"
            style={{ background: '#205dae' }}
          >
            {currentlyConnected ? 'Update Connection' : connectLabel}
          </button>
        </div>
      </div>
    </section>
  )
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function ExploreIntegrationFlow({ integrationName, onBack }: { integrationName: string; onBack: () => void }) {
  const [step, setStep] = useState<ExploreStep>('stories')
  const [search, setSearch] = useState('')
  const [stories, setStories] = useState<ExploreStory[]>([])
  const [isLoadingStories, setIsLoadingStories] = useState(false)
  const [selectedStoryKeys, setSelectedStoryKeys] = useState<string[]>([])
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')
  const [isFetchingCases, setIsFetchingCases] = useState(false)
  const [fetchCaseLogs, setFetchCaseLogs] = useState<string[]>([])
  const [isGeneratingCases, setIsGeneratingCases] = useState(false)
  const [isSyncingCases, setIsSyncingCases] = useState(false)
  const [isGeneratingScripts, setIsGeneratingScripts] = useState(false)
  const [isStartingExecution, setIsStartingExecution] = useState(false)
  const [existingCases, setExistingCases] = useState<ExploreTestCase[]>([])
  const [generatedCases, setGeneratedCases] = useState<ExploreTestCase[]>([])
  const [storyContexts, setStoryContexts] = useState<StoryExtraction[]>([])
  const [manualUrlsByStory, setManualUrlsByStory] = useState<Record<string, string>>({})
  const [manualUrlStoryKey, setManualUrlStoryKey] = useState<string | null>(null)
  const [manualUrlInput, setManualUrlInput] = useState('')
  const [testCaseCountPerStory, setTestCaseCountPerStory] = useState<number>(3)
  const [selectedCaseIds, setSelectedCaseIds] = useState<string[]>([])
  const [platform, setPlatform] = useState<ExplorePlatform>('web')
  const [language, setLanguage] = useState<ScriptLanguage>('playwright-typescript')
  const [scripts, setScripts] = useState<GeneratedScript[]>([])
  const [selectedScriptIds, setSelectedScriptIds] = useState<string[]>([])
  const [runStatusByScript, setRunStatusByScript] = useState<Record<string, 'queued' | 'running' | 'passed' | 'failed'>>({})
  const [executionLogs, setExecutionLogs] = useState<string[]>([])
  const [executionId, setExecutionId] = useState<string | null>(null)
  const [resultSummary, setResultSummary] = useState<BackendExecutionSummary | null>(null)
  const [screencastSrc, setScreencastSrc] = useState<string | null>(null)
  const [screencastConnected, setScreencastConnected] = useState(false)

  const [agentTab, setAgentTab] = useState<'live' | 'planner' | 'generator' | 'healer'>('live')
  const [adapterStatus, setAdapterStatus] = useState<PlaywrightAdapterStatus | null>(null)
  const [isUpdatingAdapter, setIsUpdatingAdapter] = useState(false)
  const [agentGoal, setAgentGoal] = useState('Generate robust regression coverage for the selected stories and test cases.')
  const [agentInstruction, setAgentInstruction] = useState('Prefer role-based selectors and keep test steps concise.')
  const [planMarkdown, setPlanMarkdown] = useState('')
  const [planItems, setPlanItems] = useState<string[]>([])
  const [isRunningPlanner, setIsRunningPlanner] = useState(false)
  const [isRunningGenerator, setIsRunningGenerator] = useState(false)
  const [isRunningHealer, setIsRunningHealer] = useState(false)
  const [healerRequest, setHealerRequest] = useState('')
  const [healPatches, setHealPatches] = useState<AgentHealerPatch[]>([])
  const [agentLog, setAgentLog] = useState<string[]>([])

  function logAgent(message: string) {
    const timestamp = new Date().toLocaleTimeString([], { hour12: false })
    setAgentLog((prev) => [...prev, `[${timestamp}] ${message}`])
  }

  useEffect(() => {
    void loadStories('')
    void loadAdapterStatus()
  }, [])

  const allCases = useMemo(() => [...existingCases, ...generatedCases], [existingCases, generatedCases])

  const selectedScripts = useMemo(
    () => scripts.filter((script) => selectedScriptIds.includes(script.id)),
    [scripts, selectedScriptIds]
  )

  useEffect(() => {
    // If we already have a completed summary, render snapshot without polling backend again.
    if (step !== 'executing' || !executionId || resultSummary) return

    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const pollExecution = async () => {
      try {
        const record = await backendRequest<BackendExecutionRecord>(`/executions/${executionId}`)
        if (cancelled) return

        setExecutionLogs(record.logs)
        setRunStatusByScript(
          Object.fromEntries(record.scripts.map((script) => [script.script_id, script.status]))
        )

        if (record.status === 'completed') {
          const summary = await backendRequest<BackendExecutionSummary>(`/results/${executionId}`)
          if (cancelled) return
          setResultSummary(summary)
          setExecutionLogs(summary.logs)
          setStep('results')
          return
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Failed to poll execution status.'
          setActionError(msg)
        }
      }

      if (!cancelled) {
        timer = setTimeout(pollExecution, 1000)
      }
    }

    void pollExecution()

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [executionId, step, resultSummary])

  // Live CDP screencast: the backend pushes each frame over this WebSocket the
  // instant Chrome DevTools Protocol emits it (event-driven, not polled), so
  // the headed Chrome view renders inside this panel instead of only
  // appearing as a separate OS window.
  useEffect(() => {
    if (step !== 'executing' || !executionId) {
      setScreencastSrc(null)
      setScreencastConnected(false)
      return
    }

    const wsUrl = `${BACKEND_BASE_URL.replace(/^http/, 'ws')}/executions/${executionId}/screencast/ws`
    const socket = new WebSocket(wsUrl)

    socket.onopen = () => setScreencastConnected(true)
    socket.onclose = () => setScreencastConnected(false)
    socket.onerror = () => setScreencastConnected(false)
    socket.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as { type?: string; data?: string }
        if (parsed.type === 'frame' && parsed.data) {
          setScreencastSrc(`data:image/jpeg;base64,${parsed.data}`)
        }
      } catch {
        // Ignore malformed frame payloads; the log stream remains authoritative.
      }
    }

    return () => {
      socket.close()
      setScreencastSrc(null)
      setScreencastConnected(false)
    }
  }, [executionId, step])

  async function loadStories(query: string) {
    setIsLoadingStories(true)
    setActionError('')
    setActionSuccess('')
    try {
      const data = await backendRequest<ExploreStory[]>(`/stories?query=${encodeURIComponent(query.trim())}`)
      setStories(data)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load stories.'
      setActionError(msg)
      setStories([])
    } finally {
      setIsLoadingStories(false)
    }
  }

  async function loadAdapterStatus() {
    try {
      const status = await backendRequest<PlaywrightAdapterStatus>('/playwright/mcp/adapter')
      setAdapterStatus(status)
    } catch {
      // Avoid noisy UI errors for the status panel on first render.
    }
  }

  async function applyAdapterTransport(transport: 'stdio' | 'sse') {
    setIsUpdatingAdapter(true)
    setActionError('')
    setActionSuccess('')
    try {
      const status = await backendRequest<PlaywrightAdapterStatus>('/playwright/mcp/adapter/transport', {
        method: 'POST',
        body: JSON.stringify({ transport }),
      })
      setAdapterStatus(status)
      setActionSuccess(`Playwright MCP transport switched to ${status.transport.toUpperCase()}.`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update MCP transport.')
    } finally {
      setIsUpdatingAdapter(false)
    }
  }

  async function ensureAdapterReadyForAgentRun(): Promise<boolean> {
    try {
      const status = await backendRequest<PlaywrightAdapterStatus>('/playwright/mcp/adapter')
      setAdapterStatus(status)
      if (!status.agents_initialized) {
        setActionError('Official Playwright Test Agents are not initialized. Run `playwright init-agents` first.')
        return false
      }
      if (status.transport === 'sse' && !status.running) {
        const started = await backendRequest<PlaywrightAdapterStatus>('/playwright/mcp/adapter/start', { method: 'POST' })
        setAdapterStatus(started)
      }
      return true
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to prepare Playwright MCP adapter.')
      return false
    }
  }

  async function runPlannerAgent() {
    const chosenCases = allCases.filter((tc) => selectedCaseIds.includes(tc.id))
    if (chosenCases.length === 0) {
      setActionError('Select at least one test case before running the planner.')
      return
    }

    const ready = await ensureAdapterReadyForAgentRun()
    if (!ready) return

    setIsRunningPlanner(true)
    setActionError('')
    setActionSuccess('')
    try {
      const data = await backendRequest<AgentPlannerResponse>('/playwright/planner', {
        method: 'POST',
        body: JSON.stringify({
          goal: agentGoal,
          seed_test: '',
          prd_context: '',
          user_instruction: agentInstruction,
          stories: stories.filter((story) => selectedStoryKeys.includes(story.key)),
          test_cases: chosenCases.map((tc) => ({
            id: tc.id,
            title: tc.title,
            source: tc.existing ? 'linked' : 'generated',
            selected: true,
          })),
        }),
      })
      setPlanMarkdown(data.markdown_plan)
      setPlanItems(data.plan_items)
      setActionSuccess(`Planner produced ${data.plan_items.length} scenario(s) using the official Playwright Test Planner agent.`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Planner failed.')
    } finally {
      setIsRunningPlanner(false)
    }
  }

  async function runGeneratorAgent() {
    const chosenCases = allCases.filter((tc) => selectedCaseIds.includes(tc.id))
    const ready = await ensureAdapterReadyForAgentRun()
    if (!ready) return

    setIsRunningGenerator(true)
    setActionError('')
    setActionSuccess('')
    try {
      const data = await backendRequest<AgentGeneratorResponse>('/playwright/generator', {
        method: 'POST',
        body: JSON.stringify({
          markdown_plan: planMarkdown,
          project_hint: agentGoal,
          selected_test_cases: chosenCases,
          user_instruction: agentInstruction,
        }),
      })
      const nextScripts: GeneratedScript[] = data.generated_tests.map((item) => ({
        id: item.id,
        testCaseId: item.test_case_id,
        language: item.language,
        platform: item.platform,
        code: item.code,
        isLoading: false,
      }))
      setScripts((prev) => [...prev, ...nextScripts])
      setSelectedScriptIds((prev) => Array.from(new Set([...prev, ...nextScripts.map((script) => script.id)])))
      setActionSuccess(`Generator (official agent) produced ${nextScripts.length} script(s). Added to the Scripts list for review.`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Generator failed.')
    } finally {
      setIsRunningGenerator(false)
    }
  }

  async function runHealerAgent() {
    const failedIds = Object.entries(runStatusByScript)
      .filter(([, status]) => status === 'failed')
      .map(([id]) => id)
    if (failedIds.length === 0) {
      setActionError('No failed scripts found in the current run.')
      return
    }
    const failedScripts = scripts.filter((script) => failedIds.includes(script.id))

    const ready = await ensureAdapterReadyForAgentRun()
    if (!ready) return

    setIsRunningHealer(true)
    setActionError('')
    setActionSuccess('')
    try {
      const data = await backendRequest<AgentHealerResponse>('/playwright/healer', {
        method: 'POST',
        body: JSON.stringify({
          failing_tests: failedScripts.map((script) => script.testCaseId),
          failure_logs: executionLogs,
          failed_scripts: failedScripts.map((script) => ({
            script_id: script.id,
            test_case_id: script.testCaseId,
            status: 'failed',
          })),
          modify_request: healerRequest.trim() || undefined,
          user_instruction: agentInstruction,
        }),
      })
      setHealPatches(data.patches)
      setActionSuccess(data.status === 'healed' ? 'Healer generated fix patches using real execution failures.' : 'Healer needs review.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Healer failed.')
    } finally {
      setIsRunningHealer(false)
    }
  }

  async function fetchLinkedCases(overrideManualUrls?: Record<string, string>) {
    setIsFetchingCases(true)
    setActionError('')
    setActionSuccess('')
    setFetchCaseLogs(['Preparing linked testcase fetch...'])
    try {
      const manualUrls = overrideManualUrls ?? manualUrlsByStory
      const start = await backendRequest<LinkedCasesJobStartResponse>('/testcases/linked/start', {
        method: 'POST',
        body: JSON.stringify({ story_keys: selectedStoryKeys, manual_urls: manualUrls }),
      })

      let data: BackendStoryCasesResponse | null = null
      let finalError = ''

      while (true) {
        const status = await backendRequest<LinkedCasesJobStatusResponse>(`/testcases/linked/jobs/${start.job_id}`)
        setFetchCaseLogs(status.logs ?? [])

        if (status.status === 'completed') {
          data = status.result ?? null
          break
        }

        if (status.status === 'failed') {
          finalError = status.error || 'Unable to fetch linked test cases.'
          break
        }

        await new Promise((resolve) => setTimeout(resolve, 500))
      }

      if (!data) {
        throw new Error(finalError || 'Unable to fetch linked test cases.')
      }

      setExistingCases(data.existing_cases)
      setGeneratedCases(data.generated_cases)
      setStoryContexts(data.story_contexts ?? [])
      setSelectedCaseIds(data.existing_cases.map((tc) => tc.id))
      setManualUrlStoryKey(null)
      setManualUrlInput('')
      setStep('cases')
    } catch (err) {
      const msg = toActionError(err, 'Unable to fetch linked test cases.')
      setActionError(msg)
      const failedKey = extractionFailureStoryKey(msg)
      if (failedKey) {
        setManualUrlStoryKey(failedKey)
        setManualUrlInput(manualUrlsByStory[failedKey] ?? '')
      }
    } finally {
      setIsFetchingCases(false)
    }
  }

  async function retryFetchWithManualUrl() {
    if (!manualUrlStoryKey) return

    const candidate = manualUrlInput.trim()
    if (!/^https?:\/\//i.test(candidate)) {
      setActionError('Please enter a valid URL starting with http:// or https://')
      return
    }

    const nextManual = { ...manualUrlsByStory, [manualUrlStoryKey]: candidate }
    setManualUrlsByStory(nextManual)
    await fetchLinkedCases(nextManual)
  }

  async function generateNewCases() {
    setIsGeneratingCases(true)
    setActionError('')
    setActionSuccess('')
    try {
      const syncToJira = false

      const newCases = await backendRequest<ExploreTestCase[]>('/testcases/generate', {
        method: 'POST',
        body: JSON.stringify({
          story_keys: selectedStoryKeys,
          story_contexts: storyContexts,
          count_per_story: testCaseCountPerStory,
          sync_to_jira: syncToJira,
        }),
      })
      setGeneratedCases(newCases)
      setSelectedCaseIds((prev) => {
        const merged = [...prev, ...newCases.map((tc) => tc.id)]
        return Array.from(new Set(merged))
      })

      const synced = newCases.filter((tc) => tc.jira_synced && tc.jira_key)
      const failed = newCases.filter((tc) => Boolean(tc.sync_error))
      if (syncToJira) {
        if (synced.length > 0) {
          setActionSuccess(`Successfully created ${synced.length} test case(s) in Jira: ${synced.map((tc) => tc.jira_key).join(', ')}`)
        }
        if (failed.length > 0) {
          setActionError(`Some test cases could not be created in Jira: ${failed.map((tc) => tc.id).join(', ')}`)
        }
      } else {
        setActionSuccess('Test cases were generated locally. You can select them and continue.')
      }
    } catch (err) {
      const msg = toActionError(err, 'Unable to generate test cases.')
      setActionError(msg)
    } finally {
      setIsGeneratingCases(false)
    }
  }

  async function syncGeneratedCasesToJira() {
    const unsynced = generatedCases.filter((tc) => !tc.jira_synced)
    if (unsynced.length === 0) {
      setActionSuccess('All generated test cases are already synced to Jira.')
      return
    }

    setIsSyncingCases(true)
    setActionError('')
    setActionSuccess('')
    try {
      const syncedCases = await backendRequest<ExploreTestCase[]>('/testcases/sync', {
        method: 'POST',
        body: JSON.stringify({ cases: unsynced }),
      })

      const byId = new Map(syncedCases.map((item) => [item.id, item]))
      setGeneratedCases((prev) => prev.map((item) => byId.get(item.id) ?? item))

      const syncedCount = syncedCases.filter((tc) => tc.jira_synced && tc.jira_key).length
      const failed = syncedCases.filter((tc) => Boolean(tc.sync_error))

      if (syncedCount > 0) {
        const keys = syncedCases.filter((tc) => tc.jira_key).map((tc) => tc.jira_key).join(', ')
        setActionSuccess(`Synced ${syncedCount} test case(s) to Jira${keys ? `: ${keys}` : ''}`)
      }
      if (failed.length > 0) {
        setActionError(`Failed to sync ${failed.length} test case(s): ${failed.map((tc) => tc.id).join(', ')}`)
      }
    } catch (err) {
      const msg = toActionError(err, 'Unable to sync generated test cases to Jira.')
      setActionError(msg)
    } finally {
      setIsSyncingCases(false)
    }
  }

  async function generateScriptsNow() {
    const chosenCases = allCases.filter((tc) => selectedCaseIds.includes(tc.id))
    if (chosenCases.length === 0) return

    setIsGeneratingScripts(true)
    setActionError('')
    setActionSuccess('')
    const placeholderScripts: GeneratedScript[] = chosenCases.map((tc) => ({
      id: `pending-${tc.id}`,
      testCaseId: tc.id,
      language,
      platform,
      code: '',
      isLoading: true,
    }))
    setScripts(placeholderScripts)
    setSelectedScriptIds(placeholderScripts.map((script) => script.id))
    setStep('scripts')

    // The official Playwright Test Planner/Generator agents only support
    // Playwright TypeScript on web; other platform/language combinations
    // keep using the original direct generation pipeline.
    const useOfficialAgents = platform === 'web' && language === 'playwright-typescript'

    try {
      if (useOfficialAgents) {
        const ready = await ensureAdapterReadyForAgentRun()
        if (!ready) {
          setScripts([])
          setSelectedScriptIds([])
          setStep('script-options')
          return
        }

        const plan = await backendRequest<AgentPlannerResponse>('/playwright/planner', {
          method: 'POST',
          body: JSON.stringify({
            goal: agentGoal,
            seed_test: '',
            prd_context: '',
            user_instruction: agentInstruction,
            stories: stories.filter((story) => selectedStoryKeys.includes(story.key)),
            test_cases: chosenCases.map((tc) => ({
              id: tc.id,
              title: tc.title,
              source: tc.existing ? 'linked' : 'generated',
              selected: true,
            })),
          }),
        })
        setPlanMarkdown(plan.markdown_plan)
        setPlanItems(plan.plan_items)

        const generated = await backendRequest<AgentGeneratorResponse>('/playwright/generator', {
          method: 'POST',
          body: JSON.stringify({
            markdown_plan: plan.markdown_plan,
            project_hint: agentGoal,
            selected_test_cases: chosenCases,
            user_instruction: agentInstruction,
          }),
        })

        const nextScripts: GeneratedScript[] = generated.generated_tests.map((script) => ({
          id: script.id,
          testCaseId: script.test_case_id,
          language: script.language,
          platform: script.platform,
          code: script.code,
          isLoading: false,
        }))

        setScripts(nextScripts)
        setSelectedScriptIds(nextScripts.map((s) => s.id))
        setActionSuccess(`Planner produced ${plan.plan_items.length} scenario(s); Generator (official agent) created ${nextScripts.length} script(s).`)
        return
      }

      const response = await backendRequest<BackendScriptResponse[]>('/scripts/generate', {
        method: 'POST',
        body: JSON.stringify({
          test_cases: chosenCases,
          story_keys: selectedStoryKeys,
          story_contexts: storyContexts,
          platform,
          language,
        }),
      })

      const nextScripts: GeneratedScript[] = response.map((script) => ({
        id: script.id,
        testCaseId: script.test_case_id,
        language: script.language,
        platform: script.platform,
        code: script.code,
        isLoading: false,
      }))

      setScripts(nextScripts)
      setSelectedScriptIds(nextScripts.map((s) => s.id))
    } catch (err) {
      const msg = toActionError(err, 'Unable to generate scripts.')
      setActionError(msg)
      setScripts([])
      setSelectedScriptIds([])
      setStep('script-options')
    } finally {
      setIsGeneratingScripts(false)
    }
  }

  async function startExecution() {
    if (selectedScripts.length === 0) return

    setIsStartingExecution(true)
    setActionError('')
    setActionSuccess('')
    try {
      const record = await backendRequest<BackendExecutionRecord>('/executions/start', {
        method: 'POST',
        body: JSON.stringify({
          scripts: selectedScripts.map((script) => ({
            id: script.id,
            test_case_id: script.testCaseId,
            language: script.language,
            platform: script.platform,
            code: script.code,
          })),
        }),
      })

      setExecutionId(record.execution_id)
      setExecutionLogs(record.logs)
      setRunStatusByScript(
        Object.fromEntries(record.scripts.map((script) => [script.script_id, script.status]))
      )
      setResultSummary(null)
      setStep('executing')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start execution.'
      setActionError(msg)
    } finally {
      setIsStartingExecution(false)
    }
  }

  const passCount = resultSummary?.passed ?? Object.values(runStatusByScript).filter((state) => state === 'passed').length
  const failCount = resultSummary?.failed ?? Object.values(runStatusByScript).filter((state) => state === 'failed').length
  const completedCount = Object.values(runStatusByScript).filter((state) => state === 'passed' || state === 'failed').length
  const activeCount = Object.values(runStatusByScript).filter((state) => state === 'running').length
  const hasExecutionSnapshot = Boolean(resultSummary || executionLogs.length > 0 || Object.keys(runStatusByScript).length > 0)

  return (
    <section className="w-full">
      <button onClick={onBack} className="text-sm font-medium mb-4" style={{ color: '#205dae' }}>
        ← Back to {integrationName} Configuration
      </button>

      <div className="flex flex-col" style={{ background: '#ffffff' }}>
        <div className="px-5 py-4 border-b" style={{ borderColor: '#e6edf7' }}>
          <p className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: '#6b7484' }}>
            Explore Workflow
          </p>
          <h3 className="text-xl font-bold mt-1" style={{ color: '#1a1c1e', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>
            From Story Selection to Execution Results
          </h3>
          <p className="text-sm mt-1" style={{ color: '#5e6674' }}>
            Search stories, select one or more, fetch linked cases, generate scripts and execute with live browser streaming.
          </p>
          <StepPills step={step} />
        </div>

        {actionError && (
          <div className="mx-5 mt-4 rounded-md px-3 py-2 text-sm" style={{ background: 'rgba(186,26,26,0.12)', color: '#ba1a1a' }}>
            {actionError}
          </div>
        )}

        {actionSuccess && (
          <div className="mx-5 mt-4 rounded-md px-3 py-2 text-sm" style={{ background: 'rgba(34,152,95,0.12)', color: '#1e7d52' }}>
            {actionSuccess}
          </div>
        )}

        {step === 'stories' && (
          <div className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by story key or summary"
                className="flex-1 text-sm px-3 py-2 rounded-md outline-none"
                style={{ background: '#f9fbff', border: '1px solid #ccd6e6', color: '#1a1c1e' }}
              />
              <div className="flex gap-2">
                <button
                  onClick={() => void loadStories(search)}
                  disabled={isLoadingStories}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60 disabled:cursor-not-allowed"
                  style={{ background: '#205dae' }}
                >
                  {isLoadingStories ? 'Loading...' : 'Search'}
                </button>
                <button
                  onClick={() => void loadStories(search)}
                  disabled={isLoadingStories}
                  className="px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
                  style={{ background: 'rgba(32,93,174,0.12)', color: '#205dae' }}
                >
                  Refresh
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {isLoadingStories && (
                <p className="text-sm" style={{ color: '#6a7382' }}>Loading stories...</p>
              )}
              {!isLoadingStories && stories.length === 0 && (
                <p className="text-sm" style={{ color: '#6a7382' }}>No stories found for this query.</p>
              )}
              {stories.map((story) => {
                const selected = selectedStoryKeys.includes(story.key)
                return (
                  <button
                    key={story.key}
                    onClick={() => {
                      setSelectedStoryKeys((prev) => selected ? prev.filter((k) => k !== story.key) : [...prev, story.key])
                    }}
                    className="w-full text-left rounded-lg border p-3"
                    style={{
                      borderColor: selected ? '#205dae' : '#d7e1f0',
                      background: selected ? '#eef5ff' : '#ffffff',
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold" style={{ color: '#205dae' }}>{story.key}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#eff4ff', color: '#445267' }}>{story.status}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#fff1e5', color: '#9a4a00' }}>{story.priority}</span>
                    </div>
                    <p className="text-sm mt-1" style={{ color: '#1a1c1e' }}>{story.title}</p>
                  </button>
                )
              })}
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => void fetchLinkedCases()}
                disabled={selectedStoryKeys.length === 0 || isFetchingCases}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60 disabled:cursor-not-allowed"
                style={{ background: '#205dae' }}
              >
                {isFetchingCases ? 'Fetching linked cases…' : 'Fetch Linked Test Cases'}
              </button>
            </div>

            {isFetchingCases && fetchCaseLogs.length > 0 && (
              <div className="rounded-lg border p-3" style={{ borderColor: '#d7e1f0', background: '#ffffff' }}>
                <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>Backend Activity</p>
                <ul className="mt-2 text-xs space-y-1 max-h-44 overflow-y-auto" style={{ color: '#5f6979' }}>
                  {fetchCaseLogs.map((item, idx) => (
                    <li key={`fetch-log-${idx}`}>• {item}</li>
                  ))}
                </ul>
              </div>
            )}

            {manualUrlStoryKey && (
              <div className="rounded-lg border p-3" style={{ borderColor: '#d7e1f0', background: '#fff8e8' }}>
                <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>
                  AI extraction failed for {manualUrlStoryKey}
                </p>
                <p className="text-xs mt-1" style={{ color: '#5e6674' }}>
                  Enter the application URL and retry.
                </p>
                <div className="mt-2 flex flex-col sm:flex-row gap-2">
                  <input
                    value={manualUrlInput}
                    onChange={(e) => setManualUrlInput(e.target.value)}
                    placeholder="https://example.com"
                    className="flex-1 text-sm px-3 py-2 rounded-md outline-none"
                    style={{ background: '#ffffff', border: '1px solid #ccd6e6', color: '#1a1c1e' }}
                  />
                  <button
                    onClick={() => void retryFetchWithManualUrl()}
                    disabled={isFetchingCases || manualUrlInput.trim().length === 0}
                    className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60 disabled:cursor-not-allowed"
                    style={{ background: '#205dae' }}
                  >
                    Retry with URL
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {step === 'cases' && (
          <div className="p-5 space-y-4">
            <div className="rounded-lg border p-3" style={{ borderColor: '#d7e1f0', background: '#f9fbff' }}>
              <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>
                {existingCases.length > 0
                  ? `${existingCases.length} existing linked test case(s) found.`
                  : 'No existing linked test cases found.'}
              </p>
              <p className="text-xs mt-1" style={{ color: '#6a7382' }}>
                Generate additional test cases now to increase coverage for selected user stories.
              </p>
            </div>

            {storyContexts.length > 0 && (
              <div className="rounded-lg border p-3" style={{ borderColor: '#d7e1f0', background: '#ffffff' }}>
                <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>Extracted Story Context (JSON)</p>
                <pre className="mt-2 text-[11px] overflow-x-auto rounded p-2" style={{ background: '#1a1c1e', color: '#dfe8f5' }}>
                  <code>{JSON.stringify(storyContexts, null, 2)}</code>
                </pre>
              </div>
            )}

            {existingCases.length > 0 && (
              <CaseList title="Existing Test Cases" cases={existingCases} selectedIds={selectedCaseIds} onToggle={setSelectedCaseIds} />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                onClick={() => setStep('stories')}
                className="px-4 py-2 rounded-lg text-sm font-semibold"
                style={{ background: '#eef3fb', color: '#445267' }}
              >
                ← Back
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 text-xs" style={{ color: '#445267' }}>
                  Test Cases / Story
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={testCaseCountPerStory}
                    onChange={(e) => {
                      const value = Number(e.target.value)
                      if (!Number.isFinite(value)) return
                      const safe = Math.max(1, Math.min(20, Math.floor(value)))
                      setTestCaseCountPerStory(safe)
                    }}
                    className="w-16 text-sm px-2 py-1 rounded-md outline-none"
                    style={{ background: '#ffffff', border: '1px solid #ccd6e6', color: '#1a1c1e' }}
                  />
                </label>

                <button
                  onClick={() => void generateNewCases()}
                  disabled={isGeneratingCases}
                  className="px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
                  style={{ background: 'rgba(32,93,174,0.12)', color: '#205dae' }}
                >
                  {isGeneratingCases ? 'Generating test cases...' : `Generate ${testCaseCountPerStory} / Story`}
                </button>

                <button
                  onClick={() => void syncGeneratedCasesToJira()}
                  disabled={generatedCases.filter((tc) => !tc.jira_synced).length === 0 || isSyncingCases}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60 disabled:cursor-not-allowed"
                  style={{ background: '#205dae' }}
                >
                  {isSyncingCases ? 'Syncing with Jira...' : 'Sync with Jira'}
                </button>

                <button
                  onClick={() => setStep('script-options')}
                  disabled={selectedCaseIds.length === 0}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60 disabled:cursor-not-allowed"
                  style={{ background: '#205dae' }}
                >
                  Continue ({selectedCaseIds.length} selected)
                </button>
              </div>
            </div>

            {generatedCases.length > 0 && (
              <CaseList title="Newly Generated Test Cases" cases={generatedCases} selectedIds={selectedCaseIds} onToggle={setSelectedCaseIds} />
            )}
          </div>
        )}

        {step === 'script-options' && (
          <div className="p-5 space-y-5">
            <div>
              <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>Select Target Platform</p>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(['web', 'android', 'ios'] as ExplorePlatform[]).map((option) => (
                  <button
                    key={option}
                    onClick={() => setPlatform(option)}
                    className="rounded-lg border px-3 py-2 text-sm font-semibold"
                    style={{
                      borderColor: platform === option ? '#205dae' : '#d7e1f0',
                      background: platform === option ? '#eef5ff' : '#ffffff',
                      color: platform === option ? '#205dae' : '#445267',
                    }}
                  >
                    {option === 'web' ? 'Web' : option === 'android' ? 'Android' : 'iOS'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>Select Script Language</p>
              <div className="mt-2 space-y-2">
                {(['playwright-python', 'playwright-typescript'] as ScriptLanguage[]).map((option) => (
                  <label
                    key={option}
                    className="flex items-center gap-2 rounded-lg border px-3 py-2"
                    style={{ borderColor: language === option ? '#205dae' : '#d7e1f0', background: language === option ? '#eef5ff' : '#ffffff' }}
                  >
                    <input
                      type="radio"
                      checked={language === option}
                      onChange={() => setLanguage(option)}
                    />
                    <span className="text-sm" style={{ color: '#1a1c1e' }}>
                      {languageLabel(option)}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <p className="text-xs" style={{ color: '#6a7382' }}>
              {platform === 'web' && language === 'playwright-typescript'
                ? 'Scripts will be produced using the official Playwright Test Planner → Generator agents.'
                : 'This platform/language uses direct script generation (official Playwright agents only support web + TypeScript).'}
            </p>

            <div className="flex items-center justify-between gap-2">
              <button
                onClick={() => setStep('cases')}
                className="px-4 py-2 rounded-lg text-sm font-semibold"
                style={{ background: '#eef3fb', color: '#445267' }}
              >
                ← Back
              </button>

              <button
                onClick={() => void generateScriptsNow()}
                disabled={selectedCaseIds.length === 0 || isGeneratingScripts}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60 disabled:cursor-not-allowed"
                style={{ background: '#205dae' }}
              >
                {isGeneratingScripts
                  ? (platform === 'web' && language === 'playwright-typescript' ? 'Planning & generating scripts...' : 'Generating scripts...')
                  : (platform === 'web' && language === 'playwright-typescript' ? 'Plan & Generate Scripts' : 'Generate Scripts Now')}
              </button>
            </div>
          </div>
        )}

        {step === 'scripts' && (
          <div className="p-5 space-y-4">
            <p className="text-sm" style={{ color: '#5e6674' }}>
              Scripts generated. Select one or more scripts to execute.
            </p>
            <div className="space-y-2 max-h-[320px] overflow-y-auto">
              {scripts.map((script) => {
                const selected = selectedScriptIds.includes(script.id)
                return (
                  <div key={script.id} className="rounded-lg border p-3" style={{ borderColor: '#d7e1f0' }}>
                    <label className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={selected}
                        disabled={script.isLoading}
                        onChange={() => setSelectedScriptIds((prev) => selected ? prev.filter((id) => id !== script.id) : [...prev, script.id])}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>
                          {script.testCaseId} · {languageLabel(script.language)} · {script.platform.toUpperCase()}
                        </p>
                        {script.isLoading ? (
                          <div className="mt-2 rounded p-2" style={{ background: '#1a1c1e' }}>
                            <div className="h-3 rounded animate-pulse" style={{ background: '#2a3346' }} />
                            <div className="h-3 rounded mt-2 animate-pulse" style={{ background: '#2a3346' }} />
                            <div className="h-3 rounded mt-2 animate-pulse w-4/5" style={{ background: '#2a3346' }} />
                            <div className="h-3 rounded mt-2 animate-pulse w-3/5" style={{ background: '#2a3346' }} />
                            <p className="text-[11px] mt-2" style={{ color: '#9fb3d9' }}>
                              Generating script...
                            </p>
                          </div>
                        ) : (
                          <pre className="mt-2 text-[11px] overflow-x-auto rounded p-2" style={{ background: '#1a1c1e', color: '#dfe8f5' }}>
                            <code>{script.code}</code>
                          </pre>
                        )}
                      </div>
                    </label>
                  </div>
                )
              })}
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                onClick={() => setStep('script-options')}
                className="px-4 py-2 rounded-lg text-sm font-semibold"
                style={{ background: '#eef3fb', color: '#445267' }}
              >
                ← Back
              </button>

              <button
                onClick={() => void startExecution()}
                disabled={selectedScriptIds.length === 0 || isStartingExecution || isGeneratingScripts || scripts.some((script) => script.isLoading)}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60 disabled:cursor-not-allowed"
                style={{ background: '#205dae' }}
              >
                {isStartingExecution ? 'Starting execution...' : 'Execute Selected Scripts'}
              </button>
            </div>
          </div>
        )}

        {step === 'executing' && (
          <div className="p-5 space-y-4">
            <div className="rounded-lg border p-3" style={{ borderColor: '#d7e1f0', background: '#f9fbff' }}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.08em]" style={{ color: '#5a6473' }}>Playwright MCP Adapter</p>
                  <p className="text-xs mt-1" style={{ color: '#4f5a6b' }}>
                    Status: {adapterStatus ? `${adapterStatus.transport.toUpperCase()}${adapterStatus.transport === 'sse' ? (adapterStatus.running ? ' (running)' : ' (stopped)') : ''}` : 'Loading...'}
                  </p>
                  {adapterStatus?.last_error && (
                    <p className="text-xs mt-1" style={{ color: '#ba1a1a' }}>Last error: {adapterStatus.last_error}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void applyAdapterTransport('stdio')}
                    disabled={isUpdatingAdapter || adapterStatus?.transport === 'stdio'}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold disabled:opacity-60"
                    style={{
                      background: adapterStatus?.transport === 'stdio' ? '#205dae' : '#e8edf5',
                      color: adapterStatus?.transport === 'stdio' ? '#fff' : '#5f6979',
                    }}
                  >
                    Use STDIO
                  </button>
                  <button
                    onClick={() => void applyAdapterTransport('sse')}
                    disabled={isUpdatingAdapter || adapterStatus?.transport === 'sse'}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold disabled:opacity-60"
                    style={{
                      background: adapterStatus?.transport === 'sse' ? '#205dae' : '#e8edf5',
                      color: adapterStatus?.transport === 'sse' ? '#fff' : '#5f6979',
                    }}
                  >
                    Use SSE
                  </button>
                  <button
                    onClick={() => void loadAdapterStatus()}
                    disabled={isUpdatingAdapter}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold disabled:opacity-60"
                    style={{ background: '#e8edf5', color: '#5f6979' }}
                  >
                    Refresh
                  </button>
                </div>
              </div>
              <p className="text-[11px] mt-2" style={{ color: '#6a7382' }}>
                This selection is applied before Planner, Generator, and Healer agent calls below.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {(['live', 'planner', 'generator', 'healer'] as const).map((item) => (
                <button
                  key={item}
                  onClick={() => setAgentTab(item)}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold uppercase tracking-[0.08em]"
                  style={{ background: agentTab === item ? '#205dae' : '#e8edf5', color: agentTab === item ? '#fff' : '#6c7686' }}
                >
                  {item}
                </button>
              ))}
            </div>

            {agentTab === 'live' && (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="rounded-lg border p-3" style={{ borderColor: '#d7e1f0' }}>
                  <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>Execution Queue</p>
                  <div className="mt-3 space-y-2">
                    {selectedScripts.map((script) => {
                      const state = runStatusByScript[script.id] ?? 'queued'
                      return (
                        <div key={script.id} className="flex items-center justify-between rounded-md px-3 py-2" style={{ background: '#f9fbff' }}>
                          <span className="text-xs" style={{ color: '#334157' }}>{script.testCaseId}</span>
                          <span className="text-[11px] font-semibold px-2 py-1 rounded-full" style={{
                            background: state === 'passed' ? 'rgba(46,173,51,0.14)' : state === 'failed' ? 'rgba(186,26,26,0.12)' : 'rgba(74,82,98,0.14)',
                            color: state === 'passed' ? '#1f8f2f' : state === 'failed' ? '#ba1a1a' : '#4f5967',
                          }}>
                            {state.toUpperCase()}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>

                <div className="rounded-lg border p-3" style={{ borderColor: '#d7e1f0' }}>
                  <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>Streamed Headed Chrome</p>
                  <div className="mt-3 rounded-md overflow-hidden" style={{ border: '1px solid #d7e1f0' }}>
                    <div className="px-3 py-2 flex items-center gap-1.5" style={{ background: '#edf3ff' }}>
                      <span className="w-2 h-2 rounded-full" style={{ background: '#ec5f57' }} />
                      <span className="w-2 h-2 rounded-full" style={{ background: '#f4bf4f' }} />
                      <span className="w-2 h-2 rounded-full" style={{ background: '#62c655' }} />
                      <span className="text-[11px] ml-2" style={{ color: '#5c6675' }}>headed-chrome-session</span>
                      <span className="text-[11px] ml-auto" style={{ color: screencastConnected ? '#1f8f2f' : '#a3adbd' }}>
                        {screencastConnected ? 'Live' : 'Connecting...'}
                      </span>
                    </div>
                    <div className="h-44 flex items-center justify-center overflow-hidden" style={{ background: screencastSrc ? '#0f172a' : 'linear-gradient(130deg, #e9f1ff, #f4f8ff)' }}>
                      {screencastSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={screencastSrc} alt="Live headed Chrome screencast" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                      ) : (
                        <div className="text-center">
                          <p className="text-sm font-semibold" style={{ color: '#205dae' }}>Waiting for headed Chrome screencast…</p>
                          <p className="text-xs mt-1" style={{ color: '#687486' }}>
                            Executing {Math.min(completedCount + (activeCount > 0 ? 1 : 0), selectedScripts.length)} of {selectedScripts.length}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  <pre className="mt-3 rounded-md p-2 text-[11px] max-h-40 overflow-auto" style={{ background: '#1a1c1e', color: '#dfe8f5' }}>
                    {executionLogs.join('\n')}
                  </pre>
                </div>
              </div>
            )}

            {agentTab === 'planner' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold" style={{ color: '#5a6473' }}>Goal</span>
                    <textarea
                      value={agentGoal}
                      onChange={(e) => setAgentGoal(e.target.value)}
                      rows={2}
                      className="mt-1 w-full rounded-md p-3 text-sm outline-none"
                      style={{ background: '#f9fbff', border: '1px solid #ccd6e6', color: '#1a1c1e' }}
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold" style={{ color: '#5a6473' }}>Instruction</span>
                    <textarea
                      value={agentInstruction}
                      onChange={(e) => setAgentInstruction(e.target.value)}
                      rows={2}
                      className="mt-1 w-full rounded-md p-3 text-sm outline-none"
                      style={{ background: '#f9fbff', border: '1px solid #ccd6e6', color: '#1a1c1e' }}
                    />
                  </label>
                </div>
                <button
                  onClick={() => void runPlannerAgent()}
                  disabled={isRunningPlanner || selectedCaseIds.length === 0}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
                  style={{ background: '#205dae' }}
                >
                  {isRunningPlanner ? 'Running planner...' : 'Run Planner (Official Agent)'}
                </button>

                {planItems.length > 0 && (
                  <div className="rounded-lg border p-4" style={{ borderColor: '#d7e1f0', background: '#fff' }}>
                    <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>Planner Output</p>
                    <ul className="mt-2 text-sm space-y-1" style={{ color: '#4f5a6b' }}>
                      {planItems.map((item, idx) => <li key={idx}>{idx + 1}. {item}</li>)}
                    </ul>
                    <pre className="mt-3 rounded-md p-3 overflow-auto text-xs" style={{ background: '#0f172a', color: '#dbeafe', maxHeight: 260 }}>{planMarkdown}</pre>
                  </div>
                )}
              </div>
            )}

            {agentTab === 'generator' && (
              <div className="space-y-3">
                <p className="text-sm" style={{ color: '#5e6674' }}>
                  Uses the official Playwright Test Generator agent with the plan above (optional) and your selected test cases. New scripts are appended to the Scripts list for review.
                </p>
                <button
                  onClick={() => void runGeneratorAgent()}
                  disabled={isRunningGenerator || selectedCaseIds.length === 0}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
                  style={{ background: '#205dae' }}
                >
                  {isRunningGenerator ? 'Generating scripts...' : 'Run Generator (Official Agent)'}
                </button>
              </div>
            )}

            {agentTab === 'healer' && (
              <div className="space-y-3">
                <label className="block">
                  <span className="text-xs font-semibold" style={{ color: '#5a6473' }}>Healer Instruction</span>
                  <textarea
                    value={healerRequest}
                    onChange={(e) => setHealerRequest(e.target.value)}
                    rows={3}
                    placeholder="Example: prefer data-testid selectors and keep retries to one."
                    className="mt-1 w-full rounded-md p-3 text-sm outline-none"
                    style={{ background: '#f9fbff', border: '1px solid #ccd6e6', color: '#1a1c1e' }}
                  />
                </label>

                <button
                  onClick={() => void runHealerAgent()}
                  disabled={isRunningHealer}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
                  style={{ background: '#205dae' }}
                >
                  {isRunningHealer ? 'Running healer...' : 'Run Healer using Live Failures'}
                </button>

                {healPatches.length === 0 ? (
                  <p className="text-sm" style={{ color: '#6a7382' }}>No healer patches yet.</p>
                ) : (
                  <div className="space-y-2">
                    {healPatches.map((patch, idx) => (
                      <div key={`${patch.test_name}-${idx}`} className="rounded-md border p-3" style={{ borderColor: '#d7e1f0', background: '#fff' }}>
                        <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>{patch.test_name}</p>
                        <p className="text-xs mt-1" style={{ color: '#5f6979' }}>{patch.patch_summary}</p>
                        <span className="inline-block mt-2 text-[11px] font-semibold px-2 py-0.5 rounded-full" style={{ background: '#e7eefc', color: '#3f4f69' }}>{patch.action}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-between items-center">
              <button
                onClick={() => setStep('scripts')}
                className="px-4 py-2 rounded-lg text-sm font-semibold"
                style={{ background: '#eef3fb', color: '#445267' }}
              >
                ← Back
              </button>
              <span className="text-xs" style={{ color: '#6c7686' }}>
                {resultSummary ? 'Execution snapshot' : 'Execution is in progress'}
              </span>
            </div>
          </div>
        )}

        {step === 'results' && (
          <div className="p-5 space-y-4">
            <div className="rounded-lg border p-4" style={{ borderColor: '#d7e1f0', background: '#f9fbff' }}>
              <p className="text-lg font-bold" style={{ color: '#1a1c1e' }}>Execution Results</p>
              <p className="text-sm mt-1" style={{ color: '#5e6674' }}>
                Completed execution for {selectedScripts.length} script(s).
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ background: 'rgba(46,173,51,0.14)', color: '#1f8f2f' }}>
                  Passed: {passCount}
                </span>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ background: 'rgba(186,26,26,0.12)', color: '#ba1a1a' }}>
                  Failed: {failCount}
                </span>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ background: '#e7eefc', color: '#3f4f69' }}>
                  Screenshots & logs available
                </span>
              </div>
            </div>

            <div className="rounded-lg border p-4" style={{ borderColor: '#d7e1f0' }}>
              <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>Execution Summary</p>
              <ul className="mt-2 text-sm space-y-1" style={{ color: '#4f5a6b' }}>
                <li>Stories selected: {selectedStoryKeys.join(', ')}</li>
                <li>Test cases selected: {selectedCaseIds.length}</li>
                <li>Platform: {platform.toUpperCase()}</li>
                <li>Language: {languageLabel(language)}</li>
                <li>Execution ID: {executionId ?? '-'}</li>
              </ul>
            </div>

            <div className="flex justify-between items-center">
              <button
                onClick={() => setStep(hasExecutionSnapshot ? 'executing' : 'scripts')}
                className="px-4 py-2 rounded-lg text-sm font-semibold"
                style={{ background: '#eef3fb', color: '#445267' }}
              >
                ← Back
              </button>
              <button
                onClick={() => setStep('stories')}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
                style={{ background: '#205dae' }}
              >
                Start New Exploration
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

function CaseList({
  title,
  cases,
  selectedIds,
  onToggle,
}: {
  title: string
  cases: ExploreTestCase[]
  selectedIds: string[]
  onToggle: (ids: string[]) => void
}) {
  const [expandedIds, setExpandedIds] = useState<string[]>([])

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])
  }

  return (
    <div className="rounded-lg border" style={{ borderColor: '#d7e1f0' }}>
      <div className="px-3 py-2 border-b" style={{ borderColor: '#e7eef8', background: '#f9fbff' }}>
        <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>{title}</p>
      </div>
      <div className="p-3 space-y-2">
        {cases.map((tc) => {
          const checked = selectedIds.includes(tc.id)
          const expanded = expandedIds.includes(tc.id)
          return (
            <div key={tc.id} className="rounded-md p-2" style={{ background: '#ffffff' }}>
              <div className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggle(checked ? selectedIds.filter((id) => id !== tc.id) : [...selectedIds, tc.id])}
                />

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>{tc.id}</p>
                  <p className="text-xs" style={{ color: '#5f6979' }}>{tc.title}</p>
                  {tc.jira_key && (
                    <p className="text-[11px] mt-1" style={{ color: '#205dae' }}>
                      Jira: {tc.jira_key}
                    </p>
                  )}
                  {tc.sync_error && (
                    <p className="text-[11px] mt-1" style={{ color: '#ba1a1a' }}>
                      Jira sync failed: {tc.sync_error}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => toggleExpanded(tc.id)}
                  className="w-7 h-7 rounded flex items-center justify-center"
                  style={{ color: '#5f6979', background: '#f4f7fb' }}
                  title={expanded ? 'Hide full description' : 'View full description'}
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    {expanded ? (
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 15l-7-7-7 7" />
                    ) : (
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    )}
                  </svg>
                </button>

                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full" style={{
                  background: tc.existing ? '#eef2ff' : '#eafaf1',
                  color: tc.existing ? '#4654a3' : '#2f8d54',
                }}>
                  {tc.existing ? 'EXISTING' : 'NEW'}
                </span>
              </div>

              {expanded && (
                <div className="mt-2 ml-6 rounded-md px-2 py-2" style={{ background: '#f9fbff', border: '1px solid #e7eef8' }}>
                  <p className="text-[11px] font-semibold mb-1" style={{ color: '#445267' }}>Full description</p>
                  <p className="text-xs whitespace-pre-wrap" style={{ color: '#5f6979' }}>
                    {tc.description?.trim() || 'No description available for this test case.'}
                  </p>

                  {tc.extracted_context && (
                    <div className="mt-3 rounded-md px-2 py-2" style={{ background: '#ffffff', border: '1px solid #e7eef8' }}>
                      <p className="text-[11px] font-semibold mb-1" style={{ color: '#445267' }}>AI extracted test context</p>
                      {tc.extracted_context.url && (
                        <p className="text-xs mb-1" style={{ color: '#5f6979' }}>
                          URL: {tc.extracted_context.url}
                        </p>
                      )}

                      <p className="text-[11px] font-semibold mt-2" style={{ color: '#445267' }}>Preconditions</p>
                      <ul className="mt-1 text-xs space-y-1" style={{ color: '#5f6979' }}>
                        {tc.extracted_context.preconditions.map((item, idx) => (
                          <li key={`pre-${tc.id}-${idx}`}>• {item}</li>
                        ))}
                      </ul>

                      <p className="text-[11px] font-semibold mt-2" style={{ color: '#445267' }}>Steps</p>
                      <ul className="mt-1 text-xs space-y-1" style={{ color: '#5f6979' }}>
                        {tc.extracted_context.steps.map((item, idx) => (
                          <li key={`step-${tc.id}-${idx}`}>{idx + 1}. {item}</li>
                        ))}
                      </ul>

                      <p className="text-[11px] font-semibold mt-2" style={{ color: '#445267' }}>Expected Results</p>
                      <ul className="mt-1 text-xs space-y-1" style={{ color: '#5f6979' }}>
                        {tc.extracted_context.expected_results.map((item, idx) => (
                          <li key={`exp-${tc.id}-${idx}`}>• {item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {tc.extraction_error && (
                    <p className="text-[11px] mt-2" style={{ color: '#ba1a1a' }}>
                      Test case extraction failed: {tc.extraction_error}
                    </p>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function StepPills({ step }: { step: ExploreStep }) {
  const order: ExploreStep[] = ['stories', 'cases', 'script-options', 'scripts', 'executing', 'results']
  const activeIdx = order.indexOf(step)

  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {order.map((item, idx) => (
        <span
          key={item}
          className="text-[10px] font-semibold uppercase tracking-[0.08em] px-2 py-1 rounded-full"
          style={{
            background: idx <= activeIdx ? '#205dae' : '#e8edf5',
            color: idx <= activeIdx ? '#ffffff' : '#6c7686',
          }}
        >
          {item.replace('-', ' ')}
        </span>
      ))}
    </div>
  )
}

function languageLabel(language: ScriptLanguage): string {
  return language === 'playwright-python' ? 'Playwright - Python' : 'Playwright - TypeScript'
}
