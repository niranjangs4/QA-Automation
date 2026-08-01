export type ScriptRunStatus = 'queued' | 'running' | 'passed' | 'failed'

export type ExecutionScriptResult = {
  script_id: string
  test_case_id: string
  status: ScriptRunStatus
  error?: string | null
  duration_ms?: number
}

export type ExecutionScreenshot = {
  id: string
  test_case_id: string
  label: string
  captured_at: string
  base64: string
}

export type ExecutionReportStory = {
  key: string
  title: string
  status?: string
  priority?: string
  description?: string
}

export type ExecutionReportCase = {
  id: string
  title: string
  story_key?: string | null
  description?: string | null
  preconditions?: string[]
  steps?: string[]
  expected_results?: string[]
}

export type ExecutionReportContext = {
  stories: ExecutionReportStory[]
  test_cases: ExecutionReportCase[]
  platform?: string
  language?: string
  environment?: string
  target_url?: string
}

export type ExecutionRecord = {
  execution_id: string
  status: 'queued' | 'running' | 'completed' | 'failed'
  started_at: string
  updated_at: string
  environment: string
  browser: string
  scripts: ExecutionScriptResult[]
  logs: string[]
  latest_frame_base64?: string | null
  screenshots?: ExecutionScreenshot[]
  report_context?: ExecutionReportContext
  artifact_root?: string
  summary?: {
    total: number
    passed: number
    failed: number
    skipped: number
  }
}

type GlobalExecStore = {
  __qaExecutions?: Map<string, ExecutionRecord>
}

const g = globalThis as typeof globalThis & GlobalExecStore

function store() {
  if (!g.__qaExecutions) g.__qaExecutions = new Map()
  return g.__qaExecutions
}

export function createExecution(partial: Omit<ExecutionRecord, 'updated_at'> & { updated_at?: string }): ExecutionRecord {
  const record: ExecutionRecord = {
    screenshots: [],
    ...partial,
    updated_at: partial.updated_at || new Date().toISOString(),
  }
  store().set(record.execution_id, record)
  return record
}

export function getExecution(executionId: string): ExecutionRecord | null {
  return store().get(executionId) ?? null
}

export function updateExecution(
  executionId: string,
  patch: Partial<ExecutionRecord> | ((prev: ExecutionRecord) => ExecutionRecord)
): ExecutionRecord | null {
  const prev = store().get(executionId)
  if (!prev) return null
  const next =
    typeof patch === 'function'
      ? patch(prev)
      : { ...prev, ...patch, updated_at: new Date().toISOString() }
  if (typeof patch === 'function') {
    next.updated_at = new Date().toISOString()
  }
  store().set(executionId, next)
  return next
}

export function appendLog(executionId: string, line: string) {
  updateExecution(executionId, (prev) => ({
    ...prev,
    logs: [...prev.logs, line],
    updated_at: new Date().toISOString(),
  }))
}

export function setScriptStatus(
  executionId: string,
  testCaseId: string,
  status: ScriptRunStatus,
  error?: string | null,
  durationMs?: number
) {
  updateExecution(executionId, (prev) => ({
    ...prev,
    scripts: prev.scripts.map((s) =>
      s.test_case_id === testCaseId
        ? { ...s, status, error: error ?? null, duration_ms: durationMs ?? s.duration_ms }
        : s
    ),
    updated_at: new Date().toISOString(),
  }))
}

export function setLatestFrame(executionId: string, base64: string | null) {
  updateExecution(executionId, { latest_frame_base64: base64 })
}

export function addScreenshot(
  executionId: string,
  shot: Omit<ExecutionScreenshot, 'id' | 'captured_at'> & { id?: string; captured_at?: string }
) {
  updateExecution(executionId, (prev) => {
    const nextShot: ExecutionScreenshot = {
      id: shot.id || `shot-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      test_case_id: shot.test_case_id,
      label: shot.label,
      captured_at: shot.captured_at || new Date().toISOString(),
      base64: shot.base64,
    }
    const existing = prev.screenshots || []
    // Cap total evidence images to keep memory reasonable
    const screenshots = [...existing, nextShot].slice(-24)
    return {
      ...prev,
      latest_frame_base64: shot.base64,
      screenshots,
      updated_at: new Date().toISOString(),
    }
  })
}
