export interface JiraConnectionPayload {
  baseUrl: string
  email: string
  apiToken: string
  projectKey: string
}

export interface JiraConnectionVerificationResult {
  ok: boolean
  degraded?: boolean
  message?: string
}

export async function verifyJiraConnection(payload: JiraConnectionPayload): Promise<JiraConnectionVerificationResult> {
  try {
    const response = await fetch('/api/v1/templates/connectors/test-connection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'jira',
        jira: {
          base_url: payload.baseUrl.trim(),
          email: payload.email.trim(),
          api_token: payload.apiToken.trim(),
          project_key: payload.projectKey.trim().toUpperCase(),
        },
      }),
    })

    if (response.ok) {
      return { ok: true }
    }

    const body = await response.json().catch(() => ({})) as { error?: string; detail?: string }
    const message = body.error || body.detail || `Unable to verify Jira connection (${response.status}).`

    if (response.status === 404) {
      return {
        ok: true,
        degraded: true,
        message: 'Connection verification route is unavailable right now. Saved the Jira details locally so you can continue.',
      }
    }

    return { ok: false, message }
  } catch (error) {
    return {
      ok: true,
      degraded: true,
      message: error instanceof Error
        ? `Live verification is unavailable: ${error.message}. Saved the Jira details locally so you can continue.`
        : 'Live verification is unavailable. Saved the Jira details locally so you can continue.',
    }
  }
}
