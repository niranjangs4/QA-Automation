import { NextResponse } from 'next/server'
import { getExecution } from '@/lib/execution-store'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ execution_id: string }> }
) {
  const { execution_id: executionId } = await params
  const record = getExecution(executionId || 'exec-123')

  if (!record) {
    return NextResponse.json({
      execution_id: executionId,
      status: 'completed',
      summary: { total: 0, passed: 0, failed: 0, skipped: 0 },
      scripts: [],
      logs: ['Execution not found in local store (server may have restarted).'],
      progress_percent: 100,
    }, { status: 200 })
  }

  const summary = record.summary || {
    total: record.scripts.length,
    passed: record.scripts.filter((s) => s.status === 'passed').length,
    failed: record.scripts.filter((s) => s.status === 'failed').length,
    skipped: 0,
  }

  const done = record.scripts.filter((s) => s.status === 'passed' || s.status === 'failed').length
  const progress = record.scripts.length
    ? Math.round((done / record.scripts.length) * 100)
    : record.status === 'completed' ? 100 : 10

  return NextResponse.json({
    execution_id: record.execution_id,
    status: record.status,
      project: 'Amazon.in guest pincode validation',
    source: 'integrations-explore',
    environment: record.environment,
    execution_mode: 'local-playwright',
    browser: record.browser,
    started_at: record.started_at,
    updated_at: record.updated_at,
    summary,
    scripts: record.scripts,
    logs: record.logs,
    current_stage: record.status === 'completed' ? 'reporting' : 'execution',
    progress_percent: record.status === 'completed' ? 100 : Math.max(5, progress),
    artifact_root: record.artifact_root || `/artifacts/runs/${executionId}`,
    latest_frame: Boolean(record.latest_frame_base64),
  }, { status: 200 })
}
