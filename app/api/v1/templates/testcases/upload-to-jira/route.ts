import { NextResponse } from 'next/server'
import { backendAiJson } from '@/lib/backend-ai'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const cases = (body.testcases || []).map((testcase: any) => ({
      ...testcase,
      story_key: testcase.story_key || body.requirement_id,
    }))
    const headers: HeadersInit = {}
    const tenantId = request.headers.get('X-Tenant-Id')
    const workspaceId = request.headers.get('X-Workspace-Id')
    const projectId = request.headers.get('X-Project-Id')
    if (tenantId) headers['X-Tenant-Id'] = tenantId
    if (workspaceId) headers['X-Workspace-Id'] = workspaceId
    if (projectId) headers['X-Project-Id'] = projectId
    const synced_cases = await backendAiJson<any[]>('/testcases/sync', {
      method: 'POST',
      headers,
		body: JSON.stringify({ cases, jira: body.jira }),
    })
    return NextResponse.json({ status: 'completed', synced_cases, source: 'backend_ai' }, { status: 202 })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'backend_ai request failed' }, { status: 502 })
  }
}
