import { NextResponse } from 'next/server'
import { createExecution, type ExecutionReportContext } from '@/lib/execution-store'
import { runPlaywrightExecution, type RunnableScript } from '@/lib/playwright-runner'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const scriptsInput: Array<{
      id?: string
      testCaseId?: string
      file_name?: string
      fileName?: string
      code?: string
      language?: string
    }> = body.scripts || []
    if (!scriptsInput.length || scriptsInput.some((script) => !script.code?.trim())) {
      return NextResponse.json({ error: 'Generated scripts with code are required for execution' }, { status: 400 })
    }
    const executionId = `exec-${Math.floor(1000 + Math.random() * 9000)}-${Date.now()}`
    const origin = request.headers.get('origin')
      || process.env.NEXT_PUBLIC_APP_ORIGIN
      || 'http://127.0.0.1:3000'

    const reportContext: ExecutionReportContext | undefined = body.report_context
      ? {
          stories: Array.isArray(body.report_context.stories) ? body.report_context.stories : [],
          test_cases: Array.isArray(body.report_context.test_cases) ? body.report_context.test_cases : [],
          platform: body.report_context.platform || body.platform || 'web',
          language: body.report_context.language || body.language || 'Playwright - TypeScript',
          environment: body.report_context.environment || body.environment_id || 'local',
          target_url: body.report_context.target_url || 'https://www.amazon.in/',
        }
      : undefined

    const runnable: RunnableScript[] = scriptsInput.map((s, idx) => ({
          id: s.id || s.testCaseId || `script-${idx}`,
          testCaseId: s.testCaseId || s.id || `TC-${idx + 1}`,
          fileName: s.file_name || s.fileName || undefined,
          code: s.code || '',
          language: s.language || body.language,
        }))

    createExecution({
      execution_id: executionId,
      status: 'queued',
      started_at: new Date().toISOString(),
      environment: body.environment_id || 'local',
      browser: body.headed ? 'headed-chrome' : 'headless-chrome',
      scripts: runnable.map((s) => ({
        script_id: s.id,
        test_case_id: s.testCaseId,
        status: 'queued',
      })),
      logs: ['Execution accepted — launching background Chrome on Amazon.in (guest)…'],
      latest_frame_base64: null,
      screenshots: [],
      report_context: reportContext,
    })

    void runPlaywrightExecution(executionId, runnable, origin, { headed: Boolean(body.headed) })

    return NextResponse.json({
      operation_id: `op-run-tests-${Date.now()}`,
      status: 'accepted',
      message: `Real Playwright execution enqueued for ${runnable.length} script(s) against Amazon.in (guest).`,
      resource_id: executionId,
      next_actions: ['healing-fix-failure', 'traceability-get'],
      audit_event_id: `audit-${Date.now()}`,
      correlation_id: body.trace?.correlation_id || `corr-${Date.now()}`,
    }, { status: 202 })
  } catch (error: unknown) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to start execution.' }, { status: 400 })
  }
}
