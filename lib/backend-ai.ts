const DEFAULT_BACKEND_AI_URL = 'http://127.0.0.1:8000'

export interface BackendAiRequestInit extends RequestInit {
  timeoutMs?: number
}

function backendBaseUrl(): string {
  return (
    process.env.BACKEND_AI_URL || process.env.NEXT_PUBLIC_PLATFORM_API_URL || DEFAULT_BACKEND_AI_URL
  ).replace(/\/$/, '')
}

export async function backendAiFetch(path: string, init?: BackendAiRequestInit): Promise<Response> {
  const controller = new AbortController()
  const timeoutMs = init?.timeoutMs
  const shouldAbort = Number.isFinite(timeoutMs) && (timeoutMs as number) > 0
  const timeout = shouldAbort ? setTimeout(() => controller.abort(), timeoutMs as number) : null
  const { timeoutMs: _timeoutMs, ...requestInit } = init ?? {}
  try {
    return await fetch(`${backendBaseUrl()}${path}`, {
      ...requestInit,
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...requestInit.headers,
      },
      signal: shouldAbort ? controller.signal : requestInit.signal,
    })
  } finally {
    if (timeout) clearTimeout(timeout)
  }
}

export async function backendAiJson<T>(path: string, init?: BackendAiRequestInit): Promise<T> {
  const response = await backendAiFetch(path, init)
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = payload?.detail || payload?.error || `backend_ai request failed (${response.status})`
    throw new Error(String(detail))
  }
  return payload as T
}
