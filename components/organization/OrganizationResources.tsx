'use client'

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { Boxes, Eye, FolderKanban, LoaderCircle, Plus, RefreshCw, X } from 'lucide-react'
import { Organization, organizationApi, Project, Workspace } from '@/lib/organization-api'
import { AdminDataTable, AdminTable, AdminTableCell, AdminTableEmpty, AdminTableHead, AdminTablePagination, AdminTableToolbar } from './AdminDataTable'
import { useOrganization } from './OrganizationProvider'

type Tab = 'workspaces' | 'projects'

const PAGE_SIZE = 8

export default function OrganizationResources({ organization }: { organization: Organization }) {
  const { activeOrganization, activeWorkspace, activeProject, selectWorkspace, selectProject } = useOrganization()
  const [tab, setTab] = useState<Tab>('workspaces')
  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [workspaceFilter, setWorkspaceFilter] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [viewingRecord, setViewingRecord] = useState<Workspace | Project | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      const [nextWorkspaces, nextProjects] = await Promise.all([
        organizationApi.workspaces(organization.tenant_id),
        organizationApi.projects(organization.tenant_id),
      ])
      setWorkspaces(nextWorkspaces)
      setProjects(nextProjects)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load organization resources')
    } finally {
      setBusy(false)
    }
  }, [organization.tenant_id])

  /* eslint-disable react-hooks/set-state-in-effect -- resource hydration and table resets follow scope changes */
  useEffect(() => { void load() }, [load])
  useEffect(() => { setPage(1) }, [tab, search, workspaceFilter])
  /* eslint-enable react-hooks/set-state-in-effect */

  async function createWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setBusy(true)
    setError(null)
    try {
      await organizationApi.createWorkspace(organization, String(data.get('name')))
      form.reset()
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create workspace')
      setBusy(false)
    }
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setBusy(true)
    setError(null)
    try {
      await organizationApi.createProject(organization, String(data.get('workspaceId')), String(data.get('name')), String(data.get('key')).toUpperCase())
      form.reset()
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create project')
      setBusy(false)
    }
  }

  async function updateStatus(resource: 'workspaces' | 'projects', id: string, status: 'active' | 'suspended' | 'archived') {
    setBusy(true)
    setError(null)
    try {
      await organizationApi.updateResourceStatus(organization, resource, id, status)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update status')
      setBusy(false)
    }
  }

  const filteredWorkspaces = useMemo(() => workspaces.filter((item) => {
    const haystack = `${item.name} ${item.id} ${item.status}`.toLowerCase()
    return haystack.includes(search.trim().toLowerCase())
  }), [workspaces, search])

  const filteredProjects = useMemo(() => projects.filter((item) => {
    const workspaceName = workspaces.find((workspace) => workspace.id === item.workspace_id)?.name || item.workspace_id
    const matchesWorkspace = workspaceFilter ? item.workspace_id === workspaceFilter : true
    const haystack = `${item.name} ${item.key} ${workspaceName} ${String(item.metadata?.status || item.status)}`.toLowerCase()
    return matchesWorkspace && haystack.includes(search.trim().toLowerCase())
  }), [projects, workspaces, workspaceFilter, search])

  const activeRows = tab === 'workspaces' ? filteredWorkspaces : filteredProjects
  const pageCount = Math.max(1, Math.ceil(activeRows.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pagedRows = activeRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const resourceSelectionEnabled = activeOrganization?.tenant_id === organization.tenant_id

  function chooseWorkspace(workspace: Workspace) {
    if (!resourceSelectionEnabled || workspace.status === 'archived') return
    selectWorkspace(workspace)
  }

  function chooseProject(project: Project) {
    if (!resourceSelectionEnabled || project.status === 'archived') return
    const workspace = workspaces.find((item) => item.id === project.workspace_id)
    if (workspace && workspace.id !== activeWorkspace?.id) selectWorkspace(workspace)
    selectProject(project)
  }

  return (
    <section className="overflow-hidden rounded-[28px] border border-[#d8e0ec] bg-white shadow-[0_10px_30px_rgba(16,24,40,0.06)]">
      <div className="flex flex-col gap-4 border-b border-[#e7ecf3] px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#1d2939]">Organization resources</h2>
          <p className="mt-1 text-sm text-[#667085]">Manage tenant-scoped workspaces and projects here. Jira and GitHub connections are managed in the Integrations page.</p>
        </div>
        <button onClick={() => void load()} disabled={busy} className="inline-flex items-center gap-2 self-start rounded-xl border border-[#d7deea] px-3 py-2 text-xs font-bold text-[#475467] hover:bg-[#f8faff]">
          <RefreshCw size={14} className={busy ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      <div className="flex gap-1 border-b border-[#e7ecf3] bg-[#f8faff] px-4 pt-3">
        <TabButton active={tab === 'workspaces'} onClick={() => setTab('workspaces')} icon={<Boxes size={16} />} label={`Workspaces (${workspaces.length})`} />
        <TabButton active={tab === 'projects'} onClick={() => setTab('projects')} icon={<FolderKanban size={16} />} label={`Projects (${projects.length})`} />
      </div>

      {error && <div className="m-5 rounded-2xl border border-[#f3c7c2] bg-[#fff1ef] px-4 py-3 text-sm text-[#b42318]">{error}</div>}

      <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <AdminDataTable>
          <AdminTableToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder={`Search ${tab}...`}
            countLabel={`${activeRows.length} record${activeRows.length === 1 ? '' : 's'}`}
            controls={tab === 'projects' ? (
              <select value={workspaceFilter} onChange={(event) => setWorkspaceFilter(event.target.value)} className="h-11 rounded-2xl border border-[#d7deea] bg-white px-3 text-sm text-[#475467]">
                <option value="">All workspaces</option>
                {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
              </select>
            ) : undefined}
          />

          <div className={tab === 'workspaces' ? 'overflow-visible' : 'overflow-x-auto'}>
            {tab === 'workspaces' && (
              <AdminTable minWidth="0">
                <thead className="bg-[linear-gradient(180deg,#f8faff,#f2f5fb)]">
                  <tr className="border-b border-[#dfe5ee]">
                    <AdminTableHead className="w-12">#</AdminTableHead>
                    <AdminTableHead>Workspace</AdminTableHead>
                    <AdminTableHead className="w-[110px]">Status</AdminTableHead>
                    <AdminTableHead className="w-[145px] text-right">Action</AdminTableHead>
                  </tr>
                </thead>
                <tbody>
                  {pagedRows.length === 0 ? <AdminTableEmpty colSpan={4} icon={<Boxes size={22} />} title="No workspaces yet." /> : pagedRows.map((item, index) => {
                    const row = item as Workspace
                    return (
                      <tr
                        key={row.id}
                        onClick={() => chooseWorkspace(row)}
                        className={`border-b border-[#eaecf0] transition ${resourceSelectionEnabled && row.status !== 'archived' ? 'cursor-pointer' : ''} ${activeWorkspace?.id === row.id ? 'bg-[#eef5ff]' : 'bg-white hover:bg-[#f8faff]'}`}
                      >
                        <AdminTableCell>{(currentPage - 1) * PAGE_SIZE + index + 1}</AdminTableCell>
                        <AdminTableCell>
                          <div>
                            <p className="flex items-center gap-2 font-semibold text-[#1d2939]">{row.name}{activeWorkspace?.id === row.id && <span className="rounded-full bg-[#dbeafe] px-2 py-0.5 text-[9px] font-bold uppercase tracking-[.08em] text-[#205dae]">Selected</span>}</p>
                            <p className="mt-0.5 text-[11px] text-[#667085]">{row.id}</p>
                          </div>
                        </AdminTableCell>
                        <AdminTableCell><StatusPill value={row.status} /></AdminTableCell>
                        <AdminTableCell className="text-right">
                          <button title={`View ${row.name}`} aria-label={`View ${row.name}`} onClick={(event) => { event.stopPropagation(); setViewingRecord(row) }} className="mr-1.5 inline-flex size-8 items-center justify-center rounded-lg border border-[#bfd5fb] text-[#205dae]"><Eye size={14} /></button><button onClick={(event) => { event.stopPropagation(); void updateStatus('workspaces', row.id, row.status === 'archived' ? 'active' : 'archived') }} className="h-8 rounded-lg border border-[#d7deea] px-2.5 text-[11px] font-bold text-[#475467]">
                            {row.status === 'archived' ? 'Restore' : 'Archive'}
                          </button>
                        </AdminTableCell>
                      </tr>
                    )
                  })}
                </tbody>
              </AdminTable>
            )}

            {tab === 'projects' && (
              <AdminTable minWidth="900px">
                <thead className="bg-[linear-gradient(180deg,#f8faff,#f2f5fb)]">
                  <tr className="border-b border-[#dfe5ee]">
                    <AdminTableHead className="w-16">#</AdminTableHead>
                    <AdminTableHead>Project</AdminTableHead>
                    <AdminTableHead className="w-[160px]">Key</AdminTableHead>
                    <AdminTableHead>Workspace</AdminTableHead>
                    <AdminTableHead className="w-[160px]">Status</AdminTableHead>
                    <AdminTableHead className="w-[160px] text-right">Action</AdminTableHead>
                  </tr>
                </thead>
                <tbody>
                  {pagedRows.length === 0 ? <AdminTableEmpty colSpan={6} icon={<FolderKanban size={22} />} title="No projects yet." /> : pagedRows.map((item, index) => {
                    const row = item as Project
                    return (
                      <tr
                        key={row.id}
                        onClick={() => chooseProject(row)}
                        className={`border-b border-[#eaecf0] transition ${resourceSelectionEnabled && row.status !== 'archived' ? 'cursor-pointer' : ''} ${activeProject?.id === row.id ? 'bg-[#eef5ff]' : 'bg-white hover:bg-[#f8faff]'}`}
                      >
                        <AdminTableCell>{(currentPage - 1) * PAGE_SIZE + index + 1}</AdminTableCell>
                        <AdminTableCell><p className="flex items-center gap-2 font-semibold text-[#1d2939]">{row.name}{activeProject?.id === row.id && <span className="rounded-full bg-[#dbeafe] px-2 py-0.5 text-[9px] font-bold uppercase tracking-[.08em] text-[#205dae]">Selected</span>}</p></AdminTableCell>
                        <AdminTableCell>{row.key}</AdminTableCell>
                        <AdminTableCell>{workspaces.find((workspace) => workspace.id === row.workspace_id)?.name || row.workspace_id}</AdminTableCell>
                        <AdminTableCell><StatusPill value={String(row.metadata?.status || row.status)} /></AdminTableCell>
                        <AdminTableCell className="text-right">
                          <button title={`View ${row.name}`} aria-label={`View ${row.name}`} onClick={(event) => { event.stopPropagation(); setViewingRecord(row) }} className="mr-2 inline-flex size-9 items-center justify-center rounded-xl border border-[#bfd5fb] text-[#205dae]"><Eye size={15} /></button><button onClick={(event) => { event.stopPropagation(); void updateStatus('projects', row.id, row.status === 'archived' ? 'active' : 'archived') }} className="rounded-xl border border-[#d7deea] px-3 py-2 text-xs font-bold text-[#475467]">
                            {row.status === 'archived' ? 'Restore' : 'Archive'}
                          </button>
                        </AdminTableCell>
                      </tr>
                    )
                  })}
                </tbody>
              </AdminTable>
            )}
          </div>

          <AdminTablePagination currentPage={currentPage} pageCount={pageCount} total={activeRows.length} pageSize={PAGE_SIZE} onPrevious={() => setPage((value) => Math.max(1, value - 1))} onNext={() => setPage((value) => Math.min(pageCount, value + 1))} />
        </AdminDataTable>

        <CreateCard title={tab === 'workspaces' ? 'Create workspace' : 'Create project'} onSubmit={tab === 'workspaces' ? createWorkspace : createProject} busy={busy}>
          {tab === 'projects' && <label className="text-sm font-semibold text-[#344054]">Workspace<select name="workspaceId" required className="mt-2 h-11 w-full rounded-2xl border border-[#d7deea] bg-[#f8faff] px-3"><option value="">Select workspace</option>{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>}
          <Input name="name" label={tab === 'workspaces' ? 'Workspace name' : 'Project name'} placeholder={tab === 'workspaces' ? 'Payments QA' : 'Checkout Automation'} />
          {tab === 'projects' && <Input name="key" label="Project key" placeholder="CHECKOUT" />}
          <Submit busy={busy || (tab === 'projects' && workspaces.length === 0)} label={tab === 'workspaces' ? 'Create workspace' : 'Create project'} />
        </CreateCard>
      </div>
      {viewingRecord && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/50 p-4" role="dialog" aria-modal="true"><div className="w-full max-w-lg rounded-[28px] bg-white p-6 shadow-2xl"><div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[.1em] text-[#205dae]">{tab === 'workspaces' ? 'Workspace' : 'Project'} details</p><h3 className="mt-2 text-xl font-bold text-[#1d2939]">{viewingRecord.name}</h3></div><button aria-label="Close details" onClick={() => setViewingRecord(null)} className="grid size-9 place-items-center rounded-xl text-[#667085] hover:bg-[#f2f4f7]"><X size={18} /></button></div><dl className="mt-5 grid gap-3 rounded-2xl bg-[#f8faff] p-4 text-sm"><Detail label="ID" value={viewingRecord.id} /><Detail label="Status" value={viewingRecord.status} /><Detail label="Tenant" value={viewingRecord.tenant_id} />{'key' in viewingRecord && <Detail label="Project key" value={viewingRecord.key} />}{'workspace_id' in viewingRecord && <Detail label="Workspace ID" value={viewingRecord.workspace_id} />}</dl></div></div>}
    </section>
  )
}

function TabButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) { return <button onClick={onClick} className={`flex items-center gap-2 rounded-t-xl border-b-2 px-4 py-3 text-sm font-bold ${active ? 'border-[#205dae] bg-white text-[#205dae]' : 'border-transparent text-[#667085]'}`}>{icon}{label}</button> }
function StatusPill({ value }: { value: string }) { const normalized = value.toLowerCase(); const tone = /active|ready|completed/.test(normalized) ? 'bg-[#dcfae6] text-[#087443]' : /suspend|reject|fail|archive/.test(normalized) ? 'bg-[#fee4e2] text-[#b42318]' : 'bg-[#eaf1ff] text-[#205dae]'; return <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] ${tone}`}>{value.replace(/_/g, ' ')}</span> }
function CreateCard({ title, onSubmit, busy, children }: { title: string; onSubmit: (event: FormEvent<HTMLFormElement>) => void; busy: boolean; children: React.ReactNode }) { return <form onSubmit={onSubmit} className="space-y-4 rounded-2xl bg-[#f8faff] p-5"><h3 className="flex items-center gap-2 font-bold text-[#1d2939]"><Plus size={17} />{title}</h3>{children}{busy && <p className="flex items-center gap-2 text-xs text-[#667085]"><LoaderCircle size={13} className="animate-spin" />Updating tenant resources…</p>}</form> }
function Input({ name, label, placeholder }: { name: string; label: string; placeholder: string }) { return <label className="block text-sm font-semibold text-[#344054]">{label}<input name={name} required placeholder={placeholder} className="mt-2 h-11 w-full rounded-2xl border border-[#d7deea] bg-white px-3.5 font-normal outline-none focus:border-[#76a9ff]" /></label> }
function Submit({ busy, label }: { busy: boolean; label: string }) { return <button disabled={busy} className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#205dae] px-4 text-sm font-bold text-white disabled:opacity-40">{label}</button> }
function Detail({ label, value }: { label: string; value: string }) { return <div className="grid gap-1 sm:grid-cols-[120px_1fr]"><dt className="font-bold text-[#667085]">{label}</dt><dd className="break-all text-[#1d2939]">{value}</dd></div> }
