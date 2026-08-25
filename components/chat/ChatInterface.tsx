'use client'

import { useState, useCallback, useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import {
  Message,
  WorkflowStage,
  TestCase,
  TestPlatform,
  JiraConnection,
  OrgSettings,
  WorkflowProgress,
  AgentActivity,
  JiraStory,
  TestCaseConfig,
  ScriptGenerationConfig,
  AutomationFramework,
  AutomationScript,
} from '@/lib/types'
import Sidebar from './Sidebar'
import MessageList, { INITIAL_QA_PROGRESS, ProgressRightRail } from './MessageList'
import MessageInput from './MessageInput'
import IntegrationsPanel from './IntegrationsPanel'
import ScriptLibraryPanel from './ScriptLibraryPanel'
import { IntegrationKey } from '@/lib/integrations'
import OrganizationPanel from '@/components/organization/OrganizationPanel'
import { useOrganization } from '@/components/organization/OrganizationProvider'
import PreferencesPanel from '@/components/preferences/PreferencesPanel'
import { authHeaders, getStoredSession } from '@/lib/auth-api'

interface ConvData {
  id: string
  title: string
  timestamp: number
  preview: string
  messages: Message[]
  stage: WorkflowStage
  workflowProgress?: WorkflowProgress
  engine: {
    testCount: number
    testCases: TestCase[]
    platform: TestPlatform
    workflowId?: string | null
    resetFromWorkflowId?: string | null
    storyKey?: string | null
    resetFromStoryKey?: string | null
    workspaceId?: string | null
    projectId?: string | null
    selectedTestCaseIds?: string[]
    approvedFilePaths?: string[]
    automationScripts?: AutomationScript[]
    storyDraft?: JiraStory | null
    testConfig?: TestCaseConfig
    framework?: AutomationFramework
    testCaseEdit?: { id: string; rowVersion: number; changes: Partial<TestCase> }
    scriptEdit?: { filePath: string; content: string }
    testCaseDeleteId?: string
  }
}

const DEFAULT_SETTINGS: OrgSettings = {
  autoHeal: false,
  reviewHealedScripts: true,
  framework: 'playwright',
  defaultPlatform: 'web',
  defaultRepo: '',
}

function getWelcomeMessages(): Message[] {
  return [{
    id: `msg-welcome-${Date.now()}`,
    role: 'assistant',
    content: { type: 'text', text: 'Share a Jira story key to start the AI test workflow.' },
    timestamp: new Date(),
  }]
}

const ACTION_LABELS: Record<string, string> = {
  confirm_url: 'Yes, that URL is correct.',
  change_url: 'The URL is incorrect. Let me provide the correct one.',
  approve_tests: 'Approve the selected test cases.',
  upload_tests_to_jira: 'Upload the selected test cases to Jira.',
  use_story: 'Use this Jira story for test case generation.',
  sync_story_to_jira: 'Update Jira with the local story changes.',
  generate_testcases_from_config: 'Generate test cases with the selected configuration.',
  generate_scripts_from_config: 'Generate automation scripts with the selected framework.',
  modify_tests: 'Please modify the test cases.',
  approve_script: 'Execute selected scripts in headed mode.',
  modify_script: 'Please modify the script.',
  run_headed_tests: 'Run the selected scripts in headed mode.',
  publish_results_to_jira: 'Publish execution results to Jira.',
  keep_results_local: 'Keep execution results local and complete the workflow.',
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
    workflowProgress: undefined,
    engine: { testCount: 3, testCases: [], platform: defaultPlatform, selectedTestCaseIds: [], approvedFilePaths: [], automationScripts: [] },
  }
}

const CONN_KEY = 'qa360.connection'
const SETTINGS_KEY = 'qa360.settings'
const INTEGRATIONS_STATE_KEY = 'qa360.integrations'
type IntegrationConnectionMap = Partial<Record<IntegrationKey, {
  connected: boolean
  connectedAt: number
  accountLabel?: string
}>>

