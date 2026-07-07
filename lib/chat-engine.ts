import {
  Message,
  MessageContent,
  TestCase,
  AutomationScript,
  ExecutionResult,
  WorkflowStage,
  TestPlatform,
  Repository,
  AgentActivity,
  Conversation,
  OrgSettings,
} from './types'

let messageCounter = 0
function nextId(): string {
  return `msg-${++messageCounter}-${Date.now()}`
}

function assistantMsg(content: MessageContent): Message {
  return { id: nextId(), role: 'assistant', content, timestamp: new Date() }
}

export const DEFAULT_SETTINGS: OrgSettings = {
  autoHeal: false,
  reviewHealedScripts: true,
  framework: 'playwright',
  defaultPlatform: 'web',
  defaultRepo: '',
}

// ─── Agent activity ─────────────────────────────────────────────────────────

export const ALL_AGENTS: { key: AgentActivity['key']; label: string }[] = [
  { key: 'conversation', label: 'Conversation' },
  { key: 'jira', label: 'Jira' },
  { key: 'requirements', label: 'Requirements' },
  { key: 'test-gen', label: 'Test Generation' },
  { key: 'script-gen', label: 'Script Generation' },
  { key: 'review', label: 'Review' },
  { key: 'execution', label: 'Execution' },
  { key: 'self-healing', label: 'Self-Healing' },
  { key: 'reporting', label: 'Reporting' },
  { key: 'git', label: 'Git Repository' },
  { key: 'xray', label: 'Jira / Xray' },
  { key: 'knowledge', label: 'Knowledge' },
]

function agents(
  active: Partial<Record<AgentActivity['key'], { detail: string; state?: AgentActivity['state'] }>>,
  done: AgentActivity['key'][] = []
): AgentActivity[] {
  return ALL_AGENTS.filter((a) => active[a.key] || done.includes(a.key)).map((a) => {
    const hit = active[a.key]
    return {
      key: a.key,
      label: a.label,
      detail: hit?.detail ?? 'Completed',
      state: hit?.state ?? (done.includes(a.key) ? 'done' : 'idle'),
    }
  })
}

// ─── Mock data ────────────────────────────────────────────────────────────────

const MOCK_TEST_CASES: TestCase[] = [
  {
    id: 'TC-001',
    title: 'Successful User Login',
    description: 'Verify that a registered user can successfully log in with valid credentials.',
    steps: [
      'Navigate to the login page',
      'Enter valid email "testuser@example.com"',
      'Enter valid password "SecurePass123!"',
      'Click the "Sign In" button',
    ],
    expectedResult: 'User is redirected to the dashboard and a welcome message is displayed.',
    priority: 'High',
    selected: true,
  },
  {
    id: 'TC-002',
    title: 'Invalid Credentials Error',
    description: 'Verify that an error message is displayed when invalid credentials are used.',
    steps: [
      'Navigate to the login page',
      'Enter an invalid email "wrong@example.com"',
      'Enter any password "wrongpass"',
      'Click the "Sign In" button',
    ],
    expectedResult: 'An error message "Invalid email or password" is shown; user remains on login page.',
    priority: 'High',
    selected: true,
  },
  {
    id: 'TC-003',
    title: 'Password Reset Flow',
    description: 'Verify that users can initiate and complete a password reset from the login page.',
    steps: [
      'Navigate to the login page',
      'Click "Forgot password?" link',
      'Enter registered email "testuser@example.com"',
      'Click "Send reset link" button',
    ],
    expectedResult: 'Confirmation message is shown: "Password reset email has been sent."',
    priority: 'Medium',
    selected: false,
  },
]

function scriptFor(tc: TestCase, platform: TestPlatform): AutomationScript {
  const goto =
    platform === 'web'
      ? `await page.goto('https://myapp.example.com/login')`
      : platform === 'desktop'
        ? `await app.launch({ executablePath: process.env.APP_PATH })`
        : `await driver.activateApp('com.example.myapp')`
  return {
    testCaseId: tc.id,
    testCaseTitle: tc.title,
    language: 'playwright',
    platform,
    code: `import { test, expect } from '@playwright/test'

test('${tc.title}', async ({ page }) => {
  // ${tc.steps[0]}
  ${goto}

  // Enter credentials
  await page.getByLabel('Email').fill('testuser@example.com')
  await page.getByLabel('Password').fill('SecurePass123!')

  // Submit
  await page.getByRole('button', { name: 'Sign In' }).click()

  // Verify outcome
  await expect(page).toHaveURL('/dashboard')
  await expect(page.getByText('Welcome back')).toBeVisible()
})`,
  }
}

