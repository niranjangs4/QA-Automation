export type AuthRole = 'super_admin' | 'company_admin' | 'qe_engineer' | 'viewer'

export interface AuthSession {
  access_token: string
  token_type: 'bearer'
  user: {
    user_id: string
    email: string
    name: string
    roles: AuthRole[]
    tenant_id?: string | null
    organization_id?: string | null
    organization_name?: string | null
    workspace_ids: string[]
    project_ids: string[]
  }
}

const PLATFORM_API_URL = process.env.NEXT_PUBLIC_PLATFORM_API_URL || 'http://localhost:8000'
const SESSION_KEY = 'wisdombridge.authSession'
const OWNER_TENANT_ID = 'ten_wisdombridge_technologies'

export function getStoredSession(): AuthSession | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) as AuthSession : null
  } catch {
    return null
  }
}

export function storeSession(session: AuthSession) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  window.dispatchEvent(new CustomEvent('wisdombridge:auth-changed', { detail: session }))
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY)
  localStorage.removeItem('qa360.activeTenantId')
  window.dispatchEvent(new CustomEvent('wisdombridge:auth-changed', { detail: null }))
}

export function authHeaders(tenantId?: string): HeadersInit {
  const session = getStoredSession()
  if (session?.access_token) {
    return {
      Authorization: `Bearer ${session.access_token}`,
      ...(tenantId ? { 'X-Tenant-Id': tenantId } : {}),
    }
  }
  return {
    'X-Actor-Id': 'qa-frontend-local-user',
    'X-Actor-Roles': tenantId ? 'company_admin' : 'platform_admin',
    ...(tenantId ? { 'X-Tenant-Id': tenantId } : {}),
  }
}

export async function login(email: string, password: string): Promise<AuthSession> {
  const response = await fetch(`${PLATFORM_API_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new Error(body?.detail || `Login failed (${response.status})`)
  }
  const session = await response.json() as AuthSession
  const activeTenantId = session.user.roles.includes('super_admin')
    ? OWNER_TENANT_ID
    : session.user.tenant_id || null
  if (activeTenantId) localStorage.setItem('qa360.activeTenantId', activeTenantId)
  else localStorage.removeItem('qa360.activeTenantId')
  storeSession(session)
  window.dispatchEvent(new CustomEvent('qa360:tenant-changed', { detail: activeTenantId }))
  return session
}

export async function getCurrentUser(): Promise<AuthSession['user']> {
  const response = await fetch(`${PLATFORM_API_URL}/api/v1/auth/me`, {
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
  })
  if (!response.ok) {
    if (response.status === 401) clearSession()
    const body = await response.json().catch(() => null)
    throw new Error(body?.detail || `Session check failed (${response.status})`)
  }
  return response.json() as Promise<AuthSession['user']>
}

export function primaryRole(session: AuthSession | null): AuthRole | null {
  return session?.user.roles[0] ?? null
}
