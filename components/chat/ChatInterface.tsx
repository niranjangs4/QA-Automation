'use client'

import { useState, useCallback, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import {
  Message,
  WorkflowStage,
  TestCase,
  TestPlatform,
  JiraConnection,
  OrgSettings,
} from '@/lib/types'
import {
  getWelcomeMessages,
  seedConversations,
  DEFAULT_SETTINGS,
} from '@/lib/chat-engine'
import SettingsPanel from './SettingsPanel'
import WorkflowPanel from '../workflow/WorkflowPanel'
import Sidebar from './Sidebar'
import MessageList from './MessageList'
import MessageInput from './MessageInput'
import IntegrationsPanel from './IntegrationsPanel'
import { IntegrationKey } from '@/lib/integrations'

interface ConvData {
  id: string
  title: string
  timestamp: number
  preview: string
  messages: Message[]
  stage: WorkflowStage
  engine: { testCount: number; testCases: TestCase[]; platform: TestPlatform }
}

const ACTION_LABELS: Record<string, string> = {
  confirm_url: 'Yes, that URL is correct.',
  change_url: 'The URL is incorrect. Let me provide the correct one.',
  approve_tests: 'Approve the selected test cases.',
  modify_tests: 'Please modify the test cases.',
  approve_script: 'Approve the script and run all tests.',
  modify_script: 'Please modify the script.',
  approve_heal: 'Approve the healed script.',
  modify_heal: 'Please modify the healed script.',
}

function newConversation(id: string, defaultPlatform: TestPlatform): ConvData {
  return {
    id,
    title: 'New Conversation',
    timestamp: Date.now(),
    preview: 'Start by providing a Jira story key',
    messages: getWelcomeMessages(),
    stage: 'awaiting_jira',
    engine: { testCount: 3, testCases: [], platform: defaultPlatform },
  }
}

const CONN_KEY = 'qa360.connection'
const SETTINGS_KEY = 'qa360.settings'
const INTEGRATIONS_STATE_KEY = 'qa360.integrations'
const BACKEND_BASE_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8001'

type IntegrationConnectionMap = Partial<Record<IntegrationKey, {
  connected: boolean
  connectedAt: number
  accountLabel?: string
}>>

export default function ChatInterface() {
  const router = useRouter()
  const [connection, setConnection] = useState<JiraConnection | null>(null)
  const [settings, setSettings] = useState<OrgSettings>(DEFAULT_SETTINGS)
  const [integrationConnections, setIntegrationConnections] = useState<IntegrationConnectionMap>({})
  const [showSettings, setShowSettings] = useState(false)
  const [activeScreen, setActiveScreen] = useState<'chat' | 'workflow' | 'integrations'>('chat')
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [hydrated, setHydrated] = useState(false)

  const [convs, setConvs] = useState<ConvData[]>([])
  const [activeId, setActiveId] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)
  const idRef = useRef(0)

  // ── Hydrate from localStorage (connection + settings) ──────────────────────
  // Client-only read after mount; a blank frame is shown until hydrated to
  // avoid an SSR/client markup mismatch.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const c = localStorage.getItem(CONN_KEY)
      if (c) setConnection(JSON.parse(c))
      const s = localStorage.getItem(SETTINGS_KEY)
      if (s) setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(s) })
      const i = localStorage.getItem(INTEGRATIONS_STATE_KEY)
      if (i) setIntegrationConnections(JSON.parse(i))
    } catch { /* ignore */ }
    setHydrated(true)
  }, [])
  /* eslint-enable react-hooks/set-state-in-effect */

  // ── Auto-open settings when not yet connected ────────────────────────────
  useEffect(() => {
    if (hydrated && !connection) setShowSettings(true)
  }, [hydrated, connection])

  // ── Seed the first conversation once connected ─────────────────────────────
  useEffect(() => {
    if (connection && convs.length === 0) {
      const first = newConversation(`conv-${++idRef.current}`, settings.defaultPlatform)
      setConvs([first])
      setActiveId(first.id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection])

  const active = convs.find((c) => c.id === activeId)

  const patchActive = useCallback(
    (updater: (c: ConvData) => ConvData) => {
      setConvs((prev) => prev.map((c) => (c.id === activeId ? updater(c) : c)))
    },
    [activeId]
  )

  // ── Core turn runner ───────────────────────────────────────────────────────
  const runTurn = useCallback(
    async (text: string, engineOverride?: Partial<ConvData['engine']>) => {
      if (isProcessing || !active) return
      setIsProcessing(true)

      const userMsg: Message = {
        id: `msg-user-${++idRef.current}-${Date.now()}`,
        role: 'user',
        content: { type: 'text', text },
        timestamp: new Date(),
      }

      // Append user message + derive title/preview
      const engineNow = { ...active.engine, ...engineOverride }
      patchActive((c) => ({
        ...c,
        engine: engineNow,
        messages: [...c.messages, userMsg],
        title: c.title === 'New Conversation' ? deriveTitle(text) : c.title,
        timestamp: Date.now(),
      }))

      await new Promise((r) => setTimeout(r, 3000))

      const result = await runBackendTurn(text, active.stage, {
        ...engineNow,
        settings,
      })

      // Stream-flag assistant text messages
      const incoming = result.messages.map((m) =>
        m.content.type === 'text'
          ? { ...m, content: { ...m.content, streaming: true } }
          : m
      )

      patchActive((c) => {
        const merged = { ...c.engine, ...engineNow, ...(result.patch ?? {}) }
        const msgs = [...c.messages, ...incoming]
        const lastText = [...incoming].reverse().find((m) => m.content.type === 'text')?.content.text
        return {
          ...c,
          engine: merged,
          stage: result.nextStage,
          messages: msgs,
          preview: lastText ? stripMd(lastText).slice(0, 60) : c.preview,
        }
      })

      setIsProcessing(false)
    },
    [isProcessing, active, settings, patchActive]
  )

  async function runBackendTurn(
    userText: string,
    stage: WorkflowStage,
    engineState: { testCount: number; testCases: TestCase[]; platform: TestPlatform; settings: OrgSettings }
  ): Promise<{ messages: Message[]; nextStage: WorkflowStage; patch?: Partial<ConvData['engine']> }> {
    try {
      const res = await fetch(`${BACKEND_BASE_URL}/agent/turn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_text: userText,
          stage,
          engine: engineState,
        }),
      })

      if (!res.ok) {
        throw new Error(`Backend turn failed (${res.status})`)
      }

      const data = await res.json() as {
        messages?: Array<Message & { timestamp?: string }>
        nextStage: WorkflowStage
        patch?: Partial<ConvData['engine']>
      }

      const normalizedMessages: Message[] = (data.messages ?? []).map((m, idx) => ({
        ...m,
        id: m.id || `msg-backend-${idx}-${Date.now()}`,
        timestamp: m.timestamp ? new Date(m.timestamp) : new Date(),
      }))

      return {
        messages: normalizedMessages,
        nextStage: data.nextStage,
        patch: data.patch,
      }
    } catch {
      return {
        messages: [
          {
            id: `msg-backend-error-${Date.now()}`,
            role: 'assistant',
            content: {
              type: 'text',
              text: 'Unable to reach backend agent. Ensure backend_ai is running and try again.',
            },
            timestamp: new Date(),
          },
        ],
        nextStage: stage,
      }
    }
  }

  // ── Action handler (cards) ──────────────────────────────────────────────────
  const handleAction = useCallback(
    (action: string, payload?: unknown) => {
      if (!active) return
      switch (action) {
        case 'select_platform': {
          const p = payload as TestPlatform
          const label = { web: 'web', desktop: 'desktop', 'mobile-android': 'android', 'mobile-ios': 'iOS' }[p]
          runTurn(`Target the ${label} platform.`, { platform: p })
          break
        }
        case 'approve_tests': {
          const ids = (payload as string[]) ?? []
          const updated = active.engine.testCases.map((tc) => ({ ...tc, selected: ids.includes(tc.id) }))
          runTurn(`Approve and automate ${ids.length} selected test case(s).`, { testCases: updated })
          break
        }
        case 'publish_repo': {
          const { mode, value } = (payload as { mode: string; value: string }) ?? {}
          runTurn(mode === 'new' ? `Create a new repository "${value}" and publish.` : `Publish to existing repository "${value}".`)
          break
        }
        default: {
          const label = ACTION_LABELS[action]
          if (label) runTurn(label)
        }
      }
    },
    [active, runTurn]
  )

  function handleNewChat() {
    const conv = newConversation(`conv-${++idRef.current}`, settings.defaultPlatform)
    setConvs((prev) => [conv, ...prev])
    setActiveId(conv.id)
    setActiveScreen('chat')
  }

  function handleConnect(conn: JiraConnection) {
    setConnection(conn)
    try { localStorage.setItem(CONN_KEY, JSON.stringify(conn)) } catch { /* ignore */ }
  }

  function handleDisconnect() {
    setConnection(null)
    setConvs([])
    setActiveId('')
    setShowSettings(false)
    try { localStorage.removeItem(CONN_KEY) } catch { /* ignore */ }
  }

  function handleSettingsChange(s: OrgSettings) {
    // keep the toggles mutually consistent
    const next = s.autoHeal ? { ...s, reviewHealedScripts: false } : s
    setSettings(next)
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)) } catch { /* ignore */ }
  }

  function handleIntegrationConnect(integrationKey: IntegrationKey, values: Record<string, string>) {
    const accountLabel = values.email || values.username || values.org || values.toolName || values.baseUrl
    const nextConnections: IntegrationConnectionMap = {
      ...integrationConnections,
      [integrationKey]: {
        connected: true,
        connectedAt: Date.now(),
        accountLabel,
      },
    }

    setIntegrationConnections(nextConnections)
    try { localStorage.setItem(INTEGRATIONS_STATE_KEY, JSON.stringify(nextConnections)) } catch { /* ignore */ }

    if (integrationKey === 'jira') {
      const jiraConn: JiraConnection = {
        baseUrl: (values.baseUrl ?? '').replace(/\/$/, ''),
        email: values.email ?? '',
        projectKey: (values.projectKey ?? settings.defaultRepo.split('/').pop() ?? 'PROJ').toUpperCase(),
        connected: true,
      }
      handleConnect(jiraConn)
    }
  }

  function handleIntegrationDisconnect(integrationKey: IntegrationKey) {
    const nextConnections: IntegrationConnectionMap = { ...integrationConnections }
    delete nextConnections[integrationKey]

    setIntegrationConnections(nextConnections)
    try { localStorage.setItem(INTEGRATIONS_STATE_KEY, JSON.stringify(nextConnections)) } catch { /* ignore */ }

    if (integrationKey === 'jira') {
      setConnection(null)
      try { localStorage.removeItem(CONN_KEY) } catch { /* ignore */ }
    }
  }

  // ── Render ───────────────────────────────────────────────────────────────────
  if (!hydrated) return <div style={{ height: '100vh', background: 'var(--surface)' }} />

  const sidebarConvs = connection ? [
    ...convs.map((c) => ({ id: c.id, title: c.title, timestamp: new Date(c.timestamp), preview: c.preview })),
    ...seedConversations(),
  ] : []

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: '#f4f7fb' }}>
      <Sidebar
        conversations={sidebarConvs}
        activeId={activeId}
        activeScreen={activeScreen}
        collapsed={isSidebarCollapsed}
        userEmail={connection?.email ?? ''}
        onNew={handleNewChat}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        onSelect={(id) => { setActiveId(id); setActiveScreen('chat') }}
        onOpenSettings={() => setShowSettings(true)}
        onOpenWorkflow={() => setActiveScreen('workflow')}
        onOpenIntegrations={() => setActiveScreen('integrations')}
        onGoHome={() => router.push('/landingpage')}
      />

      <div className="flex flex-col flex-1 overflow-hidden">
        {activeScreen === 'workflow' ? (
          <WorkflowPanel connection={connection} onClose={() => setActiveScreen('chat')} />
        ) : activeScreen === 'integrations' ? (
          <IntegrationsPanel
            connectedMap={integrationConnections}
            onConnect={handleIntegrationConnect}
            onDisconnect={handleIntegrationDisconnect}
          />
        ) : (
          <ChatScreen
            connection={connection}
            active={active}
            isProcessing={isProcessing}
            onOpenSettings={() => setShowSettings(true)}
            onAction={handleAction}
            onSend={(t) => runTurn(t)}
          />
        )}
      </div>

      {showSettings && (
        <SettingsPanel
          settings={settings}
          connection={connection}
          onChange={handleSettingsChange}
          onClose={() => setShowSettings(false)}
          onDisconnect={handleDisconnect}
          onConnect={handleConnect}
        />
      )}
    </div>
  )
}

// ─── ChatScreen ───────────────────────────────────────────────────────────────

interface ChatScreenProps {
  connection: JiraConnection | null
  active: ConvData | undefined
  isProcessing: boolean
  onOpenSettings: () => void
  onAction: (action: string, payload?: unknown) => void
  onSend: (text: string) => void
}

function ChatScreen({ connection, active, isProcessing, onOpenSettings, onAction, onSend }: ChatScreenProps) {
  const stageLabel = active?.stage?.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) ?? (connection ? 'Ready' : 'Connect Jira in Settings')

  return (
    <>
      <header className="flex-shrink-0 border-b px-6 py-3.5 flex items-center gap-3" style={{ background: '#ffffff', borderColor: '#e8edf5' }}>
        <div className="flex-1 min-w-0">
          <h1 className="text-base font-bold truncate" style={{ color: '#1a1c1e', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>
            {!connection ? 'Not Connected' : active?.stage === 'awaiting_jira' || active?.stage === 'welcome' ? 'New Conversation' : 'QA Conversation'}
          </h1>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: isProcessing ? '#f59e0b' : '#205dae' }} />
            <p className="text-xs" style={{ color: '#727783' }}>
              {isProcessing ? 'Agents working…' : stageLabel}
            </p>
          </div>
        </div>
        {active && <StageDots stage={active.stage} />}
        {/* Share button */}
        <button
          className="w-8 h-8 flex items-center justify-center rounded-lg transition-colors"
          style={{ color: '#727783' }}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(32,93,174,0.08)'; (e.currentTarget as HTMLButtonElement).style.color = '#205dae'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'transparent'; (e.currentTarget as HTMLButtonElement).style.color = '#727783'; }}
          title="Share"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
          </svg>
        </button>
      </header>

      {!connection ? (
        <NotConnectedPlaceholder onOpenSettings={onOpenSettings} />
      ) : active ? (
        <>
          <MessageList messages={active.messages} isProcessing={isProcessing} onAction={onAction} />
          <MessageInput onSend={onSend} disabled={isProcessing} projectKey={connection.projectKey} />
        </>
      ) : (
        <div className="flex-1" style={{ background: 'var(--surface)' }} />
      )}
    </>
  )
}

const STAGE_ORDER: WorkflowStage[] = [
  'awaiting_jira',
  'confirming_url',
  'choosing_platform',
  'awaiting_test_count',
  'reviewing_tests',
  'reviewing_script',
  'choosing_repo',
  'awaiting_publish',
]

function StageDots({ stage }: { stage: WorkflowStage }) {
  const currentIdx = STAGE_ORDER.indexOf(stage)
  return (
    <div className="flex items-center gap-1.5">
      {STAGE_ORDER.map((s, i) => {
        const isDone = currentIdx > i
        const isActive = currentIdx === i
        return (
          <div
            key={s}
            className="w-2 h-2 rounded-full transition-colors"
            style={{ background: isDone || isActive ? 'var(--primary)' : 'var(--outline-variant, #c2c6d3)', opacity: isDone ? 0.6 : 1 }}
            title={s.replace(/_/g, ' ')}
          />
        )
      })}
    </div>
  )
}

function NotConnectedPlaceholder({ onOpenSettings }: { onOpenSettings: () => void }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-4" style={{ background: 'var(--surface)' }}>
      <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: 'var(--primary-muted, #d1fae5)' }}>
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} style={{ color: 'var(--primary)' }}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244" />
        </svg>
      </div>
      <div className="text-center">
        <h2 className="text-sm font-semibold mb-1" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>No Jira Connection</h2>
        <p className="text-xs" style={{ color: 'var(--outline)' }}>Connect your Jira instance to start generating tests.</p>
      </div>
      <button
        onClick={onOpenSettings}
        className="flex items-center gap-2 px-4 py-2 text-white text-sm font-medium rounded"
        style={{ background: 'var(--primary)' }}
      >
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
        Open Settings
      </button>
    </div>
  )
}

function deriveTitle(text: string): string {
  const key = text.match(/\b([A-Z][A-Z0-9]+-\d+)\b/i)
  if (key) return `${key[1].toUpperCase()}: New QA Workflow`
  return text.slice(0, 36)
}

function stripMd(text: string): string {
  return text.replace(/\*\*/g, '').replace(/[•·]/g, '').replace(/\n/g, ' ').trim()
}