function executionResults(): ExecutionResult[] {
  return [
    {
      testCaseId: 'TC-001',
      title: 'Successful User Login',
      status: 'passed',
      duration: 2340,
      evidence: {
        screenshots: [
          { label: '/login', caption: 'Login page loaded' },
          { label: '/dashboard', caption: 'Redirect after sign-in' },
        ],
        video: { label: 'TC-001-run.webm', durationSec: 4 },
        logs: [
          { level: 'info', line: 'navigating to https://myapp.example.com/login' },
          { level: 'info', line: 'fill [aria-label="Email"] → testuser@example.com' },
          { level: 'info', line: 'click button "Sign In"' },
          { level: 'pass', line: 'expect(page).toHaveURL("/dashboard") ✓' },
        ],
        report: 'TC-001-report.html',
      },
    },
    {
      testCaseId: 'TC-002',
      title: 'Invalid Credentials Error',
      status: 'healed',
      duration: 3120,
      error: 'Element not found: [data-testid="error-message"]',
      healingApplied: true,
      healingDescription:
        'Updated broken data-testid selector to role-based locator: getByRole("alert")',
      evidence: {
        screenshots: [
          { label: '/login', caption: 'Invalid credentials submitted' },
          { label: 'error', caption: 'Error banner located after heal' },
        ],
        video: { label: 'TC-002-run.webm', durationSec: 5 },
        logs: [
          { level: 'info', line: 'fill [aria-label="Email"] → wrong@example.com' },
          { level: 'error', line: 'locator [data-testid="error-message"] not found (5000ms)' },
          { level: 'warn', line: 'self-healing: re-resolving locator from DOM snapshot' },
          { level: 'pass', line: 'healed → getByRole("alert") matched 1 node ✓' },
        ],
        report: 'TC-002-report.html',
      },
    },
    {
      testCaseId: 'TC-003',
      title: 'Password Reset Flow',
      status: 'passed',
      duration: 1890,
      evidence: {
        screenshots: [{ label: '/login', caption: 'Reset link confirmation shown' }],
        video: { label: 'TC-003-run.webm', durationSec: 3 },
        logs: [
          { level: 'info', line: 'click link "Forgot password?"' },
          { level: 'pass', line: 'expect(text "reset email has been sent") ✓' },
        ],
        report: 'TC-003-report.html',
      },
    },
  ]
}

const MOCK_REPOS: Repository[] = [
  {
    id: 'repo-1',
    name: 'qa-automation-suite',
    url: 'github.com/acme/qa-automation-suite',
    defaultBranch: 'main',
    lastUpdated: '2 days ago',
    private: true,
  },
  {
    id: 'repo-2',
    name: 'web-e2e-tests',
    url: 'github.com/acme/web-e2e-tests',
    defaultBranch: 'main',
    lastUpdated: '3 weeks ago',
    private: true,
  },
]

// ─── Extractors ───────────────────────────────────────────────────────────────

function extractJiraKey(input: string): string | null {
  const match = input.match(/\b([A-Z][A-Z0-9]+-\d+)\b/i)
  return match ? match[1].toUpperCase() : null
}

function extractTestCount(input: string): number {
  const match = input.match(/\b(\d+)\b/)
  return match ? Math.min(Math.max(parseInt(match[1]), 1), MOCK_TEST_CASES.length) : 3
}

function isAffirmative(lower: string): boolean {
  return (
    lower.includes('yes') ||
    lower.includes('approve') ||
    lower.includes('correct') ||
    lower.includes('confirm') ||
    lower.includes('ok') ||
    lower.includes('looks good') ||
    lower.includes('good') ||
    lower.includes('proceed') ||
    lower.includes('run') ||
    lower.includes('execute') ||
    lower.includes('sure') ||
    lower.includes('publish') ||
    lower.includes('push')
  )
}

