import { NextResponse } from 'next/server'
import { backendAiJson } from '@/lib/backend-ai'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const storyKeys = body.story_keys || (body.requirement_id ? [body.requirement_id] : [])
    if (!storyKeys.length) return NextResponse.json({ error: 'requirement_id or story_keys is required' }, { status: 400 })
    const headers: HeadersInit = {}
    const tenantId = request.headers.get('X-Tenant-Id')
    const workspaceId = request.headers.get('X-Workspace-Id')
    const projectId = request.headers.get('X-Project-Id')
    if (tenantId) headers['X-Tenant-Id'] = tenantId
    if (workspaceId) headers['X-Workspace-Id'] = workspaceId
    if (projectId) headers['X-Project-Id'] = projectId
    const testcases = await backendAiJson<any[]>('/testcases/generate', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        story_keys: storyKeys,
        story_contexts: body.story_contexts || [],
        count_per_story: Number(body.count_per_story || body.max_testcases || 1),
        sync_to_jira: Boolean(body.sync_to_jira),
		jira: body.jira,
      }),
    })
    return NextResponse.json({ status: 'completed', testcases, source: 'backend_ai' }, { status: 202 })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'backend_ai request failed' }, { status: 502 })
  }
}
