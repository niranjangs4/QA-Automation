import { clearSession } from '@/lib/auth-api'

export interface Organization {
  id: string
  tenant_id: string
  name: string
  slug: string
  plan_id: string
  status: 'active' | 'suspended' | 'archived'
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface CompanySetupStatus {
  tenant_id: string
  company_name: string
  setup_status: string
  required_steps: string[]
  completed_steps: string[]
  next_action: string
}

export interface CompanyUser {
  user_id: string
  tenant_id: string
  email: string
  name: string
  status: string
  roles: string[]
  workspace_ids: string[]
  project_ids: string[]
  created_at: string
}

export interface CompanyTenant {
  tenant_id: string
  company_name: string
  company_slug: string
  organization_id: string
  plan_id: string
  status: string
  allowed_modules: string[]
  company_admin_email?: string | null
  created_from_request_id: string
  created_at: string
  updated_at: string
}

export interface Workspace {
  id: string
  tenant_id: string
  organization_id: string
  name: string
  status: string
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface Project {
  id: string
  tenant_id: string
  organization_id: string
  workspace_id: string
  name: string
  key: string
  status: string
  default_repository_id?: string | null
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface AssignableRole {
  id: string
  code: string
  display_name: string
  description: string
}

export interface CompanyIntegration {
  id: string
  tenant_id: string
  name: string
  provider: string
  status: string
  workspace_id?: string | null
  project_id?: string | null
  account?: string | null
  last_validated_at?: string | null
  projects_using: string[]
  secret_status: string
}

export interface DemoDashboard {
  companies: { total: number; pending: number; active: number; suspended: number }
  projects: { total: number; pending: number; active: number; suspended: number }
  users: { total: number; active: number }
  executions: { today: number; passed: number; failed: number; skipped: number; success_rate: number }
  agents: { total: number; online: number; offline: number; degraded: number }
  alerts: { open: number; critical: number }
}

export interface CompanyApproval { approval_request_id: string; company_id?: string | null; company_name: string; requested_plan: string; company_size: string; risk_level: string; submitted_at: string; status: string }
export interface ProjectApproval { project_id: string; company: { id?: string | null; name?: string | null }; project: { name?: string; key?: string; automationTypes?: string[]; dataClassification?: string }; risk_level: string; submitted_at: string; status: string }
export interface DemoNotification { notification_id: string; title: string; message: string; status: string; tenant_id?: string | null; created_at: string }
export interface DemoIncident { id: string; severity: string; title: string; description: string; company_id?: string | null; status: string; created_at: string }

const PLATFORM_API_URL = '/api/platform'

function headers(tenantId?: string): HeadersInit {
  return {
    'Content-Type': 'application/json',
    ...authHeaders(tenantId),
  }
}

async function request<T>(path: string, init: RequestInit = {}, tenantId?: string): Promise<T> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 20000)
  try {
    const response = await fetch(`${PLATFORM_API_URL}${path}`, {
      ...init,
      headers: { ...headers(tenantId), ...init.headers },
      signal: controller.signal,
    })
    if (!response.ok) {
      if (response.status === 401) {
        clearSession()
        throw new Error('Your session has expired. Please sign in again.')
      }
      const body = await response.json().catch(() => null)
      const detail = body?.detail
      const validationMessage = Array.isArray(detail)
        ? detail.map((item) => item?.msg).filter(Boolean).join(' ')
        : null
      throw new Error(typeof detail === 'string' ? detail : validationMessage || `Request failed (${response.status})`)
    }
    if (response.status === 204) return undefined as T
    return response.json() as Promise<T>
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('The organization API did not respond within 20 seconds. Check that the platform backend and PostgreSQL on port 5433 are running.')
    }
    throw error
  } finally {
    window.clearTimeout(timeout)
  }
}

