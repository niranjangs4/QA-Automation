import { NextResponse } from 'next/server'
import { backendAiJson } from '@/lib/backend-ai'

type JiraTestRequest = {
  provider?: string
  jira?: {
    base_url?: string
    email?: string
    api_token?: string
    project_key?: string
  }
}

export async function handleJiraTestConnection(request: Request) {
  try {
    if (request.method === 'GET') {
      return NextResponse.json({
        ok: true,
        route: 'jira-test-connection',
        backend_ai: process.env.BACKEND_AI_URL || process.env.NEXT_PUBLIC_PLATFORM_API_URL || 'http://127.0.0.1:8000',
        message: 'Jira verification route is available.',
      })
    }

    const body = await request.json() as JiraTestRequest
    if (body.provider !== 'jira') {
      return NextResponse.json({ error: 'Only Jira connection testing is implemented' }, { status: 501 })
    }

    const jira = body.jira
    if (!jira?.base_url || !jira?.email || !jira?.api_token || !jira?.project_key) {
      return NextResponse.json({ error: 'All Jira connection details are required' }, { status: 400 })
    }

    const headers: HeadersInit = {}
    const tenantId = request.headers.get('X-Tenant-Id')
    const workspaceId = request.headers.get('X-Workspace-Id')
    const projectId = request.headers.get('X-Project-Id')
    if (tenantId) headers['X-Tenant-Id'] = tenantId
    if (workspaceId) headers['X-Workspace-Id'] = workspaceId
    if (projectId) headers['X-Project-Id'] = projectId

    await backendAiJson('/stories/search', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        query: '',
        jira: {
          base_url: jira.base_url,
          email: jira.email,
          api_token: jira.api_token,
          project_key: jira.project_key,
        },
      }),
    })

    return NextResponse.json({
      ok: true,
      status: 'healthy',
      safe_message: 'Jira connection verified.',
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Jira connection failed' },
      { status: 502 },
    )
  }
}
