import { handleJiraTestConnection } from '@/lib/api/jira-test-connection'

export async function GET(request: Request) {
  return handleJiraTestConnection(request)
}

export async function POST(request: Request) {
  return handleJiraTestConnection(request)
}
