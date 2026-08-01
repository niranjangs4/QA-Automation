'use client'

import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { INTEGRATIONS, IntegrationDefinition, IntegrationKey } from '@/lib/integrations'
import { JiraConnection } from '@/lib/types'
import LightCodeViewer from '@/components/code/LightCodeViewer'
import { useToast } from '@/components/ui/ToastProvider'
import { useOrganization } from '@/components/organization/OrganizationProvider'

const SCRIPT_LIBRARY_STORAGE_KEY = 'qa360.integration-script-library'
const SCRIPT_SELECTION_STORAGE_KEY = 'qa360.integration-script-selection'
const SCRIPT_REPORT_CACHE_KEY = 'qa360.script-report-cache'

function renderRichText(text: string): ReactNode {
  const segments = text.replace(/\r\n/g, '\n').split(/\n{2,}/)

  return segments.map((segment, index) => {
    const lines = segment.split('\n')
    return (
      <p key={`${index}-${segment.slice(0, 12)}`} className={index > 0 ? 'mt-2' : undefined}>
        {lines.map((line, lineIndex) => (
          <span key={lineIndex}>
            {renderInlineRichText(line)}
            {lineIndex < lines.length - 1 ? <br /> : null}
          </span>
        ))}
      </p>
    )
  })
}

function renderInlineRichText(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|__[^_]+__)/g).filter(Boolean)
  return parts.map((part, index) => {
    const isBold = (part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__'))
    const content = isBold ? part.slice(2, -2) : part
    return isBold ? <strong key={index}>{content}</strong> : content
  })
}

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
  connection: JiraConnection | null
  sidebarCollapsed?: boolean
  onToggleSidebar?: () => void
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
  generation_source?: string | null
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
  /** Human-readable story narrative for the extracted context panel */
  context?: string
}

type GeneratedScript = {
  id: string
  testCaseId: string
  storyKey?: string | null
  jiraKey?: string | null
  jiraSynced?: boolean
  title?: string
  executionId?: string
  executionStatus?: 'passed' | 'failed' | 'queued' | 'running'
  language: ScriptLanguage
  platform: ExplorePlatform
  fileName?: string
  code: string
  isLoading?: boolean
}

type BackendStoryCasesResponse = {
  existing_cases: ExploreTestCase[]
  generated_cases: ExploreTestCase[]
  story_contexts: StoryExtraction[]
  backend_logs: string[]
}

function pickFirstString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === 'string' && value.trim().length > 0) return value.trim()
  }
  return null
}

