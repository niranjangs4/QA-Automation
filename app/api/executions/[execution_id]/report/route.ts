import { NextResponse } from 'next/server'
import { getExecution } from '@/lib/execution-store'
import { buildExecutionReportHtml } from '@/lib/execution-report-html'

export const runtime = 'nodejs'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ execution_id: string }> }
) {
  const { execution_id: executionId } = await params
  const url = new URL(request.url)
  const format = (url.searchParams.get('format') || 'json').toLowerCase()
  const record = getExecution(executionId || 'exec-123')

  if (!record) {
    if (format === 'html') {
      return new NextResponse(
        `<!DOCTYPE html><html><body style="font-family:Segoe UI,sans-serif;padding:40px">
          <h1>Report not found</h1>
          <p>Execution <code>${executionId}</code> is not in memory (server may have restarted). Re-run the scripts to generate a fresh report.</p>
        </body></html>`,
        { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      )
    }
    return NextResponse.json({
      execution_id: executionId,
      format: 'json',
      content_type: 'application/json',
      content: JSON.stringify({ run_summary: 'Execution not found.', results: [] }),
      summary: { total: 0, passed: 0, failed: 0, skipped: 0 },
      artifacts: [],
    }, { status: 200 })
  }

  const summary = record.summary || {
    total: record.scripts.length,
    passed: record.scripts.filter((s) => s.status === 'passed').length,
    failed: record.scripts.filter((s) => s.status === 'failed').length,
    skipped: 0,
  }

  if (format === 'pdf') {
    const { chromium } = await import('playwright')
    const browser = await chromium.launch({ headless: true })
    try {
      const page = await browser.newPage()
      await page.setContent(buildExecutionReportHtml(record), { waitUntil: 'networkidle' })
      const pdf = await page.pdf({ format: 'A4', printBackground: true, margin: { top: '12mm', right: '10mm', bottom: '12mm', left: '10mm' } })
      return new NextResponse(new Uint8Array(pdf), { status: 200, headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="qa-report-${executionId}.pdf"`, 'Cache-Control': 'no-store' } })
    } finally {
      await browser.close()
    }
  }

  if (format === 'html') {
    const html = buildExecutionReportHtml(record)
    const disposition = url.searchParams.get('download') === '1'
      ? `attachment; filename="qa-report-${executionId}.html"`
      : 'inline'
    return new NextResponse(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Disposition': disposition,
        'Cache-Control': 'no-store',
      },
    })
  }

  const content = {
    run_summary: `${summary.total} tests executed. ${summary.passed} passed, ${summary.failed} failed.`,
    results: record.scripts.map((s) => ({
      testCaseId: s.test_case_id,
      title: record.report_context?.test_cases.find((c) => c.id === s.test_case_id)?.title,
      story_key: record.report_context?.test_cases.find((c) => c.id === s.test_case_id)?.story_key,
      status: s.status,
      error: s.error || undefined,
      duration_ms: s.duration_ms,
    })),
    stories: record.report_context?.stories || [],
    test_cases: record.report_context?.test_cases || [],
    logs: record.logs,
    screenshots: (record.screenshots || []).map((s) => ({
      id: s.id,
      test_case_id: s.test_case_id,
      label: s.label,
      captured_at: s.captured_at,
      // Keep JSON lean — UI can load frame URL; include data URL hint only for last 6
    })),
  }

  return NextResponse.json({
    execution_id: executionId,
    format: 'json',
    content_type: 'application/json',
    content: JSON.stringify(content),
    artifacts: [
      {
        name: 'latest-frame.jpg',
        type: 'screenshot',
        url: `/api/executions/${executionId}/frame`,
      },
      {
        name: 'execution-report.html',
        type: 'report',
        url: `/api/executions/${executionId}/report?format=html`,
      },
      {
        name: 'execution-report.pdf',
        type: 'report',
        url: `/api/executions/${executionId}/report?format=pdf&download=1`,
      },
    ],
    summary,
    logs: record.logs,
    report_context: record.report_context || null,
    screenshot_count: record.screenshots?.length || 0,
    scripts: record.scripts,
  }, { status: 200 })
}
