'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { Organization, organizationApi, Project, Workspace } from '@/lib/organization-api'

const STORAGE_KEY = 'qa360.activeTenantId'
const WORKSPACE_KEY_PREFIX = 'qa360.activeWorkspaceId'
const PROJECT_KEY_PREFIX = 'qa360.activeProjectId'

interface OrganizationContextValue {
  organizations: Organization[]
  activeOrganization: Organization | null
  workspaces: Workspace[]
  projects: Project[]
  activeWorkspace: Workspace | null
  activeProject: Project | null
  scopeLoading: boolean
  loading: boolean
  error: string | null
  selectOrganization: (organization: Organization) => void
  selectWorkspace: (workspace: Workspace | null) => void
  selectProject: (project: Project | null) => void
  refreshOrganizations: () => Promise<Organization[]>
}

const OrganizationContext = createContext<OrganizationContextValue | null>(null)

export function OrganizationProvider({ children }: { children: React.ReactNode }) {
  const [organizations, setOrganizations] = useState<Organization[]>([])
  const [activeTenantId, setActiveTenantId] = useState<string | null>(null)
  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null)
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null)
  const [scopeLoading, setScopeLoading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refreshOrganizations = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const records = await organizationApi.list()
      setOrganizations(records)
      const stored = localStorage.getItem(STORAGE_KEY)
      const nextTenant = records.some((item) => item.tenant_id === stored) ? stored : records[0]?.tenant_id ?? null
      setActiveTenantId(nextTenant)
      if (nextTenant) localStorage.setItem(STORAGE_KEY, nextTenant)
      return records
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load organizations')
      return []
    } finally {
      setLoading(false)
    }
  }, [])

  /* eslint-disable react-hooks/set-state-in-effect -- initial API hydration intentionally updates provider state */
  useEffect(() => { void refreshOrganizations() }, [refreshOrganizations])
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    const refreshForSession = () => { void refreshOrganizations() }
    window.addEventListener('wisdombridge:auth-changed', refreshForSession)
    return () => window.removeEventListener('wisdombridge:auth-changed', refreshForSession)
  }, [refreshOrganizations])

  useEffect(() => {
    if (!activeTenantId) {
      setWorkspaces([])
      setProjects([])
      setActiveWorkspaceId(null)
      setActiveProjectId(null)
      return
    }

    let cancelled = false
    setScopeLoading(true)

    Promise.all([
      organizationApi.workspaces(activeTenantId).catch(() => [] as Workspace[]),
      organizationApi.projects(activeTenantId).catch(() => [] as Project[]),
    ]).then(([nextWorkspaces, nextProjects]) => {
      if (cancelled) return
      setWorkspaces(nextWorkspaces)
      setProjects(nextProjects)

      const workspaceStorageKey = `${WORKSPACE_KEY_PREFIX}.${activeTenantId}`
      const projectStorageKey = `${PROJECT_KEY_PREFIX}.${activeTenantId}`
      const storedWorkspaceId = localStorage.getItem(workspaceStorageKey)
      const storedProjectId = localStorage.getItem(projectStorageKey)

      const nextWorkspaceId = nextWorkspaces.some((item) => item.id === storedWorkspaceId) ? storedWorkspaceId : nextWorkspaces[0]?.id ?? null
      setActiveWorkspaceId(nextWorkspaceId)
      if (nextWorkspaceId) localStorage.setItem(workspaceStorageKey, nextWorkspaceId)
      else localStorage.removeItem(workspaceStorageKey)

      const visibleProjects = nextWorkspaceId ? nextProjects.filter((item) => item.workspace_id === nextWorkspaceId) : nextProjects
      const nextProjectId = visibleProjects.some((item) => item.id === storedProjectId) ? storedProjectId : visibleProjects[0]?.id ?? null
      setActiveProjectId(nextProjectId)
      if (nextProjectId) localStorage.setItem(projectStorageKey, nextProjectId)
      else localStorage.removeItem(projectStorageKey)
    }).finally(() => {
      if (!cancelled) setScopeLoading(false)
    })

    return () => { cancelled = true }
  }, [activeTenantId])

  const selectOrganization = useCallback((organization: Organization) => {
    if (organization.tenant_id === activeTenantId) return
    setActiveTenantId(organization.tenant_id)
    setActiveWorkspaceId(null)
    setActiveProjectId(null)
    localStorage.setItem(STORAGE_KEY, organization.tenant_id)
    window.dispatchEvent(new CustomEvent('qa360:tenant-changed', { detail: organization.tenant_id }))
    void organizationApi.recordSwitch(organization.tenant_id).catch(() => undefined)
  }, [activeTenantId])

  const selectWorkspace = useCallback((workspace: Workspace | null) => {
    const tenantId = activeTenantId
    if (!tenantId) return
    const workspaceId = workspace?.id ?? null
    setActiveWorkspaceId(workspaceId)
    const workspaceStorageKey = `${WORKSPACE_KEY_PREFIX}.${tenantId}`
    if (workspaceId) localStorage.setItem(workspaceStorageKey, workspaceId)
    else localStorage.removeItem(workspaceStorageKey)

    const visibleProjects = workspaceId ? projects.filter((item) => item.workspace_id === workspaceId) : projects
    const nextProjectId = visibleProjects[0]?.id ?? null
    setActiveProjectId(nextProjectId)
    const projectStorageKey = `${PROJECT_KEY_PREFIX}.${tenantId}`
    if (nextProjectId) localStorage.setItem(projectStorageKey, nextProjectId)
    else localStorage.removeItem(projectStorageKey)
    window.dispatchEvent(new CustomEvent('qa360:scope-changed', {
      detail: { workspaceId, projectId: nextProjectId },
    }))
  }, [activeTenantId, projects])

  const selectProject = useCallback((project: Project | null) => {
    const tenantId = activeTenantId
    if (!tenantId) return
    const projectId = project?.id ?? null
    setActiveProjectId(projectId)
    const projectStorageKey = `${PROJECT_KEY_PREFIX}.${tenantId}`
    if (projectId) localStorage.setItem(projectStorageKey, projectId)
    else localStorage.removeItem(projectStorageKey)
    window.dispatchEvent(new CustomEvent('qa360:scope-changed', {
      detail: { workspaceId: activeWorkspaceId, projectId },
    }))
  }, [activeTenantId, activeWorkspaceId])

  const activeWorkspace = useMemo(
    () => workspaces.find((item) => item.id === activeWorkspaceId) ?? null,
    [workspaces, activeWorkspaceId]
  )

  const filteredProjects = useMemo(
    () => activeWorkspace ? projects.filter((item) => item.workspace_id === activeWorkspace.id) : projects,
    [projects, activeWorkspace]
  )

  useEffect(() => {
    if (!activeProjectId || !filteredProjects.some((item) => item.id === activeProjectId)) {
      const replacement = filteredProjects[0]?.id ?? null
      setActiveProjectId(replacement)
      if (activeTenantId) {
        const projectStorageKey = `${PROJECT_KEY_PREFIX}.${activeTenantId}`
        if (replacement) localStorage.setItem(projectStorageKey, replacement)
        else localStorage.removeItem(projectStorageKey)
      }
    }
  }, [filteredProjects, activeProjectId, activeTenantId])

  const value = useMemo(() => ({
    organizations,
    activeOrganization: organizations.find((item) => item.tenant_id === activeTenantId) ?? null,
    workspaces,
    projects: filteredProjects,
    activeWorkspace,
    activeProject: filteredProjects.find((item) => item.id === activeProjectId) ?? null,
    scopeLoading,
    loading,
    error,
    selectOrganization,
    selectWorkspace,
    selectProject,
    refreshOrganizations,
  }), [organizations, activeTenantId, workspaces, filteredProjects, activeWorkspace, activeProjectId, scopeLoading, loading, error, selectOrganization, selectWorkspace, selectProject, refreshOrganizations])

  return <OrganizationContext.Provider value={value}>{children}</OrganizationContext.Provider>
}

export function useOrganization() {
  const context = useContext(OrganizationContext)
  if (!context) throw new Error('useOrganization must be used inside OrganizationProvider')
  return context
}