// ─── Welcome ────────────────────────────────────────────────────────────────

export function getWelcomeMessages(): Message[] {
  return [
    assistantMsg({
      type: 'text',
      text: "Hello! I'm **QA-360**, your AI-powered QA automation assistant.\n\nI can help you:\n• **Analyze** Jira user stories and acceptance criteria\n• **Generate** comprehensive test cases\n• **Create** Playwright automation scripts for web, desktop & mobile\n• **Execute** tests with AI-powered self-healing\n• **Publish** scripts, evidence & results to a Git repo and Jira/Xray\n\nTo get started, tell me which Jira user story you'd like to test. For example: *\"Test PROJ-123\"*",
    }),
  ]
}

// ─── Main state machine ───────────────────────────────────────────────────────

export interface EngineState {
  testCount: number
  testCases: TestCase[]
  platform: TestPlatform
  settings: OrgSettings
}

export interface EngineResult {
  messages: Message[]
  nextStage: WorkflowStage
  patch?: Partial<EngineState>
}

export function processUserMessage(
  userText: string,
  stage: WorkflowStage,
  state: EngineState
): EngineResult {
  const lower = userText.toLowerCase().trim()

  switch (stage) {
    case 'welcome':
    case 'awaiting_jira':
    case 'complete': {
      const key = extractJiraKey(userText)
      if (!key) {
        if (stage === 'complete') {
          return {
            messages: [
              assistantMsg({
                type: 'text',
                text: "I'm ready to help you test another user story. Please provide a Jira story key (e.g., **PROJ-456**) to get started.",
              }),
            ],
            nextStage: 'awaiting_jira',
          }
        }
        return {
          messages: [
            assistantMsg({
              type: 'text',
              text: "I couldn't find a Jira story key in your message. Please provide a valid Jira key like **PROJ-123** or **QA-456**.",
            }),
          ],
          nextStage: 'awaiting_jira',
        }
      }
      return {
        messages: [
          assistantMsg({
            type: 'agent_activity',
            agents: agents({ jira: { detail: `Fetching ${key} from Jira…`, state: 'working' } }, ['conversation']),
          }),
          assistantMsg({
            type: 'workflow_status',
            statusText: `Connected to Jira — retrieved story ${key}, epic, attachments and comments.`,
            statusState: 'success',
          }),
          assistantMsg({
            type: 'text',
            text: `Story **${key}** retrieved from Jira. Open the Integrations Explore flow to view live story fields and linked test cases.`,
          }),
          assistantMsg({
            type: 'url_confirmation',
            text: 'I identified the application URL from the story context. Please confirm:',
            urlToConfirm: 'https://myapp.example.com',
          }),
        ],
        nextStage: 'confirming_url',
      }
    }

    case 'confirming_url': {
      const confirmed = isAffirmative(lower)
      if (!confirmed) {
        return {
          messages: [
            assistantMsg({
              type: 'text',
              text: "Got it. Please provide the correct application URL and I'll update the test context.",
            }),
          ],
          nextStage: 'confirming_url',
        }
      }
      return {
        messages: [
          assistantMsg({
            type: 'text',
            text: 'Which platform should these tests target?',
          }),
          assistantMsg({
            type: 'platform_select',
            platforms: ['web', 'desktop', 'mobile-android', 'mobile-ios'],
          }),
        ],
        nextStage: 'choosing_platform',
      }
    }

    case 'choosing_platform': {
      const platform: TestPlatform = lower.includes('desktop')
        ? 'desktop'
        : lower.includes('ios')
          ? 'mobile-ios'
          : lower.includes('android') || lower.includes('mobile')
            ? 'mobile-android'
            : 'web'
      return {
        messages: [
          assistantMsg({
            type: 'agent_activity',
            agents: agents({ xray: { detail: 'Searching linked Xray test cases…', state: 'working' } }, ['jira']),
          }),
          assistantMsg({
            type: 'workflow_status',
            statusText: 'Searching for existing Xray test cases linked to this story…',
            statusState: 'success',
          }),
          assistantMsg({
            type: 'existing_tests',
            text: 'No linked Xray test cases were preloaded in this chat mode. Use Integrations Explore for live linked test case retrieval.',
            existingTests: [],
          }),
          assistantMsg({
            type: 'text',
            text: "Based on the acceptance criteria, I can generate additional test cases covering the happy path, invalid credentials, password reset, session persistence and logout.\n\nHow many test cases would you like me to generate?",
          }),
        ],
        nextStage: 'awaiting_test_count',
        patch: { platform },
      }
    }

    case 'reviewing_existing':
    case 'awaiting_test_count': {
      const count = extractTestCount(userText)
      const selectedCases = MOCK_TEST_CASES.slice(0, Math.min(count, MOCK_TEST_CASES.length)).map(
        (tc) => ({ ...tc })
      )
      return {
        messages: [
          assistantMsg({
            type: 'agent_activity',
            agents: agents(
              {
                requirements: { detail: 'Analyzing acceptance criteria', state: 'done' },
                'test-gen': { detail: `Generating ${count} test case(s)…`, state: 'working' },
              },
              ['jira', 'xray']
            ),
          }),
          assistantMsg({
            type: 'test_cases',
            text: `I've generated **${selectedCases.length} test case${selectedCases.length !== 1 ? 's' : ''}**. Tick the ones you'd like to automate, then approve:`,
            testCases: selectedCases,
          }),
        ],
        nextStage: 'reviewing_tests',
        patch: { testCount: count, testCases: selectedCases },
      }
    }

    case 'reviewing_tests':
    case 'selecting_tests': {
      const approved = isAffirmative(lower) || lower.includes('automate') || lower.includes('generate script')
      if (!approved) {
        return {
          messages: [
            assistantMsg({
              type: 'text',
              text: "Please describe what changes you'd like to make to the test cases, and the Review Agent will regenerate them.",
            }),
          ],
          nextStage: 'reviewing_tests',
        }
      }
      const selected = state.testCases.filter((tc) => tc.selected)
      const chosen = selected.length > 0 ? selected : state.testCases
      const scripts = chosen.map((tc) => scriptFor(tc, state.platform))
      return {
        messages: [
          assistantMsg({
            type: 'agent_activity',
            agents: agents({ 'script-gen': { detail: `Generating ${scripts.length} Playwright script(s)…`, state: 'working' } }, ['test-gen', 'review']),
          }),
          assistantMsg({
            type: 'script',
            text: `Here ${scripts.length === 1 ? 'is the automation script' : `are the ${scripts.length} automation scripts`} for the selected test case${scripts.length !== 1 ? 's' : ''}. Please review:`,
            scripts,
          }),
        ],
        nextStage: 'reviewing_script',
      }
    }

    case 'reviewing_script': {
      const approved = isAffirmative(lower)
      if (!approved) {
        return {
          messages: [
            assistantMsg({
              type: 'text',
              text: "Please describe the changes you'd like to make to the script, and I'll regenerate it.",
            }),
          ],
          nextStage: 'reviewing_script',
        }
      }
      const results = executionResults()
      const healedOne = results.find((r) => r.status === 'healed')
      const baseMessages: Message[] = [
        assistantMsg({
          type: 'agent_activity',
          agents: agents(
            {
              execution: { detail: 'Running Playwright suite…', state: 'done' },
              'self-healing': { detail: 'Repaired 1 broken locator', state: 'done' },
              reporting: { detail: 'Collected screenshots, video & logs', state: 'working' },
            },
            ['script-gen']
          ),
        }),
        assistantMsg({
          type: 'workflow_status',
          statusText: 'Execution complete. Self-healing agent repaired 1 selector and re-ran the affected test.',
          statusState: 'success',
        }),
        assistantMsg({
          type: 'execution_results',
          text: 'Test execution complete. Here are the results, evidence and logs:',
          executionResults: results,
        }),
      ]

      // If org wants healed scripts reviewed, show the healed script first.
      if (state.settings.reviewHealedScripts && !state.settings.autoHeal && healedOne) {
        return {
          messages: [
            ...baseMessages,
            assistantMsg({
              type: 'healed_script',
              text: 'The self-healing agent repaired **TC-002**. Per your org settings, please review the healed script before it is committed:',
              script: {
                ...scriptFor(MOCK_TEST_CASES[1], state.platform),
                healed: true,
                healingSummary:
                  'Replaced brittle `[data-testid="error-message"]` selector with role-based `getByRole("alert")`.',
              },
            }),
          ],
          nextStage: 'reviewing_heal',
        }
      }

      return {
        messages: [
          ...baseMessages,
          assistantMsg({
            type: 'text',
            text: '**Execution Summary**\n• ✅ 2 tests passed\n• 🔧 1 test auto-healed and passed\n• ❌ 0 tests failed\n• ⏱️ Total duration: 7.35 seconds\n\nWould you like me to publish these results? I\'ll commit the scripts and evidence to a Git repository and update Jira/Xray.',
          }),
        ],
        nextStage: 'choosing_repo',
      }
    }

    case 'reviewing_heal': {
      const approved = isAffirmative(lower)
      if (!approved) {
        return {
          messages: [
            assistantMsg({
              type: 'text',
              text: 'Understood — describe the change you want to the healed script and I will regenerate it before committing.',
            }),
          ],
          nextStage: 'reviewing_heal',
        }
      }
      return {
        messages: [
          assistantMsg({
            type: 'text',
            text: 'Healed script approved and the test re-ran successfully.\n\nWould you like me to publish the results? I\'ll commit the scripts and evidence to a Git repository and update Jira/Xray.',
          }),
        ],
        nextStage: 'choosing_repo',
      }
    }

    case 'choosing_repo': {
      return {
        messages: [
          assistantMsg({
            type: 'text',
            text: 'Where should I commit the automation scripts, healed scripts and execution evidence?',
          }),
          assistantMsg({
            type: 'repo_select',
            repositories: MOCK_REPOS,
          }),
        ],
        nextStage: 'awaiting_publish',
      }
    }

    case 'awaiting_publish': {
      const publish = isAffirmative(lower)
      if (!publish) {
        return {
          messages: [
            assistantMsg({
              type: 'text',
              text: 'No problem. The results are saved locally. You can publish them at any time. Is there anything else I can help you with?',
            }),
          ],
          nextStage: 'complete',
        }
      }
      const isNew = lower.includes('new') || lower.includes('create')
      const repoName = isNew ? 'qa-360-login-tests' : 'qa-automation-suite'
      return {
        messages: [
          assistantMsg({
            type: 'agent_activity',
            agents: agents(
              {
                git: { detail: isNew ? 'Created repo & pushed artifacts' : 'Pushed artifacts to repo', state: 'done' },
                xray: { detail: 'Updated Xray test execution', state: 'done' },
                knowledge: { detail: 'Learned 1 new healed-locator pattern', state: 'done' },
              },
              ['reporting']
            ),
          }),
          assistantMsg({
            type: 'publish_summary',
            text: '**Results published successfully!**',
            publishSummary: {
              repo: { name: repoName, url: `github.com/acme/${repoName}`, isNew },
              xrayTestExecutionKey: 'PROJ-EXEC-204',
              uploaded: [
                '3 automation scripts',
                '1 healed script (TC-002)',
                '4 screenshots',
                '3 execution videos',
                'HTML execution report',
              ],
              jiraUpdated: true,
            },
          }),
          assistantMsg({
            type: 'text',
            text: 'The workflow is complete! Would you like to test another user story?',
          }),
        ],
        nextStage: 'complete',
      }
    }

    default: {
      return {
        messages: [
          assistantMsg({
            type: 'text',
            text: "I'm ready to help. Please provide a Jira story key (e.g., **PROJ-456**) to get started.",
          }),
        ],
        nextStage: 'awaiting_jira',
      }
    }
  }
}

// ─── Sidebar seed conversations ──────────────────────────────────────────────

export function seedConversations(): Conversation[] {
  return [
    {
      id: 'conv-seed-1',
      title: 'PROJ-123: User Login Feature',
      timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000),
      preview: 'Generated 3 test cases, all passed',
    },
    {
      id: 'conv-seed-2',
      title: 'PROJ-118: Password Reset',
      timestamp: new Date(Date.now() - 24 * 60 * 60 * 1000),
      preview: 'Playwright scripts generated and published',
    },
    {
      id: 'conv-seed-3',
      title: 'PROJ-110: User Registration',
      timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
      preview: '5 test cases approved, 4 passed, 1 healed',
    },
  ]
}