export const organizationApi = {
  list: () => request<Organization[]>('/api/v1/foundation/organizations?limit=100&sort=name'),
  listCompanies: () => request<CompanyTenant[]>('/api/v1/super-admin/companies'),
  inviteCompanyAdmin: (tenantId: string, input: { email: string; name: string; roles: string[] }) =>
    request<CompanyTenant>(`/api/v1/super-admin/companies/${tenantId}/invite-company-admin`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  suspendCompany: (tenantId: string, message: string) =>
    request<CompanyTenant>(`/api/v1/super-admin/companies/${tenantId}/suspend`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),
  create: (input: { name: string; slug: string; planId: string; contactName: string; contactEmail: string }) => {
    return request<{ organization_id: string; tenant_id: string }>('/api/v1/companies/provision', {
      method: 'POST',
      body: JSON.stringify({
        company_name: input.name,
        company_slug: input.slug,
        contact_name: input.contactName,
        contact_email: input.contactEmail,
        plan_id: input.planId,
      }),
    })
  },
  recordSwitch: (tenantId: string) => request('/api/v1/admin/company-switch', {
    method: 'POST',
    body: JSON.stringify({ tenant_id: tenantId, reason: 'User selected organization in QA frontend' }),
  }),
  setupStatus: (tenantId: string) => request<CompanySetupStatus>('/api/v1/company-admin/setup-status', {}, tenantId),
  users: (tenantId: string) => request<CompanyUser[]>('/api/v1/company-admin/users', {}, tenantId),
  roles: (tenantId: string) => request<AssignableRole[]>('/api/v1/company-admin/roles/assignable', {}, tenantId),
  inviteUser: (tenantId: string, input: { name: string; email: string; roles: string[] }) =>
    request<CompanyUser>('/api/v1/company-admin/users/invite', {
      method: 'POST',
      body: JSON.stringify(input),
    }, tenantId),
  updateUserRoles: (tenantId: string, userId: string, input: { roles: string[]; workspace_ids: string[]; project_ids: string[] }) =>
    request<CompanyUser>(`/api/v1/company-admin/users/${userId}/roles`, {
      method: 'PATCH',
      body: JSON.stringify({ ...input, reason: 'Updated from organization administration' }),
    }, tenantId),
  disableUser: (tenantId: string, userId: string) => request<CompanyUser>(`/api/v1/company-admin/users/${userId}/disable`, { method: 'POST' }, tenantId),
  workspaces: (tenantId: string) => request<Workspace[]>(`/api/v1/companies/${tenantId}/workspaces`, {}, tenantId),
  projects: (tenantId: string, workspaceId?: string) => request<Project[]>(`/api/v1/companies/${tenantId}/projects${workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : ''}`, {}, tenantId),
  createWorkspace: (organization: Organization, name: string) => request<{ record: Workspace }>('/api/v1/foundation/workspaces', {
    method: 'POST',
    body: JSON.stringify({ trace: trace(organization, 'Create workspace'), organization_id: organization.id, name, metadata: { source: 'qa-frontend' } }),
  }, organization.tenant_id),
  createProject: (organization: Organization, workspaceId: string, name: string, key: string) => request<{ record: Project }>('/api/v1/foundation/projects', {
    method: 'POST',
    body: JSON.stringify({ trace: { ...trace(organization, 'Create project'), workspace_id: workspaceId }, organization_id: organization.id, workspace_id: workspaceId, name, key, metadata: { status: 'pending_approval', source: 'qa-frontend' } }),
  }, organization.tenant_id),
  updateResourceStatus: (organization: Organization, resource: 'workspaces' | 'projects', resourceId: string, nextStatus: 'active' | 'suspended' | 'archived') => request(`/api/v1/foundation/${resource}/${resourceId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ trace: trace(organization, `Update ${resource} status`), status: nextStatus }),
  }, organization.tenant_id),
  integrations: (tenantId: string) => request<CompanyIntegration[]>(`/api/v1/companies/${tenantId}/integrations`, {}, tenantId),
  createIntegration: (organization: Organization, input: { workspaceId: string; projectId: string; provider: string; name: string; baseUrl: string }) => request('/api/v1/foundation/connectors', {
    method: 'POST',
    body: JSON.stringify({
      trace: { ...trace(organization, 'Connect company integration'), workspace_id: input.workspaceId, project_id: input.projectId },
      organization_id: organization.id,
      workspace_id: input.workspaceId,
      project_id: input.projectId,
      provider: input.provider,
      name: input.name,
      base_url: input.baseUrl,
      secret_ref: `local://${organization.tenant_id}/connectors/${input.provider}`,
      metadata: { source: 'qa-frontend' },
    }),
  }, organization.tenant_id),
  testIntegration: (tenantId: string, integrationId: string) => request<CompanyIntegration>(`/api/v1/companies/${tenantId}/integrations/${integrationId}/test`, { method: 'POST' }, tenantId),
  disconnectIntegration: (tenantId: string, integrationId: string) => request<CompanyIntegration>(`/api/v1/companies/${tenantId}/integrations/${integrationId}`, { method: 'DELETE' }, tenantId),
  demoOperations: () => Promise.all([
    request<DemoDashboard>('/api/v1/admin/dashboard/summary'),
    request<CompanyApproval[]>('/api/v1/admin/company-approvals'),
    request<ProjectApproval[]>('/api/v1/admin/project-approvals/v2'),
    request<DemoNotification[]>('/api/v1/admin/notifications'),
    request<DemoIncident[]>('/api/v1/admin/incidents'),
  ]).then(([dashboard, companies, projects, notifications, incidents]) => ({ dashboard, companies, projects, notifications, incidents })),
  approveCompany: (requestId: string, reason: string) => request(`/api/v1/admin/company-approvals/${requestId}/approve`, {
    method: 'POST', body: JSON.stringify({ decision_reason: reason, plan_id: 'enterprise-trial', allowed_modules: ['foundation', 'qe', 'workflows', 'executions', 'publishing'], trial_days: 30 }),
  }),
  requestCompanyInfo: (requestId: string, message: string) => request(`/api/v1/admin/company-approvals/${requestId}/request-information`, {
    method: 'POST', body: JSON.stringify({ message }),
  }),
  rejectCompany: (requestId: string, reason: string) => request(`/api/v1/admin/company-approvals/${requestId}/reject`, {
    method: 'POST', body: JSON.stringify({ decision_reason: reason }),
  }),
  approveProject: (_tenantId: string, projectId: string, reason: string) => request(`/api/v1/admin/projects/${projectId}/approve`, {
    method: 'POST', body: JSON.stringify({ reason, restrictions: {} }),
  }),
  requestProjectChanges: (_tenantId: string, projectId: string, reason: string) => request(`/api/v1/admin/projects/${projectId}/request-changes`, {
    method: 'POST', body: JSON.stringify({ reason, restrictions: {} }),
  }),
  rejectProject: (_tenantId: string, projectId: string, reason: string) => request(`/api/v1/admin/projects/${projectId}/reject`, {
    method: 'POST', body: JSON.stringify({ reason, restrictions: {} }),
  }),
  delete: (organizationId: string) => request<void>(`/api/v1/foundation/organizations/${organizationId}`, {
    method: 'DELETE',
  }),
}

function trace(organization: Organization, reason: string) {
  return {
    tenant_id: organization.tenant_id,
    organization_id: organization.id,
    correlation_id: `corr_ui_${Date.now()}`,
    actor_id: 'qa-frontend-local-user',
    reason,
  }
}
import { authHeaders } from './auth-api'
