import { NextResponse } from 'next/server'
import { backendAiJson } from '@/lib/backend-ai'

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}))
    const query = body.query || ''
	const jira = body.jira
	if (!jira) return NextResponse.json({ error: 'jira details are required' }, { status: 400 })
    const headers: HeadersInit = {}
    const tenantId = request.headers.get('X-Tenant-Id')
    const workspaceId = request.headers.get('X-Workspace-Id')
    const projectId = request.headers.get('X-Project-Id')
    if (tenantId) headers['X-Tenant-Id'] = tenantId
    if (workspaceId) headers['X-Workspace-Id'] = workspaceId
    if (projectId) headers['X-Project-Id'] = projectId

	const stories = await backendAiJson<any[]>('/stories/search', {
		method: 'POST', headers, body: JSON.stringify({ query, jira }),
	})

    return NextResponse.json({
      stories,
      count: stories.length,
      source: 'backend_ai',
    })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
}

export async function GET(request: Request) {
	return NextResponse.json({ error: 'Use POST and provide Jira details entered in the frontend' }, { status: 405 })
}