export default function ChatInterface() {
  const {
    activeOrganization,
    activeWorkspace,
    activeProject,
  } = useOrganization()
  const router = useRouter()
  const pathname = usePathname()
  const activeScreen: 'chat' | 'integrations' | 'script-library' | 'organization' | 'preferences' = pathname.startsWith('/organization')
    ? 'organization'
    : pathname.startsWith('/preferences')
    ? 'preferences'
    : pathname.startsWith('/integrations')
    ? 'integrations'
    : pathname.startsWith('/scriptlibrary')
      ? 'script-library'
      : 'chat'
  const [connection, setConnection] = useState<JiraConnection | null>(null)
  const [settings, setSettings] = useState<OrgSettings>(DEFAULT_SETTINGS)
  const [integrationConnections, setIntegrationConnections] = useState<IntegrationConnectionMap>({})
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [hydrated, setHydrated] = useState(false)

  const [convs, setConvs] = useState<ConvData[]>([])
  const [activeId, setActiveId] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)
  const [processingAgents, setProcessingAgents] = useState<AgentActivity[]>([])
  const idRef = useRef(0)

  // ── Seed the first conversation once connected ─────────────────────────────
  useEffect(() => {
    if (connection && convs.length === 0) {
      const first = newConversation(`conv-${++idRef.current}`, settings.defaultPlatform)
      setConvs([first])
      setActiveId(first.id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection])

  useEffect(() => {
    const resetTenantState = () => {
      setConvs([])
      setActiveId('')
      setProcessingAgents([])
      setIntegrationConnections({})
      setConnection(null)
      sessionStorage.removeItem(CONN_KEY)
      localStorage.removeItem(INTEGRATIONS_STATE_KEY)
    }
    window.addEventListener('qa360:tenant-changed', resetTenantState)
    return () => window.removeEventListener('qa360:tenant-changed', resetTenantState)
  }, [])

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    try {
      const storedConnection = sessionStorage.getItem(CONN_KEY)
      if (storedConnection) {
        setConnection(JSON.parse(storedConnection) as JiraConnection)
      }

      const storedSettings = localStorage.getItem(SETTINGS_KEY)
      if (storedSettings) {
        setSettings((current) => ({ ...current, ...(JSON.parse(storedSettings) as Partial<OrgSettings>) }))
      }

      const storedIntegrations = localStorage.getItem(INTEGRATIONS_STATE_KEY)
      if (storedIntegrations) {
        setIntegrationConnections(JSON.parse(storedIntegrations) as IntegrationConnectionMap)
      }
    } catch {
      // Ignore malformed client cache and fall back to defaults.
    } finally {
      setHydrated(true)
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [])

  useEffect(() => {
    const resetScopeState = () => {
      setIsProcessing(false)
      setProcessingAgents([])
      if (!connection) {
        setConvs([])
        setActiveId('')
        return
      }
      const first = newConversation(`conv-${++idRef.current}`, settings.defaultPlatform)
      setConvs([first])
      setActiveId(first.id)
    }
    window.addEventListener('qa360:scope-changed', resetScopeState)
    return () => window.removeEventListener('qa360:scope-changed', resetScopeState)
  }, [connection, settings.defaultPlatform])

  const active = convs.find((c) => c.id === activeId)

  const patchActive = useCallback(
    (updater: (c: ConvData) => ConvData) => {
      setConvs((prev) => prev.map((c) => (c.id === activeId ? updater(c) : c)))
    },
    [activeId]
  )

  // ── Core turn runner ───────────────────────────────────────────────────────
  /* eslint-disable react-hooks/immutability, react-hooks/exhaustive-deps */
  const runTurn = useCallback(
    async (text: string, engineOverride?: Partial<ConvData['engine']>, workflowAction?: string) => {
      if (isProcessing || !active) return
      setIsProcessing(true)
      setProcessingAgents(agentsForStage(active.stage, text))
      const requestedStoryKey = parseStrictStoryKey(text)
      const startsDifferentStory = Boolean(requestedStoryKey && requestedStoryKey !== active.engine.storyKey)

      const userMsg: Message = {
        id: `msg-user-${++idRef.current}-${Date.now()}`,
        role: 'user',
        content: { type: 'text', text },
        timestamp: new Date(),
      }
      const isScriptRewriteTurn =
        active.stage === 'reviewing_script' &&
        !/approve the script and run all tests|approve & execute|approve/i.test(text.trim())
      const progressMsg: Message | null = isScriptRewriteTurn
        ? {
            id: `msg-progress-${++idRef.current}-${Date.now()}`,
            role: 'assistant',
            content: {
              type: 'workflow_status',
              statusState: 'loading',
              statusText: 'Rewriting script with AI based on your latest instructions…',
            },
            timestamp: new Date(),
          }
        : null

      // Append user message + derive title/preview
      const engineNow = startsDifferentStory
        ? {
            ...active.engine,
            workflowId: null,
            resetFromWorkflowId: active.engine.workflowId || null,
            storyKey: null,
            resetFromStoryKey: active.engine.storyKey || null,
            storyDraft: null,
            testCases: [],
            selectedTestCaseIds: [],
            approvedFilePaths: [],
            automationScripts: [],
            testConfig: undefined,
            framework: undefined,
            testCaseEdit: undefined,
            scriptEdit: undefined,
            testCaseDeleteId: undefined,
            ...engineOverride,
          }
        : { ...active.engine, ...engineOverride }
      const turnStage = startsDifferentStory ? 'awaiting_jira' : active.stage
      patchActive((c) => ({
        ...c,
        engine: engineNow,
        stage: turnStage,
        workflowProgress: startsDifferentStory ? undefined : c.workflowProgress,
        messages: progressMsg
          ? [
              ...(startsDifferentStory ? c.messages.filter((m) => !['agent_activity', 'workflow_progress', 'workflow_status'].includes(m.content.type)) : c.messages),
              userMsg,
              progressMsg,
            ]
          : [
              ...(startsDifferentStory ? c.messages.filter((m) => !['agent_activity', 'workflow_progress', 'workflow_status'].includes(m.content.type)) : c.messages),
              userMsg,
            ],
        title: c.title === 'New Conversation' ? deriveTitle(text) : c.title,
        timestamp: Date.now(),
      }))

      await new Promise((r) => setTimeout(r, 3000))

      const result = await runBackendTurn(text, turnStage, {
        ...engineNow,
        settings,
      }, connection, workflowAction)

      // Stream-flag assistant text messages
      const progressMessages: Message[] = result.workflowProgress ? [
        {
          id: `msg-activity-${++idRef.current}-${Date.now()}`,
          role: 'assistant',
          content: { type: 'agent_activity', agents: agentsFromProgress(result.workflowProgress) },
          timestamp: new Date(),
        },
        {
          id: `msg-workflow-${++idRef.current}-${Date.now()}`,
          role: 'assistant',
          content: { type: 'workflow_progress', workflowProgress: result.workflowProgress },
          timestamp: new Date(),
        },
      ] : []
      const incoming = [...progressMessages, ...result.messages].map((m) =>
        m.content.type === 'text'
          ? { ...m, content: { ...m.content, streaming: true } }
          : m
      )

      patchActive((c) => {
        const merged = { ...c.engine, ...engineNow, ...(result.patch ?? {}) }
        const msgs = [
          ...c.messages.filter((msg) => !(progressMsg && msg.id === progressMsg.id)),
          ...incoming,
        ]
        const lastText = [...incoming].reverse().find((m) => m.content.type === 'text')?.content.text
        return {
          ...c,
          engine: merged,
          stage: result.nextStage,
          workflowProgress: result.workflowProgress ?? c.workflowProgress,
          messages: msgs,
          preview: lastText ? stripMd(lastText).slice(0, 60) : c.preview,
        }
      })

      setIsProcessing(false)
      setProcessingAgents([])
    },
	[isProcessing, active, settings, patchActive, connection, activeOrganization, activeWorkspace, activeProject]
  )
  /* eslint-enable react-hooks/immutability, react-hooks/exhaustive-deps */

  async function runBackendTurn(
    userText: string,
    stage: WorkflowStage,
	engineState: ConvData['engine'] & { settings: OrgSettings },
	jiraConnection: JiraConnection | null,
    workflowAction?: string
  ): Promise<{ messages: Message[]; nextStage: WorkflowStage; patch?: Partial<ConvData['engine']>; workflowProgress?: WorkflowProgress }> {
    try {
      const res = await fetch(`/api/agent/turn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders(activeOrganization?.tenant_id) },
        body: JSON.stringify({
          user_text: userText,
          stage,
          engine: engineState,
		  jira: jiraConnection ? { base_url: jiraConnection.baseUrl, email: jiraConnection.email, api_token: jiraConnection.apiToken, project_key: jiraConnection.projectKey } : null,
          workflow_action: workflowAction,
          tenant_id: activeOrganization?.tenant_id,
          organization_id: activeOrganization?.id,
          workspace_id: activeWorkspace?.id,
          project_id: activeProject?.id,
        }),
      })

      if (!res.ok) {
        const errorBody = await res.json().catch(() => null)
        const detail = errorBody?.detail || errorBody?.error
        throw new Error(detail || `Backend turn failed (${res.status})`)
      }

      const data = await res.json() as {
        messages?: Array<Message & { timestamp?: string }>
        nextStage: WorkflowStage
        patch?: Partial<ConvData['engine']>
        workflowProgress?: WorkflowProgress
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
        workflowProgress: data.workflowProgress,
      }
    } catch (err) {
      return {
        messages: [
          {
            id: `msg-backend-error-${Date.now()}`,
            role: 'assistant',
            content: {
              type: 'text',
              text: err instanceof Error ? err.message : 'Unable to reach the platform backend. Ensure the AI-native backend is running and try again.',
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
        case 'use_story': {
          runTurn('Use this Jira story for test case configuration.', { storyDraft: payload as JiraStory })
          break
        }
        case 'sync_story_to_jira': {
          runTurn('Update Jira with these local story changes.', { storyDraft: payload as JiraStory })
          break
        }
        case 'generate_testcases_from_config': {
          const config = payload as TestCaseConfig
          runTurn(`Generate ${config.count} test case(s) for ${config.categories.join(', ')}.`, { testConfig: config, testCount: config.count })
          break
        }
        case 'generate_scripts_from_config': {
          const config = payload as ScriptGenerationConfig
          const updated = active.engine.testCases.map((tc) => ({ ...tc, selected: config.selectedTestCaseIds.includes(tc.id) }))
          runTurn(`Generate automation scripts using ${config.framework}.`, {
            testCases: updated,
            selectedTestCaseIds: config.selectedTestCaseIds,
            framework: config.framework,
          })
          break
        }
        case 'upload_tests_to_jira': {
          const ids = (payload as string[]) ?? []
          const updated = active.engine.testCases.map((tc) => ({ ...tc, selected: ids.includes(tc.id) }))
          runTurn(`Upload ${ids.length} selected test case(s) to Jira.`, { testCases: updated })
          break
        }
        case 'edit_test_case': {
          const value = payload as { testCase: TestCase; changes: Partial<TestCase> }
          const updated = active.engine.testCases.map((item) => item.id === value.testCase.id ? { ...item, ...value.changes } : item)
          runTurn(`Save edits to test case ${value.testCase.id}.`, { testCases: updated, testCaseEdit: { id: value.testCase.id, rowVersion: value.testCase.rowVersion || 1, changes: value.changes } })
          break
        }
        case 'delete_test_case': {
          const value = payload as TestCase
          runTurn(`Delete test case ${value.id} from this review set.`, { testCaseDeleteId: value.id })
          break
        }
        case 'save_script_edit': {
          const value = payload as { filePath: string; content: string }
          runTurn(`Save edited automation file ${value.filePath}.`, { scriptEdit: value })
          break
        }
        case 'approve_script': {
          const scripts = Array.isArray(payload) ? payload as AutomationScript[] : []
          runTurn('Execute selected scripts in headed mode.', {
            automationScripts: scripts,
            approvedFilePaths: scripts.map((script) => script.filePath).filter(Boolean) as string[],
            selectedTestCaseIds: scripts.map((script) => script.testCaseId).filter(Boolean) as string[],
          })
          break
        }
        case 'cancel_workflow': {
          patchActive((c) => ({
            ...c,
            stage: 'awaiting_jira',
            workflowProgress: undefined,
            engine: {
              ...c.engine,
              testCases: [],
              workflowId: null,
              storyKey: null,
              selectedTestCaseIds: [],
              approvedFilePaths: [],
              automationScripts: [],
              storyDraft: null,
              testConfig: undefined,
              framework: undefined,
              testCaseEdit: undefined,
              scriptEdit: undefined,
              testCaseDeleteId: undefined,
            },
            messages: [
              ...c.messages,
              {
                id: `msg-cancel-${++idRef.current}-${Date.now()}`,
                role: 'assistant',
                content: { type: 'text', text: 'Cancelled the current workflow in this chat. Share another Jira story key to start fresh.' },
                timestamp: new Date(),
              },
            ],
            preview: 'Workflow cancelled. Provide a new Jira story key.',
            timestamp: Date.now(),
          }))
          break
        }
        case 'publish_repo': {
          const { mode, value } = (payload as { mode: string; value: string }) ?? {}
          runTurn(mode === 'new' ? `Create a new repository "${value}" and publish.` : `Publish to existing repository "${value}".`)
          break
        }
        default: {
          if (action.startsWith('workflow:')) {
            const workflowAction = action.slice('workflow:'.length)
            runTurn(`Apply workflow action: ${workflowAction.replace(/_/g, ' ')}.`, undefined, workflowAction)
            break
          }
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
    router.push('/chat')
  }

  function handleConnect(conn: JiraConnection) {
    setConnection(conn)
	try { sessionStorage.setItem(CONN_KEY, JSON.stringify(conn)) } catch { /* ignore */ }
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
		apiToken: values.token ?? '',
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
	  try { sessionStorage.removeItem(CONN_KEY) } catch { /* ignore */ }
    }
  }

  // ── Render ───────────────────────────────────────────────────────────────────
  if (!hydrated) return <div style={{ height: '100vh', background: 'var(--surface)' }} />

  const canOpenOrganization = ['super_admin', 'company_admin'].includes(getStoredSession()?.user.roles[0] || '')

  const sidebarConvs = connection
    ? convs.map((c) => ({ id: c.id, title: c.title, timestamp: new Date(c.timestamp), preview: c.preview }))
    : []

  return (
    <div className="flex h-screen overflow-hidden pt-12" style={{ background: 'radial-gradient(circle at 90% 0%,rgba(140,118,232,.12),transparent 30rem),radial-gradient(circle at 10% 100%,rgba(246,216,150,.16),transparent 26rem),#f4f6fb' }}>
      <Sidebar
        conversations={sidebarConvs}
        activeId={activeId}
        activeScreen={activeScreen}
        collapsed={isSidebarCollapsed}
        canOpenOrganization={canOpenOrganization}
        onNew={handleNewChat}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        onSelect={(id) => { setActiveId(id); router.push('/chat') }}
        onOpenScriptLibrary={() => router.push('/scriptlibrary')}
        onOpenIntegrations={() => router.push('/integrations')}
        onOpenOrganization={() => router.push('/organization')}
        onGoHome={() => router.push('/')}
      />

      <div className="flex flex-col flex-1 overflow-hidden">
        {activeScreen === 'organization' ? (
          <OrganizationPanel />
        ) : activeScreen === 'preferences' ? (
          <PreferencesPanel />
        ) : activeScreen === 'script-library' ? (
          <ScriptLibraryPanel jiraConnection={connection} />
        ) : activeScreen === 'integrations' ? (
          <IntegrationsPanel
            connectedMap={integrationConnections}
            onConnect={handleIntegrationConnect}
            onDisconnect={handleIntegrationDisconnect}
            connection={connection}
            sidebarCollapsed={isSidebarCollapsed}
            onToggleSidebar={() => setIsSidebarCollapsed((prev) => !prev)}
          />
        ) : (
          <ChatScreen
            connection={connection}
            active={active}
            isProcessing={isProcessing}
            processingAgents={processingAgents}
            onOpenIntegrations={() => router.push('/integrations')}
            onAction={handleAction}
            onSend={(t) => runTurn(t)}
          />
        )}
      </div>

    </div>
  )
}

// ─── ChatScreen ───────────────────────────────────────────────────────────────

interface ChatScreenProps {
  connection: JiraConnection | null
  active: ConvData | undefined
  isProcessing: boolean
  processingAgents: AgentActivity[]
  onOpenIntegrations: () => void
  onAction: (action: string, payload?: unknown) => void
  onSend: (text: string) => void
}

function agentsForStage(stage: WorkflowStage, instruction: string): AgentActivity[] {
  if (stage === 'reviewing_tests') {
    return [
      { key: 'review', label: 'Review', detail: 'Validating selected test cases', state: 'working' },
      { key: 'xray', label: 'Jira', detail: 'Preparing approved test cases for Jira', state: 'idle' },
      { key: 'script-gen', label: 'Automation', detail: 'Waiting for the review gate', state: 'idle' },
    ]
  }
  if (stage === 'reviewing_script') {
    const revising = !/approve the script and run all tests|approve & execute|approve/i.test(instruction)
    return revising
      ? [{ key: 'script-gen', label: 'Automation', detail: 'Applying your requested script changes', state: 'working' }]
      : [
          { key: 'review', label: 'Review', detail: 'Validating approved automation files', state: 'working' },
          { key: 'execution', label: 'Execution', detail: 'Waiting for code validation', state: 'idle' },
          { key: 'reporting', label: 'Reporting', detail: 'Waiting for execution evidence', state: 'idle' },
        ]
  }
  return [
    { key: 'jira', label: 'Jira', detail: 'Fetching the selected issue details', state: 'working' },
    { key: 'requirements', label: 'Requirement', detail: 'Waiting to build requirement context', state: 'idle' },
    { key: 'test-gen', label: 'Test Generator', detail: 'Waiting for requirement analysis', state: 'idle' },
  ]
}

function agentsFromProgress(progress: WorkflowProgress): AgentActivity[] {
  return progress.steps
    .filter((step) => step.status === 'completed' || step.status === 'current' || step.status === 'failed')
    .slice(-4)
    .map((step) => {
      const title = step.title.toLowerCase()
      const key: AgentActivity['key'] = title.includes('jira') || title.includes('issue')
        ? 'jira'
        : title.includes('requirement')
          ? 'requirements'
          : title.includes('testcase') || title.includes('test generator')
            ? 'test-gen'
            : title.includes('automation')
              ? 'script-gen'
              : title.includes('review')
                ? 'review'
                : title.includes('execut')
                  ? 'execution'
                  : title.includes('commit') || title.includes('push')
                    ? 'git'
                    : title.includes('report') || title.includes('result')
                      ? 'reporting'
                      : 'conversation'
      return {
        key,
        label: step.title,
        detail: step.status === 'completed' ? 'Completed successfully' : step.status === 'failed' ? 'Action failed' : 'In progress',
        state: step.status === 'completed' ? 'done' : step.status === 'failed' ? 'error' : 'working',
      }
    })
}

function ChatScreen({
  connection,
  active,
  isProcessing,
  processingAgents,
  onOpenIntegrations,
  onAction,
  onSend,
}: ChatScreenProps) {
  const stageLabel = active?.stage?.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) ?? (connection ? 'Ready' : 'Connect Jira in Integrations')
  const latestProgress = active?.messages.slice().reverse().find((message) => message.content.workflowProgress)?.content.workflowProgress ?? active?.workflowProgress ?? INITIAL_QA_PROGRESS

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
        <NotConnectedPlaceholder onOpenIntegrations={onOpenIntegrations} />
      ) : active ? (
        <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
            <MessageList messages={active.messages} isProcessing={isProcessing} processingAgents={processingAgents} onAction={onAction} />
            <MessageInput onSend={onSend} disabled={isProcessing} projectKey={connection.projectKey} />
          </div>
          <ProgressRightRail progress={latestProgress} />
        </div>
      ) : (
        <div className="flex-1" style={{ background: 'var(--surface)' }} />
      )}
    </>
  )
}

function WorkflowRail({ progress }: { progress: WorkflowProgress }) {
  const steps = progress.steps || []
  return (
    <div className="hidden min-w-[420px] items-center gap-3 xl:flex">
      <div className="flex-1">
        <div className="relative h-1 rounded-full bg-[#e5eaf3]">
          <div
            className={`absolute left-0 top-0 h-1 rounded-full transition-all ${progress.percent >= 100 ? 'bg-[#22a06b]' : 'bg-[#205dae]'}`}
            style={{ width: `${Math.max(4, Math.min(progress.percent, 100))}%` }}
          />
        </div>
        <div className="mt-2 flex items-start justify-between gap-3">
          {steps.map((step, index) => {
            const done = step.status === 'completed'
            const current = step.status === 'current'
            return (
              <div key={`${step.id}-${index}`} className="min-w-0 flex-1 text-center">
                <div className={`mx-auto grid size-6 place-items-center rounded-full border text-[11px] font-bold transition-all ${done ? 'border-[#22a06b] bg-[#22a06b] text-white' : current ? 'border-[#205dae] bg-white text-[#205dae]' : 'border-[#cdd5e3] bg-white text-[#98a2b3]'}`}>
                  {done ? '✓' : index + 1}
                </div>
                <p className={`mt-1 truncate text-[11px] font-semibold ${done || current ? 'text-[#205dae]' : 'text-[#98a2b3]'}`}>{step.title}</p>
              </div>
            )
          })}
        </div>
      </div>
      <div className={`w-14 text-right text-lg font-bold ${progress.percent >= 100 ? 'text-[#22a06b]' : 'text-[#205dae]'}`}>{progress.percent}%</div>
    </div>
  )
}

const STAGE_ORDER: WorkflowStage[] = [
  'awaiting_jira',
  'reviewing_story',
  'configuring_tests',
  'confirming_url',
  'choosing_platform',
  'awaiting_test_count',
  'reviewing_tests',
  'configuring_scripts',
  'reviewing_script',
  'executing',
  'choosing_repo',
  'awaiting_publish',
  'complete',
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

function parseStrictStoryKey(text: string) {
  const value = text.trim().toUpperCase()
  return /^[A-Z][A-Z0-9]+-[1-9][0-9]*$/.test(value) ? value : null
}

function NotConnectedPlaceholder({ onOpenIntegrations }: { onOpenIntegrations: () => void }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-4" style={{ background: 'var(--surface)' }}>
      <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: 'var(--primary-muted, #d1fae5)' }}>
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} style={{ color: 'var(--primary)' }}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244" />
        </svg>
      </div>
      <div className="text-center">
        <h2 className="text-sm font-semibold mb-1" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>No Jira Connection</h2>
        <p className="text-xs" style={{ color: 'var(--outline)' }}>Connect your Jira instance in Integrations to start generating tests.</p>
      </div>
      <button
        onClick={onOpenIntegrations}
        className="flex items-center gap-2 px-4 py-2 text-white text-sm font-medium rounded"
        style={{ background: 'var(--primary)' }}
      >
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <circle cx="12" cy="12" r="3" strokeLinecap="round" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v3m0 12v3M3 12h3m12 0h3m-3.88-5.12-2.12 2.12M8 8 5.88 5.88m10.24 10.24-2.12-2.12M8 16l-2.12 2.12" />
        </svg>
        Open Integrations
      </button>
    </div>
  )
}

function deriveTitle(text: string): string {
  const key = parseStrictStoryKey(text)
  if (key) return `${key}: New QA Workflow`
  return text.slice(0, 36)
}

function stripMd(text: string): string {
  return text.replace(/\*\*/g, '').replace(/[•·]/g, '').replace(/\n/g, ' ').trim()
}
