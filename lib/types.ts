export type MessageRole = 'user' | 'assistant'

export type MessageContentType =
  | 'text'
  | 'jira_story'
  | 'url_confirmation'
  | 'existing_tests'
  | 'platform_select'
  | 'test_cases'
  | 'script'
  | 'healed_script'
  | 'execution_results'
  | 'repo_select'
  | 'publish_summary'
  | 'workflow_status'
  | 'workflow_progress'
  | 'agent_activity'
  | 'story_review'
  | 'test_config'
  | 'script_config'
  | 'execution_config'
  | 'live_execution'
  | 'publish_decision'
  | 'validation_result'

export interface JiraStory {
  key: string
  title: string
  description: string
  type: string
  priority: 'Highest' | 'High' | 'Medium' | 'Low' | 'Lowest'
  status: string
  acceptanceCriteria: string[]
  appUrl?: string
}

export interface TestCase {
  id: string
  rowVersion?: number
  source?: 'generated' | 'jira'
  sourceStoryKey?: string | null
  jiraSyncStatus?: string | null
  jiraIssueUrl?: string | null
  syncError?: string | null
  title: string
  description: string
  steps: string[]
  expectedResult: string
  priority: 'High' | 'Medium' | 'Low'
  /** Whether this case is already linked in Xray (existing) vs newly generated */
  existing?: boolean
  /** Selected by the user for automation */
  selected?: boolean
  jiraKey?: string | null
}

export type TestPlatform = 'web' | 'desktop' | 'mobile-android' | 'mobile-ios'
export type AutomationFramework = 'pytest-playwright' | 'typescript-playwright'

export interface TestCaseConfig {
  categories: string[]
  count: number
}

export interface ScriptGenerationConfig {
  selectedTestCaseIds: string[]
  workspaceId?: string | null
  projectId?: string | null
  framework: AutomationFramework
}

export interface AutomationScript {
  filePath?: string
  testCaseId: string
  testCaseTitle: string
  code: string
  language: 'playwright'
  platform: TestPlatform
  /** Set when this script is the output of a self-healing pass */
  healed?: boolean
  healingSummary?: string
}

export type ExecutionStatus = 'passed' | 'failed' | 'healing' | 'healed' | 'skipped'

export interface ExecutionEvidence {
  /** Captioned screenshots rendered as browser frames */
  screenshots?: { label: string; caption: string }[]
  /** Video clip metadata */
  video?: { label: string; durationSec: number }
  /** Raw execution log lines */
  logs?: { level: 'info' | 'warn' | 'error' | 'pass'; line: string }[]
  /** Report artifact name */
  report?: string
}

export interface ExecutionResult {
  testCaseId: string
  title: string
  status: ExecutionStatus
  duration: number
  error?: string
  healingApplied?: boolean
  healingDescription?: string
  evidence?: ExecutionEvidence
}

export interface Repository {
  id: string
  name: string
  url: string
  defaultBranch: string
  lastUpdated: string
  private: boolean
}

export interface PublishSummary {
  repo: { name: string; url: string; isNew: boolean }
  xrayTestExecutionKey: string
  uploaded: string[]
  jiraUpdated: boolean
}

/** A single backend agent and what it is currently doing */
export type AgentKey =
  | 'conversation'
  | 'jira'
  | 'requirements'
  | 'test-gen'
  | 'script-gen'
  | 'review'
  | 'execution'
  | 'self-healing'
  | 'reporting'
  | 'git'
  | 'xray'
  | 'knowledge'

export type AgentState = 'idle' | 'working' | 'done' | 'error'

export interface AgentActivity {
  key: AgentKey
  label: string
  detail: string
  state: AgentState
}

export interface MessageContent {
  type: MessageContentType
  text?: string
  jiraStory?: JiraStory
  urlToConfirm?: string
  existingTests?: TestCase[]
  platforms?: TestPlatform[]
  testCases?: TestCase[]
  script?: AutomationScript
  scripts?: AutomationScript[]
  executionResults?: ExecutionResult[]
  repositories?: Repository[]
  publishSummary?: PublishSummary
  statusText?: string
  statusState?: 'loading' | 'success' | 'error'
  workflowProgress?: WorkflowProgress
  agents?: AgentActivity[]
  testConfig?: TestCaseConfig
  scriptConfig?: ScriptGenerationConfig
  selectedCount?: number
  executionId?: string
  executionTitle?: string
  storyKey?: string
  /** Marks an assistant text message that should stream in token-by-token */
  streaming?: boolean
}

export interface Message {
  id: string
  role: MessageRole
  content: MessageContent
  timestamp: Date
}

export interface WorkflowProgressStep {
  id: string
  title: string
  status: 'completed' | 'current' | 'blocked' | 'pending' | 'failed'
  enabled?: boolean
  summary?: Record<string, unknown>
}

export interface WorkflowProgress {
  workflowId?: string | null
  currentStep?: string | null
  currentState?: string | null
  workflowVersion?: number
  nextPermittedActions?: string[]
  percent: number
  steps: WorkflowProgressStep[]
}

export interface Conversation {
  id: string
  title: string
  timestamp: Date
  preview: string
  /** Full message history for this conversation (persisted) */
  messages?: Message[]
  stage?: WorkflowStage
  workflowProgress?: WorkflowProgress
}

export interface JiraConnection {
  baseUrl: string
  email: string
	apiToken: string
  projectKey: string
  connected: boolean
}

export interface OrgSettings {
  /** Re-run healed scripts automatically without a review step */
  autoHeal: boolean
  /** Show the healed script for review before re-execution */
  reviewHealedScripts: boolean
  framework: 'playwright'
  defaultPlatform: TestPlatform
  defaultRepo: string
}

export type WorkflowStage =
  | 'welcome'
  | 'awaiting_jira'
  | 'reviewing_story'
  | 'configuring_tests'
  | 'confirming_url'
  | 'choosing_platform'
  | 'reviewing_existing'
  | 'awaiting_test_count'
  | 'reviewing_tests'
  | 'configuring_scripts'
  | 'ready_for_execution'
  | 'selecting_tests'
  | 'reviewing_script'
  | 'executing'
  | 'reviewing_heal'
  | 'choosing_repo'
  | 'awaiting_publish'
  | 'complete'
