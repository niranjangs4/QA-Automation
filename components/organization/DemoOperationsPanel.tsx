'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Bell, Building2, CheckCircle2, LoaderCircle, RefreshCw } from 'lucide-react'
import { CompanyApproval, DemoDashboard, DemoIncident, DemoNotification, Organization, organizationApi, ProjectApproval } from '@/lib/organization-api'
import { AdminDataTable, AdminTable, AdminTableCell, AdminTableEmpty, AdminTableHead, AdminTablePagination, AdminTableScroller, AdminTableToolbar } from './AdminDataTable'

type View = 'onboarding' | 'projects' | 'notifications' | 'incidents'
type ApprovalAction = { kind: 'company' | 'project'; action: 'approve' | 'request' | 'reject'; id: string; tenantId?: string; label: string }

const PAGE_SIZE = 8

export default function DemoOperationsPanel({ organization }: { organization: Organization }) {
  const [view, setView] = useState<View>('onboarding')
  const [dashboard, setDashboard] = useState<DemoDashboard | null>(null)
  const [companies, setCompanies] = useState<CompanyApproval[]>([])
  const [projects, setProjects] = useState<ProjectApproval[]>([])
  const [notifications, setNotifications] = useState<DemoNotification[]>([])
  const [incidents, setIncidents] = useState<DemoIncident[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [approvalAction, setApprovalAction] = useState<ApprovalAction | null>(null)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await organizationApi.demoOperations()
      setDashboard(data.dashboard)
      setCompanies(data.companies)
      setProjects(data.projects)
      setNotifications(data.notifications)
      setIncidents(data.incidents)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load organization operations')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])
  useEffect(() => { setPage(1) }, [view, search])

  const visibleNotifications = useMemo(
    () => notifications.filter((item) => !item.tenant_id || item.tenant_id === organization.tenant_id),
    [notifications, organization.tenant_id]
  )
  const visibleIncidents = useMemo(
    () => incidents.filter((item) => !item.company_id || item.company_id === organization.tenant_id),
    [incidents, organization.tenant_id]
  )

  const onboardingRows = useMemo(() => companies.filter((item) => {
    const haystack = `${item.company_name} ${item.requested_plan} ${item.company_size} ${item.risk_level} ${item.status}`.toLowerCase()
    return haystack.includes(search.trim().toLowerCase())
  }), [companies, search])

  const projectRows = useMemo(() => projects.filter((item) => {
    const haystack = `${item.project.name || item.project_id} ${item.project.key || ''} ${item.company.name || item.company.id || ''} ${item.risk_level} ${item.status}`.toLowerCase()
    return haystack.includes(search.trim().toLowerCase())
  }), [projects, search])

  const notificationRows = useMemo(() => visibleNotifications.filter((item) => {
    const haystack = `${item.title} ${item.message} ${item.status}`.toLowerCase()
    return haystack.includes(search.trim().toLowerCase())
  }), [visibleNotifications, search])

  const incidentRows = useMemo(() => visibleIncidents.filter((item) => {
    const haystack = `${item.title} ${item.description} ${item.severity} ${item.status}`.toLowerCase()
    return haystack.includes(search.trim().toLowerCase())
  }), [visibleIncidents, search])

  const activeRows = view === 'onboarding'
    ? onboardingRows
    : view === 'projects'
      ? projectRows
      : view === 'notifications'
        ? notificationRows
        : incidentRows

  const pageCount = Math.max(1, Math.ceil(activeRows.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pagedRows = activeRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  async function submitApprovalAction() {
    if (!approvalAction || reason.trim().length < 3) return
    setSaving(true)
    setError(null)
    try {
      if (approvalAction.kind === 'company') {
        if (approvalAction.action === 'approve') await organizationApi.approveCompany(approvalAction.id, reason)
        else if (approvalAction.action === 'request') await organizationApi.requestCompanyInfo(approvalAction.id, reason)
        else await organizationApi.rejectCompany(approvalAction.id, reason)
      } else {
        const tenantId = approvalAction.tenantId || ''
        if (approvalAction.action === 'approve') await organizationApi.approveProject(tenantId, approvalAction.id, reason)
        else if (approvalAction.action === 'request') await organizationApi.requestProjectChanges(tenantId, approvalAction.id, reason)
        else await organizationApi.rejectProject(tenantId, approvalAction.id, reason)
      }
      setApprovalAction(null)
      setReason('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval action failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="overflow-hidden rounded-[28px] border border-[#d8e0ec] bg-white shadow-[0_10px_30px_rgba(16,24,40,0.06)]">
      <div className="flex flex-col gap-4 border-b border-[#e7ecf3] px-6 py-5 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#6d55d8]">Operations center</p>
          <h2 className="mt-1 text-lg font-bold text-[#1d2939]">Organization operations</h2>
          <p className="mt-1 text-sm text-[#667085]">Onboarding approvals, project approvals, and platform execution health.</p>
        </div>
        <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 self-start rounded-xl border border-[#d7deea] px-3 py-2 text-xs font-bold text-[#475467] hover:bg-[#f8faff]">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {dashboard && (
        <div className="grid gap-3 bg-[#f8faff] p-5 sm:grid-cols-2 xl:grid-cols-5">
          <Metric label="Companies" value={`${dashboard.companies.active} active`} detail={`${dashboard.companies.pending} pending`} />
          <Metric label="Projects" value={`${dashboard.projects.active} active`} detail={`${dashboard.projects.pending} pending`} />
          <Metric label="Executions" value={`${dashboard.executions.success_rate}%`} detail={`${dashboard.executions.passed} passed · ${dashboard.executions.failed} failed`} />
          <Metric label="Agents" value={`${dashboard.agents.online} online`} detail={`${dashboard.agents.offline} offline`} />
          <Metric label="Alerts" value={String(dashboard.alerts.open)} detail={`${dashboard.alerts.critical} critical`} danger={dashboard.alerts.open > 0} />
        </div>
      )}

      <div className="flex gap-1 overflow-x-auto border-y border-[#e7ecf3] px-4 pt-3">
        <ViewButton active={view === 'onboarding'} onClick={() => setView('onboarding')} icon={<Building2 size={15} />} label={`Onboarding (${companies.length})`} />
        <ViewButton active={view === 'projects'} onClick={() => setView('projects')} icon={<CheckCircle2 size={15} />} label={`Project states (${projects.length})`} />
      </div>

      <div className="p-5">
        {loading && <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#667085]"><LoaderCircle size={17} className="animate-spin" />Loading organization records…</div>}
        {error && <div className="rounded-2xl border border-[#f3c7c2] bg-[#fff1ef] px-4 py-3 text-sm text-[#b42318]">{error}</div>}

        {!loading && !error && (
          <AdminDataTable>
            <AdminTableToolbar
              search={search}
              onSearchChange={setSearch}
              searchPlaceholder={`Search ${view === 'onboarding' ? 'companies' : view === 'projects' ? 'projects' : view === 'notifications' ? 'notifications' : 'incidents'}...`}
              countLabel={`${activeRows.length} record${activeRows.length === 1 ? '' : 's'}`}
            />

            <AdminTableScroller>
              {view === 'onboarding' && (
                <AdminTable minWidth="920px">
                  <thead className="bg-[linear-gradient(180deg,#f8faff,#f2f5fb)]">
                    <tr className="border-b border-[#dfe5ee]">
                      <AdminTableHead className="w-16">#</AdminTableHead>
                      <AdminTableHead>Company</AdminTableHead>
                      <AdminTableHead className="w-[140px]">Plan</AdminTableHead>
                      <AdminTableHead className="w-[130px]">Users</AdminTableHead>
                      <AdminTableHead className="w-[130px]">Risk</AdminTableHead>
                      <AdminTableHead className="w-[180px]">Status</AdminTableHead>
                      <AdminTableHead className="w-[260px] text-right">Actions</AdminTableHead>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRows.length === 0 ? <AdminTableEmpty colSpan={7} icon={<Building2 size={22} />} title="No onboarding requests found." /> : pagedRows.map((item, index) => (
                      <tr key={(item as CompanyApproval).approval_request_id} className="border-b border-[#eaecf0] bg-white transition hover:bg-[#f8faff]">
                        <AdminTableCell>{(currentPage - 1) * PAGE_SIZE + index + 1}</AdminTableCell>
                        <AdminTableCell>
                          <div>
                            <p className="font-semibold text-[#1d2939]">{(item as CompanyApproval).company_name}</p>
                            <p className="mt-1 text-xs text-[#667085]">{(item as CompanyApproval).status.replace(/_/g, ' ')}</p>
                          </div>
                        </AdminTableCell>
                        <AdminTableCell>{(item as CompanyApproval).requested_plan}</AdminTableCell>
                        <AdminTableCell>{(item as CompanyApproval).company_size}</AdminTableCell>
                        <AdminTableCell><RiskPill value={(item as CompanyApproval).risk_level} /></AdminTableCell>
                        <AdminTableCell><StatusPill value={(item as CompanyApproval).status} /></AdminTableCell>
                        <AdminTableCell className="text-right">
                          {isCompanyActionable((item as CompanyApproval).status) ? <ApprovalButtons onAction={(action) => setApprovalAction({ kind: 'company', action, id: (item as CompanyApproval).approval_request_id, label: (item as CompanyApproval).company_name })} /> : <span className="text-xs font-semibold text-[#98a2b3]">No actions</span>}
                        </AdminTableCell>
                      </tr>
                    ))}
                  </tbody>
                </AdminTable>
              )}

              {view === 'projects' && (
                <AdminTable minWidth="980px">
                  <thead className="bg-[linear-gradient(180deg,#f8faff,#f2f5fb)]">
                    <tr className="border-b border-[#dfe5ee]">
                      <AdminTableHead className="w-16">#</AdminTableHead>
                      <AdminTableHead>Project</AdminTableHead>
                      <AdminTableHead>Company</AdminTableHead>
                      <AdminTableHead className="w-[150px]">Key</AdminTableHead>
                      <AdminTableHead className="w-[130px]">Risk</AdminTableHead>
                      <AdminTableHead className="w-[180px]">Status</AdminTableHead>
                      <AdminTableHead className="w-[260px] text-right">Actions</AdminTableHead>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRows.length === 0 ? <AdminTableEmpty colSpan={7} icon={<CheckCircle2 size={22} />} title="No project approval records found." /> : pagedRows.map((item, index) => {
                      const row = item as ProjectApproval
                      return (
                        <tr key={row.project_id} className="border-b border-[#eaecf0] bg-white transition hover:bg-[#f8faff]">
                          <AdminTableCell>{(currentPage - 1) * PAGE_SIZE + index + 1}</AdminTableCell>
                          <AdminTableCell><p className="font-semibold text-[#1d2939]">{row.project.name || row.project_id}</p></AdminTableCell>
                          <AdminTableCell>{row.company.name || row.company.id || '—'}</AdminTableCell>
                          <AdminTableCell>{row.project.key || '—'}</AdminTableCell>
                          <AdminTableCell><RiskPill value={row.risk_level} /></AdminTableCell>
                          <AdminTableCell><StatusPill value={row.status} /></AdminTableCell>
                          <AdminTableCell className="text-right">
                            {isProjectActionable(row.status) ? <ApprovalButtons onAction={(action) => setApprovalAction({ kind: 'project', action, id: row.project_id, tenantId: row.company.id || undefined, label: row.project.name || row.project_id })} /> : <span className="text-xs font-semibold text-[#98a2b3]">No actions</span>}
                          </AdminTableCell>
                        </tr>
                      )
                    })}
                  </tbody>
                </AdminTable>
              )}

              {view === 'notifications' && (
                <AdminTable minWidth="880px">
                  <thead className="bg-[linear-gradient(180deg,#f8faff,#f2f5fb)]">
                    <tr className="border-b border-[#dfe5ee]">
                      <AdminTableHead className="w-16">#</AdminTableHead>
                      <AdminTableHead className="w-[240px]">Title</AdminTableHead>
                      <AdminTableHead>Message</AdminTableHead>
                      <AdminTableHead className="w-[180px]">Status</AdminTableHead>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRows.length === 0 ? <AdminTableEmpty colSpan={4} icon={<Bell size={22} />} title="No notifications for this tenant." /> : pagedRows.map((item, index) => {
                      const row = item as DemoNotification
                      return (
                        <tr key={row.notification_id} className="border-b border-[#eaecf0] bg-white transition hover:bg-[#f8faff]">
                          <AdminTableCell>{(currentPage - 1) * PAGE_SIZE + index + 1}</AdminTableCell>
                          <AdminTableCell><p className="font-semibold text-[#1d2939]">{row.title}</p></AdminTableCell>
                          <AdminTableCell><p className="line-clamp-2">{row.message}</p></AdminTableCell>
                          <AdminTableCell><StatusPill value={row.status} /></AdminTableCell>
                        </tr>
                      )
                    })}
                  </tbody>
                </AdminTable>
              )}

              {view === 'incidents' && (
                <AdminTable minWidth="880px">
                  <thead className="bg-[linear-gradient(180deg,#f8faff,#f2f5fb)]">
                    <tr className="border-b border-[#dfe5ee]">
                      <AdminTableHead className="w-16">#</AdminTableHead>
                      <AdminTableHead className="w-[240px]">Incident</AdminTableHead>
                      <AdminTableHead>Description</AdminTableHead>
                      <AdminTableHead className="w-[140px]">Severity</AdminTableHead>
                      <AdminTableHead className="w-[180px]">Status</AdminTableHead>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRows.length === 0 ? <AdminTableEmpty colSpan={5} icon={<AlertTriangle size={22} />} title="No incidents for this tenant." /> : pagedRows.map((item, index) => {
                      const row = item as DemoIncident
                      return (
                        <tr key={row.id} className="border-b border-[#eaecf0] bg-white transition hover:bg-[#f8faff]">
                          <AdminTableCell>{(currentPage - 1) * PAGE_SIZE + index + 1}</AdminTableCell>
                          <AdminTableCell><p className="font-semibold text-[#1d2939]">{row.title}</p></AdminTableCell>
                          <AdminTableCell><p className="line-clamp-2">{row.description}</p></AdminTableCell>
                          <AdminTableCell><RiskPill value={row.severity} danger /></AdminTableCell>
                          <AdminTableCell><StatusPill value={row.status} /></AdminTableCell>
                        </tr>
                      )
                    })}
                  </tbody>
                </AdminTable>
              )}
            </AdminTableScroller>

            <AdminTablePagination currentPage={currentPage} pageCount={pageCount} total={activeRows.length} pageSize={PAGE_SIZE} onPrevious={() => setPage((value) => Math.max(1, value - 1))} onNext={() => setPage((value) => Math.min(pageCount, value + 1))} />
          </AdminDataTable>
        )}
      </div>

      {approvalAction && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/50 p-4" role="dialog" aria-modal="true"><div className="w-full max-w-lg rounded-[28px] bg-white p-6 shadow-2xl"><p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#6d55d8]">{approvalAction.kind} approval</p><h3 className="mt-2 text-xl font-bold text-[#1d2939]">{actionLabel(approvalAction.action)} {approvalAction.label}</h3><p className="mt-2 text-sm text-[#667085]">Provide an audit reason before this action is submitted.</p><textarea autoFocus value={reason} onChange={(event) => setReason(event.target.value)} rows={4} placeholder="Enter review reason…" className="mt-4 w-full rounded-2xl border border-[#d7deea] p-3 text-sm outline-none focus:border-[#76a9ff] focus:ring-2 focus:ring-[#eaf1ff]" /><div className="mt-5 flex justify-end gap-3"><button onClick={() => { setApprovalAction(null); setReason('') }} disabled={saving} className="rounded-xl px-4 py-2.5 text-sm font-bold text-[#475467]">Cancel</button><button onClick={() => void submitApprovalAction()} disabled={saving || reason.trim().length < 3} className={`rounded-xl px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40 ${approvalAction.action === 'reject' ? 'bg-[#b42318]' : 'bg-[#205dae]'}`}>{saving ? 'Submitting…' : actionLabel(approvalAction.action)}</button></div></div></div>}
    </section>
  )
}

function Metric({ label, value, detail, danger = false }: { label: string; value: string; detail: string; danger?: boolean }) { return <div className="rounded-2xl border border-[#e1e7f0] bg-white px-4 py-3"><p className="text-[10px] font-bold uppercase tracking-[.08em] text-[#667085]">{label}</p><p className={`mt-1 text-xl font-bold ${danger ? 'text-[#b42318]' : 'text-[#1d2939]'}`}>{value}</p><p className="mt-0.5 text-xs text-[#667085]">{detail}</p></div> }
function ViewButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) { return <button onClick={onClick} className={`flex shrink-0 items-center gap-2 rounded-t-xl border-b-2 px-4 py-3 text-sm font-bold ${active ? 'border-[#6d55d8] bg-white text-[#6d55d8]' : 'border-transparent text-[#667085]'}`}>{icon}{label}</button> }
function ApprovalButtons({ onAction }: { onAction: (action: 'approve' | 'request' | 'reject') => void }) { return <div className="flex justify-end gap-2"><button onClick={() => onAction('approve')} className="rounded-xl bg-[#087443] px-3 py-2 text-xs font-bold text-white">Approve</button><button onClick={() => onAction('request')} className="rounded-xl border border-[#bfd5fb] px-3 py-2 text-xs font-bold text-[#205dae]">Request changes</button><button onClick={() => onAction('reject')} className="rounded-xl border border-[#f3c7c2] px-3 py-2 text-xs font-bold text-[#b42318]">Reject</button></div> }
function StatusPill({ value }: { value: string }) { const normalized = value.toLowerCase(); const tone = /active|approved|complete|ready|tenant_active/.test(normalized) ? 'bg-[#dcfae6] text-[#087443]' : /reject|failed|suspend/.test(normalized) ? 'bg-[#fee4e2] text-[#b42318]' : 'bg-[#fff4dd] text-[#9a6200]'; return <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] ${tone}`}>{value.replace(/_/g, ' ')}</span> }
function RiskPill({ value, danger = false }: { value: string; danger?: boolean }) { const normalized = value.toLowerCase(); const tone = danger || /high|critical/.test(normalized) ? 'bg-[#fee4e2] text-[#b42318]' : /medium/.test(normalized) ? 'bg-[#fff4dd] text-[#9a6200]' : 'bg-[#eaf1ff] text-[#205dae]'; return <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] ${tone}`}>{value.replace(/_/g, ' ')}</span> }
function isCompanyActionable(status: string) { return ['submitted', 'pending_review', 'more_info_requested'].includes(status.toLowerCase()) }
function isProjectActionable(status: string) { return ['pending', 'pending_approval', 'resubmitted', 'changes_provided'].includes(status.toLowerCase()) }
function actionLabel(action: 'approve' | 'request' | 'reject') { return action === 'approve' ? 'Approve' : action === 'request' ? 'Request changes for' : 'Reject' }
