import { NextResponse } from 'next/server'
import { backendAiJson } from '@/lib/backend-ai'

type StoryDetail = {
  key?: string
  title?: string
  description?: string
  status?: string
  priority?: string
  acceptanceCriteria?: string[]
}

type LinkedCasesResponse = {
  story_contexts?: unknown[]
  existing_cases?: unknown[]
  backend_logs?: string[]
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const parsedTimeout = Number(body?.timeout_ms)
    const timeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout > 0
      ? Math.floor(parsedTimeout)
      : undefined
    const keys = (Array.isArray(body.issue_keys) && body.issue_keys.length
      ? body.issue_keys
      : [body.issue_key]
    ).filter(Boolean).map((key: unknown) => String(key).trim().toUpperCase())
    if (!keys.length) return NextResponse.json({ error: 'issue_key is required' }, { status: 400 })
    const invalidKey = keys.find((key: string) => !isStrictIssueKey(key))
    if (invalidKey) {
      return NextResponse.json({
        error: `Invalid Jira story ID "${invalidKey}". Enter only exact IDs like TA-1 or TA-3. Padded IDs like TA-01 or TA-001 are not supported.`,
      }, { status: 400 })
    }
	const jira = body.jira
	if (!jira) return NextResponse.json({ error: 'jira details are required' }, { status: 400 })
    const headers: HeadersInit = {}
    const tenantId = request.headers.get('X-Tenant-Id')
    const workspaceId = request.headers.get('X-Workspace-Id')
    const projectId = request.headers.get('X-Project-Id')
    if (tenantId) headers['X-Tenant-Id'] = tenantId
    if (workspaceId) headers['X-Workspace-Id'] = workspaceId
    if (projectId) headers['X-Project-Id'] = projectId

	const stories = await Promise.all(keys.map((key: string) => backendAiJson<StoryDetail>('/stories/detail', {
		method: 'POST',
		headers,
		body: JSON.stringify({ story_key: key, jira }),
		...(timeoutMs ? { timeoutMs } : {}),
	})))
    const linked = await backendAiJson<LinkedCasesResponse>('/testcases/linked', {
      method: 'POST',
      headers,
      body: JSON.stringify({ story_keys: keys, manual_urls: body.manual_urls || {}, jira }),
      ...(timeoutMs ? { timeoutMs } : {}),
    })
    const primary = stories[0]
    return NextResponse.json({
      status: 'completed',
      key: primary.key,
      title: primary.title,
      summary: primary.title,
      description: primary.description,
      issue_status: primary.status,
      issue_priority: primary.priority,
      acceptance_criteria: primary.acceptanceCriteria || [],
      story: primary,
      stories,
      story_contexts: linked.story_contexts || [],
      existing_cases: linked.existing_cases || [],
      backend_logs: linked.backend_logs || [],
    }, { status: 202 })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'backend_ai request failed'
    if (message === 'This operation was aborted') return NextResponse.json({ error: 'Jira fetch was aborted by timeout configuration.' }, { status: 504 })
    return NextResponse.json({ error: message }, { status: 502 })
  }
}

function isStrictIssueKey(value: string) {
  return /^[A-Z][A-Z0-9]+-[1-9][0-9]*$/.test(value)
}
