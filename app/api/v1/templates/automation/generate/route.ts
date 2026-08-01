import { NextResponse } from 'next/server'
import { backendAiJson } from '@/lib/backend-ai'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const testCases = body.test_cases || body.selected_test_cases || []
    if (!testCases.length) return NextResponse.json({ error: 'test_cases is required; IDs alone cannot generate real scripts' }, { status: 400 })
    const headers: HeadersInit = {}
    const tenantId = request.headers.get('X-Tenant-Id')
    const workspaceId = request.headers.get('X-Workspace-Id')
    const projectId = request.headers.get('X-Project-Id')
    if (tenantId) headers['X-Tenant-Id'] = tenantId
    if (workspaceId) headers['X-Workspace-Id'] = workspaceId
    if (projectId) headers['X-Project-Id'] = projectId
    const scripts = await backendAiJson<any[]>('/scripts/generate', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        test_cases: testCases,
        platform: body.platform || 'web',
        language: body.language || 'playwright-typescript',
        story_keys: body.story_keys || [],
        story_contexts: body.story_contexts || [],
        user_instruction: body.user_instruction || null,
        existing_scripts: body.existing_scripts || [],
      }),
    })
    return NextResponse.json({
      status: 'completed',
      source: 'backend_ai',
      scripts: scripts.map((script) => ({ ...script, testCaseId: script.test_case_id })),
    }, { status: 202 })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'backend_ai request failed' }, { status: 502 })
  }
}