function normalizeLinkedCase(raw: any, selectedKeys: string[]): ExploreTestCase {
  const fallbackStoryKey = selectedKeys.length === 1 ? selectedKeys[0] : null
  const id = pickFirstString(
    raw?.id,
    raw?.test_case_id,
    raw?.testCaseId,
    raw?.case_id,
    raw?.caseId,
    raw?.jira_key,
    raw?.jiraKey,
    raw?.key,
  ) || `TC-LINKED-${String(raw?.title || raw?.name || 'UNKNOWN').replace(/[^A-Za-z0-9]+/g, '-').slice(0, 24).toUpperCase()}`

  const jiraKey = pickFirstString(raw?.jira_key, raw?.jiraKey, raw?.key, raw?.xray_key, raw?.xrayKey)
  const explicitLinked = typeof raw?.jira_synced === 'boolean'
    ? raw.jira_synced
    : typeof raw?.jiraSynced === 'boolean'
      ? raw.jiraSynced
      : typeof raw?.linked === 'boolean'
        ? raw.linked
        : undefined
  const existing = typeof raw?.existing === 'boolean' ? raw.existing : true

  return {
    id,
    title: pickFirstString(raw?.title, raw?.name, raw?.summary) || 'Untitled test case',
    existing,
    description: pickFirstString(raw?.description, raw?.details),
    story_key: pickFirstString(
      raw?.story_key,
      raw?.storyKey,
      raw?.story_id,
      raw?.storyId,
      raw?.requirement_id,
      raw?.requirementId,
      raw?.issue_key,
      raw?.issueKey,
    ) || fallbackStoryKey,
    extracted_context: raw?.extracted_context
      ? {
          url: raw.extracted_context?.url ?? null,
          preconditions: raw.extracted_context?.preconditions ?? [],
          steps: raw.extracted_context?.steps ?? [],
          expected_results: raw.extracted_context?.expected_results ?? [],
        }
      : null,
    extraction_error: raw?.extraction_error ?? null,
    jira_key: jiraKey,
    jira_synced: explicitLinked ?? (Boolean(jiraKey) || existing),
    sync_error: raw?.sync_error ?? null,
  }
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

/** Prefer local Next API for template/execution flows. Remote only if explicitly forced. */
const BACKEND_BASE_URL = process.env.NEXT_PUBLIC_USE_REMOTE_BACKEND === 'true'
  ? (process.env.NEXT_PUBLIC_BACKEND_URL?.replace(/\/$/, '') || '')
  : ''

function resolveRequestUrl(path: string): { primary: string; fallback?: string } {
  const localPath = path.startsWith('/api') ? path : `/api${path}`
  if (!BACKEND_BASE_URL) return { primary: localPath }
  return { primary: `${BACKEND_BASE_URL}${path}`, fallback: localPath }
}

async function backendRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (typeof window !== 'undefined') {
    const tenantId = window.localStorage.getItem('qa360.activeTenantId')
    const workspaceId = tenantId ? window.localStorage.getItem(`qa360.activeWorkspaceId.${tenantId}`) : null
    const projectId = tenantId ? window.localStorage.getItem(`qa360.activeProjectId.${tenantId}`) : null
    if (tenantId && !headers.has('X-Tenant-Id')) headers.set('X-Tenant-Id', tenantId)
    if (workspaceId && !headers.has('X-Workspace-Id')) headers.set('X-Workspace-Id', workspaceId)
    if (projectId && !headers.has('X-Project-Id')) headers.set('X-Project-Id', projectId)
  }

  const { primary: primaryUrl, fallback: localPath } = resolveRequestUrl(path)

  try {
    let res = await fetch(primaryUrl, {
      ...init,
      cache: 'no-store',
      headers,
    })

    if (!res.ok && localPath && primaryUrl !== localPath) {
      res = await fetch(localPath, {
        ...init,
        cache: 'no-store',
        headers,
      })
    }

    if (!res.ok) {
      let detail = `Request failed (${res.status})`
      try {
        const body = await res.json() as { detail?: string; error?: string }
        if (body?.detail) detail = body.detail
        else if (body?.error) detail = body.error
      } catch {
        // ignore JSON parse issues and keep default message
      }
      throw new Error(detail)
    }

    return res.json() as Promise<T>
  } catch (err: unknown) {
    if (localPath && primaryUrl !== localPath) {
      try {
        const res = await fetch(localPath, {
          ...init,
          cache: 'no-store',
          headers,
        })
        if (res.ok) {
          return res.json() as Promise<T>
        }
      } catch {
        // Fall through to original error
      }
    }
    throw err
  }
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

export default function IntegrationsPanel({ connectedMap, onConnect, onDisconnect, connection, sidebarCollapsed = false, onToggleSidebar }: Props) {
  const [selection, setSelection] = useState<{ key: IntegrationKey; mode: 'config' | 'explore' } | null>(null)
  const [lockOuterScroll, setLockOuterScroll] = useState(false)
  const selectedKey = selection?.key ?? null
  const selectedIntegration = useMemo(
    () => INTEGRATIONS.find((integration) => integration.key === selectedKey) ?? null,
    [selectedKey]
  )

  function openIntegration(key: IntegrationKey, mode: 'auto' | 'config') {
    if (mode === 'config') {
      setSelection({ key, mode: 'config' })
      return
    }

    const isConnected = Boolean(connectedMap[key]?.connected)
    setSelection({ key, mode: isConnected ? 'explore' : 'config' })
  }

  return (
    <div className={`h-full px-6 pt-5 ${lockOuterScroll ? 'overflow-hidden pb-6' : 'overflow-y-auto pb-24'}`}>
      {selectedIntegration ? (
        <IntegrationConfig
          integration={selectedIntegration}
          existingConnection={connectedMap[selectedIntegration.key]}
          initialView={selection?.mode === 'explore' ? 'explore' : 'config'}
          onBack={() => setSelection(null)}
          onConnect={(values) => onConnect(selectedIntegration.key, values)}
          onDisconnect={() => onDisconnect(selectedIntegration.key)}
          jiraConnection={connection}
          onOuterScrollLock={setLockOuterScroll}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={onToggleSidebar}
        />
      ) : (
        <IntegrationsHome
          connectedMap={connectedMap}
          onOpen={openIntegration}
          onDisconnect={onDisconnect}
        />
      )}
    </div>
  )
}

function IntegrationsHome({
  connectedMap,
  onOpen,
  onDisconnect,
}: {
  connectedMap: Partial<Record<IntegrationKey, ConnectionInfo>>
  onOpen: (key: IntegrationKey, mode: 'auto' | 'config') => void
  onDisconnect: (integrationKey: IntegrationKey) => void
}) {
  const { activeOrganization, activeWorkspace, activeProject } = useOrganization()
  const hiddenOnIntegrationsScreen = new Set<IntegrationKey>([
    'playwright',
    'jenkins',
    'selenium',
    'cypress',
    'gitlab',
  ])

  const visibleIntegrations = INTEGRATIONS.filter((integration) => !hiddenOnIntegrationsScreen.has(integration.key))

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
        <div className="mt-3 flex flex-wrap gap-2">
          <ScopeBadge label="Organization" value={activeOrganization?.name || 'Not selected'} />
          <ScopeBadge label="Workspace" value={activeWorkspace?.name || 'Not selected'} />
          <ScopeBadge label="Project" value={activeProject?.name || 'Not selected'} />
        </div>
      </div>

      <div className="ux-card-grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
        {visibleIntegrations.map((integration) => {
          const isConnected = Boolean(connectedMap[integration.key]?.connected)
          const Icon = IntegrationIcons[integration.key]
          return (
            <div
              key={integration.key}
              onClick={() => onOpen(integration.key, 'auto')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onOpen(integration.key, 'auto')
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
                  <div className="flex items-center gap-2">
                    <span
                      className="text-[11px] sm:text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap leading-none"
                      style={{
                        background: isConnected ? 'rgba(46,173,51,0.14)' : 'rgba(114,119,131,0.14)',
                        color: isConnected ? '#1f8f2f' : '#5f6775',
                      }}
                    >
                      {isConnected ? 'CONNECTED' : 'DISCONNECTED'}
                    </span>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation()
                        onOpen(integration.key, 'config')
                      }}
                      className="w-7 h-7 rounded flex items-center justify-center"
                      style={{ color: '#205dae', background: '#eef5ff' }}
                      title="Edit configuration"
                      aria-label={`Edit ${integration.name} configuration`}
                    >
                      <EditPencilIcon />
                    </button>
                  </div>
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
  initialView,
  onBack,
  onConnect,
  onDisconnect,
  jiraConnection,
  onOuterScrollLock,
  sidebarCollapsed,
  onToggleSidebar,
}: {
  integration: IntegrationDefinition
  existingConnection?: ConnectionInfo
  initialView: 'config' | 'explore'
  onBack: () => void
  onConnect: (values: Record<string, string>) => void
  onDisconnect: () => void
  jiraConnection: JiraConnection | null
  onOuterScrollLock: (locked: boolean) => void
  sidebarCollapsed?: boolean
  onToggleSidebar?: () => void
}) {
  const { activeOrganization, activeWorkspace, activeProject } = useOrganization()
  const [values, setValues] = useState<Record<string, string>>((): Record<string, string> => (
    integration.key === 'jira' && jiraConnection
      ? {
          email: jiraConnection.email,
          baseUrl: jiraConnection.baseUrl,
          token: jiraConnection.apiToken,
          projectKey: jiraConnection.projectKey,
        }
      : {}
  ))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<ConnectStatus>('idle')
  const [message, setMessage] = useState('')
  const currentlyConnected = Boolean(existingConnection?.connected)
  const [showExplore, setShowExplore] = useState(initialView === 'explore' && currentlyConnected)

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

	if (integration.key === 'jira') {
	  try {
		await backendRequest('/api/v1/templates/connectors/test-connection', {
		  method: 'POST',
		  body: JSON.stringify({
			provider: 'jira',
			jira: {
			  base_url: values.baseUrl?.trim(),
			  email: values.email?.trim(),
			  api_token: values.token?.trim(),
			  project_key: values.projectKey?.trim().toUpperCase(),
			},
		  }),
		})
	  } catch (error) {
		setStatus('failed')
		setMessage(toActionError(error, 'Unable to verify the Jira connection.'))
		return
	  }
	}

	setStatus('verifying')

    onConnect(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()])))
    setStatus('success')
    setMessage(`${integration.name} connected successfully.`)
  }

  const Icon = IntegrationIcons[integration.key]

  if (showExplore && currentlyConnected) {
    return (
      <ExploreIntegrationFlow
        integrationName={integration.name}
        onBack={onBack}
        jiraConnection={jiraConnection}
        onOuterScrollLock={onOuterScrollLock}
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={onToggleSidebar}
      />
    )
  }

  return (
    <section className="max-w-3xl mx-auto">
      <div
        className="rounded-2xl p-5 border"
        style={{ background: '#ffffff', borderColor: '#d9e2f0', boxShadow: '0 3px 14px rgba(32,93,174,0.08)' }}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <Icon size={42} />
            <div>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={onBack} className="ui-back-button" aria-label="Back to integrations" title="Back to integrations"><BackArrowIcon /></button>
                <h3 className="text-xl font-bold" style={{ color: '#1a1c1e', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>
                  {integration.name} Configuration
                </h3>
              </div>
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

export function ChromeExecutionScreen({
  screencastSrc,
  screencastConnected,
  executionId,
  progressLabel,
  addressHint,
  fillContainer = false,
  showBrowserChrome = false,
  completed = false,
}: {
  screencastSrc: string | null
  screencastConnected: boolean
  executionId: string | null
  progressLabel: string
  addressHint: string
  fillContainer?: boolean
  showBrowserChrome?: boolean
  completed?: boolean
}) {
  const isLive = Boolean(screencastSrc)
  const statusColor = isLive ? '#1f8f2f' : screencastConnected ? '#205dae' : '#a3adbd'
  const statusLabel = isLive ? 'LIVE' : screencastConnected ? 'CONNECTED' : 'CONNECTING'

  return (
    <div
      className={`flex w-full flex-col overflow-hidden rounded-xl ${fillContainer ? 'h-full min-h-0' : ''}`}
      style={{ border: '1px solid #c9d6ea', boxShadow: '0 10px 28px rgba(32,93,174,0.10)' }}
    >
      {/* Optional decorative browser chrome. The execution views show the stream directly. */}
      {showBrowserChrome && <div className="px-3 pt-2.5 pb-0" style={{ background: '#dee3eb' }}>
        <div className="flex items-center gap-3 mb-2">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="w-3 h-3 rounded-full" style={{ background: '#ec5f57' }} />
            <span className="w-3 h-3 rounded-full" style={{ background: '#f4bf4f' }} />
            <span className="w-3 h-3 rounded-full" style={{ background: '#62c655' }} />
          </div>
          <div className="flex items-end gap-1 min-w-0 flex-1">
            <div
              className="flex items-center gap-2 px-3 py-1.5 rounded-t-lg text-[11px] font-medium truncate"
              style={{ background: '#ffffff', color: '#1a1c1e', maxWidth: '62%', border: '1px solid #cfd7e4', borderBottom: 'none' }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
                <circle cx="12" cy="12" r="10" fill="#4285F4" />
                <circle cx="12" cy="12" r="4" fill="#fff" />
                <circle cx="12" cy="12" r="1.6" fill="#4285F4" />
              </svg>
              <span className="truncate">Amazon.in · guest · live Chrome session</span>
            </div>
            <div
              className="hidden sm:flex items-center px-2.5 py-1.5 rounded-t-lg text-[11px] truncate"
              style={{ background: 'rgba(255,255,255,0.45)', color: '#5c6675', maxWidth: '28%' }}
            >
              + New tab
            </div>
          </div>
          <span
            className="shrink-0 text-[10px] font-bold px-2 py-1 rounded-full tracking-wide"
            style={{
              background: isLive ? 'rgba(46,173,51,0.16)' : screencastConnected ? 'rgba(32,93,174,0.12)' : 'rgba(114,119,131,0.14)',
              color: statusColor,
            }}
          >
            {isLive && <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle animate-pulse" style={{ background: '#1f8f2f' }} />}
            {statusLabel}
          </span>
        </div>

        {/* Toolbar + omnibox */}
        <div className="flex items-center gap-2 px-2 py-2 rounded-t-lg" style={{ background: '#ffffff' }}>
          <div className="hidden sm:flex items-center gap-1 shrink-0" style={{ color: '#6b7484' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18l6-6-6-6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4v6h6M20 20v-6h-6M5 19A9 9 0 0119 5M19 19A9 9 0 015 5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
          <div
            className="flex-1 flex items-center gap-2 min-w-0 px-3 py-1.5 rounded-full text-[11px]"
            style={{ background: '#f1f3f4', color: '#3c4043' }}
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#5f6368" strokeWidth="2" aria-hidden>
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V8a4 4 0 018 0v3" strokeLinecap="round" />
            </svg>
            <span className="truncate font-medium" style={{ fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>{addressHint}</span>
          </div>
          <span className="hidden md:inline text-[10px] shrink-0" style={{ color: '#8a94a4' }}>
            {executionId ? executionId.slice(0, 18) : 'session…'}
          </span>
        </div>
      </div>}

      {/* Viewport */}
      <div
        className={`relative flex min-h-0 items-center justify-center overflow-hidden ${fillContainer ? 'flex-1' : ''}`}
        style={{
          height: fillContainer ? undefined : 'auto',
          aspectRatio: fillContainer ? undefined : '17 / 10',
          background: completed ? '#0b1220' : isLive ? '#0b1220' : 'linear-gradient(160deg, #e8f0ff 0%, #f7f9fc 55%, #eef3fb 100%)',
        }}
      >
        {completed ? (
          <div className="px-6 text-center"><span className="mx-auto grid size-14 place-items-center rounded-full bg-[#e5f6ec] text-2xl font-bold text-[#16845b]">✓</span><p className="mt-4 text-base font-bold text-white">Execution completed successfully</p><p className="mt-1.5 text-sm text-[#d6deea]">All selected scripts have finished. You can close this window now.</p><div className="mx-auto mt-4 h-1.5 w-56 overflow-hidden rounded-full bg-[#263247]"><div className="h-full w-full rounded-full bg-[#2dd18f]" /></div></div>
        ) : isLive ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={screencastSrc!}
            alt="Live Chrome execution stream"
            style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'center' }}
          />
        ) : (
          <div className="text-center px-6 max-w-sm">
            <div
              className="mx-auto mb-4 w-12 h-12 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(32,93,174,0.12)' }}
            >
              <div
                className="w-6 h-6 rounded-full border-2 border-t-transparent animate-spin"
                style={{ borderColor: '#205dae', borderTopColor: 'transparent' }}
              />
            </div>
            <p className="text-sm font-semibold" style={{ color: '#205dae' }}>
              {screencastConnected ? 'Chrome connected - waiting for first Amazon.in frame...' : 'Launching background Chrome on Amazon.in...'}
            </p>
            <p className="text-xs mt-1.5" style={{ color: '#687486' }}>{progressLabel}</p>
            <div className="mt-4 h-1 rounded-full overflow-hidden" style={{ background: 'rgba(32,93,174,0.15)' }}>
              <div className="h-full rounded-full animate-pulse" style={{ width: '58%', background: '#205dae' }} />
            </div>
          </div>
        )}

        {isLive && !completed && (
          <div
            className="absolute top-3 right-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold text-white"
            style={{ background: 'rgba(31,143,47,0.92)', backdropFilter: 'blur(6px)' }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
            CDP STREAM
          </div>
        )}
      </div>
    </div>
  )
}

function ExploreIntegrationFlow({ integrationName, onBack, jiraConnection, onOuterScrollLock, sidebarCollapsed = false, onToggleSidebar }: { integrationName: string; onBack: () => void; jiraConnection: JiraConnection | null; onOuterScrollLock: (locked: boolean) => void; sidebarCollapsed?: boolean; onToggleSidebar?: () => void }) {
	const toast = useToast()
  const { activeOrganization, activeWorkspace, activeProject } = useOrganization()
  const STORIES_PAGE_SIZE = 10
  const SCRIPTS_PAGE_SIZE = 8
  const EXEC_QUEUE_PAGE_SIZE = 8
  const EXEC_LOGS_PAGE_SIZE = 30
	const jira = jiraConnection ? {
		base_url: jiraConnection.baseUrl,
		email: jiraConnection.email,
		api_token: jiraConnection.apiToken,
		project_key: jiraConnection.projectKey,
	} : null
  const [step, setStep] = useState<ExploreStep>('stories')
  const [search, setSearch] = useState('')
  const [stories, setStories] = useState<ExploreStory[]>([])
  const [storiesPage, setStoriesPage] = useState(1)
  const [storiesSortKey, setStoriesSortKey] = useState<'key' | 'title' | 'status' | 'priority'>('key')
  const [isLoadingStories, setIsLoadingStories] = useState(false)
  const [casesStepAvailable, setCasesStepAvailable] = useState(false)
  const [selectedStoryKeys, setSelectedStoryKeys] = useState<string[]>([])
  const selectedStoryKeysRef = useRef<string[]>([])
  selectedStoryKeysRef.current = selectedStoryKeys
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
  const [testCaseGenerationInstruction, setTestCaseGenerationInstruction] = useState('')
  const [selectedCaseIds, setSelectedCaseIds] = useState<string[]>([])
  const [platform, setPlatform] = useState<ExplorePlatform>('web')
  const [language, setLanguage] = useState<ScriptLanguage>('playwright-typescript')
  const [scriptGenerationInstruction, setScriptGenerationInstruction] = useState('')
  const [scripts, setScripts] = useState<GeneratedScript[]>([])
  const [selectedScriptIds, setSelectedScriptIds] = useState<string[]>([])
  const [scriptsPage, setScriptsPage] = useState(1)
  const [runStatusByScript, setRunStatusByScript] = useState<Record<string, 'queued' | 'running' | 'passed' | 'failed'>>({})
  const [executionLogs, setExecutionLogs] = useState<string[]>([])
  const [executionQueuePage, setExecutionQueuePage] = useState(1)
  const [executionLogsPage, setExecutionLogsPage] = useState(1)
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

  const [editingCase, setEditingCase] = useState<ExploreTestCase | null>(null)
  const [editingScript, setEditingScript] = useState<GeneratedScript | null>(null)
  const [showStoryContext, setShowStoryContext] = useState(false)
  const [showExecutionModal, setShowExecutionModal] = useState(false)
  const [updatingJiraId, setUpdatingJiraId] = useState<string | null>(null)

  function logAgent(message: string) {
    const timestamp = new Date().toLocaleTimeString([], { hour12: false })
    setAgentLog((prev) => [...prev, `[${timestamp}] ${message}`])
  }

  useEffect(() => {
    void loadStoryCatalog('')
    void loadAdapterStatus()
  }, [])

  useEffect(() => {
    onOuterScrollLock(step === 'stories' || step === 'cases')
    return () => onOuterScrollLock(false)
  }, [onOuterScrollLock, step])

  // Keep linked cases aligned with the current story selection (never show stale cases).
  useEffect(() => {
    setCasesStepAvailable(false)
    setExistingCases([])
    setGeneratedCases([])
    setStoryContexts([])
    setSelectedCaseIds([])
    setScripts([])
    setSelectedScriptIds([])
  }, [selectedStoryKeys.join('|')])

  const allCases = useMemo(() => [...existingCases, ...generatedCases], [existingCases, generatedCases])

  const selectedScripts = useMemo(
    () => scripts.filter((script) => selectedScriptIds.includes(script.id)),
    [scripts, selectedScriptIds]
  )

  const filteredSortedStories = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    const filtered = query
      ? stories.filter((story) => [story.key, story.title, story.status, story.priority]
          .some((value) => value.toLocaleLowerCase().includes(query)))
      : stories

    return [...filtered].sort((left, right) => {
      const leftValue = storiesSortKey === 'key' ? left.key : left[storiesSortKey]
      const rightValue = storiesSortKey === 'key' ? right.key : right[storiesSortKey]
      return leftValue.localeCompare(rightValue, undefined, { numeric: true, sensitivity: 'base' })
    })
  }, [search, stories, storiesSortKey])

  const storiesPageCount = Math.max(1, Math.ceil(filteredSortedStories.length / STORIES_PAGE_SIZE))
  const currentStoriesPage = Math.min(storiesPage, storiesPageCount)
  const pagedStories = filteredSortedStories.slice((currentStoriesPage - 1) * STORIES_PAGE_SIZE, currentStoriesPage * STORIES_PAGE_SIZE)

  const scriptsPageCount = Math.max(1, Math.ceil(scripts.length / SCRIPTS_PAGE_SIZE))
  const currentScriptsPage = Math.min(scriptsPage, scriptsPageCount)
  const pagedScripts = scripts.slice((currentScriptsPage - 1) * SCRIPTS_PAGE_SIZE, currentScriptsPage * SCRIPTS_PAGE_SIZE)

  const executionQueuePageCount = Math.max(1, Math.ceil(selectedScripts.length / EXEC_QUEUE_PAGE_SIZE))
  const currentExecutionQueuePage = Math.min(executionQueuePage, executionQueuePageCount)
  const pagedExecutionQueue = selectedScripts.slice((currentExecutionQueuePage - 1) * EXEC_QUEUE_PAGE_SIZE, currentExecutionQueuePage * EXEC_QUEUE_PAGE_SIZE)

  const executionLogsPageCount = Math.max(1, Math.ceil(executionLogs.length / EXEC_LOGS_PAGE_SIZE))
  const currentExecutionLogsPage = Math.min(executionLogsPage, executionLogsPageCount)
  const pagedExecutionLogs = executionLogs.slice((currentExecutionLogsPage - 1) * EXEC_LOGS_PAGE_SIZE, currentExecutionLogsPage * EXEC_LOGS_PAGE_SIZE)

  useEffect(() => {
    setStoriesPage((prev) => Math.min(prev, storiesPageCount))
  }, [storiesPageCount])

  useEffect(() => {
    setScriptsPage((prev) => Math.min(prev, scriptsPageCount))
  }, [scriptsPageCount])

  useEffect(() => {
    setExecutionQueuePage((prev) => Math.min(prev, executionQueuePageCount))
  }, [executionQueuePageCount])

  useEffect(() => {
    setExecutionLogsPage((prev) => Math.min(prev, executionLogsPageCount))
  }, [executionLogsPageCount])

  useEffect(() => {
    try { localStorage.setItem(SCRIPT_LIBRARY_STORAGE_KEY, JSON.stringify(scripts)) } catch { /* ignore */ }
  }, [scripts])

  useEffect(() => {
    try { localStorage.setItem(SCRIPT_SELECTION_STORAGE_KEY, JSON.stringify(selectedScriptIds)) } catch { /* ignore */ }
  }, [selectedScriptIds])

  useEffect(() => {
    // If we already have a completed summary, render snapshot without polling backend again.
    if ((step !== 'executing' && step !== 'scripts') || !executionId || resultSummary) return

    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const pollExecution = async () => {
      try {
        const record = await backendRequest<{
          status: string
          logs?: string[]
          scripts?: Array<{ script_id: string; test_case_id: string; status: 'queued' | 'running' | 'passed' | 'failed' }>
          summary?: { passed: number; failed: number; total: number }
        }>(`/api/executions/${executionId}/status`)
        if (cancelled) return

        if (record.logs?.length) {
          setExecutionLogs(record.logs)
        }

        if (record.scripts?.length) {
          setRunStatusByScript((prev) => {
            const next = { ...prev }
            for (const s of record.scripts!) {
              const match = selectedScripts.find(
                (script) => script.id === s.script_id || script.testCaseId === s.test_case_id
              )
              if (match) next[match.id] = s.status
            }
            return next
          })
        }

        if (record.status === 'completed' || record.status === 'failed' || record.status === 'success') {
          const report = await backendRequest<{
            content?: string
            summary?: { passed: number; failed: number; total: number }
            logs?: string[]
          }>(`/api/executions/${executionId}/report`)
          if (cancelled) return

          let parsedReport: { results?: Array<{ testCaseId: string; status: string; error?: string }>; logs?: string[] } = {}
          try {
            parsedReport = JSON.parse(report.content || '{}')
          } catch {
            parsedReport = {}
          }

          const passed = report.summary?.passed ?? record.summary?.passed ?? 0
          const failed = report.summary?.failed ?? record.summary?.failed ?? 0

          const logs = report.logs || parsedReport.logs || record.logs || []

          // Cache the generated HTML report in the browser so it remains available
          // after navigation or a local execution-server restart.
          let reportHtml = ''
          try {
            const htmlResponse = await fetch(`/api/executions/${executionId}/report?format=html`, { cache: 'no-store' })
            if (htmlResponse.ok) reportHtml = await htmlResponse.text()
          } catch { /* report metadata below is still preserved */ }

          const statusByTestCase = Object.fromEntries(
            (record.scripts || []).map((item) => [item.test_case_id, item.status])
          )
          const cachedReport = {
            executionId,
            html: reportHtml,
            cachedAt: new Date().toISOString(),
            summary: { total: record.summary?.total ?? selectedScripts.length, passed, failed },
            statusByTestCase,
          }
          try {
            const existing = JSON.parse(localStorage.getItem(SCRIPT_REPORT_CACHE_KEY) || '{}')
            localStorage.setItem(SCRIPT_REPORT_CACHE_KEY, JSON.stringify({ ...existing, [executionId]: cachedReport }))
          } catch {
            try {
              const existing = JSON.parse(sessionStorage.getItem(SCRIPT_REPORT_CACHE_KEY) || '{}')
              sessionStorage.setItem(SCRIPT_REPORT_CACHE_KEY, JSON.stringify({ ...existing, [executionId]: cachedReport }))
            } catch { /* browser storage unavailable */ }
          }

          setScripts((current) => current.map((script) => {
            if (script.executionId !== executionId) return script
            const executionStatus = statusByTestCase[script.testCaseId]
            return executionStatus ? { ...script, executionStatus } : script
          }))

          const summary = {
            id: executionId,
            status: 'completed',
            passed,
            failed,
            logs,
            duration_sec: 0,
          }

          setResultSummary(summary as any)
          setActionSuccess(`Execution completed: ${passed} passed, ${failed} failed.`)
          if (logs.length) setExecutionLogs(logs)

          if (parsedReport.results?.length) {
            setRunStatusByScript((prev) => {
              const next = { ...prev }
              for (const r of parsedReport.results!) {
                const match = selectedScripts.find((s) => s.testCaseId === r.testCaseId || s.id === r.testCaseId)
                if (match && (r.status === 'passed' || r.status === 'failed')) {
                  next[match.id] = r.status
                }
              }
              return next
            })
          }

          return
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Failed to poll execution status.'
          setActionError(msg)
        }
      }

      if (!cancelled) {
        timer = setTimeout(pollExecution, 1200)
      }
    }

    void pollExecution()

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [executionId, step, resultSummary])

  // Poll screenshot frames while execution runs (local Playwright runner publishes JPEG frames).
  useEffect(() => {
    if ((step !== 'executing' && step !== 'scripts') || !executionId) {
      setScreencastSrc(null)
      setScreencastConnected(false)
      return
    }

    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const pollFrame = async () => {
      try {
        const frame = await backendRequest<{ type?: string; data?: string | null }>(
          `/api/executions/${executionId}/frame`
        )
        if (cancelled) return
        setScreencastConnected(true)
        if (frame.data) {
          setScreencastSrc(`data:image/jpeg;base64,${frame.data}`)
        }
      } catch {
        if (!cancelled) setScreencastConnected(false)
      }
      if (!cancelled) timer = setTimeout(pollFrame, 700)
    }

    void pollFrame()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [executionId, step])

  function normalizeStoryStatus(value: unknown): ExploreStory['status'] {
    const raw = String(value || '').toLowerCase()
    if (raw.includes('progress')) return 'In Progress'
    if (raw.includes('review') || raw.includes('done') || raw.includes('complete')) return 'In Review'
    return 'To Do'
  }

  function normalizeStoryPriority(value: unknown): ExploreStory['priority'] {
    const raw = String(value || '').toLowerCase()
    if (raw.includes('high') || raw.includes('highest') || raw.includes('critical')) return 'High'
    if (raw.includes('low') || raw.includes('lowest')) return 'Low'
    return 'Medium'
  }

  function toExploreStory(raw: any, fallbackKey?: string): ExploreStory {
    const nested = raw?.story && typeof raw.story === 'object' ? raw.story : null
	const key = String(nested?.key || raw?.key || fallbackKey || '').toUpperCase()
	if (!key) throw new Error('Jira returned a story without an issue key.')
    const title =
      nested?.title ||
      nested?.summary ||
      raw?.title ||
      raw?.summary ||
      raw?.fields?.summary ||
      `User story ${key}`

    return {
      key,
      title: String(title).trim() || `User story ${key}`,
      status: normalizeStoryStatus(nested?.status || raw?.status || raw?.fields?.status?.name),
      priority: normalizeStoryPriority(nested?.priority || raw?.priority || raw?.fields?.priority?.name),
    }
  }

  async function loadStoryCatalog(query: string) {
    setIsLoadingStories(true)
    setActionError('')
    setActionSuccess('')
    try {
      const data = await backendRequest<{ stories?: any[] } | any[]>('/api/v1/templates/jira/search', {
        method: 'POST',
		body: JSON.stringify({ query: query.trim(), jira }),
      })
      const list = Array.isArray(data) ? data : (data.stories || [])
      const mapped = list.map((item) => toExploreStory(item))
      setStories(mapped)
      setStoriesPage(1)
      setActionSuccess(
        mapped.length > 0
          ? `Loaded ${mapped.length} user stor${mapped.length === 1 ? 'y' : 'ies'}.`
          : 'No stories matched your search.'
      )
    } catch (err) {
      setStories([])
      setActionError(toActionError(err, 'Unable to load stories from the platform backend.'))
    } finally {
      setIsLoadingStories(false)
    }
  }

  async function loadStories(query: string) {
    setIsLoadingStories(true)
    setActionError('')
    setActionSuccess('')
    try {
      if (!query.trim()) {
        await loadStoryCatalog('')
        return
      }

      const issueData = await backendRequest<any>('/api/v1/templates/jira/fetch-issue', {
        method: 'POST',
        body: JSON.stringify({
          issue_key: query.trim(),
          include_comments: true,
          include_attachments: false,
		  jira,
        }),
      })

      const story = toExploreStory(issueData, query.trim())
      setStories((prev) => {
        const without = prev.filter((s) => s.key !== story.key)
        return [story, ...without]
      })
      setStoriesPage(1)
      setSelectedStoryKeys((prev) => (prev.includes(story.key) ? prev : [...prev, story.key]))
      setActionSuccess(`Loaded story ${story.key}: ${story.title}`)
    } catch (err) {
      setActionError(toActionError(err, `Unable to load Jira story ${query.trim()} from the platform backend.`))
    } finally {
      setIsLoadingStories(false)
    }
  }

  async function loadAdapterStatus() {
    try {
      // Note: /playwright/mcp/adapter endpoint does not exist in OpenAPI spec
      // This is kept as a placeholder for future implementation
      // const status = await backendRequest<PlaywrightAdapterStatus>('/api/v1/orchestrator/workflows')
      // setAdapterStatus(status)
    } catch {
      // Avoid noisy UI errors for the status panel on first render.
    }
  }

  async function applyAdapterTransport(transport: 'stdio' | 'sse') {
    setIsUpdatingAdapter(true)
    setActionError('')
    setActionSuccess('')
    try {
      // Note: /playwright/mcp/adapter/transport endpoint does not exist in OpenAPI spec
      setActionError('MCP transport configuration not available in current API version.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update MCP transport.')
    } finally {
      setIsUpdatingAdapter(false)
    }
  }

  async function ensureAdapterReadyForAgentRun(): Promise<boolean> {
    try {
      // Note: /playwright/mcp/adapter endpoint does not exist in OpenAPI spec
      // Using orchestrator workflows as alternative
      const workflows = await backendRequest<any>('/api/v1/orchestrator/workflows')
      if (!workflows || workflows.length === 0) {
        setActionError('No workflows initialized. Please create a workflow first.')
        return false
      }
      return true
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to prepare for agent run.')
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
      // Using test case generation endpoint from OpenAPI spec
      const data = await backendRequest<AgentPlannerResponse>('/api/v1/templates/testcases/generate', {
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
      setActionSuccess(`Planner produced ${data.plan_items.length} scenario(s) using the test case generation service.`)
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
      // Using automation generation endpoint from OpenAPI spec
      const data = await backendRequest<AgentGeneratorResponse>('/api/v1/templates/automation/generate', {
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
        jiraKey: chosenCases.find((tc) => tc.id === item.test_case_id)?.jira_key ?? null,
        jiraSynced: chosenCases.find((tc) => tc.id === item.test_case_id)?.jira_synced ?? false,
        language: item.language,
        platform: item.platform,
        code: item.code,
        isLoading: false,
      }))
      setScripts((prev) => [...prev, ...nextScripts])
      setSelectedScriptIds((prev) => Array.from(new Set([...prev, ...nextScripts.map((script) => script.id)])))
      setActionSuccess(`Generator produced ${nextScripts.length} script(s). Added to the Scripts list for review.`)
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
      // Using healing fix-failure endpoint from OpenAPI spec
      const data = await backendRequest<AgentHealerResponse>('/api/v1/templates/healing/fix-failure', {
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
    setStep('cases')
    setCasesStepAvailable(true)
    setExistingCases([])
    setGeneratedCases([])
    setSelectedCaseIds([])
    setActionError('')
    setActionSuccess('')
    setFetchCaseLogs(['Resolving linked test cases for selected user stories…'])
    try {
      const keys = selectedStoryKeys.map((k) => k.trim().toUpperCase())
      if (keys.length === 0) throw new Error('Select at least one Jira story.')
      const selectionToken = keys.slice().sort().join('|')

      const data = await backendRequest<BackendStoryCasesResponse>('/api/v1/templates/jira/fetch-issue', {
        method: 'POST',
		body: JSON.stringify({ issue_keys: keys, manual_urls: overrideManualUrls || manualUrlsByStory, jira }),
      })
      const existing = (data.existing_cases || []).map((item) => normalizeLinkedCase(item, keys))
      const contexts = data.story_contexts || []

      // Best-effort enrichment from API (never override the linked-case mapping above).
      try {
        const enrichment = await backendRequest<any>('/api/v1/templates/jira/fetch-issue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            issue_key: keys[0],
            issue_keys: keys,
            include_comments: true,
            include_attachments: true,
			jira,
          }),
        })
        if (Array.isArray(enrichment.story_contexts) && enrichment.story_contexts.length > 0) {
          for (let i = 0; i < contexts.length; i++) {
            const remote = enrichment.story_contexts.find((c: any) => String(c.story_key).toUpperCase() === contexts[i].story_key)
            if (remote?.story_title) contexts[i].story_title = remote.story_title
            if (remote?.url) contexts[i].url = remote.url
            if (remote?.context && !contexts[i].context) contexts[i].context = remote.context
          }
        }
      } catch {
        // Local mapping already prepared; ignore remote enrichment failures.
      }

      // Drop stale results if the user changed story selection mid-fetch.
      const currentToken = selectedStoryKeysRef.current.map((k) => k.trim().toUpperCase()).sort().join('|')
      if (currentToken !== selectionToken) {
        setFetchCaseLogs([`Selection changed — discarded linked cases for ${keys.join(', ')}.`])
        return
      }

      setExistingCases(existing)
      setCasesStepAvailable(true)
      setGeneratedCases([])
      setStoryContexts(contexts)
      setSelectedCaseIds(existing.map((tc) => tc.id))
      setManualUrlStoryKey(null)
      setManualUrlInput('')
      setFetchCaseLogs(data.backend_logs?.length ? data.backend_logs : [`Stories: ${keys.join(', ')}`])
      if (contexts.length > 0) {
        toast.success({
          title: 'Story JSON ready',
          message: 'Story context JSON is now available in Test Cases.'
        })
      }
      setActionSuccess(
        existing.length > 0
          ? `Loaded ${existing.length} linked test case(s) for ${keys.join(', ')}: ${existing.map((t) => t.id).join(', ')}.`
          : `No linked test cases for ${keys.join(', ')}. Generate new ones below.`
      )
    } catch (err) {
      const msg = toActionError(err, 'Unable to resolve linked test cases for the selected stories.')
      const failedStoryKey = extractionFailureStoryKey(msg)
      setManualUrlStoryKey(failedStoryKey)
      setActionError(msg)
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
      const res = await backendRequest<any>('/api/v1/templates/testcases/generate', {
        method: 'POST',
        body: JSON.stringify({
          story_keys: selectedStoryKeys,
          story_contexts: storyContexts,
          count_per_story: testCaseCountPerStory,
          user_instruction: testCaseGenerationInstruction.trim() || undefined,
		  jira,
        }),
      })
      const newCases: ExploreTestCase[] = (res.testcases || []).map((tc: any, idx: number) => {
        const steps = Array.isArray(tc.steps) ? tc.steps : (tc.extracted_context?.steps ?? [])
        const expected = Array.isArray(tc.expected_results)
          ? tc.expected_results
          : tc.expectedResult
            ? [String(tc.expectedResult)]
            : (tc.extracted_context?.expected_results ?? [])
        return {
          id: tc.id || `TC-GEN-${idx + 1}`,
          title: tc.title || `Generated test case ${idx + 1}`,
          existing: false,
          description: tc.description ?? '',
          story_key: tc.story_key ?? selectedStoryKeys[0] ?? null,
          generation_source: tc.generation_source ?? res.source ?? null,
          extracted_context: {
            url: tc.extracted_context?.url ?? null,
            preconditions: tc.extracted_context?.preconditions ?? tc.preconditions ?? [],
            steps,
            expected_results: expected,
          },
          jira_key: null,
          jira_synced: false,
          sync_error: null,
        } satisfies ExploreTestCase
      })
      setGeneratedCases(newCases)
      setSelectedCaseIds((prev) => {
        const merged = [...prev, ...newCases.map((tc) => tc.id)]
        return Array.from(new Set(merged))
      })

      const fallbackCount = newCases.filter((tc) => tc.generation_source === 'deterministic_fallback').length
      setActionSuccess(
        fallbackCount > 0
          ? `Generated ${newCases.length} test case(s); ${fallbackCount} used deterministic fallback because Gemini returned incomplete output.`
          : `Generated ${newCases.length} test case(s) with Gemini. Edit with the pencil icon if needed, then update Jira.`
      )
    } catch (err) {
      const msg = toActionError(err, 'Unable to generate test cases.')
      setActionError(msg)
    } finally {
      setIsGeneratingCases(false)
    }
  }

  function upsertTestCase(next: ExploreTestCase) {
    setExistingCases((prev) => {
      if (prev.some((tc) => tc.id === next.id)) return prev.map((tc) => (tc.id === next.id ? next : tc))
      return prev
    })
    setGeneratedCases((prev) => {
      if (prev.some((tc) => tc.id === next.id)) return prev.map((tc) => (tc.id === next.id ? next : tc))
      return prev
    })
    setEditingCase((prev) => (prev?.id === next.id ? next : prev))
  }

  async function syncCasesToJira(cases: ExploreTestCase[], mode: 'bulk' | 'single' = 'bulk') {
    if (cases.length === 0) {
      setActionSuccess('No test cases to sync.')
      return
    }

    if (mode === 'bulk') setIsSyncingCases(true)
    else setUpdatingJiraId(cases[0]?.id ?? null)
    setActionError('')
    setActionSuccess('')
    try {
      const res = await backendRequest<any>('/api/v1/templates/testcases/upload-to-jira', {
        method: 'POST',
        body: JSON.stringify({
		  requirement_id: selectedStoryKeys[0] || cases[0]?.story_key,
          testcases: cases,
          upload_mode: mode,
		  jira,
        }),
      })

      const syncedCases = cases.map((tc, idx) => {
        const synced = res.synced_cases?.[idx]
        return {
          ...tc,
          jira_key: synced?.jira_key || tc.jira_key || tc.id,
          jira_synced: synced?.jira_synced ?? true,
          sync_error: null,
        }
      })

      const byId = new Map(syncedCases.map((item) => [item.id, item]))
      setExistingCases((prev) => prev.map((item) => byId.get(item.id) ?? item))
      setGeneratedCases((prev) => prev.map((item) => byId.get(item.id) ?? item))
      setEditingCase((prev) => (prev && byId.get(prev.id) ? byId.get(prev.id)! : prev))

      const syncedCount = syncedCases.filter((tc) => tc.jira_synced).length
      setActionSuccess(
        mode === 'single'
          ? `Updated ${syncedCases[0]?.jira_key || syncedCases[0]?.id} in Jira.`
          : `Synced ${syncedCount} test case(s) to Jira.`
      )
    } catch (err) {
      const msg = toActionError(err, 'Unable to sync test cases to Jira.')
      setActionError(msg)
      if (mode === 'single' && cases[0]) {
        upsertTestCase({ ...cases[0], sync_error: msg, jira_synced: false })
      }
    } finally {
      setIsSyncingCases(false)
      setUpdatingJiraId(null)
    }
  }

  async function syncGeneratedCasesToJira() {
    const unsynced = generatedCases.filter((tc) => !tc.jira_synced)
    if (unsynced.length === 0) {
      setActionSuccess('All generated test cases are already synced to Jira.')
      return
    }
    await syncCasesToJira(unsynced, 'bulk')
  }

  async function generateScriptsNow(executeAfterGeneration = false, forceRegenerate = false) {
    const chosenCases = allCases.filter((tc) => selectedCaseIds.includes(tc.id))
    if (chosenCases.length === 0) return

    const reusableScripts = forceRegenerate ? [] : chosenCases.reduce<GeneratedScript[]>((result, tc) => {
        const script = scripts.find((item) => item.testCaseId === tc.id && !item.isLoading)
        if (script) result.push({ ...script, storyKey: tc.story_key, title: tc.title })
        return result
      }, [])
    const missingCases = chosenCases.filter((tc) => !reusableScripts.some((script) => script.testCaseId === tc.id))

    if (missingCases.length === 0 && reusableScripts.length > 0) {
      setScripts(reusableScripts)
      setScriptsPage(1)
      setSelectedScriptIds(reusableScripts.map((script) => script.id))
      setStep('scripts')
      setActionSuccess(`Showing ${reusableScripts.length} existing script(s) already generated for the selected testcase(s).`)
      if (executeAfterGeneration) await startExecution(reusableScripts)
      return
    }

    setIsGeneratingScripts(true)
    setActionError('')
    setActionSuccess('')
    const placeholderScripts: GeneratedScript[] = [
      ...reusableScripts,
      ...missingCases.map((tc) => ({
      id: `pending-${tc.id}`,
      testCaseId: tc.id,
      storyKey: tc.story_key,
      title: tc.title,
      language,
      platform,
      code: '',
      isLoading: true,
      })),
    ]
    setScripts(placeholderScripts)
    setScriptsPage(1)
    setSelectedScriptIds(Array.from(new Set(reusableScripts.map((script) => script.id))))
    setStep('scripts')

    try {
      const response = await backendRequest<any>('/api/v1/templates/automation/generate', {
        method: 'POST',
        body: JSON.stringify({
          test_cases: missingCases,
          story_keys: selectedStoryKeys,
          story_contexts: storyContexts,
          platform,
          language,
          user_instruction: scriptGenerationInstruction.trim() || undefined,
          existing_scripts: forceRegenerate ? scripts.map((script) => ({ id: script.id, testCaseId: script.testCaseId, code: script.code, file_name: script.fileName })) : [],
        }),
      })

      const nextScripts: GeneratedScript[] = (response.scripts || []).map((script: any) => ({
        id: script.id,
        testCaseId: script.testCaseId,
        storyKey: chosenCases.find((tc) => tc.id === script.testCaseId)?.story_key,
        jiraKey: chosenCases.find((tc) => tc.id === script.testCaseId)?.jira_key ?? null,
        jiraSynced: chosenCases.find((tc) => tc.id === script.testCaseId)?.jira_synced ?? false,
        title: chosenCases.find((tc) => tc.id === script.testCaseId)?.title,
        language: script.language,
        platform: script.platform,
        fileName: script.file_name || script.fileName,
        code: script.code,
        isLoading: false,
      }))

      const nextScriptsByCase = new Map(nextScripts.map((script) => [script.testCaseId, script]))
      const mergedScripts = chosenCases
        .map((tc) => reusableScripts.find((script) => script.testCaseId === tc.id) ?? nextScriptsByCase.get(tc.id))
        .filter((script): script is GeneratedScript => Boolean(script))

      setScripts(mergedScripts)
      setScriptsPage(1)
      setSelectedScriptIds(mergedScripts.map((s) => s.id))
      if (forceRegenerate) setScriptGenerationInstruction('')
      setActionSuccess(
        reusableScripts.length > 0
          ? `Reused ${reusableScripts.length} existing script(s) and generated ${nextScripts.length} new one(s).`
          : `Generated ${nextScripts.length} Amazon.in guest script(s). Open a script to review, then execute to watch live Chrome.`
      )
      if (executeAfterGeneration && mergedScripts.length > 0) await startExecution(mergedScripts)
    } catch (err) {
      const msg = toActionError(err, 'Unable to generate scripts.')
      setActionError(msg)
      setScripts(reusableScripts)
      setScriptsPage(1)
      setSelectedScriptIds(reusableScripts.map((script) => script.id))
      // Stay on Scripts so options + regenerate remain available
      setStep('scripts')
    } finally {
      setIsGeneratingScripts(false)
    }
  }

  async function startExecution(scriptsToRun: GeneratedScript[] = selectedScripts) {
    if (scriptsToRun.length === 0) return

    setIsStartingExecution(true)
    setActionError('')
    setActionSuccess('')
    try {
      const selectedStories = stories.filter((s) => selectedStoryKeys.includes(s.key))
      const selectedCases = allCases.filter((c) => selectedCaseIds.includes(c.id))

      const runRes = await backendRequest<any>('/api/v1/templates/execution/run', {
        method: 'POST',
        body: JSON.stringify({
          run_type: 'web',
          testcase_ids: scriptsToRun.map((script) => script.testCaseId),
          scripts: scriptsToRun.map((script) => ({
            id: script.id,
            testCaseId: script.testCaseId,
            file_name: script.fileName,
            code: script.code,
          })),
          environment_id: 'local',
          browser: 'chrome',
          fail_fast: false,
          platform,
          language: languageLabel(language),
          report_context: {
            platform: platform.toUpperCase(),
            language: languageLabel(language),
            environment: 'local',
            target_url: 'https://www.amazon.in/',
            stories: selectedStories.map((s) => {
              const ctx = storyContexts.find((c) => c.story_key === s.key)
              return {
                key: s.key,
                title: s.title,
                status: s.status,
                priority: s.priority,
                description: ctx?.context || ctx?.story_title || undefined,
              }
            }),
            test_cases: selectedCases.map((tc) => ({
              id: tc.id,
              title: tc.title,
              story_key: tc.story_key || selectedStoryKeys[0] || null,
              description: tc.description || null,
              preconditions: tc.extracted_context?.preconditions || [],
              steps: tc.extracted_context?.steps || [],
              expected_results: tc.extracted_context?.expected_results || [],
            })).concat(
              // Ensure every executed script has a case row even if selection drifted
              scriptsToRun
                .filter((s) => !selectedCases.some((c) => c.id === s.testCaseId))
                .map((s) => ({
                  id: s.testCaseId,
                  title: s.testCaseId,
                  story_key: selectedStoryKeys[0] || null,
                  description: null,
                  preconditions: [],
                  steps: [],
                  expected_results: [],
                }))
            ),
          },
        }),
      })

      setExecutionId(runRes.resource_id)
      setScripts((current) => current.map((script) =>
        scriptsToRun.some((executed) => executed.id === script.id)
          ? { ...script, executionId: runRes.resource_id }
          : script
      ))
      setExecutionLogs(['Starting real Playwright run against Amazon.in as guest…'])
      setExecutionQueuePage(1)
      setExecutionLogsPage(1)
      setRunStatusByScript(Object.fromEntries(scriptsToRun.map((script) => [script.id, 'queued'])))
      setResultSummary(null)
      setStep('scripts')
      setShowExecutionModal(true)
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
  const scriptsReady =
    scripts.length > 0 && !isGeneratingScripts && scripts.every((sc) => !sc.isLoading)

  useEffect(() => {
    if (actionError) toast.error({ title: 'Action needs attention', message: actionError })
  }, [actionError, toast])

  useEffect(() => {
    if (actionSuccess && step !== 'executing') {
      toast.success({ title: 'Completed successfully', message: actionSuccess })
      setActionSuccess('')
    }
  }, [actionSuccess, step, toast])

  useEffect(() => {
    if (step === 'script-options') setStep('scripts')
  }, [step])

  useEffect(() => {
    if (!resultSummary) return
    if (!showExecutionModal) {
      setStep('results')
    }
  }, [resultSummary, showExecutionModal])

  function scriptFileLabel(script: GeneratedScript) {
    return script.fileName || `${script.testCaseId.replace(/[^a-zA-Z0-9_-]/g, '_')}.spec.ts`
  }

  function statusTone(status?: string) {
    const state = (status || '').toLowerCase()
    if (state === 'passed') return { background: 'rgba(46,173,51,0.14)', color: '#1f8f2f' }
    if (state === 'failed') return { background: 'rgba(186,26,26,0.12)', color: '#ba1a1a' }
    if (state === 'running') return { background: 'rgba(32,93,174,0.14)', color: '#205dae' }
    return { background: 'rgba(74,82,98,0.14)', color: '#4f5967' }
  }

  const containedWorkflowStep = step === 'stories' || step === 'cases'
  const workflowProgress = resultSummary
    ? 100
    : executionId
      ? 85
      : scriptsReady
        ? 75
        : scripts.length > 0
          ? 65
          : selectedCaseIds.length > 0
            ? 50
            : casesStepAvailable
              ? 40
              : selectedStoryKeys.length > 0
                ? 25
                : stories.length > 0
                  ? 10
                  : 0

  return (
    <section className={`w-full ${containedWorkflowStep ? 'h-full overflow-hidden' : ''}`}>
      <div className={containedWorkflowStep ? 'h-full min-h-0' : ''}>
        <div
          className={`relative flex min-w-0 flex-col ${containedWorkflowStep ? 'h-full min-h-0 overflow-hidden' : 'overflow-visible'}`}
          style={{ background: 'transparent' }}
        >
        <div
          className="px-1 pt-0 pb-4"
          style={{
            background: 'transparent',
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <button type="button" onClick={onBack} className="ui-back-button mt-1" aria-label="Back to integrations" title="Back to integrations"><BackArrowIcon /></button>
              <div>
                <h1 className="text-2xl font-bold text-[#1a1c1e]" style={{ fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>Explore Workflow - Stories to Results</h1>
                <p className="mt-2 text-sm text-[#5b6b7f]">Pick stories, confirm cases, generate scripts, then run and export the report.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <ScopeBadge label="Organization" value={activeOrganization?.name || 'Not selected'} />
                  <ScopeBadge label="Workspace" value={activeWorkspace?.name || 'Not selected'} />
                  <ScopeBadge label="Project" value={activeProject?.name || 'Not selected'} />
                </div>
              </div>
            </div>
            {step === 'stories' && <div className="grid w-full grid-cols-[minmax(180px,260px)_44px] gap-2 lg:w-auto">
              <input value={search} onChange={(event) => { setSearch(event.target.value); setStoriesPage(1) }} placeholder="Filter loaded stories…" className="ui-field h-11 w-full px-3 text-sm font-medium outline-none placeholder:font-normal" style={{ fontFamily: 'var(--font-body)' }} />
              <button onClick={() => void loadStoryCatalog('')} disabled={isLoadingStories} className="grid size-11 place-items-center rounded-xl border border-[#d7deea] bg-white text-[#475467] hover:bg-[#f3f7ff] hover:text-[#205dae] disabled:opacity-50" title="Refresh user stories from Jira" aria-label="Refresh user stories from Jira"><RefreshIcon /></button>
            </div>}
          </div>
        </div>

        <WorkflowTabs
          current={step === 'executing' || step === 'results' ? 'results' : step === 'script-options' ? 'scripts' : step}
          casesAvailable={casesStepAvailable}
          scriptsAvailable={selectedCaseIds.length > 0 || scripts.length > 0}
          resultsAvailable={Boolean(executionId || resultSummary)}
          progress={workflowProgress}
          onNavigate={(target) => {
            if (target === 'results') setStep(resultSummary ? 'results' : 'executing')
            else setStep(target)
          }}
        />

        {step === 'stories' && (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden px-1 pb-1">
            <div
              className="ui-table-shell workflow-table-shell flex min-h-0 flex-1 flex-col border border-[#d7e1f0] bg-white shadow-[0_6px_22px_rgba(30,42,70,0.07)]"
              style={{ borderRadius: '18px', overflow: 'hidden', clipPath: 'inset(0 round 18px)' }}
            >
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <table className="w-full table-fixed border-collapse text-left">
                <thead className="sticky top-0 z-10 bg-[#f8faff]"><tr className="border-b border-[#dfe5ee]"><th className="w-14 px-4 py-3 text-center"><span className="sr-only">Select</span></th><StorySortHeader label="Story ID" sortKey="key" activeKey={storiesSortKey} onSort={setStoriesSortKey} className="w-28" /><StorySortHeader label="User story" sortKey="title" activeKey={storiesSortKey} onSort={setStoriesSortKey} /><StorySortHeader label="Status" sortKey="status" activeKey={storiesSortKey} onSort={setStoriesSortKey} className="w-28" /><StorySortHeader label="Priority" sortKey="priority" activeKey={storiesSortKey} onSort={setStoriesSortKey} className="w-24" /></tr></thead>
                <tbody>
                  {pagedStories.map((story) => {
                    const selected = selectedStoryKeys.includes(story.key)
                    return <tr key={story.key} onClick={() => setSelectedStoryKeys((prev) => selected ? prev.filter((key) => key !== story.key) : [...prev, story.key])} className={`cursor-pointer border-b transition-colors ${selected ? 'border-[#b7e4c7] bg-[#ecfdf3] hover:bg-[#e2f9eb]' : 'border-[#eaecf0] bg-white hover:bg-[#f8faff]'}`}>
                      <td className={`border-l-[3px] px-4 py-2.5 text-center ${selected ? 'border-l-[#22a06b]' : 'border-l-transparent'}`}><input type="checkbox" checked={selected} readOnly className="size-4 accent-[#22a06b]" aria-label={`Select ${story.key}`} /></td>
                      <td className="px-4 py-2.5"><span className="inline-flex rounded-lg bg-[#eaf1ff] px-2 py-1 text-xs font-bold text-[#205dae]">{story.key}</span></td>
                      <td className="px-4 py-2.5"><p className="truncate text-sm font-semibold text-[#1d2939]" title={story.title}>{story.title}</p></td>
                      <td className="px-4 py-2.5"><span className="ui-status" style={statusChipStyle(story.status)}>{story.status}</span></td>
                      <td className="px-4 py-2.5"><span className="ui-status" style={priorityChipStyle(story.priority)}>{story.priority}</span></td>
                    </tr>
                  })}
                  {isLoadingStories && <tr><td colSpan={5} className="h-[260px] px-4 text-center text-sm text-[#667085]">Loading user stories…</td></tr>}
                  {!isLoadingStories && filteredSortedStories.length === 0 && <tr><td colSpan={5} className="h-[260px] px-4 text-center text-sm text-[#667085]">{stories.length === 0 ? 'No user stories available. Refresh the catalog to load the latest data.' : 'No user stories match your search.'}</td></tr>}
                </tbody>
              </table>
              </div>

              <div className="mt-auto flex shrink-0 items-center justify-between gap-3 border-t border-[#eaecf0] bg-[#fbfcff] px-4 py-2.5">
                <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStoriesPage((prev) => Math.max(1, prev - 1))}
                  disabled={currentStoriesPage === 1}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40"
                  style={{ background: '#eef3fb', color: '#445267' }}
                >
                  Prev
                </button>
                <span className="text-xs font-semibold" style={{ color: '#5b6b7f' }}>
                  Page {currentStoriesPage} of {storiesPageCount}
                </span>
                <button
                  type="button"
                  onClick={() => setStoriesPage((prev) => Math.min(storiesPageCount, prev + 1))}
                  disabled={currentStoriesPage === storiesPageCount}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40"
                  style={{ background: '#eef3fb', color: '#445267' }}
                >
                  Next
                </button>
                </div>
                <button type="button" onClick={() => void fetchLinkedCases()} disabled={selectedStoryKeys.length === 0 || isFetchingCases} className="explore-btn-primary disabled:opacity-45 disabled:shadow-none">{isFetchingCases ? 'Fetching…' : 'Fetch linked cases'}</button>
              </div>
            </div>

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
          </div>
        )}

        {step === 'cases' && (
          <div className="flex min-h-0 flex-1 overflow-hidden px-1 pb-1">
            <CaseList
              title={existingCases.length > 0 ? `${existingCases.length} linked test case${existingCases.length === 1 ? '' : 's'}` : `No linked test cases for ${selectedStoryKeys.join(', ') || 'the selected stories'}`}
              cases={allCases}
              selectedIds={selectedCaseIds}
              onToggle={setSelectedCaseIds}
              onEdit={setEditingCase}
              onUpdateJira={(tc) => void syncCasesToJira([tc], 'single')}
              updatingJiraId={updatingJiraId}
              isLoading={isFetchingCases || isGeneratingCases}
              headerAction={<div className="flex items-center gap-2"><button type="button" onClick={() => setShowStoryContext(true)} disabled={storyContexts.length === 0} className="inline-flex h-8 items-center gap-2 rounded-lg border border-[#c9dafa] bg-[#eaf1ff] px-3 text-xs font-semibold text-[#205dae] disabled:opacity-45"><JsonFileIcon /> View story JSON</button><button onClick={() => void syncGeneratedCasesToJira()} disabled={generatedCases.filter((tc) => !tc.jira_synced).length === 0 || isSyncingCases} className="grid size-9 shrink-0 place-items-center text-[#205dae] hover:text-[#1a4f97] disabled:opacity-40" title={isSyncingCases ? 'Syncing test cases with Jira' : 'Sync generated test cases with Jira'} aria-label="Sync generated test cases with Jira"><JiraMarkIcon size={26} /></button></div>}
              footerActions={<>
                <label className="flex shrink-0 items-center gap-2 text-xs font-medium text-[#475467]">Count of test cases<input type="number" min={1} max={20} value={testCaseCountPerStory} onChange={(e) => { const value = Number(e.target.value); if (Number.isFinite(value)) setTestCaseCountPerStory(Math.max(1, Math.min(20, Math.floor(value)))) }} className="ui-field h-8 w-14 px-2 text-sm outline-none" /></label>
                <input value={testCaseGenerationInstruction} onChange={(event) => setTestCaseGenerationInstruction(event.target.value)} placeholder="Instructions to generate test cases (optional)" className="ui-field h-9 min-w-[160px] flex-1 px-3 text-xs font-medium outline-none" style={{ fontFamily: 'var(--font-body)' }} />
                <button onClick={() => void generateNewCases()} disabled={isGeneratingCases} className="explore-btn-primary h-9 shrink-0 disabled:opacity-50">{isGeneratingCases ? 'Generating…' : `Generate ${testCaseCountPerStory} test cases`}</button>
                <button onClick={() => setStep('scripts')} disabled={selectedCaseIds.length === 0} className="explore-btn-primary ml-auto h-9 shrink-0 disabled:opacity-45">Continue to scripts ({selectedCaseIds.length})</button>
              </>}
            />
          </div>
        )}

        {(step === 'scripts' || step === 'script-options') && (
          <div className="flex flex-col flex-1 min-h-0">
          <div className="px-1 pb-4 space-y-4 flex-1 min-h-0 overflow-visible">
            <div className="ui-surface-soft flex flex-wrap items-center gap-3 p-3">
              <div className="flex min-w-0 items-center gap-2">
                <p className="shrink-0 text-[10px] font-bold uppercase tracking-[0.08em] text-[#667085]">Platform</p>
                <div className="flex items-center gap-1.5">
                  {(['web', 'android', 'ios'] as ExplorePlatform[]).map((option) => (
                    <button
                      key={option}
                      onClick={() => setPlatform(option)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold"
                      style={{
                        borderColor: platform === option ? '#205dae' : '#d7e1f0',
                        background: platform === option ? '#eef5ff' : '#ffffff',
                        color: platform === option ? '#205dae' : '#445267',
                      }}
                    >
                      <PlatformOptionIcon platform={option} />{option === 'web' ? 'Web' : option === 'android' ? 'Android' : 'iOS'}
                    </button>
                  ))}
                </div>
              </div>
              <span className="hidden h-8 w-px bg-[#dce4ef] sm:block" />
              <div className="flex min-w-0 items-center gap-2">
                <p className="shrink-0 text-[10px] font-bold uppercase tracking-[0.08em] text-[#667085]">Language</p>
                <div className="flex items-center gap-1.5">
                  {(['playwright-typescript', 'playwright-python'] as ScriptLanguage[]).map((option) => (
                    <label
                      key={option}
                      className="flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold cursor-pointer"
                      style={{
                        borderColor: language === option ? '#205dae' : '#d7e1f0',
                        background: language === option ? '#eef5ff' : '#ffffff',
                        color: '#1a1c1e',
                      }}
                    >
                      <input className="sr-only"
                        type="radio"
                        checked={language === option}
                        onChange={() => setLanguage(option)}
                      />
                      <LanguageOptionIcon language={option} />{option === 'playwright-typescript' ? 'TypeScript' : 'Python'}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="ui-table-shell">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3" style={{ borderColor: '#e4ebf5', background: '#f9fbff' }}>
                  <div>
                    <p className="text-sm font-bold" style={{ color: '#1a1c1e' }}>{isGeneratingScripts ? 'Generating scripts' : 'Scripts found'}</p>
                    <p className="mt-0.5 text-xs" style={{ color: '#6a7382' }}>
                      {isGeneratingScripts
                        ? 'Generating scripts…'
                        : scripts.length > 0
                          ? `${scripts.length} script${scripts.length === 1 ? '' : 's'} ready. Select scripts to execute together.`
                          : selectedCaseIds.length > 0
                            ? 'No scripts found for the selected test case IDs.'
                            : 'Select test cases to view or generate scripts.'}
                    </p>
                  </div>
                  <span className="rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em]" style={{ background: '#eef5ff', color: '#205dae' }}>
                    {selectedScriptIds.length} selected
                  </span>
                </div>
                <div className="grid min-w-[760px] grid-cols-[52px_minmax(280px,1fr)_110px_190px] items-center gap-x-4 border-b border-[#dfe5ee] bg-[#f8faff] px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-[#667085]"><span className="text-center">Select</span><span>Test case / script</span><span>Status</span><span className="text-right">Actions</span></div>
                <div className="divide-y divide-[#eaecf0]">
                  {!isGeneratingScripts && scripts.length === 0 && (
                    <div className="grid min-w-[760px] place-items-center bg-white px-6 py-16 text-center">
                      <div className="max-w-sm">
                        <span className="mx-auto grid size-11 place-items-center rounded-xl bg-[#f0f4fa] text-[#8a98ab]"><JsonFileIcon /></span>
                        <p className="mt-3 text-sm font-bold text-[#344054]">{selectedCaseIds.length > 0 ? 'No scripts found' : 'No test cases selected'}</p>
                        <p className="mt-1 text-xs leading-5 text-[#667085]">
                          {selectedCaseIds.length > 0
                            ? 'No script found for the selected test case IDs. Generate scripts or adjust platform and language selections.'
                            : 'Select one or more test cases to view generated scripts for this platform and language.'}
                        </p>
                      </div>
                    </div>
                  )}
                  {pagedScripts.map((script) => {
                    const selected = !script.isLoading && selectedScriptIds.includes(script.id)
                    const state = runStatusByScript[script.id] ?? 'queued'
                    return (
                      <div key={script.id} className={`grid min-w-[760px] grid-cols-[52px_minmax(280px,1fr)_110px_190px] items-center gap-x-4 px-4 py-3 transition-colors ${selected ? 'bg-[#e8f8ef] shadow-[inset_3px_0_0_#22a06b]' : 'bg-white hover:bg-[#f8faff]'}`}>
                        <input
                          type="checkbox"
                          aria-label={`Select ${script.testCaseId}`}
                          checked={selected}
                          disabled={script.isLoading}
                          onChange={() => setSelectedScriptIds((prev) => selected ? prev.filter((id) => id !== script.id) : [...prev, script.id])}
                          className="mx-auto size-4 accent-[#22a06b]"
                        />
                        {script.isLoading ? <>
                          <div className="animate-pulse pr-3"><span className="block h-4 w-28 rounded bg-[#dfe7f2]" /><span className="mt-2 block h-3 w-3/4 rounded bg-[#edf1f6]" /></div>
                          <span className="h-6 w-[82px] animate-pulse rounded-full bg-[#dbe8f8]" />
                          <div className="flex justify-end gap-2.5"><span className="h-8 w-16 animate-pulse rounded-lg bg-[#e5ebf5]" /><span className="h-8 w-20 animate-pulse rounded-lg bg-[#dbe8f8]" /></div>
                        </> : <>
                        <div className="min-w-0 pr-3">
                          <p className="truncate text-sm font-semibold" style={{ color: '#1a1c1e' }}>{script.testCaseId}</p>
                          <p className="mt-0.5 truncate text-[11px]" style={{ color: '#6a7382' }}>
                            {scriptFileLabel(script)} · {languageLabel(script.language)} · {script.platform.toUpperCase()}
                          </p>
                        </div>
                        <span className="inline-flex w-fit min-w-[78px] justify-center rounded-full px-2.5 py-1 text-[10px] font-semibold" style={statusTone(state)}>{state.toUpperCase()}</span>
                        <div className="flex items-center justify-end gap-2.5">
                          <button
                            type="button"
                            disabled={script.isLoading}
                            onClick={() => setEditingScript(script)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold disabled:opacity-40"
                            style={{ borderColor: '#d7e1f0', color: '#445267', background: '#fff' }}
                          >
                            <ViewIcon /> View
                          </button>
                          <button
                            type="button"
                            disabled={script.isLoading || isStartingExecution}
                            onClick={() => void startExecution([script])}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-white disabled:opacity-40"
                            style={{ background: '#205dae' }}
                          >
                            <PlayIcon /> Execute
                          </button>
                        </div>
                        </>}
                      </div>
                    )
                  })}
                </div>
                {scripts.length > SCRIPTS_PAGE_SIZE && (
                  <div className="flex items-center justify-end gap-2 border-t px-4 py-3" style={{ borderColor: '#e4ebf5', background: '#f9fbff' }}>
                    <button
                      type="button"
                      onClick={() => setScriptsPage((prev) => Math.max(1, prev - 1))}
                      disabled={currentScriptsPage === 1}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40"
                      style={{ background: '#eef3fb', color: '#445267' }}
                    >
                      Prev
                    </button>
                    <span className="text-xs font-semibold" style={{ color: '#5b6b7f' }}>
                      Page {currentScriptsPage} of {scriptsPageCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setScriptsPage((prev) => Math.min(scriptsPageCount, prev + 1))}
                      disabled={currentScriptsPage === scriptsPageCount}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40"
                      style={{ background: '#eef3fb', color: '#445267' }}
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            </div>
          <div className="mx-1 flex shrink-0 items-center gap-2 rounded-2xl border border-[#dce4ef] bg-white p-2.5 shadow-[0_6px_20px_rgba(30,42,70,0.07)]">
            <input value={scriptGenerationInstruction} onChange={(event) => setScriptGenerationInstruction(event.target.value)} placeholder="Instructions to generate the scripts (optional)" className="ui-field h-10 min-w-0 flex-1 px-3 text-sm font-medium outline-none" style={{ fontFamily: 'var(--font-body)' }} />
            {scriptsReady && <button type="button" onClick={() => void generateScriptsNow(false, true)} disabled={!scriptGenerationInstruction.trim() || isGeneratingScripts || selectedCaseIds.length === 0 || Boolean(executionId && !resultSummary)} className="h-10 shrink-0 rounded-xl border border-[#c9dafa] bg-[#eaf1ff] px-4 text-xs font-semibold text-[#205dae] disabled:opacity-45">Apply instructions</button>}
            <button type="button" onClick={() => { if (!scriptsReady) void generateScriptsNow(); else void startExecution() }} disabled={!scriptsReady ? selectedCaseIds.length === 0 || isGeneratingScripts : selectedScriptIds.length === 0 || isStartingExecution || scripts.some((script) => script.isLoading) || Boolean(executionId && !resultSummary)} className="explore-btn-primary h-10 shrink-0 disabled:opacity-45">{!scriptsReady ? (isGeneratingScripts ? 'Generating scripts…' : 'Generate scripts') : (isStartingExecution ? 'Starting…' : `Execute selected (${selectedScriptIds.length})`)}</button>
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
              <div className="space-y-4">
                <div className="ux-card-grid execution-metrics grid-cols-2 md:grid-cols-4">
                  <div className="rounded-xl border px-4 py-3">
                    <p className="text-[11px] uppercase font-semibold" style={{ color: '#6a7382' }}>Total</p>
                    <p className="text-lg font-bold" style={{ color: '#1a1c1e' }}>{selectedScripts.length}</p>
                  </div>
                  <div className="rounded-xl border px-4 py-3">
                    <p className="text-[11px] uppercase font-semibold" style={{ color: '#6a7382' }}>Running</p>
                    <p className="text-lg font-bold" style={{ color: '#205dae' }}>{activeCount}</p>
                  </div>
                  <div className="rounded-xl border px-4 py-3">
                    <p className="text-[11px] uppercase font-semibold" style={{ color: '#6a7382' }}>Passed</p>
                    <p className="text-lg font-bold" style={{ color: '#1f8f2f' }}>{passCount}</p>
                  </div>
                  <div className="rounded-xl border px-4 py-3">
                    <p className="text-[11px] uppercase font-semibold" style={{ color: '#6a7382' }}>Failed</p>
                    <p className="text-lg font-bold" style={{ color: '#ba1a1a' }}>{failCount}</p>
                  </div>
                </div>

                <ChromeExecutionScreen
                  screencastSrc={screencastSrc}
                  screencastConnected={screencastConnected}
                  executionId={executionId}
                  progressLabel={`Executing ${Math.min(completedCount + (activeCount > 0 ? 1 : 0), selectedScripts.length)} of ${selectedScripts.length}`}
                  addressHint={
                    executionLogs.find((line) => /amazon\.in/i.test(line))?.match(/https?:\/\/[^\s)]+/i)?.[0]
                      ?? 'https://www.amazon.in/'
                  }
                />

                <div className="ux-card-grid grid-cols-1 xl:grid-cols-2">
                  <div className="ui-surface p-4">
                    <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>Execution Queue</p>
                    <div className="mt-3 space-y-2">
                      {pagedExecutionQueue.map((script) => {
                        const state = runStatusByScript[script.id] ?? 'queued'
                        return (
                          <div key={script.id} className="flex items-center justify-between rounded-md px-3 py-2" style={{ background: '#f9fbff' }}>
                            <span className="text-xs" style={{ color: '#334157' }}>{script.testCaseId}</span>
                            <span className="text-[11px] font-semibold px-2 py-1 rounded-full" style={{
                              background: state === 'passed' ? 'rgba(46,173,51,0.14)' : state === 'failed' ? 'rgba(186,26,26,0.12)' : state === 'running' ? 'rgba(32,93,174,0.14)' : 'rgba(74,82,98,0.14)',
                              color: state === 'passed' ? '#1f8f2f' : state === 'failed' ? '#ba1a1a' : state === 'running' ? '#205dae' : '#4f5967',
                            }}>
                              {state.toUpperCase()}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                    {selectedScripts.length > EXEC_QUEUE_PAGE_SIZE && (
                      <div className="mt-3 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setExecutionQueuePage((prev) => Math.max(1, prev - 1))}
                          disabled={currentExecutionQueuePage === 1}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40"
                          style={{ background: '#eef3fb', color: '#445267' }}
                        >
                          Prev
                        </button>
                        <span className="text-xs font-semibold" style={{ color: '#5b6b7f' }}>
                          Page {currentExecutionQueuePage} of {executionQueuePageCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => setExecutionQueuePage((prev) => Math.min(executionQueuePageCount, prev + 1))}
                          disabled={currentExecutionQueuePage === executionQueuePageCount}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40"
                          style={{ background: '#eef3fb', color: '#445267' }}
                        >
                          Next
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="ui-surface p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>Execution Logs</p>
                      <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: '#6c7686' }}>
                        {executionLogs.length} lines
                      </span>
                    </div>
                    <pre className="mt-3 rounded-md p-3 text-[11px] overflow-x-auto leading-relaxed" style={{ background: '#0f172a', color: '#dbeafe', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>
                      {executionLogs.length > 0 ? pagedExecutionLogs.join('\n') : 'Waiting for Playwright output…'}
                    </pre>
                    {executionLogs.length > EXEC_LOGS_PAGE_SIZE && (
                      <div className="mt-3 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setExecutionLogsPage((prev) => Math.max(1, prev - 1))}
                          disabled={currentExecutionLogsPage === 1}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40"
                          style={{ background: '#eef3fb', color: '#445267' }}
                        >
                          Prev
                        </button>
                        <span className="text-xs font-semibold" style={{ color: '#5b6b7f' }}>
                          Page {currentExecutionLogsPage} of {executionLogsPageCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => setExecutionLogsPage((prev) => Math.min(executionLogsPageCount, prev + 1))}
                          disabled={currentExecutionLogsPage === executionLogsPageCount}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40"
                          style={{ background: '#eef3fb', color: '#445267' }}
                        >
                          Next
                        </button>
                      </div>
                    )}
                  </div>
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

          <WorkflowActionBar
              primaryLabel={resultSummary ? 'View report' : 'Running…'}
              onPrimary={() => {
                if (!executionId) return
                if (resultSummary) {
                  window.open('/api/executions/' + executionId + '/report?format=html', '_blank', 'noopener,noreferrer')
                }
              }}
              primaryDisabled={!resultSummary || !executionId}
              secondaryLabel={resultSummary ? 'Download PDF' : undefined}
              onSecondary={resultSummary && executionId ? () => {
                window.open('/api/executions/' + executionId + '/report?format=pdf&download=1', '_blank', 'noopener,noreferrer')
              } : undefined}
              hint={resultSummary ? undefined : 'Live run in progress'}
            />
          </div>
        )}

        {step === 'results' && (
          <div className="flex flex-col flex-1 min-h-0">
          <div className="px-1 pb-4 space-y-4 flex-1 min-h-0 overflow-visible">
            <div className="ux-card-grid execution-metrics grid-cols-2 md:grid-cols-4">
              <div className="rounded-lg border px-3 py-2" style={{ borderColor: '#d7e1f0', background: '#fff' }}>
                <p className="text-[11px] uppercase font-semibold" style={{ color: '#6a7382' }}>Total</p>
                <p className="text-lg font-bold" style={{ color: '#1a1c1e' }}>{selectedScripts.length}</p>
              </div>
              <div className="rounded-lg border px-3 py-2" style={{ borderColor: '#d7e1f0', background: '#fff' }}>
                <p className="text-[11px] uppercase font-semibold" style={{ color: '#6a7382' }}>Passed</p>
                <p className="text-lg font-bold" style={{ color: '#1f8f2f' }}>{passCount}</p>
              </div>
              <div className="rounded-lg border px-3 py-2" style={{ borderColor: '#d7e1f0', background: '#fff' }}>
                <p className="text-[11px] uppercase font-semibold" style={{ color: '#6a7382' }}>Failed</p>
                <p className="text-lg font-bold" style={{ color: '#ba1a1a' }}>{failCount}</p>
              </div>
              <div className="rounded-lg border px-3 py-2" style={{ borderColor: '#d7e1f0', background: '#fff' }}>
                <p className="text-[11px] uppercase font-semibold" style={{ color: '#6a7382' }}>Logs</p>
                <p className="text-lg font-bold" style={{ color: '#205dae' }}>{executionLogs.length}</p>
              </div>
            </div>

            <div className="rounded-lg border p-4" style={{ borderColor: '#d7e1f0', background: 'linear-gradient(135deg, #f7fbfa 0%, #f9fbff 55%, #fff8ef 100%)' }}>
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div>
                  <p className="text-lg font-bold" style={{ color: '#1a1c1e' }}>Execution Results</p>
                  <p className="text-sm mt-1" style={{ color: '#5e6674' }}>
                    Completed execution for {selectedScripts.length} script(s). Open the evidence report for stories, cases, screenshots, and a downloadable PDF.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ background: 'rgba(46,173,51,0.14)', color: '#1f8f2f' }}>
                    Passed: {passCount}
                  </span>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ background: 'rgba(186,26,26,0.12)', color: '#ba1a1a' }}>
                    Failed: {failCount}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border overflow-hidden" style={{ borderColor: '#cfe0d9', background: '#0f3d3a' }}>
              <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-white">QA Execution Report</p>
                  <p className="text-xs mt-0.5" style={{ color: 'rgba(248,255,252,0.75)' }}>
                    Stories · test cases · results · screenshots · logs · PDF export
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!executionId}
                    onClick={() => {
                      if (!executionId) return
                      window.open(`/api/executions/${executionId}/report?format=html`, '_blank', 'noopener,noreferrer')
                    }}
                    className="px-3 py-2 rounded-lg text-xs font-semibold disabled:opacity-50"
                    style={{ background: '#fff', color: '#115e59' }}
                  >
                    View report
                  </button>
                  <button
                    type="button"
                    disabled={!executionId}
                    onClick={() => {
                      if (!executionId) return
                      window.open(`/api/executions/${executionId}/report?format=pdf&download=1`, '_blank', 'noopener,noreferrer')
                    }}
                    className="px-3 py-2 rounded-lg text-xs font-semibold text-white disabled:opacity-50"
                    style={{ background: '#0f766e' }}
                  >
                    Download PDF
                  </button>
                  <a
                    href={executionId ? `/api/executions/${executionId}/report?format=html&download=1` : undefined}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold ${!executionId ? 'pointer-events-none opacity-50' : ''}`}
                    style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', textDecoration: 'none' }}
                    download={executionId ? `qa-report-${executionId}.html` : undefined}
                  >
                    Download HTML
                  </a>
                </div>
              </div>
              {executionId && (
                <iframe
                  title="Execution report preview"
                  src={`/api/executions/${executionId}/report?format=html`}
                  className="w-full bg-white"
                  style={{ height: 520, border: 0, borderTop: '1px solid rgba(255,255,255,0.12)' }}
                />
              )}
            </div>

            <div className="rounded-lg border p-4" style={{ borderColor: '#d7e1f0' }}>
              <p className="text-sm font-semibold" style={{ color: '#1a1c1e' }}>Execution Summary</p>
              <ul className="mt-2 text-sm space-y-1" style={{ color: '#4f5a6b' }}>
                <li>Stories selected: {selectedStoryKeys.join(', ') || '—'}</li>
                <li>Test cases selected: {selectedCaseIds.length}</li>
                <li>Platform: {platform.toUpperCase()}</li>
                <li>Language: {languageLabel(language)}</li>
                <li>Script files: {selectedScripts.map((script) => script.fileName || `${script.testCaseId.replace(/[^a-zA-Z0-9_-]/g, '_')}.spec.ts`).join(', ') || '—'}</li>
                <li>Execution ID: {executionId ?? '-'}</li>
              </ul>
              <p className="text-xs mt-3" style={{ color: '#6c7686' }}>
                Tip: Use the report header buttons above to open the report, export PDF, or download HTML.
              </p>
            </div>

          </div>
          <div className="px-4 pb-3">
            <button
              onClick={() => setStep('stories')}
              className="w-full rounded-xl bg-[linear-gradient(110deg,#205dae,#7459dd)] px-4 py-3 text-sm font-bold text-white shadow-[0_8px_18px_rgba(74,90,210,0.22)] hover:brightness-105"
            >
              Start new exploration
            </button>
          </div>
          </div>
        )}
        </div>

      </div>

      {editingCase && (
        <EditTestCaseModal
          testCase={editingCase}
          updatingJira={updatingJiraId === editingCase.id}
          onClose={() => setEditingCase(null)}
          onSave={(next) => {
            upsertTestCase({ ...next, jira_synced: false })
            setActionSuccess(`Saved local edits to ${next.id}. Click Update to Jira to push changes.`)
            setEditingCase(null)
          }}
          onUpdateJira={(next) => {
            upsertTestCase({ ...next, jira_synced: false })
            void syncCasesToJira([{ ...next, jira_synced: false }], 'single')
          }}
        />
      )}

      {showStoryContext && (
        <div className="ui-modal-backdrop fixed inset-0 z-[110] grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="story-json-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowStoryContext(false) }}>
          <div className="flex max-h-[82vh] w-full max-w-4xl flex-col overflow-hidden rounded-[20px] border border-[#dce4ef] bg-white shadow-[0_24px_70px_rgba(30,42,70,0.24)]">
            <div className="flex shrink-0 items-center justify-between border-b border-[#e7ebf2] bg-[#f7f9fc] px-5 py-4"><div><h4 id="story-json-title" className="text-base font-bold text-[#152033]">User story context</h4><p className="mt-1 text-xs text-[#667085]">JSON reference used to prepare linked and generated test cases.</p></div><button type="button" onClick={() => setShowStoryContext(false)} className="grid size-9 place-items-center rounded-lg border border-[#d7deea] bg-white text-xl leading-none text-[#667085] hover:bg-[#f2f5f9]" aria-label="Close story context">×</button></div>
            <LightCodeViewer code={JSON.stringify(storyContexts, null, 2)} language="json" className="min-h-0 flex-1" />
          </div>
        </div>
      )}

      {showExecutionModal && executionId && (
        <div className="ui-modal-backdrop fixed inset-0 z-[115] grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="script-execution-title">
          <div className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-[20px] border border-[#dce4ef] bg-white shadow-[0_24px_70px_rgba(30,42,70,0.28)]">
            <div className="flex shrink-0 items-center justify-between border-b border-[#e7ebf2] px-5 py-4"><div><div className="flex items-center gap-2"><h4 id="script-execution-title" className="text-base font-bold text-[#152033]">Live script execution</h4><span className={`ui-status ${resultSummary ? 'bg-[#e5f6ec] text-[#16845b]' : 'bg-[#eaf1ff] text-[#205dae]'}`}>{resultSummary ? 'COMPLETED' : 'RUNNING'}</span></div><p className="mt-1 text-xs text-[#667085]">{resultSummary ? 'All scripts completed · opening Results shortly' : `Shared Chrome session · ${completedCount} of ${selectedScripts.length} completed`}</p></div><button type="button" onClick={() => { setShowExecutionModal(false); if (resultSummary) setStep('results') }} className="grid size-9 place-items-center rounded-lg border border-[#d7deea] bg-white text-xl leading-none text-[#667085] hover:bg-[#f2f5f9]" aria-label="Close live execution">×</button></div>
            <div className="min-h-0 overflow-auto p-4"><ChromeExecutionScreen screencastSrc={screencastSrc} screencastConnected={screencastConnected} executionId={executionId} completed={Boolean(resultSummary)} progressLabel={resultSummary ? 'Execution completed' : `Executing ${Math.min(completedCount + (activeCount > 0 ? 1 : 0), selectedScripts.length)} of ${selectedScripts.length}`} addressHint={executionLogs.find((line) => /amazon\.in/i.test(line))?.match(/https?:\/\/[^\s)]+/i)?.[0] ?? 'https://www.amazon.in/'} /></div>
          </div>
        </div>
      )}

      {editingScript && (
        <EditScriptModal
          script={editingScript}
          onClose={() => setEditingScript(null)}
          onSave={(next) => {
            setScripts((prev) => prev.map((s) => (s.id === next.id ? next : s)))
            setActionSuccess(`Saved edits to script ${next.testCaseId}.`)
            setEditingScript(null)
          }}
        />
      )}
    </section>
  )
}

function CaseList({
  title,
  cases,
  selectedIds,
  onToggle,
  onEdit,
  onUpdateJira,
  updatingJiraId,
  isLoading = false,
  headerAction,
  footerActions,
}: {
  title: string
  cases: ExploreTestCase[]
  selectedIds: string[]
  onToggle: (ids: string[]) => void
  onEdit: (tc: ExploreTestCase) => void
  onUpdateJira: (tc: ExploreTestCase) => void
  updatingJiraId: string | null
  isLoading?: boolean
  headerAction?: ReactNode
  footerActions?: ReactNode
}) {
  const CASES_PAGE_SIZE = 8
  const [expandedIds, setExpandedIds] = useState<string[]>([])
  const [casePage, setCasePage] = useState(1)
  const [caseSortKey, setCaseSortKey] = useState<'id' | 'story' | 'title' | 'type'>('id')

  const casePageCount = Math.max(1, Math.ceil(cases.length / CASES_PAGE_SIZE))
  const currentCasePage = Math.min(casePage, casePageCount)
  const sortedCases = useMemo(() => [...cases].sort((left, right) => {
    const leftValue = caseSortKey === 'id' ? displayLinkedCaseId(left) : caseSortKey === 'story' ? left.story_key : caseSortKey === 'title' ? left.title : left.existing ? 'Existing' : 'New'
    const rightValue = caseSortKey === 'id' ? displayLinkedCaseId(right) : caseSortKey === 'story' ? right.story_key : caseSortKey === 'title' ? right.title : right.existing ? 'Existing' : 'New'
    return String(leftValue || '').localeCompare(String(rightValue || ''), undefined, { numeric: true, sensitivity: 'base' })
  }), [caseSortKey, cases])
  const pagedCases = sortedCases.slice((currentCasePage - 1) * CASES_PAGE_SIZE, currentCasePage * CASES_PAGE_SIZE)

  useEffect(() => {
    setCasePage((prev) => Math.min(prev, casePageCount))
  }, [casePageCount])

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])
  }

  return (
    <div className="ui-table-shell flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="ui-section-header flex items-center justify-between gap-3 px-4 py-3"><div><p className="text-sm font-bold text-[#152033]">{title}</p><p className="mt-0.5 text-[11px] text-[#667085]">{cases.length} test case{cases.length === 1 ? '' : 's'}</p></div>{headerAction}</div>
      <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
      <table className="w-full min-w-[900px] table-fixed border-collapse text-left">
        <thead className="sticky top-0 z-10 bg-[#f8faff]"><tr className="border-b border-[#dfe5ee]"><th className="w-14 px-4 py-3 text-center"><span className="sr-only">Select</span></th><CaseSortHeader label="Case ID" sortKey="id" activeKey={caseSortKey} onSort={setCaseSortKey} className="w-28" /><CaseSortHeader label="Story ID" sortKey="story" activeKey={caseSortKey} onSort={setCaseSortKey} className="w-28" /><CaseSortHeader label="Test case title" sortKey="title" activeKey={caseSortKey} onSort={setCaseSortKey} /><CaseSortHeader label="Type" sortKey="type" activeKey={caseSortKey} onSort={setCaseSortKey} className="w-24" /><th className="w-40 px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-[#667085]">Actions</th></tr></thead>
        <tbody>{cases.length === 0 && !isLoading && <tr><td colSpan={6} className="h-[260px] px-6 text-center"><div className="mx-auto max-w-sm"><span className="mx-auto grid size-11 place-items-center rounded-xl bg-[#f0f4fa] text-[#8a98ab]"><JsonFileIcon /></span><p className="mt-3 text-sm font-bold text-[#344054]">No test cases found</p><p className="mt-1 text-xs leading-5 text-[#667085]">Generate new test cases or return to User Stories and select another story.</p></div></td></tr>}{pagedCases.map((tc) => {
          const checked = selectedIds.includes(tc.id)
          const expanded = expandedIds.includes(tc.id)
          const isUpdating = updatingJiraId === tc.id
          const linkedCaseId = displayLinkedCaseId(tc)
          const hasLinkedCaseId = linkedCaseId !== 'Not linked'
          const nextSelectedIds = checked ? selectedIds.filter((id) => id !== tc.id) : [...selectedIds, tc.id]
          return <Fragment key={tc.id}>
            <tr onClick={() => onToggle(nextSelectedIds)} className={`cursor-pointer border-b transition-colors ${checked ? 'border-[#b7e4c7] bg-[#ecfdf3] hover:bg-[#e2f9eb]' : 'border-[#eaecf0] bg-white hover:bg-[#f8faff]'}`}>
              <td className={`border-l-[3px] px-4 py-3 text-center ${checked ? 'border-l-[#22a06b]' : 'border-l-transparent'}`}><input type="checkbox" checked={checked} onClick={(event) => event.stopPropagation()} onChange={() => onToggle(nextSelectedIds)} className="size-4 accent-[#22a06b]" /></td>
              <td className="px-4 py-3">{hasLinkedCaseId ? <span className="inline-flex rounded-lg bg-[#eaf1ff] px-2 py-1 text-xs font-bold text-[#205dae]">{linkedCaseId}</span> : <span className="inline-flex rounded-lg bg-[#f2f4f7] px-2 py-1 text-xs font-semibold text-[#667085]">Not linked</span>}</td>
              <td className="px-4 py-3"><span className="inline-flex rounded-lg bg-[#eeeaff] px-2 py-1 text-xs font-semibold text-[#6d55d8]">{tc.story_key || '—'}</span></td>
              <td className="px-4 py-3"><p className="truncate text-sm font-semibold text-[#1d2939]" title={tc.title}>{tc.title}</p>{tc.jira_key && <p className="mt-1 text-[10px] text-[#667085]">Jira {tc.jira_key} · {tc.jira_synced ? 'synced' : 'local changes'}</p>}</td>
              <td className="px-4 py-3"><span className={`ui-status ${tc.existing ? 'bg-[#eaf1ff] text-[#205dae]' : 'bg-[#dcfae6] text-[#087443]'}`}>{tc.existing ? 'Existing' : 'New'}</span></td>
              <td className="px-4 py-3"><div className="flex items-center gap-1.5"><button type="button" onClick={(event) => { event.stopPropagation(); onEdit(tc) }} title="Edit test case" className="grid size-8 place-items-center rounded-lg border border-[#c9dafa] bg-[#eaf1ff] text-[#205dae]"><EditPencilIcon /></button><button type="button" onClick={(event) => { event.stopPropagation(); toggleExpanded(tc.id) }} title={expanded ? 'Hide details' : 'View details'} className="grid size-8 place-items-center rounded-lg border border-[#d4ccfb] bg-[#f2efff] text-[#6d55d8]"><ViewIcon /></button>{!tc.jira_synced ? <button type="button" onClick={(event) => { event.stopPropagation(); onUpdateJira(tc) }} disabled={isUpdating} className="grid size-9 place-items-center text-[#205dae] hover:text-[#1a4f97] disabled:opacity-40" title={isUpdating ? 'Linking test case to Jira' : 'Link this test case to Jira'} aria-label="Link this test case to Jira"><JiraMarkIcon size={24} /></button> : <span className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#bde5ce] bg-[#e9f8ef] px-2.5 text-[10px] font-bold uppercase tracking-wide text-[#087443]"><JiraMarkIcon size={16} /> Linked</span>}</div></td>
            </tr>
            {expanded && <tr className="border-b border-[#eaecf0] bg-[#fbfcff]"><td colSpan={6} className="px-14 py-4"><p className="text-[11px] font-bold uppercase tracking-wide text-[#667085]">Description</p><div className="mt-1 text-xs leading-6 text-[#5f6979]">{tc.description?.trim() ? renderRichText(tc.description.trim()) : 'No description available for this test case.'}</div>{tc.extracted_context && <div className="mt-3 grid gap-3 rounded-xl border border-[#e1e6f0] bg-white p-3 md:grid-cols-3"><ContextList title="Preconditions" items={tc.extracted_context.preconditions} /><ContextList title="Steps" items={tc.extracted_context.steps} numbered /><ContextList title="Expected results" items={tc.extracted_context.expected_results} /></div>}</td></tr>}
          </Fragment>
        })}{isLoading && Array.from({ length: cases.length ? 1 : 3 }, (_, index) => <tr key={`case-skeleton-${index}`} className="animate-pulse border-b border-[#eaecf0] bg-white"><td className="px-4 py-4"><span className="mx-auto block size-4 rounded bg-[#dfe7f2]" /></td><td className="px-4 py-4"><span className="block h-5 w-16 rounded bg-[#dfe7f2]" /></td><td className="px-4 py-4"><span className="block h-5 w-14 rounded bg-[#e8e2fb]" /></td><td className="px-4 py-4"><span className="block h-3 w-4/5 rounded bg-[#dfe7f2]" /><span className="mt-2 block h-2.5 w-2/5 rounded bg-[#edf1f6]" /></td><td className="px-4 py-4"><span className="block h-6 w-14 rounded-full bg-[#dff3e7]" /></td><td className="px-4 py-4"><div className="flex gap-2"><span className="block size-8 rounded-lg bg-[#e5ebf5]" /><span className="block size-8 rounded-lg bg-[#ece8fb]" /></div></td></tr>)}</tbody>
      </table>
      </div>

          <div className="flex shrink-0 items-center gap-2 border-t border-[#eaecf0] bg-[#fbfcff] px-3 py-2.5">
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setCasePage((prev) => Math.max(1, prev - 1))}
              disabled={currentCasePage === 1}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40"
              style={{ background: '#eef3fb', color: '#445267' }}
            >
              Prev
            </button>
            <span className="text-xs font-semibold" style={{ color: '#5b6b7f' }}>
              Page {currentCasePage} of {casePageCount}
            </span>
            <button
              type="button"
              onClick={() => setCasePage((prev) => Math.min(casePageCount, prev + 1))}
              disabled={currentCasePage === casePageCount}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40"
              style={{ background: '#eef3fb', color: '#445267' }}
            >
              Next
            </button>
          </div>
          {footerActions && <div className="flex min-w-0 flex-1 items-center gap-2 border-l border-[#e4e9f1] pl-3">{footerActions}</div>}
          </div>
    </div>
  )
}

function EditPencilIcon() {
  return (
    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536M4 20h4l10.5-10.5a2.5 2.5 0 00-3.536-3.536L4.5 16.5 4 20z" />
    </svg>
  )
}

function BackArrowIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" /></svg>
}

function SidebarToggleIcon({ collapsed }: { collapsed: boolean }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">{collapsed ? <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" /> : <path d="m15 6-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />}</svg>
}

function RefreshIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M20 11a8.1 8.1 0 0 0-15.5-2M4 4v5h5M4 13a8.1 8.1 0 0 0 15.5 2M20 20v-5h-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
}

function StorySortHeader({ label, sortKey, activeKey, onSort, className = '' }: { label: string; sortKey: 'key' | 'title' | 'status' | 'priority'; activeKey: 'key' | 'title' | 'status' | 'priority'; onSort: (key: 'key' | 'title' | 'status' | 'priority') => void; className?: string }) {
  const active = activeKey === sortKey
  return <th className={`${className} px-4 py-3 text-left`}><button type="button" onClick={() => onSort(sortKey)} className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors ${active ? 'text-[#205dae]' : 'text-[#667085] hover:text-[#344054]'}`} title={`Sort ${label} ascending`} aria-label={`Sort ${label} ascending`}>{label}<AscendingSortIcon active={active} /></button></th>
}

function JsonFileIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z" strokeLinecap="round" strokeLinejoin="round"/><path d="M14 3v6h6M9 13c-1 0-1.5.5-1.5 1.5S7 16 6 16c1 0 1.5.5 1.5 1.5S8 19 9 19m6-6c1 0 1.5.5 1.5 1.5S17 16 18 16c-1 0-1.5.5-1.5 1.5S16 19 15 19" strokeLinecap="round" strokeLinejoin="round"/></svg>
}

export function JiraMarkIcon({ size = 22 }: { size?: number }) {
  const JiraIcon = IntegrationIcons.jira
  return <JiraIcon size={size} />
}

function PlatformOptionIcon({ platform }: { platform: ExplorePlatform }) {
  if (platform === 'web') return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14 0 18M12 3c-3 3.5-3 14 0 18"/></svg>
  if (platform === 'android') return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m8 6-2-3m10 3 2-3M5 10h14v8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-8Zm0 0a7 7 0 0 1 14 0M8 13h.01M16 13h.01" strokeLinecap="round"/></svg>
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.7 12.9c0-2.5 2.1-3.7 2.2-3.8-1.2-1.7-3-1.9-3.6-1.9-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.2 2.5-1.8 3.1-.5 7.8 1.3 10.3.9 1.2 1.9 2.6 3.2 2.5 1.3-.1 1.8-.8 3.4-.8 1.6 0 2.1.8 3.5.8 1.5 0 2.4-1.3 3.2-2.5 1-1.4 1.4-2.8 1.4-2.9-.1 0-3.3-1.3-3.3-4.2ZM14.3 5.6c.7-.9 1.2-2.1 1.1-3.3-1.1 0-2.4.7-3.2 1.6-.7.8-1.3 2-1.1 3.2 1.2.1 2.5-.6 3.2-1.5Z"/></svg>
}

function LanguageOptionIcon({ language }: { language: ScriptLanguage }) {
  if (language === 'playwright-typescript') return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="3" fill="#3178C6"/><path fill="#fff" d="M5 10.2h8.2v2H10v7H8v-7H5v-2Zm8.7 2.3c.5-1.5 1.7-2.4 3.5-2.4 1.3 0 2.3.3 3.1 1l-1.1 1.5c-.6-.4-1.2-.6-1.9-.6-.8 0-1.3.3-1.3.8 0 .6.5.8 1.7 1.3 1.9.7 3 1.5 3 3.2 0 1.8-1.4 3-3.7 3-1.5 0-2.9-.5-3.8-1.4l1.2-1.6c.8.7 1.7 1 2.6 1 1 0 1.5-.3 1.5-.9 0-.6-.5-.9-1.8-1.4-1.8-.7-2.9-1.5-2.9-3.1 0-.1 0-.3.1-.4Z"/></svg>
  return <svg width="21" height="21" viewBox="0 0 48 48" aria-hidden="true"><path fill="#0277BD" d="M24.047 5c-1.555.005-2.633.142-3.936.367-3.848.67-4.549 2.077-4.549 4.67V14h9v2H10.87c-2.636 0-4.943 1.242-5.674 4.219-.826 3.417-.863 5.557 0 9.125C5.851 32.005 7.294 34 9.931 34h3.632v-5.104c0-2.966 2.686-5.896 5.764-5.896h7.236c2.523 0 5-1.862 5-4.377v-8.586c0-2.439-1.759-4.263-4.218-4.672C27.406 5.359 25.589 4.994 24.047 5ZM19.063 9a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z"/><path fill="#FFC107" d="M23.078 43c1.555-.005 2.633-.142 3.936-.367 3.848-.67 4.549-2.077 4.549-4.67V34h-9v-2h13.693c2.636 0 4.943-1.242 5.674-4.219.826-3.417.863-5.557 0-9.125C41.274 15.995 39.831 14 37.194 14h-3.632v5.104c0 2.966-2.686 5.896-5.764 5.896h-7.236c-2.523 0-5 1.862-5 4.377v8.586c0 2.439 1.759 4.263 4.218 4.672 1.939.006 3.756.371 5.298.365Zm4.985-7a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z"/></svg>
}

function CaseSortHeader({ label, sortKey, activeKey, onSort, className = '' }: { label: string; sortKey: 'id' | 'story' | 'title' | 'type'; activeKey: 'id' | 'story' | 'title' | 'type'; onSort: (key: 'id' | 'story' | 'title' | 'type') => void; className?: string }) {
  const active = activeKey === sortKey
  return <th className={`${className} px-4 py-3 text-left`}><button type="button" onClick={() => onSort(sortKey)} className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors ${active ? 'text-[#205dae]' : 'text-[#667085] hover:text-[#344054]'}`} title={`Sort ${label} ascending`}>{label}<AscendingSortIcon active={active} /></button></th>
}

function AscendingSortIcon({ active }: { active: boolean }) {
  return <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" className={active ? 'opacity-100' : 'opacity-45'}><path d="M5 12V4m0 0L2.5 6.5M5 4l2.5 2.5M10 5h3M10 8h2.25M10 11h1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
}

function ContextList({ title, items, numbered }: { title: string; items: string[]; numbered?: boolean }) {
  return <div><p className="text-[10px] font-bold uppercase tracking-wide text-[#667085]">{title}</p>{items.length ? <ul className="mt-1.5 space-y-1 text-[11px] leading-5 text-[#5f6979]">{items.map((item, index) => <li key={`${title}-${index}`}>{numbered ? `${index + 1}.` : '•'} {renderInlineRichText(item)}</li>)}</ul> : <p className="mt-1.5 text-[11px] text-[#98a2b3]">None provided</p>}</div>
}

function EditTestCaseModal({
  testCase,
  updatingJira,
  onClose,
  onSave,
  onUpdateJira,
}: {
  testCase: ExploreTestCase
  updatingJira: boolean
  onClose: () => void
  onSave: (next: ExploreTestCase) => void
  onUpdateJira: (next: ExploreTestCase) => void
}) {
  const [title, setTitle] = useState(testCase.title)
  const [description, setDescription] = useState(testCase.description ?? '')
  const [url, setUrl] = useState(testCase.extracted_context?.url ?? '')
  const [preconditions, setPreconditions] = useState((testCase.extracted_context?.preconditions ?? []).join('\n'))
  const [steps, setSteps] = useState((testCase.extracted_context?.steps ?? []).join('\n'))
  const [expected, setExpected] = useState((testCase.extracted_context?.expected_results ?? []).join('\n'))

  function buildNext(): ExploreTestCase {
    const lines = (value: string) => value.split('\n').map((l) => l.trim()).filter(Boolean)
    return {
      ...testCase,
      title: title.trim() || testCase.title,
      description,
      jira_synced: false,
      extracted_context: {
        url: url.trim() || null,
        preconditions: lines(preconditions),
        steps: lines(steps),
        expected_results: lines(expected),
      },
    }
  }

  return (
    <div className="ui-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="ui-modal w-full max-w-2xl" style={{ maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
        <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid #e7eef8', background: '#f9fbff' }}>
          <div>
            <p className="text-sm font-bold" style={{ color: '#1a1c1e' }}>Edit test case</p>
            <p className="text-xs" style={{ color: '#6a7382' }}>{testCase.id}{testCase.jira_key ? ` · ${testCase.jira_key}` : ''}</p>
          </div>
          <button type="button" onClick={onClose} className="text-sm font-semibold" style={{ color: '#5f6979' }}>Close</button>
        </div>

        <div className="p-5 space-y-3 overflow-y-auto">
          <label className="block">
            <span className="text-xs font-semibold" style={{ color: '#5a6473' }}>Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full text-sm px-3 py-2 rounded-md outline-none" style={{ background: '#f9fbff', border: '1px solid #ccd6e6', color: '#1a1c1e' }} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold" style={{ color: '#5a6473' }}>Description</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className="mt-1 w-full text-sm px-3 py-2 rounded-md outline-none" style={{ background: '#f9fbff', border: '1px solid #ccd6e6', color: '#1a1c1e' }} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold" style={{ color: '#5a6473' }}>URL</span>
            <input value={url} onChange={(e) => setUrl(e.target.value)} className="mt-1 w-full text-sm px-3 py-2 rounded-md outline-none" style={{ background: '#f9fbff', border: '1px solid #ccd6e6', color: '#1a1c1e' }} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold" style={{ color: '#5a6473' }}>Preconditions (one per line)</span>
            <textarea value={preconditions} onChange={(e) => setPreconditions(e.target.value)} rows={3} className="mt-1 w-full text-sm px-3 py-2 rounded-md outline-none" style={{ background: '#f9fbff', border: '1px solid #ccd6e6', color: '#1a1c1e' }} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold" style={{ color: '#5a6473' }}>Steps (one per line)</span>
            <textarea value={steps} onChange={(e) => setSteps(e.target.value)} rows={5} className="mt-1 w-full text-sm px-3 py-2 rounded-md outline-none" style={{ background: '#f9fbff', border: '1px solid #ccd6e6', color: '#1a1c1e' }} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold" style={{ color: '#5a6473' }}>Expected results (one per line)</span>
            <textarea value={expected} onChange={(e) => setExpected(e.target.value)} rows={3} className="mt-1 w-full text-sm px-3 py-2 rounded-md outline-none" style={{ background: '#f9fbff', border: '1px solid #ccd6e6', color: '#1a1c1e' }} />
          </label>
        </div>

        <div className="px-5 py-4 flex flex-wrap justify-end gap-2" style={{ borderTop: '1px solid #e7eef8' }}>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-semibold" style={{ background: '#eef3fb', color: '#445267' }}>
            Cancel
          </button>
          <button type="button" onClick={() => onSave(buildNext())} className="px-4 py-2 rounded-lg text-sm font-semibold" style={{ background: 'rgba(32,93,174,0.12)', color: '#205dae' }}>
            Save locally
          </button>
          <button
            type="button"
            disabled={updatingJira}
            onClick={() => onUpdateJira(buildNext())}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
            style={{ background: '#205dae' }}
          >
            {updatingJira ? 'Updating Jira…' : 'Update to Jira'}
          </button>
        </div>
      </div>
    </div>
  )
}

function EditScriptModal({
  script,
  onClose,
  onSave,
}: {
  script: GeneratedScript
  onClose: () => void
  onSave: (next: GeneratedScript) => void
}) {
  const [code, setCode] = useState(script.code)
  const [isEditing, setIsEditing] = useState(false)

  return (
    <div className="ui-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="ui-modal w-full max-w-3xl" style={{ maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
        <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid #e7eef8', background: '#f9fbff' }}>
          <div>
            <p className="text-sm font-bold" style={{ color: '#1a1c1e' }}>Edit script</p>
            <p className="text-xs" style={{ color: '#6a7382' }}>{script.testCaseId} · {languageLabel(script.language)}</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setIsEditing((current) => !current)} className="rounded-lg border px-3 py-1.5 text-xs font-semibold" style={{ borderColor: '#ccd6e6', background: '#fff', color: '#205dae' }}>{isEditing ? 'Preview' : 'Edit code'}</button>
            <button type="button" onClick={onClose} className="text-sm font-semibold" style={{ color: '#5f6979' }}>Close</button>
          </div>
        </div>
        <div className="m-4 flex-1 overflow-hidden rounded-lg border" style={{ borderColor: '#d0d7de' }}>
          {isEditing ? (
            <textarea value={code} onChange={(e) => setCode(e.target.value)} className="h-[55vh] w-full resize-none bg-white px-4 py-3 font-mono text-[12px] leading-6 text-[#24292f] outline-none" />
          ) : (
            <LightCodeViewer code={code} language={script.language} maxHeight="55vh" />
          )}
        </div>
        <div className="px-5 py-4 flex justify-end gap-2" style={{ borderTop: '1px solid #e7eef8' }}>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-semibold" style={{ background: '#eef3fb', color: '#445267' }}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSave({ ...script, code })}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
            style={{ background: '#205dae' }}
          >
            Save script
          </button>
        </div>
      </div>
    </div>
  )
}

function statusChipStyle(status?: string): CSSProperties {
  const s = (status || '').toLowerCase()
  if (s.includes('progress') || s.includes('doing')) {
    return { background: '#eaf1ff', color: '#0b4ea0' }
  }
  if (s.includes('done') || s.includes('complete') || s.includes('closed')) {
    return { background: '#e8f8ef', color: '#0f6b3d' }
  }
  if (s.includes('block') || s.includes('imped')) {
    return { background: '#ffecec', color: '#9b1c1c' }
  }
  return { background: '#f1f5f9', color: '#475569' }
}

function priorityChipStyle(priority?: string): CSSProperties {
  const p = (priority || '').toLowerCase()
  if (p.includes('highest') || p === 'critical') {
    return { background: '#ffe4e6', color: '#9f1239' }
  }
  if (p.includes('high')) {
    return { background: '#ffedd5', color: '#c2410c' }
  }
  if (p.includes('low')) {
    return { background: '#ecfdf5', color: '#047857' }
  }
  return { background: '#fef9c3', color: '#a16207' }
}

function displayLinkedCaseId(testCase: ExploreTestCase): string {
  if (testCase.jira_key) return testCase.jira_key
  if (testCase.existing && testCase.id) return testCase.id
  if (testCase.jira_synced && testCase.id) return testCase.id
  return 'Not linked'
}

function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M4 2.8v8.4c0 .5.6.8 1 .5l6-4.2c.4-.3.4-.9 0-1.1L5 2.3c-.4-.3-1 .1-1 .5Z" fill="currentColor" />
    </svg>
  )
}

function ViewIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M7 3C4 3 1.8 5.2 1 7c.8 1.8 3 4 6 4s5.2-2.2 6-4c-.8-1.8-3-4-6-4Zm0 6.2A2.2 2.2 0 1 1 7 4.8a2.2 2.2 0 0 1 0 4.4Z" fill="currentColor" />
    </svg>
  )
}

function WorkflowTabs({ current, casesAvailable, scriptsAvailable, resultsAvailable, progress, onNavigate }: { current: 'stories' | 'cases' | 'scripts' | 'results'; casesAvailable: boolean; scriptsAvailable: boolean; resultsAvailable: boolean; progress: number; onNavigate: (step: 'stories' | 'cases' | 'scripts' | 'results') => void }) {
  const tabs: Array<{ key: 'stories' | 'cases' | 'scripts' | 'results'; label: string; available: boolean }> = [
    { key: 'stories', label: 'User Stories', available: true },
    { key: 'cases', label: 'Test Cases', available: casesAvailable },
    { key: 'scripts', label: 'Scripts', available: scriptsAvailable },
    { key: 'results', label: 'Results', available: resultsAvailable },
  ]

  const tabColor: Record<'stories' | 'cases' | 'scripts' | 'results', string> = {
    stories: '#0f9d58',
    cases: '#205dae',
    scripts: '#7a4dd8',
    results: '#cf7a00',
  }

  const complete = progress === 100
  return (
    <nav className="mb-3 px-1" aria-label="Explore workflow sections">
      <div className="pb-1">
        <div className="flex items-end">
          {tabs.map((tab) => {
            const active = current === tab.key
            const clickable = tab.available
            const showStoriesTick = tab.key === 'stories' && (current !== 'stories' || progress > 0)

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => clickable && onNavigate(tab.key)}
                disabled={!clickable}
                aria-current={active ? 'page' : undefined}
                className={`flex min-w-0 flex-1 items-center justify-center px-3 py-2 text-sm font-extrabold transition-colors ${clickable ? 'hover:brightness-110' : 'cursor-not-allowed text-[#aab3c2]'}`}
                style={clickable ? { color: active ? tabColor[tab.key] : `${tabColor[tab.key]}b8` } : undefined}
              >
                <span className="truncate">{tab.label}</span>
                {showStoriesTick && (
                  <span
                    className="ml-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full"
                    style={{
                      background: 'rgba(15,157,88,0.14)',
                      border: '1px solid rgba(15,157,88,0.32)',
                      color: '#0f9d58',
                    }}
                    aria-hidden="true"
                  >
                    <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="m3.5 8 3 3 6-6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <div className="mt-0.5 flex items-center gap-2 px-3">
          <div className="h-0.5 flex-1 rounded-full bg-[#dce4ef]">
            <div className={`h-full rounded-full transition-[width,background-color] duration-500 ${complete ? 'bg-[#22a06b]' : 'bg-[#3978d4]'}`} style={{ width: `${progress}%` }} />
          </div>
          <span className={`shrink-0 text-base font-black tracking-[-0.02em] ${complete ? 'text-[#16845b]' : 'text-[#205dae]'}`}>{progress}%</span>
        </div>
      </div>
    </nav>
  )
}

function ScopeBadge({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-[#d9e2f0] bg-white px-3 py-1 text-xs font-semibold text-[#4c5d74] shadow-[0_3px_10px_rgba(32,93,174,0.05)]">
      <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#8b98ab]">{label}</span>
      <span className="text-[#205dae]">{value}</span>
    </span>
  )
}

function WorkflowActionBar({
  backLabel = 'Back',
  onBack,
  backDisabled,
  primaryLabel,
  onPrimary,
  primaryDisabled,
  primaryBusy,
  secondaryLabel,
  onSecondary,
  secondaryDisabled,
  hint,
}: {
  backLabel?: string
  onBack?: () => void
  backDisabled?: boolean
  primaryLabel: string
  onPrimary: () => void
  primaryDisabled?: boolean
  primaryBusy?: boolean
  secondaryLabel?: string
  onSecondary?: () => void
  secondaryDisabled?: boolean
  hint?: string
}) {
  return (
    <div className={`explore-action-bar ${!primaryDisabled ? 'explore-action-bar-ready' : ''}`}>
      {hint && (
        <p className="text-[11px] mb-2 text-right sm:hidden" style={{ color: '#66758a' }}>{hint}</p>
      )}
      <div className={`flex flex-wrap items-center gap-2 ${onBack ? 'justify-between' : 'justify-end'}`}>
        {onBack && (
          <div>
            <button
              type="button"
              onClick={onBack}
              disabled={backDisabled}
              className="ui-back-button disabled:opacity-50"
              aria-label={backLabel}
              title={backLabel}
            >
              <BackArrowIcon />
            </button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 justify-end">
          {hint && (
            <span className="hidden sm:inline text-[11px] mr-1" style={{ color: '#66758a' }}>{hint}</span>
          )}
          {secondaryLabel && onSecondary && (
            <button
              type="button"
              onClick={onSecondary}
              disabled={secondaryDisabled}
              className="explore-btn-secondary disabled:opacity-50"
            >
              {secondaryLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onPrimary}
            disabled={primaryDisabled || primaryBusy}
            className="explore-btn-primary disabled:cursor-not-allowed"
          >
            {primaryLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

function languageLabel(language: ScriptLanguage): string {
  return language === 'playwright-python' ? 'Playwright - Python' : 'Playwright - TypeScript'
}
