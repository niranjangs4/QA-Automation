'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Activity, ArrowUpRight, BarChart3, ChevronLeft, ChevronRight, Code2, Download, Eye,
  FileText, Layers3, LoaderCircle, Play, PlayCircle, RefreshCw, Search, X,
} from 'lucide-react'
import { ChromeExecutionScreen, JiraMarkIcon } from './IntegrationsPanel'
import LightCodeViewer from '@/components/code/LightCodeViewer'
import { useToast } from '@/components/ui/ToastProvider'
import type { JiraConnection } from '@/lib/types'

type ScriptRecord = {
  id: string
  testCaseId: string
  storyKey?: string | null
  jiraKey?: string | null
  jiraSynced?: boolean
  title?: string
  language?: string
  platform?: string
  fileName?: string
  code?: string
  executionId?: string
  executionStatus?: 'passed' | 'failed' | 'queued' | 'running'
  isLoading?: boolean
}

type CachedReport = {
  executionId: string
  html: string
  cachedAt: string
  summary: { total: number; passed: number; failed: number }
  statusByTestCase: Record<string, 'passed' | 'failed' | 'queued' | 'running'>
}

const SCRIPT_LIBRARY_STORAGE_KEY = 'qa360.integration-script-library'
const SCRIPT_REPORT_CACHE_KEY = 'qa360.script-report-cache'
const PAGE_SIZE = 10

function migrateStoredScripts(records: ScriptRecord[]): { records: ScriptRecord[]; changed: boolean } {
  let changed = false

  const next = records.map((script) => {
    if (!/^TC-\d+$/i.test(script.testCaseId || '')) return script

    const candidates = [
      script.fileName || '',
      script.title || '',
      script.code || '',
    ]

    for (const candidate of candidates) {
      const match = candidate.match(/\b(tc-\d+-\d+)\b/i)
      if (match) {
        const migratedId = match[1].toUpperCase()
        if (migratedId !== script.testCaseId) {
          changed = true
          return { ...script, testCaseId: migratedId }
        }
        break
      }
    }

    return {
      ...script,
      jiraKey: script.jiraKey ?? null,
      jiraSynced: script.jiraSynced ?? false,
    }
  })

  return { records: next, changed }
}

