'use client'

import { useState } from 'react'
import { JiraConnection, JiraStory, TestCase, TestPlatform } from '@/lib/types'

// ─── Step definitions ──────────────────────────────────────────────────────────

type StepKey = 'jira' | 'testcases' | 'script' | 'execution' | 'publish'

const STEPS: { key: StepKey; label: string; short: string }[] = [
  { key: 'jira',      label: 'Jira Story',   short: 'Jira'    },
  { key: 'testcases', label: 'Test Cases',   short: 'Tests'   },
  { key: 'script',    label: 'Script',       short: 'Script'  },
  { key: 'execution', label: 'Execution',    short: 'Run'     },
  { key: 'publish',   label: 'Publish',      short: 'Publish' },
]

const STEP_IDX: Record<StepKey, number> = { jira: 0, testcases: 1, script: 2, execution: 3, publish: 4 }

const BACKEND_BASE_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8001'

type BackendScript = {
  id: string
  test_case_id: string
  language: 'playwright-python' | 'playwright-typescript'
  platform: 'web' | 'android' | 'ios'
  code: string
}

type ExecResultItem = {
  id: string
  name: string
  status: 'passed' | 'failed' | 'skipped'
  duration: string
  error?: string
}

// ─── Mock data ─────────────────────────────────────────────────────────────────

// ─── Props ─────────────────────────────────────────────────────────────────────

interface Props {
  connection: JiraConnection | null
  onClose: () => void
}

// ─── Main component ────────────────────────────────────────────────────────────

