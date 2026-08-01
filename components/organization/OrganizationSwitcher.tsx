'use client'

import { useOrganization } from './OrganizationProvider'

export default function OrganizationSwitcher({ collapsed }: { collapsed: boolean }) {
  const {
    organizations,
    activeOrganization,
    workspaces,
    projects,
    activeWorkspace,
    activeProject,
    loading,
    scopeLoading,
    selectOrganization,
    selectWorkspace,
    selectProject,
  } = useOrganization()

  if (collapsed) {
    return (
      <div className="mx-3 mb-4 flex h-10 items-center justify-center rounded-xl bg-blue-50 text-xs font-bold text-blue-700" title={activeOrganization?.name || 'No organization'}>
        {activeOrganization?.name.slice(0, 2).toUpperCase() || '—'}
      </div>
    )
  }

  return (
    <div className="px-3 pb-4">
      <label htmlFor="organization-switcher" className="mb-1.5 block px-1 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
        Organization
      </label>
      <select
        id="organization-switcher"
        value={activeOrganization?.tenant_id || ''}
        disabled={loading || organizations.length === 0}
        onChange={(event) => {
          const next = organizations.find((item) => item.tenant_id === event.target.value)
          if (next) selectOrganization(next)
        }}
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:text-slate-400"
      >
        {organizations.length === 0 && <option value="">{loading ? 'Loading…' : 'No organizations'}</option>}
        {organizations.map((organization) => <option key={organization.id} value={organization.tenant_id}>{organization.name}</option>)}
      </select>

      <div className="mt-3 grid gap-3">
        <div>
          <label htmlFor="workspace-switcher" className="mb-1.5 block px-1 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
            Workspace
          </label>
          <select
            id="workspace-switcher"
            value={activeWorkspace?.id || ''}
            disabled={loading || scopeLoading || workspaces.length === 0}
            onChange={(event) => {
              const next = workspaces.find((item) => item.id === event.target.value) ?? null
              selectWorkspace(next)
            }}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:text-slate-400"
          >
            {workspaces.length === 0 && <option value="">{scopeLoading ? 'Loading…' : 'No workspaces'}</option>}
            {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
          </select>
        </div>

        <div>
          <label htmlFor="project-switcher" className="mb-1.5 block px-1 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
            Project
          </label>
          <select
            id="project-switcher"
            value={activeProject?.id || ''}
            disabled={loading || scopeLoading || projects.length === 0}
            onChange={(event) => {
              const next = projects.find((item) => item.id === event.target.value) ?? null
              selectProject(next)
            }}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:text-slate-400"
          >
            {projects.length === 0 && <option value="">{scopeLoading ? 'Loading…' : 'No projects'}</option>}
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
        </div>
      </div>
    </div>
  )
}