export default function ScriptLibraryPanel({ jiraConnection }: { jiraConnection: JiraConnection | null }) {
  const toast = useToast()
  const [scripts, setScripts] = useState<ScriptRecord[]>([])
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [viewingScript, setViewingScript] = useState<ScriptRecord | null>(null)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [reportCache, setReportCache] = useState<Record<string, CachedReport>>({})
  const [executingIds, setExecutingIds] = useState<string[]>([])
  const [executionError, setExecutionError] = useState('')
  const [liveExecution, setLiveExecution] = useState<{ id: string; scriptCount: number } | null>(null)
  const [liveFrame, setLiveFrame] = useState<string | null>(null)
  const [liveConnected, setLiveConnected] = useState(false)
  const [liveProgress, setLiveProgress] = useState('Preparing background Chrome…')
  const [liveRunning, setLiveRunning] = useState(false)
  const [viewingReport, setViewingReport] = useState<ScriptRecord | null>(null)
  const [linkingIds, setLinkingIds] = useState<string[]>([])

  useEffect(() => { refreshScripts() }, [])

  useEffect(() => {
    if (executionError) toast.error({ title: 'Execution failed', message: executionError })
  }, [executionError, toast])

  useEffect(() => {
    if (!liveExecution || !liveRunning) return
    let cancelled = false
    let timer: number | undefined
    const pollFrame = async () => {
      try {
        const response = await fetch(`/api/executions/${liveExecution.id}/frame`, { cache: 'no-store' })
        const frame = await response.json() as { data?: string | null }
        if (cancelled) return
        setLiveConnected(response.ok)
        if (frame.data) setLiveFrame(`data:image/jpeg;base64,${frame.data}`)
      } catch { if (!cancelled) setLiveConnected(false) }
      if (!cancelled) timer = window.setTimeout(pollFrame, 700)
    }
    void pollFrame()
    return () => { cancelled = true; if (timer) window.clearTimeout(timer) }
  }, [liveExecution, liveRunning])

  function refreshScripts() {
    try {
      const parsed = JSON.parse(localStorage.getItem(SCRIPT_LIBRARY_STORAGE_KEY) || '[]')
      const normalized = Array.isArray(parsed) ? parsed : []
      const migrated = migrateStoredScripts(normalized)
      if (migrated.changed) {
        try { localStorage.setItem(SCRIPT_LIBRARY_STORAGE_KEY, JSON.stringify(migrated.records)) } catch { /* storage unavailable */ }
      }
      setScripts(migrated.records)
      const cached = localStorage.getItem(SCRIPT_REPORT_CACHE_KEY) || sessionStorage.getItem(SCRIPT_REPORT_CACHE_KEY) || '{}'
      setReportCache(JSON.parse(cached))
    } catch { setScripts([]) }
  }

  const filteredScripts = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return scripts
    return scripts.filter((script) =>
      `${script.testCaseId} ${script.storyKey || ''} ${script.title || ''} ${script.fileName || ''}`.toLowerCase().includes(needle)
    )
  }, [scripts, query])

  const pageCount = Math.max(1, Math.ceil(filteredScripts.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageScripts = filteredScripts.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const allPageSelected = pageScripts.length > 0 && pageScripts.every((script) => selectedIds.includes(script.id))
  const selectedScripts = scripts.filter((script) => selectedIds.includes(script.id))
  const statusOf = (script: ScriptRecord) => script.executionStatus || (script.executionId ? reportCache[script.executionId]?.statusByTestCase?.[script.testCaseId] : undefined)
  const passedCount = scripts.filter((script) => statusOf(script) === 'passed').length
  const failedCount = scripts.filter((script) => statusOf(script) === 'failed').length
  const notRunCount = scripts.length - passedCount - failedCount
  const executedCount = passedCount + failedCount
  const passRate = executedCount ? Math.round((passedCount / executedCount) * 100) : 0
  const platformCounts = useMemo(() => scripts.reduce<Record<string, number>>((counts, script) => {
    const platform = formatLabel(script.platform || 'web')
    counts[platform] = (counts[platform] || 0) + 1
    return counts
  }, {}), [scripts])
  const languageCounts = useMemo(() => scripts.reduce<Record<string, number>>((counts, script) => {
    const language = formatLabel(script.language || 'playwright-typescript')
    counts[language] = (counts[language] || 0) + 1
    return counts
  }, {}), [scripts])

  function togglePage() {
    const pageIds = pageScripts.map(({ id }) => id)
    setSelectedIds((current) => allPageSelected
      ? current.filter((id) => !pageIds.includes(id))
      : Array.from(new Set([...current, ...pageIds])))
  }

  function toggleScript(id: string) {
    setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }

  function persistScripts(update: (current: ScriptRecord[]) => ScriptRecord[]) {
    setScripts((current) => {
      const next = update(current)
      try { localStorage.setItem(SCRIPT_LIBRARY_STORAGE_KEY, JSON.stringify(next)) } catch { /* storage unavailable */ }
      return next
    })
  }

  function fileName(script: ScriptRecord) {
    return script.fileName || `${script.testCaseId.replace(/[^a-zA-Z0-9_-]/g, '_')}.spec.ts`
  }

  function downloadFile(name: string, content: string, type = 'text/plain;charset=utf-8') {
    const url = URL.createObjectURL(new Blob([content], { type }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = name
    anchor.click()
    URL.revokeObjectURL(url)
  }

  function downloadScript(script: ScriptRecord) {
    downloadFile(fileName(script), script.code || '')
  }

  function downloadSelected() {
    if (selectedScripts.length === 1) return downloadScript(selectedScripts[0])
    const bundle = selectedScripts.map((script) =>
      `${'='.repeat(80)}\n${fileName(script)} | ${script.testCaseId}\n${'='.repeat(80)}\n\n${script.code || '// No code available'}\n`
    ).join('\n')
    downloadFile(`qa-scripts-${new Date().toISOString().slice(0, 10)}.txt`, bundle)
  }

  function deleteSelected() {
    if (!selectedScripts.length) return
    const selectedSet = new Set(selectedIds)
    persistScripts((current) => current.filter((script) => !selectedSet.has(script.id)))
    setSelectedIds([])
    toast.success({
      title: 'Scripts removed',
      message: `${selectedScripts.length} script${selectedScripts.length === 1 ? '' : 's'} removed from the library.`,
    })
  }

  async function linkScriptToJira(script: ScriptRecord) {
    if (!jiraConnection) {
      toast.error({ title: 'Jira not connected', message: 'Connect Jira first, then link this test case.' })
      return
    }

    if (!script.storyKey) {
      toast.error({ title: 'Story key missing', message: 'This script does not have a linked user story yet.' })
      return
    }

    setLinkingIds((current) => Array.from(new Set([...current, script.id])))

    try {
      const response = await fetch('/api/v1/templates/testcases/upload-to-jira', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requirement_id: script.storyKey,
          upload_mode: 'single',
          jira: {
            base_url: jiraConnection.baseUrl,
            email: jiraConnection.email,
            api_token: jiraConnection.apiToken,
            project_key: jiraConnection.projectKey,
          },
          testcases: [{
            id: script.testCaseId,
            title: script.title || script.testCaseId,
            story_key: script.storyKey,
            jira_key: script.jiraKey || null,
            jira_synced: false,
            existing: false,
            description: `Generated automation script from Script Library.\nPlatform: ${formatLabel(script.platform || 'web')}\nLanguage: ${formatLabel(script.language || 'playwright-typescript')}\nFile: ${fileName(script)}`,
          }],
        }),
      })

      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result?.error || `Unable to link test case (${response.status})`)

      const synced = Array.isArray(result?.synced_cases) ? result.synced_cases[0] : null
      const jiraKey = synced?.jira_key || script.jiraKey || script.testCaseId
      const jiraSynced = synced?.jira_synced ?? true

      persistScripts((current) => current.map((item) => item.id === script.id ? { ...item, jiraKey, jiraSynced } : item))
      setViewingScript((current) => current?.id === script.id ? { ...current, jiraKey, jiraSynced } : current)
      setViewingReport((current) => current?.id === script.id ? { ...current, jiraKey, jiraSynced } : current)

      toast.success({ title: 'Linked to Jira', message: `${jiraKey} linked to ${script.storyKey}.` })
    } catch (error) {
      toast.error({
        title: 'Unable to link test case',
        message: error instanceof Error ? error.message : 'Please try again.',
      })
    } finally {
      setLinkingIds((current) => current.filter((id) => id !== script.id))
    }
  }

  function reportUrl(script: ScriptRecord, download = false) {
    return script.executionId
      ? `/api/executions/${script.executionId}/report?format=html${download ? '&download=1' : ''}`
      : ''
  }

  function cachedReport(script: ScriptRecord) {
    return script.executionId ? reportCache[script.executionId] : undefined
  }

  function viewReport(script: ScriptRecord) {
    if (script.executionId) setViewingReport(script)
  }

  function downloadReport(script: ScriptRecord) {
    const cached = cachedReport(script)
    if (cached?.html) {
      downloadFile(`qa-report-${script.executionId}.html`, cached.html, 'text/html;charset=utf-8')
      return
    }
    if (script.executionId) window.open(reportUrl(script, true), '_blank', 'noopener,noreferrer')
  }

  async function executeScripts(scriptsToRun: ScriptRecord[]) {
    const runnable = scriptsToRun.filter((script) => Boolean(script.code))
    if (!runnable.length) return
    const ids = runnable.map((script) => script.id)
    setExecutingIds((current) => Array.from(new Set([...current, ...ids])))
    setExecutionError('')

    try {
      const response = await fetch('/api/v1/templates/execution/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          run_type: 'web',
          testcase_ids: runnable.map((script) => script.testCaseId),
          scripts: runnable.map((script) => ({
            id: script.id, testCaseId: script.testCaseId, file_name: script.fileName, code: script.code,
          })),
          environment_id: 'local', browser: 'chrome', fail_fast: false,
          platform: runnable[0].platform || 'web',
          language: runnable[0].language || 'playwright-typescript',
          report_context: {
            platform: (runnable[0].platform || 'web').toUpperCase(),
            language: runnable[0].language || 'playwright-typescript',
            environment: 'local', target_url: 'https://www.amazon.in/', stories: [],
            test_cases: runnable.map((script) => ({
              id: script.testCaseId, title: script.title || script.testCaseId,
              story_key: script.storyKey || null, description: null,
            })),
          },
        }),
      })
      if (!response.ok) throw new Error(`Unable to start execution (${response.status})`)
      const result = await response.json() as { resource_id?: string; execution_id?: string }
      const executionId = result.resource_id || result.execution_id
      if (!executionId) throw new Error('Execution ID was not returned.')

      setLiveFrame(null)
      setLiveConnected(false)
      setLiveProgress(`Starting ${runnable.length} script${runnable.length === 1 ? '' : 's'}…`)
      setLiveRunning(true)
      setLiveExecution({ id: executionId, scriptCount: runnable.length })
      toast.loading({ title: 'Preparing execution', message: `${runnable.length} script${runnable.length === 1 ? '' : 's'} starting in background Chrome.` })

      persistScripts((current) => current.map((script) => ids.includes(script.id)
        ? { ...script, executionId, executionStatus: 'running' }
        : script
      ))
      await pollExecution(executionId, runnable)
    } catch (error) {
      setExecutionError(error instanceof Error ? error.message : 'Unable to execute scripts.')
      setLiveRunning(false)
      setLiveProgress('Execution connection failed')
      persistScripts((current) => current.map((script) =>
        ids.includes(script.id) && script.executionStatus === 'running'
          ? { ...script, executionStatus: 'queued' }
          : script
      ))
    } finally {
      setExecutingIds((current) => current.filter((id) => !ids.includes(id)))
    }
  }

  async function pollExecution(executionId: string, executed: ScriptRecord[]) {
    for (;;) {
      await new Promise((resolve) => window.setTimeout(resolve, 1200))
      const response = await fetch(`/api/executions/${executionId}/status`, { cache: 'no-store' })
      if (!response.ok) throw new Error('Unable to read execution status.')
      const record = await response.json() as {
        status: string
        scripts?: Array<{ test_case_id: string; status: 'passed' | 'failed' | 'queued' | 'running' }>
        summary?: { total: number; passed: number; failed: number }
      }
      const statuses = Object.fromEntries((record.scripts || []).map((item) => [item.test_case_id, item.status])) as CachedReport['statusByTestCase']
      const completed = Object.values(statuses).filter((status) => status === 'passed' || status === 'failed').length
      const active = Object.values(statuses).filter((status) => status === 'running').length
      setLiveProgress(active > 0 ? `Running · ${completed} of ${executed.length} completed` : `${completed} of ${executed.length} completed`)
      persistScripts((current) => current.map((script) =>
        script.executionId === executionId && statuses[script.testCaseId]
          ? { ...script, executionStatus: statuses[script.testCaseId] }
          : script
      ))

      if (['completed', 'failed', 'success'].includes(record.status)) {
        setLiveRunning(false)
        setLiveProgress(`Execution complete · ${record.summary?.passed ?? 0} passed · ${record.summary?.failed ?? 0} failed`)
        let html = ''
        try {
          const report = await fetch(`/api/executions/${executionId}/report?format=html`, { cache: 'no-store' })
          if (report.ok) html = await report.text()
        } catch { /* statuses are still retained */ }
        const cached: CachedReport = {
          executionId, html, cachedAt: new Date().toISOString(),
          summary: record.summary || {
            total: executed.length,
            passed: Object.values(statuses).filter((status) => status === 'passed').length,
            failed: Object.values(statuses).filter((status) => status === 'failed').length,
          },
          statusByTestCase: statuses,
        }
        setReportCache((current) => {
          const next = { ...current, [executionId]: cached }
          try { localStorage.setItem(SCRIPT_REPORT_CACHE_KEY, JSON.stringify(next)) }
          catch { try { sessionStorage.setItem(SCRIPT_REPORT_CACHE_KEY, JSON.stringify(next)) } catch { /* ignore */ } }
          return next
        })
        toast.success({
          title: 'Execution completed',
          message: `${cached.summary.passed} passed · ${cached.summary.failed} failed. The HTML report has been preserved.`,
        })
        return
      }
    }
  }

  return (
    <section className="flex h-full min-h-0 flex-col overflow-y-auto bg-[#f4f6fb] text-[#152033]">
      <header className="shrink-0 px-6 pt-6 pb-2 lg:px-8">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#1a1c1e]">Script Analysis Report</h1>
            <p className="mt-1 text-sm text-[#5e6674]">Review generated test scripts and their execution reports.</p>
          </div>
        </div>
      </header>

      <div className="mx-auto flex min-h-0 w-full max-w-[1600px] flex-1 flex-col gap-4 px-4 pt-4 pb-8 lg:px-6 lg:pt-6 lg:pb-10">
        <div className="ux-card-grid shrink-0 grid-cols-2 lg:grid-cols-4">
          <Metric label="Total Scripts" value={scripts.length} tone="amber" />
          <Metric label="Passed" value={passedCount} tone="green" />
          <Metric label="Failed" value={failedCount} tone="red" />
          <Metric label="Not Run" value={notRunCount} tone="purple" />
        </div>
        <div className="ux-card-grid shrink-0 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#dfe5ee] bg-white p-4 shadow-[0_5px_18px_rgba(16,24,40,0.05)]">
            <div className="flex items-start justify-between"><div><p className="text-sm font-bold text-[#1d2939]">Execution health</p><p className="mt-0.5 text-xs text-[#667085]">Outcome of executed automation scripts</p></div><div className="grid size-9 place-items-center rounded-full bg-[#e9f8ef] text-[#087443]"><Activity size={17} /></div></div>
            <div className="mt-4 flex items-end gap-5">
              <div><p className="text-3xl font-bold tracking-[-0.04em] text-[#1d2939]">{passRate}%</p><p className="text-[11px] font-semibold uppercase tracking-wider text-[#667085]">Pass rate</p></div>
              <div className="min-w-0 flex-1 pb-1"><div className="flex h-3 overflow-hidden rounded-full bg-[#eef1f5]"><span className="bg-[#24a66a]" style={{ width: `${scripts.length ? (passedCount / scripts.length) * 100 : 0}%` }} /><span className="bg-[#ef6461]" style={{ width: `${scripts.length ? (failedCount / scripts.length) * 100 : 0}%` }} /><span className="bg-[#8c76e8]" style={{ width: `${scripts.length ? (notRunCount / scripts.length) * 100 : 0}%` }} /></div><div className="mt-2 flex flex-wrap gap-4 text-[10px] font-semibold text-[#667085]"><span><i className="mr-1.5 inline-block size-2 rounded-full bg-[#24a66a]" />Passed</span><span><i className="mr-1.5 inline-block size-2 rounded-full bg-[#ef6461]" />Failed</span><span><i className="mr-1.5 inline-block size-2 rounded-full bg-[#8c76e8]" />Not run</span></div></div>
            </div>
          </div>
          <div className="rounded-2xl border border-[#dfe5ee] bg-white p-4 shadow-[0_5px_18px_rgba(16,24,40,0.05)]">
            <div className="flex items-start justify-between"><div><p className="text-sm font-bold text-[#1d2939]">Library breakdown</p><p className="mt-0.5 text-xs text-[#667085]">Coverage by platform and framework</p></div><div className="grid size-9 place-items-center rounded-full bg-[#eeeaff] text-[#6d55d8]"><Layers3 size={17} /></div></div>
            <div className="mt-3 grid grid-cols-2 gap-5"><Breakdown title="Platforms" values={platformCounts} total={scripts.length} color="#4d7fe5" /><Breakdown title="Languages" values={languageCounts} total={scripts.length} color="#8c76e8" /></div>
          </div>
        </div>
        <div className="mb-2 flex shrink-0 flex-col overflow-hidden rounded-2xl border border-[#cfd8e6] bg-white shadow-[0_7px_24px_rgba(16,24,40,0.08)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eaecf0] p-4">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <div className="shrink-0"><p className="text-sm font-bold text-[#1d2939]">Script history</p><p className="text-[11px] text-[#98a2b3]">{filteredScripts.length} records</p></div>
              <div className="relative w-full max-w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#98a2b3]" size={16} />
                <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder="Search scripts..." className="h-9 w-full rounded-xl border border-[#d7deea] bg-[#f8faff] pl-9 pr-3 text-xs outline-none transition focus:border-[#76a9ff] focus:bg-white focus:ring-2 focus:ring-[#eaf1ff]" />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button onClick={refreshScripts} title="Refresh scripts" aria-label="Refresh scripts" className="grid size-9 place-items-center rounded-lg border border-[#d7deea] bg-white text-[#667085] hover:bg-[#f8faff] hover:text-[#205dae]"><RefreshCw size={15} /></button>
              <span className="text-xs font-medium text-[#667085]">{selectedIds.length} selected</span>
              {selectedScripts.length > 0 && (
                <>
                  <button
                    disabled={!selectedScripts.length}
                    onClick={downloadSelected}
                    title="Download selected scripts"
                    aria-label="Download selected scripts"
                    className="grid size-9 place-items-center rounded-lg border border-[#bde5ce] bg-[#e9f8ef] text-[#087443] shadow-sm hover:bg-[#dcf3e5] disabled:opacity-40"
                  >
                    <Download size={14} />
                  </button>
                  <button
                    disabled={!selectedScripts.length}
                    onClick={deleteSelected}
                    title="Delete selected scripts"
                    aria-label="Delete selected scripts"
                    className="grid size-9 place-items-center rounded-lg border border-[#f3c7c2] bg-[#fff1ef] text-[#b42318] shadow-sm hover:bg-[#ffe4e1] disabled:opacity-40"
                  >
                    <X size={14} />
                  </button>
                </>
              )}
              <button disabled={!selectedScripts.length || selectedScripts.some((script) => executingIds.includes(script.id) || !script.code)} onClick={() => void executeScripts(selectedScripts)} className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#205dae] px-3 text-xs font-semibold text-white shadow-sm hover:bg-[#1a4f97] disabled:opacity-40">{selectedScripts.some((script) => executingIds.includes(script.id)) ? <LoaderCircle className="animate-spin" size={14} /> : <Play size={14} fill="currentColor" />} Execute selected</button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-[linear-gradient(180deg,#f8faff,#f2f5fb)]">
                <tr className="border-b border-[#dfe5ee]">
                  <Th className="w-14 text-center">S.No</Th>
                  <Th className="w-12 text-center"><input type="checkbox" aria-label="Select all scripts on this page" checked={allPageSelected} onChange={togglePage} className="size-4 accent-[#22a06b]" /></Th>
                  <Th className="w-[112px]">Test Case ID</Th>
                  <Th className="w-[124px]">User Story ID</Th>
                  <Th>Test Case / Script Title</Th>
                  <Th className="w-[292px] text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {pageScripts.map((script, index) => (
                  <tr key={script.id} onClick={() => toggleScript(script.id)} className={`cursor-pointer border-b transition ${selectedIds.includes(script.id) ? 'border-[#b7e4c7] bg-[#ecfdf3] hover:bg-[#e2f9eb]' : 'border-[#eaecf0] bg-white hover:bg-[#f8faff]'}`}>
                    <Td className="text-center text-[#667085]">{(currentPage - 1) * PAGE_SIZE + index + 1}</Td>
                    <Td className="text-center"><input type="checkbox" aria-label={`Select ${displayScriptCaseId(script)}`} checked={selectedIds.includes(script.id)} onClick={(event) => event.stopPropagation()} onChange={() => toggleScript(script.id)} className="size-4 accent-[#22a06b]" /></Td>
                    <Td>{script.jiraSynced && script.jiraKey ? <span className="inline-flex max-w-full truncate rounded-lg bg-[#eaf1ff] px-2 py-1 font-bold text-[#205dae]">{script.jiraKey}</span> : <span className="inline-flex max-w-full truncate rounded-lg bg-[#f2f4f7] px-2 py-1 font-semibold text-[#667085]">Not linked</span>}</Td>
                    <Td><span className={`inline-flex max-w-full truncate rounded-lg px-2 py-1 font-semibold ${script.storyKey ? 'bg-[#eeeaff] text-[#6d55d8]' : 'bg-[#f2f4f7] text-[#98a2b3]'}`}>{script.storyKey || '—'}</span></Td>
                    <Td><div className="flex min-w-0 items-center gap-2"><p className="min-w-0 flex-1 truncate font-semibold text-[#344054]" title={script.title || fileName(script)}>{script.title || fileName(script)}</p><StatusPill status={statusOf(script)} /></div><p className="mt-1 truncate text-[11px] text-[#98a2b3]">{formatLabel(script.language || 'playwright-typescript')} · {formatLabel(script.platform || 'web')}</p></Td>
                    <Td className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Action tone="run" label={executingIds.includes(script.id) ? 'Running' : 'Execute'} icon={executingIds.includes(script.id) ? <LoaderCircle className="animate-spin" size={14} /> : <PlayCircle size={15} />} onClick={() => void executeScripts([script])} disabled={!script.code || executingIds.includes(script.id)} />
                        <Action tone="view" label="View" icon={<Eye size={15} />} onClick={() => setViewingScript(script)} disabled={!script.code} />
                        <Action tone="report" label="View report" title={script.executionId ? 'View generated report dashboard' : 'Execute this script to generate a report'} icon={<BarChart3 size={15} />} onClick={() => viewReport(script)} disabled={!script.executionId} compact />
                        {!script.jiraSynced && <Action tone="link" label={linkingIds.includes(script.id) ? 'Linking' : 'Link Jira'} title={jiraConnection ? 'Link this test case to Jira' : 'Connect Jira to link this test case'} icon={linkingIds.includes(script.id) ? <LoaderCircle className="animate-spin" size={16} /> : <JiraMarkIcon size={20} />} onClick={() => void linkScriptToJira(script)} disabled={linkingIds.includes(script.id) || !jiraConnection || !script.storyKey} compact />}
                      </div>
                    </Td>
                  </tr>
                ))}
                {!pageScripts.length && <tr><td colSpan={6}><EmptyState hasScripts={scripts.length > 0} /></td></tr>}
              </tbody>
            </table>
          </div>

          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#e1e6ee] bg-[#fbfcff] px-4 py-3.5">
            <p className="text-xs text-[#667085]">Showing {filteredScripts.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0}–{Math.min(currentPage * PAGE_SIZE, filteredScripts.length)} of {filteredScripts.length}</p>
            <div className="flex items-center gap-2">
              <button disabled={currentPage === 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="grid size-8 place-items-center rounded-lg border border-[#d0d5dd] text-[#475467] disabled:opacity-35"><ChevronLeft size={16} /></button>
              <span className="min-w-20 text-center text-xs font-semibold text-[#475467]">Page {currentPage} of {pageCount}</span>
              <button disabled={currentPage === pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} className="grid size-8 place-items-center rounded-lg border border-[#d0d5dd] text-[#475467] disabled:opacity-35"><ChevronRight size={16} /></button>
            </div>
          </footer>
        </div>
      </div>

      {viewingScript && <ScriptViewer script={viewingScript} fileName={fileName(viewingScript)} onClose={() => setViewingScript(null)} onDownload={() => downloadScript(viewingScript)} />}
      {viewingReport && <ReportViewer script={viewingReport} onClose={() => setViewingReport(null)} onDownloadHtml={() => downloadReport(viewingReport)} />}
      {liveExecution && (
        <div className="fixed inset-0 z-[110] grid place-items-center bg-[#101828]/70 p-8 backdrop-blur-[2px]">
          <div role="dialog" aria-modal="true" aria-label="Live script execution" className="flex max-h-[88vh] w-[min(900px,calc(100vw-64px))] flex-col overflow-hidden rounded-2xl border border-[#d0d5dd] bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#eaecf0] px-5 py-4">
              <div>
                <div className="flex items-center gap-2"><h2 className="text-base font-bold text-[#1d2939]">Live Execution</h2><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${liveRunning ? 'bg-[#dcfae6] text-[#087443]' : 'bg-[#eaf1ff] text-[#205dae]'}`}>{liveRunning ? 'RUNNING' : 'COMPLETED'}</span></div>
                <p className="mt-1 text-xs text-[#667085]">{liveExecution.scriptCount} script{liveExecution.scriptCount === 1 ? '' : 's'} · {liveExecution.id}</p>
              </div>
              <button onClick={() => setLiveExecution(null)} aria-label="Close live execution" className="grid size-9 place-items-center rounded-lg border border-[#d0d5dd] text-[#475467] hover:bg-[#f8fafc]"><X size={18} /></button>
            </div>
            <div className="min-h-0 p-3">
              <ChromeExecutionScreen
                screencastSrc={liveFrame}
                screencastConnected={liveConnected}
                executionId={liveExecution.id}
                progressLabel={liveProgress}
                addressHint="https://www.amazon.in/ · guest session"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function Th({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <th className={`px-4 py-3 text-[11px] font-bold uppercase tracking-[0.06em] text-[#667085] ${className}`}>{children}</th>
}

function Td({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <td className={`px-4 py-3.5 text-sm text-[#475467] ${className}`}>{children}</td>
}

function Metric({ label, value, tone }: { label: string; value: number; tone: 'amber' | 'green' | 'red' | 'purple' }) {
  const styles = {
    amber: { accent: '#9a6200', background: 'linear-gradient(135deg,#f6d896,#edbd67)', border: '#e2b75f' },
    green: { accent: '#087443', background: 'linear-gradient(135deg,#ddf8e8,#c5f0d8)', border: '#b4e5ca' },
    red: { accent: '#b42318', background: 'linear-gradient(135deg,#fff0ee,#ffddda)', border: '#f5cbc7' },
    purple: { accent: '#6247c7', background: 'linear-gradient(135deg,#eeeaff,#ded7ff)', border: '#d3cafb' },
  }[tone]
  return <div className="group flex min-h-[82px] items-center justify-between rounded-2xl border px-4 py-3 shadow-[0_4px_14px_rgba(16,24,40,0.05)] transition hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(16,24,40,0.08)]" style={{ background: styles.background, borderColor: styles.border }}>
    <div><p className="text-[10px] font-bold uppercase tracking-[0.08em]" style={{ color: styles.accent }}>{label}</p><p className="mt-1 text-3xl font-bold tracking-[-0.04em] text-[#1d2939]">{value}</p></div>
    <span className="grid size-8 place-items-center rounded-full bg-white/75 shadow-sm" style={{ color: styles.accent }}><ArrowUpRight size={15} /></span>
  </div>
}

function Breakdown({ title, values, total, color }: { title: string; values: Record<string, number>; total: number; color: string }) {
  const entries = Object.entries(values).sort((a, b) => b[1] - a[1]).slice(0, 2)
  return <div><p className="text-[10px] font-bold uppercase tracking-wider text-[#98a2b3]">{title}</p><div className="mt-1.5 space-y-1.5">{entries.length ? entries.map(([label, count]) => <div key={label}><div className="mb-0.5 flex justify-between gap-2 text-[10px] font-medium text-[#475467]"><span className="truncate">{label}</span><span>{count}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-[#eef1f5]"><div className="h-full rounded-full" style={{ width: `${total ? (count / total) * 100 : 0}%`, background: color }} /></div></div>) : <p className="text-xs text-[#98a2b3]">No data yet</p>}</div></div>
}

function Action({ label, title, icon, onClick, disabled, compact, tone = 'view' }: { label: string; title?: string; icon: React.ReactNode; onClick: () => void; disabled?: boolean; compact?: boolean; tone?: 'run' | 'view' | 'download' | 'report' | 'link' }) {
  const tones = {
    run: 'border-[#c9dafa] bg-[#eaf1ff] text-[#205dae] hover:bg-[#dce8ff]',
    view: 'border-[#d4ccfb] bg-[#f2efff] text-[#6d55d8] hover:bg-[#e8e2ff]',
    download: 'border-[#bde5ce] bg-[#e9f8ef] text-[#087443] hover:bg-[#dcf3e5]',
    report: 'border-[#f0d69b] bg-[#fff7df] text-[#9a6200] hover:bg-[#ffefc5]',
    link: 'border-transparent bg-transparent px-1 text-[#205dae] hover:text-[#1a4f97]',
  }
  return <button title={title || label} aria-label={title || label} disabled={disabled} onClick={(event) => { event.stopPropagation(); onClick(); }} className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold transition disabled:opacity-35 ${tones[tone]}`}>{icon}{!compact && <span>{label}</span>}</button>
}

function StatusPill({ status }: { status?: ScriptRecord['executionStatus'] }) {
  const styles = status === 'passed'
    ? 'bg-[#dcfae6] text-[#087443]'
    : status === 'failed'
      ? 'bg-[#fee4e2] text-[#b42318]'
      : status === 'running'
        ? 'bg-[#eaf1ff] text-[#205dae]'
        : 'bg-[#f2f4f7] text-[#667085]'
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${styles}`}><i className="size-1.5 rounded-full bg-current" />{status || 'not run'}</span>
}

function ScriptViewer({ script, fileName, onClose, onDownload }: { script: ScriptRecord; fileName: string; onClose: () => void; onDownload: () => void }) {
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [onClose])

  return <div className="fixed inset-0 z-[100] flex flex-col bg-[#ffffff] text-[#1f2328]">
    <header className="flex shrink-0 flex-wrap items-start justify-between gap-4 border-b border-[#d8e0ec] bg-[linear-gradient(180deg,#fdfefe,#f4f8ff)] px-5 py-4 shadow-[0_4px_18px_rgba(16,24,40,0.04)]">
      <div className="flex min-w-0 items-start gap-3">
        <div className="grid size-11 shrink-0 place-items-center rounded-2xl border border-[#cfe0fb] bg-[linear-gradient(145deg,#eef5ff,#ffffff)] text-[#0969da] shadow-sm"><Code2 size={18} /></div>
        <div className="min-w-0"><p className="truncate text-sm font-bold text-[#24292f]">{fileName}</p><p className="mt-0.5 text-xs text-[#57606a]">{script.testCaseId}{script.storyKey ? ` · ${script.storyKey}` : ''} · {formatLabel(script.language || 'playwright-typescript')}</p></div>
      </div>
      <div className="flex items-center gap-2"><button onClick={onDownload} className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#d0d7de] bg-white px-3.5 text-xs font-semibold text-[#24292f] shadow-sm hover:bg-[#f3f4f6]"><Download size={15} /> Download script</button><button onClick={onClose} aria-label="Close full-screen script viewer" className="grid size-10 place-items-center rounded-xl border border-[#d0d7de] bg-white text-[#57606a] shadow-sm hover:bg-[#f3f4f6]"><X size={18} /></button></div>
    </header>
    <LightCodeViewer code={script.code || '// No code is available for this script.'} language={script.language || ''} className="min-h-0 flex-1" />
  </div>
}

function ReportViewer({ script, onClose, onDownloadHtml }: { script: ScriptRecord; onClose: () => void; onDownloadHtml: () => void }) {
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [onClose])

  if (!script.executionId) return null

  const htmlUrl = `/api/executions/${script.executionId}/report?format=html`
  const pdfUrl = `/api/executions/${script.executionId}/report?format=pdf&download=1`

  return <div className="fixed inset-0 z-[105] flex flex-col bg-[#ffffff] text-[#1f2328]">
    <header className="flex shrink-0 flex-wrap items-start justify-between gap-4 border-b border-[#d8e0ec] bg-[linear-gradient(180deg,#fdfefe,#f7fbf8)] px-5 py-4 shadow-[0_4px_18px_rgba(16,24,40,0.04)]">
      <div className="flex min-w-0 items-start gap-3">
        <div className="grid size-11 shrink-0 place-items-center rounded-2xl border border-[#f0d69b] bg-[linear-gradient(145deg,#fff7df,#ffffff)] text-[#9a6200] shadow-sm"><BarChart3 size={18} /></div>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-[#24292f]">Execution report dashboard</p>
          <p className="mt-0.5 text-xs text-[#57606a]">{script.testCaseId}{script.storyKey ? ` · ${script.storyKey}` : ''} · {script.executionId}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => window.open(htmlUrl, '_blank', 'noopener,noreferrer')} className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#d0d7de] bg-white px-3.5 text-xs font-semibold text-[#24292f] shadow-sm hover:bg-[#f3f4f6]"><Eye size={15} /> Open HTML</button>
        <button onClick={onDownloadHtml} className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#d0d7de] bg-white px-3.5 text-xs font-semibold text-[#24292f] shadow-sm hover:bg-[#f3f4f6]"><Download size={15} /> Download HTML</button>
        <button onClick={() => window.open(pdfUrl, '_blank', 'noopener,noreferrer')} className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#d0d7de] bg-white px-3.5 text-xs font-semibold text-[#24292f] shadow-sm hover:bg-[#f3f4f6]"><Download size={15} /> Download PDF</button>
        <button onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#d0d7de] bg-white px-3.5 text-xs font-semibold text-[#24292f] shadow-sm hover:bg-[#f3f4f6]"><FileText size={15} /> Print</button>
        <button onClick={onClose} aria-label="Close report viewer" className="grid size-10 place-items-center rounded-xl border border-[#d0d7de] bg-white text-[#57606a] shadow-sm hover:bg-[#f3f4f6]"><X size={18} /></button>
      </div>
    </header>
    <iframe title="Execution report viewer" src={htmlUrl} className="min-h-0 flex-1 bg-white" style={{ border: 0 }} />
  </div>
}

function EmptyState({ hasScripts }: { hasScripts: boolean }) {
  return <div className="grid min-h-64 place-items-center text-center"><div><FileText className="mx-auto text-[#98a2b3]" size={28} /><p className="mt-3 text-sm font-semibold text-[#344054]">{hasScripts ? 'No matching scripts' : 'No scripts available'}</p><p className="mt-1 text-xs text-[#667085]">{hasScripts ? 'Try a different search.' : 'Generate scripts from the Integrations workflow first.'}</p></div></div>
}

function displayScriptCaseId(script: ScriptRecord) {
  return script.jiraSynced && script.jiraKey ? script.jiraKey : 'Not linked'
}

function formatLabel(value: string) {
  return value.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ')
}