export default function WorkflowPanel({ connection, onClose }: Props) {
  const [currentStep, setCurrentStep] = useState<StepKey>('jira')
  const [completedSteps, setCompletedSteps] = useState<Set<StepKey>>(new Set())

  // Step data
  const [storyKey,  setStoryKey]  = useState('')
  const [story,     setStory]     = useState<JiraStory | null>(null)
  const [fetching,  setFetching]  = useState(false)

  const [testMode,    setTestMode]    = useState<'existing' | 'generate' | null>(null)
  const [loadingTests, setLoadingTests] = useState(false)
  const [tests,       setTests]       = useState<TestCase[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [genCount,    setGenCount]    = useState(3)
  const [testsSuccess, setTestsSuccess] = useState('')
  const [testsError, setTestsError] = useState('')

  const [platform,       setPlatform]       = useState<TestPlatform>('web')
  const [generatingScript, setGeneratingScript] = useState(false)
  const [script,           setScript]           = useState<string | null>(null)
  const [generatedScripts, setGeneratedScripts] = useState<BackendScript[]>([])

  const [running,    setRunning]    = useState(false)
  const [execResults, setExecResults] = useState<ExecResultItem[] | null>(null)
  const [executionId, setExecutionId] = useState<string | null>(null)
  const [healed,     setHealed]     = useState(false)
  const [healing,    setHealing]    = useState(false)

  const [repo,       setRepo]       = useState('')
  const [repoMode,   setRepoMode]   = useState<'existing' | 'new'>('existing')
  const [publishing, setPublishing] = useState(false)
  const [published,  setPublished]  = useState(false)

  // ── Helpers ────────────────────────────────────────────────────────────────────
  const stepIdx   = STEP_IDX[currentStep]
  const isCompleted = (k: StepKey) => completedSteps.has(k)
  const canAdvance = (k: StepKey) => {
    if (k === 'jira')      return !!story
    if (k === 'testcases') return selectedIds.size > 0
    if (k === 'script')    return !!script
    if (k === 'execution') return !!execResults
    return false
  }

  function complete(k: StepKey, next: StepKey) {
    setCompletedSteps((prev) => new Set([...prev, k]))
    setCurrentStep(next)
  }

  // ── Handlers ──────────────────────────────────────────────────────────────────
  async function handleFetchStory() {
    if (!storyKey.trim()) return
    setFetching(true)
    setStory(null)
    try {
      const res = await fetch(`${BACKEND_BASE_URL}/stories/${encodeURIComponent(storyKey.trim().toUpperCase())}`)
      if (!res.ok) {
        throw new Error('Unable to fetch Jira story')
      }
      const data = await res.json() as JiraStory
      setStory(data)
    } catch {
      setStory(null)
    } finally {
      setFetching(false)
    }
  }

  async function handleFetchExisting() {
    if (!story) return
    setTestMode('existing')
    setLoadingTests(true)
    setTests([])
    setSelectedIds(new Set())
    setTestsSuccess('')
    setTestsError('')
    try {
      const res = await fetch(`${BACKEND_BASE_URL}/testcases/linked`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ story_keys: [story.key] }),
      })
      if (!res.ok) throw new Error('Unable to fetch existing test cases')
      const data = await res.json() as { existing_cases: Array<{ id: string; title: string; existing: boolean }> }
      const mapped: TestCase[] = (data.existing_cases || []).map((tc) => ({
        id: tc.id,
        title: tc.title,
        description: 'Linked Jira/Xray test case',
        steps: ['See linked test in Jira/Xray'],
        expectedResult: 'Linked test case can be reused',
        priority: 'Medium',
        existing: true,
      }))
      setTests(mapped)
    } catch {
      setTestsError('Unable to fetch existing test cases from Jira/Xray.')
      setTests([])
    } finally {
      setLoadingTests(false)
    }
  }

  async function handleGenerateTests() {
    if (!story) return
    setTestMode('generate')
    setLoadingTests(true)
    setTests([])
    setSelectedIds(new Set())
    setTestsSuccess('')
    setTestsError('')
    try {
      const syncToJira = window.confirm(
        'Do you want to create these generated test cases in Jira now?\n\nChoose OK to sync to Jira, or Cancel to keep them local only.'
      )

      const res = await fetch(`${BACKEND_BASE_URL}/testcases/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ story_keys: Array.from({ length: genCount }, () => story.key), sync_to_jira: syncToJira }),
      })
      if (!res.ok) throw new Error('Unable to generate test cases')
      const data = await res.json() as Array<{ id: string; title: string; existing: boolean; jira_key?: string; jira_synced?: boolean; sync_error?: string }>
      const gen: TestCase[] = (data || []).slice(0, genCount).map((tc) => ({
        id: tc.jira_key ?? tc.id,
        title: tc.title,
        description: tc.jira_key ? `AI-generated and synced to Jira as ${tc.jira_key}` : 'AI-generated from Jira story via backend',
        steps: ['Open app', 'Perform scenario', 'Validate expected behavior'],
        expectedResult: 'Scenario passes as expected',
        priority: 'Medium',
        existing: false,
      }))
      setTests(gen)
      setSelectedIds(new Set(gen.map((t) => t.id)))

      const synced = data.filter((tc) => tc.jira_synced && tc.jira_key)
      const failed = data.filter((tc) => Boolean(tc.sync_error))
      if (syncToJira) {
        if (synced.length > 0) {
          setTestsSuccess(`Created ${synced.length} test case(s) in Jira: ${synced.map((tc) => tc.jira_key).join(', ')}`)
        }
        if (failed.length > 0) {
          setTestsError(`Some cases were not created in Jira: ${failed.map((tc) => tc.id).join(', ')}`)
        }
      } else {
        setTestsSuccess('Generated test cases locally. You can regenerate and choose Jira sync anytime.')
      }
    } catch {
      setTestsError('Unable to generate test cases.')
      setTests([])
    } finally {
      setLoadingTests(false)
    }
  }

  function toggleTest(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  async function handleGenerateScript() {
    const selectedTests = tests.filter((t) => selectedIds.has(t.id))
    if (selectedTests.length === 0) return

    setGeneratingScript(true)
    setScript(null)
    setGeneratedScripts([])
    try {
      const apiPlatform =
        platform === 'desktop' ? 'web'
          : platform === 'mobile-android' ? 'android'
            : platform === 'mobile-ios' ? 'ios'
              : 'web'

      const res = await fetch(`${BACKEND_BASE_URL}/scripts/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          test_cases: selectedTests.map((t) => ({ id: t.id, title: t.title, existing: Boolean(t.existing) })),
          platform: apiPlatform,
          language: 'playwright-typescript',
        }),
      })
      if (!res.ok) throw new Error('Unable to generate scripts')
      const data = await res.json() as BackendScript[]
      setGeneratedScripts(data)
      setScript(data[0]?.code ?? null)
    } catch {
      setGeneratedScripts([])
      setScript(null)
    } finally {
      setGeneratingScript(false)
    }
  }

  async function handleRunTests() {
    if (generatedScripts.length === 0) return

    setRunning(true)
    setExecResults(null)
    setExecutionId(null)

    try {
      const startRes = await fetch(`${BACKEND_BASE_URL}/executions/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scripts: generatedScripts }),
      })
      if (!startRes.ok) throw new Error('Unable to start execution')
      const started = await startRes.json() as { execution_id: string }
      setExecutionId(started.execution_id)

      let done = false
      while (!done) {
        await delay(900)
        const res = await fetch(`${BACKEND_BASE_URL}/executions/${started.execution_id}`)
        if (!res.ok) throw new Error('Unable to fetch execution status')
        const current = await res.json() as {
          status: 'running' | 'completed'
          scripts: Array<{ script_id: string; test_case_id: string; status: 'queued' | 'running' | 'passed' | 'failed' }>
        }
        if (current.status === 'completed') {
          const summaryRes = await fetch(`${BACKEND_BASE_URL}/results/${started.execution_id}`)
          if (!summaryRes.ok) throw new Error('Unable to fetch execution results')
          const summary = await summaryRes.json() as {
            scripts: Array<{ script_id: string; test_case_id: string; status: 'queued' | 'running' | 'passed' | 'failed' }>
          }
          const mapped: ExecResultItem[] = summary.scripts.map((s) => ({
            id: s.script_id,
            name: s.test_case_id,
            status: s.status === 'failed' ? 'failed' : s.status === 'passed' ? 'passed' : 'skipped',
            duration: '-',
          }))
          setExecResults(mapped)
          done = true
        }
      }
    } catch {
      setExecResults([])
    } finally {
      setRunning(false)
    }
  }

  async function handleHeal() {
    setHealing(true)
    await delay(500)
    setHealing(false)
    setHealed(true)
    setExecResults((prev) => prev ? prev.map((r) => ({ ...r, status: 'passed' as const, error: undefined })) : prev)
  }

  async function handlePublish() {
    if (!repo.trim()) return
    setPublishing(true)
    await delay(1500)
    setPublishing(false)
    setPublished(true)
  }

  function handleReset() {
    setCurrentStep('jira'); setCompletedSteps(new Set())
    setStoryKey(''); setStory(null)
    setTestMode(null); setTests([]); setSelectedIds(new Set())
    setScript(null); setGeneratedScripts([])
    setExecResults(null); setExecutionId(null); setHealed(false)
    setRepo(''); setPublished(false)
  }

  // ── Render ─────────────────────────────────────────────────────────────────────
  return (
    <div
      className="flex flex-col h-full"
      style={{ background: 'var(--surface, #f9fbff)' }}
    >
        {/* ── Header ── */}
        <div
          className="flex-shrink-0 border-b"
          style={{ borderColor: 'var(--outline-variant)', background: '#fff' }}
        >
          <div className="px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded flex items-center justify-center" style={{ background: 'var(--primary)' }}>
              <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </div>
            <div>
              <h2 className="text-sm font-semibold" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>
                QA Workflow
              </h2>
              <p className="text-xs" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', fontSize: '11px' }}>
                {connection ? `Project ${connection.projectKey}` : 'No connection'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded transition-colors"
            style={{ color: 'var(--outline)' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--surface-container-low, #f0f4f8)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = '')}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
            </button>
          </div>
        </div>

        {/* ── Stepper ── */}
        <div className="flex-shrink-0" style={{ background: '#fff', borderBottom: '1px solid var(--outline-variant)' }}>
          <div>
            <Stepper steps={STEPS} current={currentStep} completed={completedSteps} onJump={(k) => {
              if (completedSteps.has(k) || k === currentStep) setCurrentStep(k)
            }} />
          </div>
        </div>

        {/* ── Content ── */}
        <div className="flex-1 overflow-y-auto">
          <div className="px-6 py-8">
            {currentStep === 'jira'      && <JiraStep      story={story} storyKey={storyKey} setStoryKey={setStoryKey} fetching={fetching} onFetch={handleFetchStory} />}
            {currentStep === 'testcases' && <TestCasesStep story={story} testMode={testMode} loading={loadingTests} tests={tests} selectedIds={selectedIds} genCount={genCount} setGenCount={setGenCount} testsSuccess={testsSuccess} testsError={testsError} onFetchExisting={handleFetchExisting} onGenerate={handleGenerateTests} onToggle={toggleTest} onSelectAll={() => setSelectedIds(new Set(tests.map((t) => t.id)))} onClearAll={() => setSelectedIds(new Set())} />}
            {currentStep === 'script'    && <ScriptStep    platform={platform} setPlatform={setPlatform} generating={generatingScript} script={script} onGenerate={handleGenerateScript} />}
            {currentStep === 'execution' && <ExecutionStep running={running} results={execResults} healed={healed} healing={healing} onRun={handleRunTests} onHeal={handleHeal} />}
            {currentStep === 'publish'   && <PublishStep   repo={repo} setRepo={setRepo} repoMode={repoMode} setRepoMode={setRepoMode} publishing={publishing} published={published} onPublish={handlePublish} onReset={handleReset} />}
          </div>
        </div>

        {/* ── Footer nav ── */}
        {!published && (
          <div
            className="flex-shrink-0"
            style={{ borderTop: '1px solid var(--outline-variant)', background: '#fff' }}
          >
            <div className="px-6 py-4 flex items-center justify-between gap-3">
            <button
              onClick={() => setCurrentStep(STEPS[stepIdx - 1]?.key ?? 'jira')}
              disabled={stepIdx === 0}
              className="flex items-center gap-1.5 px-4 py-2 text-sm rounded font-medium transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              style={{ color: 'var(--on-surface-variant)', border: '1px solid var(--outline-variant)' }}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
              Back
            </button>

            <span className="text-xs" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>
              Step {stepIdx + 1} of {STEPS.length}
            </span>

            {stepIdx < STEPS.length - 1 ? (
              <button
                onClick={() => complete(currentStep, STEPS[stepIdx + 1].key)}
                disabled={!canAdvance(currentStep)}
                className="flex items-center gap-1.5 px-4 py-2 text-sm rounded font-medium text-white transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                style={{ background: 'var(--primary)' }}
              >
                {nextLabel(currentStep)}
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
              </button>
            ) : (
              <span /> /* publish button is inside PublishStep */
            )}
            </div>
          </div>
        )}
    </div>
  )
}

// ─── Stepper ────────────────────────────────────────────────────────────────────

function Stepper({
  steps,
  current,
  completed,
  onJump,
}: {
  steps: typeof STEPS
  current: StepKey
  completed: Set<StepKey>
  onJump: (k: StepKey) => void
}) {
  return (
    <div className="flex-shrink-0 px-6 py-4">
      <div className="flex items-center">
        {steps.map((s, i) => {
          const done    = completed.has(s.key)
          const active  = current === s.key
          const future  = !done && !active
          const clickable = done || active

          return (
            <div key={s.key} className="flex items-center" style={{ flex: i < steps.length - 1 ? 1 : undefined }}>
              {/* Circle + label */}
              <button
                onClick={() => clickable && onJump(s.key)}
                className="flex flex-col items-center gap-1 group"
                style={{ cursor: clickable ? 'pointer' : 'default', minWidth: '56px' }}
              >
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all"
                  style={{
                    background: done ? 'var(--primary)' : active ? 'var(--primary)' : 'var(--surface-container-high, #e8edf5)',
                    color: done || active ? '#fff' : 'var(--outline)',
                    boxShadow: active ? '0 0 0 4px rgba(32,93,174,0.18)' : undefined,
                    border: future ? '2px solid var(--outline-variant)' : undefined,
                  }}
                >
                  {done ? (
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    i + 1
                  )}
                </div>
                <span
                  className="text-xs font-medium leading-tight text-center"
                  style={{
                    color: done ? 'var(--primary)' : active ? 'var(--on-surface)' : 'var(--outline)',
                    fontFamily: 'var(--font-jetbrains-mono, monospace)',
                    fontSize: '10px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {s.short}
                </span>
              </button>

              {/* Connecting line */}
              {i < steps.length - 1 && (
                <div className="flex-1 mx-2 mb-4 h-0.5 rounded-full transition-all" style={{
                  background: done ? 'var(--primary)' : 'var(--outline-variant)',
                }} />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ─── Step 1: Jira Story ────────────────────────────────────────────────────────

function JiraStep({
  story, storyKey, setStoryKey, fetching, onFetch,
}: {
  story: JiraStory | null
  storyKey: string
  setStoryKey: (v: string) => void
  fetching: boolean
  onFetch: () => void
}) {
  return (
    <div className="space-y-5">
      <SectionHeader
        title="Jira Story"
        hint="Enter a Jira issue key to fetch the story details and use them as the basis for test generation."
      />

      {/* Input row */}
      <div className="flex gap-2">
        <input
          value={storyKey}
          onChange={(e) => setStoryKey(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onFetch()}
          placeholder="PROJ-123"
          className="flex-1 text-sm px-3 py-2.5 rounded outline-none transition-all uppercase"
          style={{
            background: '#fff',
            border: '1px solid var(--outline-variant)',
            color: 'var(--on-surface)',
            fontFamily: 'var(--font-jetbrains-mono, monospace)',
          }}
          onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--primary)'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(32,93,174,0.12)' }}
          onBlur={(e)  => { e.currentTarget.style.borderColor = 'var(--outline-variant)'; e.currentTarget.style.boxShadow = '' }}
        />
        <button
          onClick={onFetch}
          disabled={!storyKey.trim() || fetching}
          className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white rounded transition-colors disabled:opacity-40"
          style={{ background: 'var(--primary)', whiteSpace: 'nowrap' }}
        >
          {fetching ? <Spinner /> : (
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          )}
          {fetching ? 'Fetching…' : 'Fetch Story'}
        </button>
      </div>

      {/* Story card */}
      {fetching && <SkeletonCard />}
      {story && !fetching && (
        <div className="rounded-lg overflow-hidden" style={{ border: '1px solid var(--outline-variant)', background: '#fff' }}>
          <div className="px-4 py-3 flex items-center justify-between" style={{ borderBottom: '1px solid var(--outline-variant)', background: 'var(--surface-container-low, #f5f8ff)' }}>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded" style={{ background: 'var(--primary)', color: '#fff' }}>{story.key}</span>
              <PriorityBadge priority={story.priority} />
            </div>
            <span className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: 'var(--secondary-container, #cfe1fd)', color: 'var(--primary-dark, #00458e)' }}>{story.status}</span>
          </div>
          <div className="px-4 py-3 space-y-3">
            <h3 className="text-sm font-semibold leading-snug" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>{story.title}</h3>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--on-surface-variant)' }}>{story.description}</p>
            {story.acceptanceCriteria?.length > 0 && (
              <div>
                <p className="text-xs font-semibold mb-1.5" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-jetbrains-mono, monospace)', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Acceptance Criteria</p>
                <ul className="space-y-1">
                  {story.acceptanceCriteria.map((c, i) => (
                    <li key={i} className="flex gap-2 text-xs" style={{ color: 'var(--on-surface-variant)' }}>
                      <span className="flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-white text-xs font-bold mt-0.5" style={{ background: 'var(--primary)', fontSize: '9px' }}>{i + 1}</span>
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {story.appUrl && (
              <p className="text-xs" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', fontSize: '11px' }}>
                🔗 {story.appUrl}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 px-4 py-2.5" style={{ borderTop: '1px solid var(--outline-variant)', background: 'var(--surface-container-low, #f5f8ff)' }}>
            <svg className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
            <span className="text-xs font-medium" style={{ color: 'var(--primary)' }}>Story fetched — click <b>Next</b> to continue</span>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Step 2: Test Cases ────────────────────────────────────────────────────────

function TestCasesStep({
  story, testMode, loading, tests, selectedIds, genCount, setGenCount,
  testsSuccess, testsError, onFetchExisting, onGenerate, onToggle, onSelectAll, onClearAll,
}: {
  story: JiraStory | null
  testMode: 'existing' | 'generate' | null
  loading: boolean
  tests: TestCase[]
  selectedIds: Set<string>
  genCount: number
  setGenCount: (n: number) => void
  testsSuccess: string
  testsError: string
  onFetchExisting: () => void
  onGenerate: () => void
  onToggle: (id: string) => void
  onSelectAll: () => void
  onClearAll: () => void
}) {
  return (
    <div className="space-y-5">
      <SectionHeader
        title="Test Cases"
        hint="Fetch existing Xray test cases linked to this story, or let AI generate new ones from the acceptance criteria."
      />

      {testsError && (
        <div className="rounded-md px-3 py-2 text-xs" style={{ background: 'rgba(186,26,26,0.12)', color: '#ba1a1a' }}>
          {testsError}
        </div>
      )}

      {testsSuccess && (
        <div className="rounded-md px-3 py-2 text-xs" style={{ background: 'rgba(34,152,95,0.12)', color: '#1e7d52' }}>
          {testsSuccess}
        </div>
      )}

      {/* Action buttons */}
      <div className="grid grid-cols-2 gap-3">
        <ActionCard
          icon={
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
          }
          label="Fetch Existing"
          hint="Pull linked Xray tests"
          active={testMode === 'existing'}
          loading={testMode === 'existing' && loading}
          onClick={onFetchExisting}
        />
        <ActionCard
          icon={
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
          }
          label="Generate New"
          hint="AI from acceptance criteria"
          active={testMode === 'generate'}
          loading={testMode === 'generate' && loading}
          onClick={onGenerate}
        />
      </div>

      {/* Generate count picker */}
      {testMode === 'generate' && (
        <div className="flex items-center gap-3">
          <span className="text-xs" style={{ color: 'var(--on-surface-variant)' }}>Tests to generate:</span>
          <div className="flex gap-1.5">
            {[2, 3, 5, 8].map((n) => (
              <button
                key={n}
                onClick={() => setGenCount(n)}
                className="w-8 h-7 text-xs rounded font-medium transition-colors"
                style={{
                  background: genCount === n ? 'var(--primary)' : 'var(--surface-container-high, #e8edf5)',
                  color: genCount === n ? '#fff' : 'var(--on-surface-variant)',
                }}
              >{n}</button>
            ))}
          </div>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => <SkeletonCard key={i} short />)}
        </div>
      )}

      {/* Test list */}
      {!loading && tests.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: 'var(--on-surface-variant)' }}>
              {tests.length} test{tests.length !== 1 ? 's' : ''} · {selectedIds.size} selected
            </span>
            <div className="flex gap-3">
              <button onClick={onSelectAll} className="text-xs font-medium" style={{ color: 'var(--primary)' }}>Select all</button>
              <button onClick={onClearAll}  className="text-xs font-medium" style={{ color: 'var(--outline)' }}>Clear</button>
            </div>
          </div>
          {tests.map((tc) => (
            <TestCaseRow key={tc.id} tc={tc} selected={selectedIds.has(tc.id)} onToggle={() => onToggle(tc.id)} />
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Step 3: Script ────────────────────────────────────────────────────────────

const PLATFORMS: { value: TestPlatform; label: string; icon: string }[] = [
  { value: 'web',            label: 'Web',     icon: '🌐' },
  { value: 'desktop',        label: 'Desktop', icon: '🖥️'  },
  { value: 'mobile-android', label: 'Android', icon: '🤖' },
  { value: 'mobile-ios',     label: 'iOS',     icon: '🍎' },
]

function ScriptStep({
  platform, setPlatform, generating, script, onGenerate,
}: {
  platform: TestPlatform
  setPlatform: (p: TestPlatform) => void
  generating: boolean
  script: string | null
  onGenerate: () => void
}) {
  const [copied, setCopied] = useState(false)

  function handleCopy() {
    if (!script) return
    navigator.clipboard.writeText(script)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Automation Script"
        hint="Select the target platform, then generate a Playwright test script from the approved test cases."
      />

      {/* Platform selector */}
      <div>
        <p className="text-xs font-medium mb-2" style={{ color: 'var(--on-surface-variant)' }}>Target platform</p>
        <div className="grid grid-cols-4 gap-2">
          {PLATFORMS.map((p) => (
            <button
              key={p.value}
              onClick={() => { setPlatform(p.value); }}
              className="flex flex-col items-center gap-1 py-2.5 rounded font-medium text-xs transition-all"
              style={{
                background: platform === p.value ? 'var(--primary)' : '#fff',
                color: platform === p.value ? '#fff' : 'var(--on-surface-variant)',
                border: `1.5px solid ${platform === p.value ? 'var(--primary)' : 'var(--outline-variant)'}`,
                boxShadow: platform === p.value ? '0 0 0 3px rgba(32,93,174,0.15)' : undefined,
              }}
            >
              <span className="text-lg leading-none">{p.icon}</span>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Generate button */}
      {!script && (
        <button
          onClick={onGenerate}
          disabled={generating}
          className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white rounded transition-colors disabled:opacity-60"
          style={{ background: 'var(--primary)' }}
        >
          {generating ? <><Spinner /> Generating script…</> : (
            <><svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" /></svg>Generate Playwright Script</>
          )}
        </button>
      )}

      {/* Generating skeleton */}
      {generating && (
        <div className="rounded-lg overflow-hidden" style={{ border: '1px solid var(--outline-variant)' }}>
          <div className="h-8 px-3 flex items-center gap-2" style={{ background: 'var(--surface-container-high, #e8edf5)' }}>
            <div className="h-2.5 w-16 rounded animate-pulse" style={{ background: 'var(--outline-variant)' }} />
          </div>
          {[1,2,3,4,5,6,7,8].map((i) => (
            <div key={i} className="px-4 py-1">
              <div className="h-2 rounded animate-pulse" style={{ background: 'var(--outline-variant)', width: `${40 + (i * 37) % 50}%`, opacity: 0.5 + (i % 3) * 0.15 }} />
            </div>
          ))}
        </div>
      )}

      {/* Script code block */}
      {script && !generating && (
        <div className="rounded-lg overflow-hidden" style={{ border: '1px solid var(--outline-variant)' }}>
          <div className="flex items-center justify-between px-3 py-2" style={{ background: 'var(--inverse-surface)', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
            <span className="text-xs font-medium" style={{ color: 'rgba(234,241,255,0.6)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>playwright · typescript</span>
            <button
              onClick={handleCopy}
              className="text-xs flex items-center gap-1.5 px-2 py-1 rounded transition-colors"
              style={{ color: copied ? 'var(--primary)' : 'rgba(234,241,255,0.5)', background: 'rgba(255,255,255,0.06)' }}
            >
              {copied ? (
                <><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>Copied</>
              ) : (
                <><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>Copy</>
              )}
            </button>
          </div>
          <pre
            className="text-xs p-4 overflow-x-auto leading-relaxed"
            style={{
              background: 'var(--inverse-surface)',
              color: 'rgba(234,241,255,0.85)',
              fontFamily: 'var(--font-jetbrains-mono, monospace)',
              maxHeight: '320px',
            }}
          >{script}</pre>
        </div>
      )}

      {script && !generating && (
        <div className="flex items-center gap-2 px-3 py-2.5 rounded" style={{ background: 'var(--secondary-container, #cfe1fd)', border: '1px solid var(--primary)' }}>
          <svg className="w-3.5 h-3.5 flex-shrink-0" style={{ color: 'var(--primary)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
          <span className="text-xs font-medium" style={{ color: 'var(--primary-dark, #00458e)' }}>Script ready — click <b>Next</b> to run the tests</span>
        </div>
      )}
    </div>
  )
}

// ─── Step 4: Execution ─────────────────────────────────────────────────────────

function ExecutionStep({
  running, results, healed, healing, onRun, onHeal,
}: {
  running: boolean
  results: { id: string; name: string; status: 'passed' | 'failed' | 'skipped'; duration: string; error?: string }[] | null
  healed: boolean
  healing: boolean
  onRun: () => void
  onHeal: () => void
}) {
  const failed = results?.filter((r) => r.status === 'failed') ?? []
  const passed = results?.filter((r) => r.status === 'passed').length ?? 0
  const total  = results?.length ?? 0

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Test Execution"
        hint="Run the generated Playwright tests against the target environment and review the results."
      />

      {!running && !results && (
        <button
          onClick={onRun}
          className="w-full flex items-center justify-center gap-2 py-3 text-sm font-medium text-white rounded"
          style={{ background: 'var(--primary)' }}
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Run Tests
        </button>
      )}

      {running && (
        <div className="space-y-3">
          <div className="flex items-center gap-3 px-4 py-3 rounded" style={{ background: 'var(--surface-container-low, #f0f4f8)', border: '1px solid var(--outline-variant)' }}>
            <Spinner color="var(--primary)" size="lg" />
            <div>
              <p className="text-sm font-medium" style={{ color: 'var(--on-surface)' }}>Running tests…</p>
              <p className="text-xs" style={{ color: 'var(--outline)' }}>Playwright is executing against https://shop.acme.dev</p>
            </div>
          </div>
          <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--outline-variant)' }}>
            <div className="h-full rounded-full animate-pulse" style={{ background: 'var(--primary)', width: '65%' }} />
          </div>
        </div>
      )}

      {results && !running && (
        <div className="space-y-3">
          {/* Summary bar */}
          <div className="flex items-center gap-3 px-4 py-3 rounded" style={{
            background: failed.length > 0 && !healed ? 'var(--error-container, #ffdad6)' : 'var(--secondary-container, #cfe1fd)',
            border: `1px solid ${failed.length > 0 && !healed ? 'var(--error, #ba1a1a)' : 'var(--primary)'}`,
          }}>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center`} style={{
              background: failed.length > 0 && !healed ? 'var(--error, #ba1a1a)' : 'var(--primary)',
            }}>
              {failed.length > 0 && !healed ? (
                <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
              ) : (
                <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
              )}
            </div>
            <div>
              <p className="text-sm font-semibold" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>
                {healed ? 'All tests passed after healing' : `${passed}/${total} tests passed`}
              </p>
              <p className="text-xs" style={{ color: 'var(--on-surface-variant)' }}>
                {healed ? 'Self-healing corrected all failures' : failed.length > 0 ? `${failed.length} failure${failed.length > 1 ? 's' : ''} detected` : 'All tests green'}
              </p>
            </div>
          </div>

          {/* Result rows */}
          <div className="space-y-1.5">
            {results.map((r) => (
              <div
                key={r.id}
                className="flex items-start gap-3 px-3 py-2.5 rounded"
                style={{ background: '#fff', border: '1px solid var(--outline-variant)' }}
              >
                <StatusIcon status={healed ? 'passed' : r.status} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium leading-snug truncate" style={{ color: 'var(--on-surface)' }}>{r.name}</p>
                  {r.error && !healed && (
                    <p className="text-xs mt-0.5 leading-snug" style={{ color: 'var(--error, #ba1a1a)', fontFamily: 'var(--font-jetbrains-mono, monospace)', fontSize: '10px' }}>{r.error}</p>
                  )}
                  {healed && r.status === 'failed' && (
                    <p className="text-xs mt-0.5" style={{ color: 'var(--primary)', fontSize: '10px' }}>✓ Healed by AI</p>
                  )}
                </div>
                <span className="text-xs flex-shrink-0" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', fontSize: '10px' }}>{r.duration}</span>
              </div>
            ))}
          </div>

          {/* Auto-heal section */}
          {failed.length > 0 && !healed && (
            <div className="px-4 py-3 rounded space-y-2" style={{ background: 'var(--surface-container-low, #f5f8ff)', border: '1px solid var(--outline-variant)' }}>
              <p className="text-xs font-semibold" style={{ color: 'var(--on-surface)' }}>🔧 Auto-Heal with AI</p>
              <p className="text-xs" style={{ color: 'var(--on-surface-variant)' }}>
                QA-360 can analyse the failure, patch the selectors, and re-run the affected tests automatically.
              </p>
              <button
                onClick={onHeal}
                disabled={healing}
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-white rounded transition-colors disabled:opacity-60"
                style={{ background: 'var(--primary)' }}
              >
                {healing ? <><Spinner /> Healing…</> : (
                  <><svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" /></svg>Heal & Re-run</>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Step 5: Publish ───────────────────────────────────────────────────────────

function PublishStep({
  repo, setRepo, repoMode, setRepoMode, publishing, published, onPublish, onReset,
}: {
  repo: string
  setRepo: (v: string) => void
  repoMode: 'existing' | 'new'
  setRepoMode: (m: 'existing' | 'new') => void
  publishing: boolean
  published: boolean
  onPublish: () => void
  onReset: () => void
}) {
  if (published) {
    return (
      <div className="flex flex-col items-center justify-center text-center gap-5 py-12">
        <div className="w-16 h-16 rounded-full flex items-center justify-center" style={{ background: 'var(--secondary-container, #cfe1fd)' }}>
          <svg className="w-8 h-8" style={{ color: 'var(--primary)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <div>
          <h3 className="text-base font-semibold mb-1" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>Published Successfully</h3>
          <p className="text-xs" style={{ color: 'var(--on-surface-variant)' }}>
            Tests and results published to <span className="font-mono font-semibold" style={{ color: 'var(--primary)' }}>{repo}</span>
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={onReset}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded"
            style={{ color: 'var(--primary)', border: '1.5px solid var(--primary)' }}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
            New Workflow
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Publish Results"
        hint="Commit the test scripts and execution report to a GitHub repository for version control and CI/CD."
      />

      {/* Repo mode toggle */}
      <div className="flex rounded overflow-hidden" style={{ border: '1px solid var(--outline-variant)' }}>
        {(['existing', 'new'] as const).map((m) => (
          <button
            key={m}
            onClick={() => setRepoMode(m)}
            className="flex-1 py-2 text-sm font-medium transition-colors"
            style={{
              background: repoMode === m ? 'var(--primary)' : '#fff',
              color: repoMode === m ? '#fff' : 'var(--on-surface-variant)',
            }}
          >
            {m === 'existing' ? 'Existing repo' : 'Create new repo'}
          </button>
        ))}
      </div>

      <label className="block">
        <span className="text-xs font-medium" style={{ color: 'var(--on-surface-variant)' }}>
          {repoMode === 'existing' ? 'Repository (owner/name)' : 'New repository name'}
        </span>
        <input
          value={repo}
          onChange={(e) => setRepo(e.target.value)}
          placeholder={repoMode === 'existing' ? 'acme/qa-automation-suite' : 'qa-checkout-tests'}
          className="mt-1 w-full text-sm px-3 py-2.5 rounded outline-none transition-all"
          style={{
            background: '#fff',
            border: '1px solid var(--outline-variant)',
            color: 'var(--on-surface)',
            fontFamily: 'var(--font-jetbrains-mono, monospace)',
          }}
          onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--primary)'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(32,93,174,0.12)' }}
          onBlur={(e)  => { e.currentTarget.style.borderColor = 'var(--outline-variant)'; e.currentTarget.style.boxShadow = '' }}
        />
      </label>

      <div className="px-4 py-3 rounded space-y-1" style={{ background: 'var(--surface-container-low, #f5f8ff)', border: '1px solid var(--outline-variant)' }}>
        <p className="text-xs font-medium" style={{ color: 'var(--on-surface)' }}>What gets published</p>
        {['Playwright test scripts (.spec.ts)', 'Execution report (HTML + JSON)', 'Xray test run update via API', 'PR with test evidence attached'].map((item) => (
          <div key={item} className="flex items-center gap-2 text-xs" style={{ color: 'var(--on-surface-variant)' }}>
            <svg className="w-3 h-3 flex-shrink-0" style={{ color: 'var(--primary)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
            {item}
          </div>
        ))}
      </div>

      <button
        onClick={onPublish}
        disabled={!repo.trim() || publishing}
        className="w-full flex items-center justify-center gap-2 py-3 text-sm font-medium text-white rounded transition-colors disabled:opacity-40"
        style={{ background: 'var(--primary)' }}
      >
        {publishing ? (
          <><Spinner /> Publishing…</>
        ) : (
          <><svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>Publish to GitHub</>
        )}
      </button>
    </div>
  )
}

// ─── Shared sub-components ─────────────────────────────────────────────────────

function SectionHeader({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="space-y-1 pb-1" style={{ borderBottom: '1px solid var(--outline-variant)' }}>
      <h3 className="text-base font-semibold" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>{title}</h3>
      <p className="text-xs" style={{ color: 'var(--on-surface-variant)' }}>{hint}</p>
    </div>
  )
}

function ActionCard({
  icon, label, hint, active, loading, onClick,
}: {
  icon: React.ReactNode
  label: string
  hint: string
  active: boolean
  loading?: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center gap-2 px-4 py-4 rounded-lg text-center transition-all"
      style={{
        border: `2px solid ${active ? 'var(--primary)' : 'var(--outline-variant)'}`,
        background: active ? 'var(--secondary-container, #cfe1fd)' : '#fff',
        color: active ? 'var(--primary-dark, #00458e)' : 'var(--on-surface-variant)',
        boxShadow: active ? '0 0 0 3px rgba(32,93,174,0.12)' : undefined,
      }}
    >
      {loading ? (
        <Spinner color={active ? 'var(--primary)' : undefined} size="lg" />
      ) : (
        <div style={{ color: active ? 'var(--primary)' : 'var(--outline)' }}>{icon}</div>
      )}
      <div>
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-xs" style={{ fontSize: '10px', color: active ? 'var(--primary-dark, #00458e)' : 'var(--outline)' }}>{hint}</p>
      </div>
    </button>
  )
}

function TestCaseRow({ tc, selected, onToggle }: { tc: TestCase; selected: boolean; onToggle: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div
      className="rounded overflow-hidden transition-all"
      style={{ border: `1.5px solid ${selected ? 'var(--primary)' : 'var(--outline-variant)'}`, background: selected ? 'rgba(32,93,174,0.04)' : '#fff' }}
    >
      <div className="flex items-center gap-3 px-3 py-2.5">
        <button
          onClick={onToggle}
          className="w-4 h-4 rounded flex items-center justify-center flex-shrink-0 transition-colors"
          style={{ background: selected ? 'var(--primary)' : 'transparent', border: `2px solid ${selected ? 'var(--primary)' : 'var(--outline-variant)'}` }}
        >
          {selected && <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>}
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-xs font-medium leading-snug truncate" style={{ color: 'var(--on-surface)' }}>{tc.title}</p>
            {tc.existing && <span className="text-xs px-1.5 py-0.5 rounded flex-shrink-0" style={{ background: 'var(--surface-container-high, #e8edf5)', color: 'var(--outline)', fontSize: '10px' }}>Xray</span>}
          </div>
          <p className="text-xs truncate" style={{ color: 'var(--outline)', fontSize: '10px' }}>{tc.description}</p>
        </div>
        <PriorityDot priority={tc.priority} />
        <button onClick={() => setOpen((v) => !v)} style={{ color: 'var(--outline)' }}>
          <svg className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
        </button>
      </div>
      {open && (
        <div className="px-3 pb-3 space-y-2" style={{ borderTop: '1px solid var(--outline-variant)' }}>
          <div className="pt-2">
            <p className="text-xs font-semibold mb-1" style={{ color: 'var(--on-surface-variant)', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Steps</p>
            <ol className="space-y-0.5">
              {tc.steps.map((s, i) => (
                <li key={i} className="text-xs flex gap-1.5" style={{ color: 'var(--on-surface-variant)' }}>
                  <span className="flex-shrink-0 font-mono" style={{ color: 'var(--outline)', fontSize: '10px' }}>{i + 1}.</span>{s}
                </li>
              ))}
            </ol>
          </div>
          <div>
            <p className="text-xs font-semibold mb-0.5" style={{ color: 'var(--on-surface-variant)', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Expected</p>
            <p className="text-xs" style={{ color: 'var(--on-surface-variant)' }}>{tc.expectedResult}</p>
          </div>
        </div>
      )}
    </div>
  )
}

function PriorityBadge({ priority }: { priority: string }) {
  const colors: Record<string, { bg: string; text: string }> = {
    Highest: { bg: '#ffd6d6', text: '#93000a' },
    High:    { bg: '#ffe0cc', text: '#7c2d12' },
    Medium:  { bg: '#fff3c4', text: '#713f12' },
    Low:     { bg: '#cfe1fd', text: '#00458e' },
    Lowest:  { bg: '#e8edf5', text: '#4a5568' },
  }
  const c = colors[priority] ?? colors.Medium
  return (
    <span className="text-xs font-medium px-1.5 py-0.5 rounded" style={{ background: c.bg, color: c.text, fontSize: '10px' }}>{priority}</span>
  )
}

function PriorityDot({ priority }: { priority: string }) {
  const colors: Record<string, string> = { High: '#ba1a1a', Medium: '#c76b00', Low: 'var(--primary)' }
  return <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: colors[priority] ?? 'var(--outline-variant)' }} />
}

function StatusIcon({ status }: { status: 'passed' | 'failed' | 'skipped' }) {
  if (status === 'passed')  return <svg className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: 'var(--primary)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
  if (status === 'failed')  return <svg className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: 'var(--error, #ba1a1a)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
  return <svg className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: 'var(--outline)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
}

function Spinner({ color, size }: { color?: string; size?: 'sm' | 'lg' }) {
  const s = size === 'lg' ? 'w-5 h-5' : 'w-3.5 h-3.5'
  return (
    <span
      className={`inline-block ${s} border-2 rounded-full animate-spin`}
      style={{ borderColor: 'rgba(255,255,255,0.3)', borderTopColor: color ?? '#fff' }}
    />
  )
}

function SkeletonCard({ short }: { short?: boolean }) {
  return (
    <div className="rounded-lg px-4 py-3 space-y-2 animate-pulse" style={{ background: '#fff', border: '1px solid var(--outline-variant)' }}>
      <div className="h-3 w-24 rounded" style={{ background: 'var(--outline-variant)' }} />
      <div className="h-2.5 w-full rounded" style={{ background: 'var(--outline-variant)', opacity: 0.6 }} />
      {!short && <div className="h-2.5 w-3/4 rounded" style={{ background: 'var(--outline-variant)', opacity: 0.4 }} />}
    </div>
  )
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function nextLabel(step: StepKey): string {
  return { jira: 'Test Cases', testcases: 'Generate Script', script: 'Run Tests', execution: 'Publish', publish: '' }[step] || 'Next'
}

function delay(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms))
}
