'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, FileText, LoaderCircle, Monitor, XCircle } from 'lucide-react'

type ExecutionStatus = {
  execution_id: string
  status: 'queued' | 'running' | 'completed' | 'failed'
  browser?: string
  progress_percent?: number
  summary?: { total: number; passed: number; failed: number; skipped: number }
  scripts?: Array<{ test_case_id: string; status: 'queued' | 'running' | 'passed' | 'failed'; error?: string | null }>
  logs?: string[]
  latest_frame?: boolean
}

export default function LiveExecutionCard({ executionId, title }: { executionId: string; title?: string }) {
  const [execution, setExecution] = useState<ExecutionStatus | null>(null)
  const [frame, setFrame] = useState<string | null>(null)
  const [pollError, setPollError] = useState('')

  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const poll = async () => {
      try {
        const statusResponse = await fetch(`/api/executions/${encodeURIComponent(executionId)}/status`, { cache: 'no-store' })
        if (!statusResponse.ok) throw new Error(`Unable to read execution status (${statusResponse.status}).`)
        const next = await statusResponse.json() as ExecutionStatus
        if (stopped) return
        setExecution(next)
        setPollError('')

        if (next.latest_frame) {
          const frameResponse = await fetch(`/api/executions/${encodeURIComponent(executionId)}/frame`, { cache: 'no-store' })
          if (frameResponse.ok) {
            const body = await frameResponse.json() as { data?: string }
            if (!stopped && body.data) setFrame(`data:image/jpeg;base64,${body.data}`)
          }
        }

        if (!['completed', 'failed'].includes(next.status)) {
          timer = setTimeout(poll, 1000)
        }
      } catch (error) {
        if (stopped) return
        setPollError(error instanceof Error ? error.message : 'Unable to read execution status.')
        timer = setTimeout(poll, 2000)
      }
    }

    void poll()
    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
    }
  }, [executionId])

  const status = execution?.status || 'queued'
  const complete = status === 'completed' || status === 'failed'
  const failed = status === 'failed' || Boolean(execution?.summary?.failed)
  const logs = (execution?.logs || []).slice(-10)

  return (
    <section className="overflow-hidden rounded-lg border border-[#c9d6ea] bg-white shadow-[0_8px_24px_rgba(32,93,174,0.08)]">
      <header className="flex flex-wrap items-center gap-2 border-b border-[#d7e0ec] bg-[#f7f9fc] px-4 py-3">
        <Monitor className="size-4 text-[#205dae]" aria-hidden />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-[#152033]">Headed Execution</h3>
          <p className="truncate text-xs text-[#667085]">{title || executionId}</p>
        </div>
        <StatusBadge status={status} failed={failed} />
      </header>

      <div className="relative aspect-[16/8] min-h-52 overflow-hidden bg-[#0b1220]">
        {frame ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={frame} alt="Latest headed browser execution frame" className="size-full object-contain" />
        ) : complete ? (
          <div className="grid size-full place-items-center px-6 text-center">
            <div>
              {failed ? <XCircle className="mx-auto size-10 text-[#ff8a80]" /> : <CheckCircle2 className="mx-auto size-10 text-[#43d39e]" />}
              <p className="mt-3 text-sm font-semibold text-white">{failed ? 'Execution completed with failures' : 'Execution completed'}</p>
              <p className="mt-1 text-xs text-[#c4cede]">{execution?.summary?.passed || 0} passed, {execution?.summary?.failed || 0} failed</p>
            </div>
          </div>
        ) : (
          <div className="grid size-full place-items-center px-6 text-center">
            <div>
              <LoaderCircle className="mx-auto size-9 animate-spin text-[#79a9f5]" />
              <p className="mt-3 text-sm font-semibold text-white">{status === 'running' ? 'Scripts are running in the headed browser' : 'Launching headed browser'}</p>
              <p className="mt-1 text-xs text-[#c4cede]">{execution?.progress_percent || 5}% complete</p>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 border-b border-[#e2e8f0] bg-[#fbfcfe] text-center text-xs">
        <Metric label="Total" value={execution?.summary?.total ?? execution?.scripts?.length ?? 0} />
        <Metric label="Passed" value={execution?.summary?.passed ?? 0} tone="success" />
        <Metric label="Failed" value={execution?.summary?.failed ?? 0} tone="danger" />
      </div>

      {(logs.length > 0 || pollError) && (
        <div className="px-4 py-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#344054]"><FileText className="size-3.5" />Execution log</div>
          <pre className="max-h-40 overflow-auto rounded bg-[#111827] p-3 text-[11px] leading-5 text-[#dbe7f5]">{pollError || logs.join('\n')}</pre>
        </div>
      )}
    </section>
  )
}

function StatusBadge({ status, failed }: { status: ExecutionStatus['status']; failed: boolean }) {
  const label = status === 'completed' ? (failed ? 'Failed' : 'Completed') : status === 'running' ? 'Running' : status === 'failed' ? 'Failed' : 'Queued'
  const color = failed ? 'bg-[#ffebe9] text-[#b42318]' : status === 'completed' ? 'bg-[#e7f8ef] text-[#16794f]' : 'bg-[#eaf1ff] text-[#205dae]'
  return <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${color}`}>{label}</span>
}

function Metric({ label, value, tone }: { label: string; value: number; tone?: 'success' | 'danger' }) {
  const color = tone === 'success' ? 'text-[#16794f]' : tone === 'danger' ? 'text-[#b42318]' : 'text-[#344054]'
  return <div className="border-r border-[#e2e8f0] px-3 py-2 last:border-r-0"><span className={`font-semibold ${color}`}>{value}</span><span className="ml-1 text-[#667085]">{label}</span></div>
}
