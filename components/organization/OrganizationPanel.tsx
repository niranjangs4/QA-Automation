'use client'

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Ban, Building2, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, LoaderCircle, ShieldCheck, Trash2, UserPlus, Users2, X } from 'lucide-react'
import { getStoredSession } from '@/lib/auth-api'
import { AssignableRole, CompanySetupStatus, CompanyTenant, CompanyUser, organizationApi } from '@/lib/organization-api'
import { useOrganization } from './OrganizationProvider'
import AdminViewingBanner from './AdminViewingBanner'
import OrganizationResources from './OrganizationResources'
import DemoOperationsPanel from './DemoOperationsPanel'
import { AdminDataTable, AdminTable, AdminTableCell, AdminTableEmpty, AdminTableHead, AdminTablePagination, AdminTableScroller, AdminTableToolbar } from './AdminDataTable'

const OWNER_TENANT_ID = 'ten_wisdombridge_technologies'
const TABLE_PAGE_SIZE = 8

export default function OrganizationPanel() {
  const initialSession = typeof window === 'undefined' ? null : getStoredSession()
  const { organizations, activeOrganization, loading, error, refreshOrganizations, selectOrganization } = useOrganization()
  const [setup, setSetup] = useState<CompanySetupStatus | null>(null)
  const [users, setUsers] = useState<CompanyUser[]>([])
  const [roles, setRoles] = useState<AssignableRole[]>([])
  const [panelError, setPanelError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showInvite, setShowInvite] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [showDelete, setShowDelete] = useState(false)
  const [selectedCompany, setSelectedCompany] = useState<CompanyTenant | null>(null)
  const [showCompanyAdminInvite, setShowCompanyAdminInvite] = useState(false)
  const [showSuspendCompany, setShowSuspendCompany] = useState(false)
  const [suspendReason, setSuspendReason] = useState('')
  const [deleteConfirmation, setDeleteConfirmation] = useState('')
  const [companies, setCompanies] = useState<CompanyTenant[]>([])
  const [companySearch, setCompanySearch] = useState('')
  const [companyPage, setCompanyPage] = useState(1)
  const [memberSearch, setMemberSearch] = useState('')
  const [memberPage, setMemberPage] = useState(1)
  const [sessionRole] = useState<string | null>(initialSession?.user.roles[0] || null)
  const isSuperAdmin = sessionRole === 'super_admin'
  const isCompanyAdmin = sessionRole === 'company_admin'
  const isOwnerOrganization = isSuperAdmin && activeOrganization?.tenant_id === OWNER_TENANT_ID

  useEffect(() => {
    if (!initialSession) {
      window.location.href = '/login'
      return
    }
    const role = initialSession.user.roles[0] || null
    if (role && !['super_admin', 'company_admin'].includes(role)) {
      window.location.href = '/chat'
    }
  }, [initialSession])

  /* eslint-disable react-hooks/set-state-in-effect -- pagination resets when table filters change */
  useEffect(() => { setCompanyPage(1) }, [companySearch, companies.length])
  useEffect(() => { setMemberPage(1) }, [memberSearch, users.length])
  /* eslint-enable react-hooks/set-state-in-effect */

  /* eslint-disable react-hooks/set-state-in-effect -- tenant changes intentionally reset and reload scoped data */
  useEffect(() => {
    if (!activeOrganization) {
      setSetup(null)
      setUsers([])
      setRoles([])
      setCompanies([])
      return
    }
    if (isSuperAdmin && activeOrganization.tenant_id === OWNER_TENANT_ID) {
      setSetup(null)
      setUsers([])
      setRoles([])
      setPanelError(null)
      organizationApi.listCompanies()
        .then((records) => setCompanies(records))
        .catch((err) => setPanelError(err instanceof Error ? err.message : 'Unable to load organizations'))
      return
    }
    let cancelled = false
    setPanelError(null)
    Promise.all([
      organizationApi.setupStatus(activeOrganization.tenant_id),
      organizationApi.users(activeOrganization.tenant_id),
      organizationApi.roles(activeOrganization.tenant_id),
    ]).then(([nextSetup, nextUsers, nextRoles]) => {
      if (!cancelled) {
        setSetup(nextSetup)
        setUsers(nextUsers)
        setRoles(nextRoles)
      }
    }).catch((err) => {
      if (!cancelled) setPanelError(err instanceof Error ? err.message : 'Unable to load organization details')
    })
    return () => { cancelled = true }
  }, [activeOrganization, isSuperAdmin])
  /* eslint-enable react-hooks/set-state-in-effect */

  const completedSteps = setup?.completed_steps.length || 0
  const totalSteps = setup?.required_steps.length || 0
  const completion = totalSteps ? Math.round((completedSteps / totalSteps) * 100) : 100
  const filteredUsers = useMemo(() => users.filter((user) => {
    const haystack = `${user.name} ${user.email} ${user.roles.join(' ')} ${user.status}`.toLowerCase()
    return haystack.includes(memberSearch.trim().toLowerCase())
  }), [users, memberSearch])
  const memberPageCount = Math.max(1, Math.ceil(filteredUsers.length / TABLE_PAGE_SIZE))
  const currentMemberPage = Math.min(memberPage, memberPageCount)
  const pagedUsers = filteredUsers.slice((currentMemberPage - 1) * TABLE_PAGE_SIZE, currentMemberPage * TABLE_PAGE_SIZE)

  async function createOrganization(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setPanelError(null)
    try {
      await organizationApi.create({
        name: String(data.get('name') || ''),
        slug: String(data.get('slug') || '').trim().toLowerCase().replace(/\s+/g, '-'),
        planId: String(data.get('planId') || 'trial'),
        contactName: String(data.get('contactName') || ''),
        contactEmail: String(data.get('contactEmail') || ''),
      })
      await refreshOrganizations()
      const records = await organizationApi.listCompanies().catch(() => null)
      if (records) setCompanies(records)
      event.currentTarget.reset()
      setShowCreate(false)
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Unable to create organization')
    } finally {
      setBusy(false)
    }
  }

  async function inviteUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!activeOrganization) return
    const form = event.currentTarget
    const data = new FormData(form)
    setBusy(true)
    setPanelError(null)
    try {
      const user = await organizationApi.inviteUser(activeOrganization.tenant_id, {
        name: String(data.get('name') || ''),
        email: String(data.get('email') || ''),
        roles: [String(data.get('role') || 'qe_engineer')],
      })
      setUsers((current) => [user, ...current])
      form.reset()
      setShowInvite(false)
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Unable to invite user')
    } finally {
      setBusy(false)
    }
  }

  async function deleteOrganization() {
    if (!activeOrganization || deleteConfirmation !== activeOrganization.name) return
    setBusy(true)
    setPanelError(null)
    try {
      await organizationApi.delete(activeOrganization.id)
      localStorage.removeItem('qa360.activeTenantId')
      setShowDelete(false)
      setDeleteConfirmation('')
      await refreshOrganizations()
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Unable to delete organization')
      setShowDelete(false)
    } finally {
      setBusy(false)
    }
  }

  async function disableUser(user: CompanyUser) {
    if (!activeOrganization || !window.confirm(`Disable ${user.name}?`)) return
    setBusy(true); setPanelError(null)
    try {
      const updated = await organizationApi.disableUser(activeOrganization.tenant_id, user.user_id)
      setUsers((current) => current.map((item) => item.user_id === updated.user_id ? updated : item))
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Unable to disable user')
    } finally { setBusy(false) }
  }

  async function updateUserRole(user: CompanyUser, role: string) {
    if (!activeOrganization) return
    setBusy(true); setPanelError(null)
    try {
      const updated = await organizationApi.updateUserRoles(activeOrganization.tenant_id, user.user_id, {
        roles: [role], workspace_ids: user.workspace_ids || [], project_ids: user.project_ids || [],
      })
      setUsers((current) => current.map((item) => item.user_id === updated.user_id ? updated : item))
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Unable to update user role')
    } finally { setBusy(false) }
  }

  if (!initialSession || loading) return <CenteredMessage title="Loading organizations..." detail="Connecting to the QA platform backend." />

  if (!isSuperAdmin && !isCompanyAdmin) {
    return <CenteredMessage title="Workspace access only" detail="Your account can maintain assigned workspaces and projects, but cannot open organization administration." />
  }

  if (!activeOrganization) {
    return (
      <section className="flex h-full min-h-0 flex-col overflow-y-auto bg-[#f4f6fb] text-[#152033]">
        <header className="sticky top-0 z-30 shrink-0 border-b border-[#d8e0ec] bg-[#f4f6fb]/95 px-6 py-4 shadow-[0_6px_18px_rgba(16,24,40,0.06)] backdrop-blur lg:px-8">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-start justify-between gap-4">
            <PageHeading title="Organization setup" subtitle="Create the tenant boundary used for QA projects, integrations, users, and execution data." />
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col gap-5 px-4 pt-4 pb-8 lg:px-6 lg:pt-6 lg:pb-10">
          {(error || panelError) && <ErrorBanner message={error || panelError || ''} />}

          <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
            <section className="rounded-[28px] border border-[#d8e0ec] bg-white p-6 shadow-[0_10px_30px_rgba(16,24,40,0.06)] lg:p-7">
              <div className="flex items-start gap-4">
                <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-[linear-gradient(145deg,#eef5ff,#f7fbff)] text-[#205dae] shadow-sm">
                  <Building2 size={24} />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[#1d2939]">Create your first organization</h2>
                  <p className="mt-1 text-sm leading-6 text-[#667085]">Set up the workspace container for your QA teams, stories, scripts, reports, and members.</p>
                </div>
              </div>

              <form onSubmit={createOrganization} className="mt-7 grid gap-4 md:grid-cols-2">
                <Field label="Organization name" name="name" placeholder="Acme Quality Engineering" required />
                <Field label="Organization slug" name="slug" placeholder="acme-quality" required />
                <Field label="Administrator name" name="contactName" placeholder="QA Administrator" required />
                <Field label="Administrator email" name="contactEmail" type="email" placeholder="admin@company.com" required />

                <label className="block text-sm font-semibold text-[#344054] md:col-span-2">
                  Plan
                  <select name="planId" className="mt-2 h-11 w-full rounded-2xl border border-[#d7deea] bg-[#f8faff] px-3.5 text-[15px] text-[#152033] outline-none transition focus:border-[#76a9ff] focus:bg-white focus:ring-2 focus:ring-[#eaf1ff]">
                    <option value="trial">Trial</option>
                    <option value="enterprise-trial">Enterprise trial</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                </label>

                <div className="md:col-span-2">
                  <button disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,#205dae,#8c76e8)] px-5 text-sm font-semibold text-white shadow-[0_10px_22px_rgba(74,107,203,0.28)] transition hover:brightness-105 disabled:opacity-50">
                    {busy && <LoaderCircle size={16} className="animate-spin" />}
                    {busy ? 'Creating…' : 'Create organization'}
                  </button>
                </div>
              </form>
            </section>

            <section className="rounded-[28px] border border-[#d8e0ec] bg-white p-6 shadow-[0_10px_30px_rgba(16,24,40,0.06)] lg:p-7">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#6d55d8]">What you get</p>
              <div className="mt-5 space-y-3">
                <FeatureRow icon={<ShieldCheck size={16} />} title="Tenant isolation" detail="Keep integrations, users, stories, and evidence separated by organization." />
                <FeatureRow icon={<Users2 size={16} />} title="Role-based access" detail="Invite admins, QE engineers, and viewers into the active workspace." />
                <FeatureRow icon={<CheckCircle2 size={16} />} title="Execution-ready workspace" detail="Use the same polished QA flow across stories, scripts, and reports." />
              </div>
            </section>
          </div>
        </div>
      </section>
    )
  }

  async function inviteCompanyAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedCompany) return
    const form = event.currentTarget
    const data = new FormData(form)
    setBusy(true)
    setPanelError(null)
    try {
      const updated = await organizationApi.inviteCompanyAdmin(selectedCompany.tenant_id, {
        email: String(data.get('email') || ''),
        name: String(data.get('name') || ''),
        roles: ['company_admin'],
      })
      setCompanies((current) => current.map((item) => item.tenant_id === updated.tenant_id ? updated : item))
      setShowCompanyAdminInvite(false)
      setSelectedCompany(null)
      form.reset()
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Unable to invite company admin')
    } finally {
      setBusy(false)
    }
  }

  async function suspendCompany() {
    if (!selectedCompany || suspendReason.trim().length < 3) return
    if (selectedCompany.tenant_id === OWNER_TENANT_ID) {
      setPanelError('The WisdomBridge owner tenant cannot be suspended.')
      setShowSuspendCompany(false)
      setSelectedCompany(null)
      setSuspendReason('')
      return
    }
    setBusy(true)
    setPanelError(null)
    try {
      const updated = await organizationApi.suspendCompany(selectedCompany.tenant_id, suspendReason.trim())
      setCompanies((current) => current.map((item) => item.tenant_id === updated.tenant_id ? updated : item))
      setShowSuspendCompany(false)
      setSelectedCompany(null)
      setSuspendReason('')
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Unable to suspend organization')
    } finally {
      setBusy(false)
    }
  }

  async function openManagedOrganization(company: CompanyTenant) {
    const directMatch = organizations.find((item) => item.tenant_id === company.tenant_id)
    if (directMatch) {
      selectOrganization(directMatch)
      return
    }

    setBusy(true)
    setPanelError(null)
    try {
      const refreshed = await refreshOrganizations()
      const match = refreshed.find((item) => item.tenant_id === company.tenant_id)
      if (!match) {
        setPanelError(`Organization record is not available for ${company.company_name}`)
        return
      }
      selectOrganization(match)
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Unable to open organization')
    } finally {
      setBusy(false)
    }
  }

  if (isOwnerOrganization) {
    const childOrganizations = companies.filter((organization) => {
      if (organization.tenant_id === OWNER_TENANT_ID) return false
      const haystack = `${organization.company_name} ${organization.company_slug} ${organization.tenant_id} ${organization.plan_id} ${organization.status}`.toLowerCase()
      return haystack.includes(companySearch.trim().toLowerCase())
    })
    const companyPageCount = Math.max(1, Math.ceil(childOrganizations.length / TABLE_PAGE_SIZE))
    const currentCompanyPage = Math.min(companyPage, companyPageCount)
    const pagedCompanies = childOrganizations.slice((currentCompanyPage - 1) * TABLE_PAGE_SIZE, currentCompanyPage * TABLE_PAGE_SIZE)

    return (
      <section className="flex h-full min-h-0 flex-col overflow-y-auto bg-[#f4f6fb] text-[#152033]">
        <header className="sticky top-0 z-30 shrink-0 border-b border-[#d8e0ec] bg-[#f4f6fb]/95 px-6 py-4 shadow-[0_6px_18px_rgba(16,24,40,0.06)] backdrop-blur lg:px-8">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-start justify-between gap-4">
            <PageHeading title="Organization administration" subtitle="WisdomBridge can provision and manage multiple customer organizations from this owner workspace." />
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,#205dae,#8c76e8)] px-4.5 text-sm font-semibold text-white shadow-[0_10px_22px_rgba(74,107,203,0.22)] transition hover:brightness-105"
            >
              <UserPlus size={16} />
              Create organization
            </button>
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-5 px-4 pt-4 pb-8 lg:px-6 lg:pt-6 lg:pb-10">
          {(error || panelError) && <ErrorBanner message={error || panelError || ''} />}

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Owner workspace" value="WisdomBridge" tone="blue" icon={<ShieldCheck size={18} />} />
            <MetricCard label="Organizations" value={String(childOrganizations.length)} tone="purple" icon={<Building2 size={18} />} />
            <MetricCard label="Active tenants" value={String(childOrganizations.filter((item) => item.status === 'active').length)} tone="green" icon={<CheckCircle2 size={18} />} />
            <MetricCard label="Archived" value={String(childOrganizations.filter((item) => item.status === 'archived').length)} tone="amber" icon={<Trash2 size={18} />} />
          </div>

          <section className="overflow-hidden rounded-[28px] border border-[#d8e0ec] bg-white shadow-[0_10px_30px_rgba(16,24,40,0.06)]">
              <div className="flex items-start justify-between gap-4 border-b border-[#e7ecf3] px-6 py-5">
                <div>
                  <h2 className="text-lg font-bold text-[#1d2939]">Managed organizations</h2>
                  <p className="mt-1 text-sm text-[#667085]">Backend-aligned owner view for provisioned companies. Open a customer organization to manage members, workspaces, projects, and onboarding state.</p>
                </div>
                <span className="inline-flex rounded-full bg-[#eaf1ff] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#205dae]">{childOrganizations.length} total</span>
              </div>

              <AdminDataTable className="rounded-none border-0">
                <AdminTableToolbar search={companySearch} onSearchChange={setCompanySearch} searchPlaceholder="Search organizations..." countLabel={`${childOrganizations.length} record${childOrganizations.length === 1 ? '' : 's'}`} />

                <AdminTableScroller>
                <AdminTable minWidth="860px">
                  <thead className="sticky top-0 z-10 bg-[linear-gradient(180deg,#f8faff,#f2f5fb)]">
                    <tr className="border-b border-[#dfe5ee]">
                      <AdminTableHead className="w-16">#</AdminTableHead>
                      <AdminTableHead>Organization</AdminTableHead>
                      <AdminTableHead className="w-[180px]">Tenant</AdminTableHead>
                      <AdminTableHead className="w-[160px]">Plan</AdminTableHead>
                      <AdminTableHead className="w-[140px]">Status</AdminTableHead>
                      <AdminTableHead className="w-[210px] text-right">Action</AdminTableHead>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedCompanies.length === 0 ? <AdminTableEmpty colSpan={6} icon={<Building2 size={22} />} title="No organizations yet" detail="Create the first customer organization from the owner workspace." /> : pagedCompanies.map((organization, index) => (
                      <tr
                        key={organization.tenant_id}
                        className="border-b border-[#eaecf0] bg-white transition-colors duration-150 hover:bg-[#eaf1ff]"
                      >
                        <AdminTableCell className="text-[#667085]">{(currentCompanyPage - 1) * TABLE_PAGE_SIZE + index + 1}</AdminTableCell>
                        <AdminTableCell>
                          <button
                            type="button"
                            onClick={(event) => { event.stopPropagation(); void openManagedOrganization(organization) }}
                            className="flex w-full min-w-0 items-center gap-3 rounded-2xl text-left outline-none transition hover:opacity-95 focus-visible:ring-2 focus-visible:ring-[#bfd5fb]"
                          >
                            <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[linear-gradient(145deg,#eef5ff,#ffffff)] text-sm font-bold text-[#205dae] shadow-sm">
                              {organization.company_name.slice(0, 1).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[#1d2939]">{organization.company_name}</p>
                              <p className="truncate text-xs text-[#667085]">{organization.company_slug}</p>
                            </div>
                          </button>
                        </AdminTableCell>
                        <AdminTableCell className="font-mono text-xs text-[#475467]">{organization.tenant_id}</AdminTableCell>
                        <AdminTableCell>{formatLabel(organization.plan_id)}</AdminTableCell>
                        <AdminTableCell><StatusPill value={organization.status} /></AdminTableCell>
                        <AdminTableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={(event) => { event.stopPropagation(); setSelectedCompany(organization); setShowCompanyAdminInvite(true) }}
                              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#c9dafa] bg-[#eaf1ff] px-3.5 text-xs font-bold text-[#205dae] shadow-sm transition hover:bg-[#dce8ff]"
                            >
                              Admin
                            </button>
                            {organization.status !== 'suspended' && (
                              <button
                                type="button"
                                onClick={(event) => { event.stopPropagation(); setSelectedCompany(organization); setShowSuspendCompany(true) }}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#f3c7c2] bg-[#fff1ef] px-3 text-xs font-bold text-[#b42318] shadow-sm transition hover:bg-[#ffe4e1]"
                              >
                                <Ban size={13} />
                                Suspend
                              </button>
                            )}
                          </div>
                        </AdminTableCell>
                      </tr>
                    ))}
                  </tbody>
                </AdminTable>
              </AdminTableScroller>

              <AdminTablePagination currentPage={currentCompanyPage} pageCount={companyPageCount} total={childOrganizations.length} pageSize={TABLE_PAGE_SIZE} onPrevious={() => setCompanyPage((value) => Math.max(1, value - 1))} onNext={() => setCompanyPage((value) => Math.min(companyPageCount, value + 1))} />
              </AdminDataTable>
          </section>

          <DemoOperationsPanel organization={activeOrganization} />

        </div>
      </section>
    )
  }

  return (
    <section className="flex h-full min-h-0 flex-col overflow-y-auto bg-[#f4f6fb] text-[#152033]">
      <header className="sticky top-0 z-30 shrink-0 border-b border-[#efd18d] bg-[linear-gradient(90deg,#fff8e8,#fffdf7)] px-6 lg:px-8">
        <div className="mx-auto max-w-[1440px]"><AdminViewingBanner /></div>
      </header>

      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-5 px-4 pt-4 pb-8 lg:px-6 lg:pt-6 lg:pb-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <PageHeading title="Organization administration" subtitle={`${activeOrganization.name} · Tenant ${activeOrganization.tenant_id} · ${formatLabel(activeOrganization.plan_id)}`} />
          <button type="button" onClick={() => setShowInvite(true)} className="inline-flex h-11 items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,#205dae,#8c76e8)] px-4.5 text-sm font-semibold text-white shadow-[0_10px_22px_rgba(74,107,203,0.22)] transition hover:brightness-105"><UserPlus size={16} />Invite member</button>
        </div>
        {panelError && <ErrorBanner message={panelError} />}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Status" value={formatLabel(activeOrganization.status)} tone="green" icon={<CheckCircle2 size={18} />} />
          <MetricCard label="Setup" value={setup?.setup_status ? formatLabel(setup.setup_status) : 'Loading'} tone="blue" icon={<ShieldCheck size={18} />} />
          <MetricCard label="Members" value={String(users.length)} tone="purple" icon={<Users2 size={18} />} />
          <MetricCard label="Completion" value={`${completion}%`} tone="amber" icon={<Building2 size={18} />} />
        </div>

        {setup && (
          <section className="rounded-[28px] border border-[#d8e0ec] bg-white px-6 py-5 shadow-[0_10px_30px_rgba(16,24,40,0.06)]">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#1d2939]">Onboarding progress</h2>
                <p className="mt-1 text-sm text-[#667085]">Next action: {setup.next_action ? formatLabel(setup.next_action) : 'Organization ready'}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-3xl font-bold tracking-[-0.04em] text-[#205dae]">{completion}%</span>
                <StatusPill value={setup.setup_status || 'in_progress'} />
              </div>
            </div>

            <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-[#e9eef6]">
              <div className="h-full rounded-full bg-[linear-gradient(90deg,#205dae,#8c76e8)] transition-[width] duration-500" style={{ width: `${completion}%` }} />
            </div>

            <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {(setup.required_steps || []).map((step) => {
                const complete = setup.completed_steps.includes(step)
                return (
                  <div key={step} className={`rounded-2xl border px-4 py-3 ${complete ? 'border-[#b7e4c7] bg-[#ecfdf3]' : 'border-[#d8e0ec] bg-[#f8faff]'}`}>
                    <div className="flex items-center gap-2">
                      <span className={`grid size-6 place-items-center rounded-full text-xs font-bold ${complete ? 'bg-[#22a06b] text-white' : 'border border-[#d7deea] bg-white text-[#98a2b3]'}`}>
                        {complete ? '✓' : '•'}
                      </span>
                      <span className={`text-sm font-semibold ${complete ? 'text-[#087443]' : 'text-[#475467]'}`}>{formatLabel(step)}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        <div className="grid gap-5">
          <section className="rounded-[28px] border border-[#d8e0ec] bg-white shadow-[0_10px_30px_rgba(16,24,40,0.06)]">
            <div className="flex items-start justify-between gap-4 border-b border-[#e7ecf3] px-6 py-5">
              <div>
                <h2 className="text-lg font-bold text-[#1d2939]">Organization members</h2>
                <p className="mt-1 text-sm text-[#667085]">Users are isolated to the active tenant and inherit organization-specific access.</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="inline-flex rounded-full bg-[#eaf1ff] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#205dae]">{users.length} total</span>
              </div>
            </div>

            <AdminDataTable className="rounded-none border-0">
              <AdminTableToolbar search={memberSearch} onSearchChange={setMemberSearch} searchPlaceholder="Search members..." countLabel={`${filteredUsers.length} record${filteredUsers.length === 1 ? '' : 's'}`} />

              <AdminTableScroller>
              <AdminTable minWidth="860px">
                <thead className="sticky top-0 z-10 bg-[linear-gradient(180deg,#f8faff,#f2f5fb)]">
                  <tr className="border-b border-[#dfe5ee]">
                    <AdminTableHead className="w-16">#</AdminTableHead>
                    <AdminTableHead>Member</AdminTableHead>
                    <AdminTableHead className="w-[240px]">Role</AdminTableHead>
                    <AdminTableHead className="w-[140px]">Status</AdminTableHead>
                    <AdminTableHead className="w-[148px] text-right">Action</AdminTableHead>
                  </tr>
                </thead>
                <tbody>
                  {pagedUsers.length === 0 ? <AdminTableEmpty colSpan={5} icon={<Users2 size={22} />} title="No members invited yet" detail="Invite your first teammate to start collaborating inside this organization." /> : pagedUsers.map((user, index) => (
                    <tr key={user.user_id} className="border-b border-[#eaecf0] bg-white transition hover:bg-[#f8faff]">
                      <AdminTableCell className="text-[#667085]">{(currentMemberPage - 1) * TABLE_PAGE_SIZE + index + 1}</AdminTableCell>
                      <AdminTableCell>
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[linear-gradient(145deg,#eef5ff,#ffffff)] text-sm font-bold text-[#205dae] shadow-sm">
                            {user.name.slice(0, 1).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#1d2939]">{user.name}</p>
                            <p className="truncate text-xs text-[#667085]">{user.email}</p>
                          </div>
                        </div>
                      </AdminTableCell>
                      <AdminTableCell>
                        <RoleDropdown userName={user.name} value={user.roles[0] || 'viewer'} roles={roles} disabled={busy || user.status === 'disabled'} onChange={(role) => void updateUserRole(user, role)} />
                      </AdminTableCell>
                      <AdminTableCell>
                        <StatusPill value={user.status} />
                      </AdminTableCell>
                      <AdminTableCell className="text-right">
                        <button
                          onClick={() => void disableUser(user)}
                          disabled={busy || user.status === 'disabled'}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#f3c7c2] bg-[#fff1ef] px-3 text-xs font-bold text-[#b42318] shadow-[0_3px_10px_rgba(180,35,24,0.06)] transition hover:bg-[#ffe6e2] disabled:border-[#eaecf0] disabled:bg-[#f8fafc] disabled:text-[#98a2b3]"
                        >
                          <Ban size={13} />
                          Disable
                        </button>
                      </AdminTableCell>
                    </tr>
                  ))}
                </tbody>
              </AdminTable>
            </AdminTableScroller>

            <AdminTablePagination currentPage={currentMemberPage} pageCount={memberPageCount} total={filteredUsers.length} pageSize={TABLE_PAGE_SIZE} onPrevious={() => setMemberPage((value) => Math.max(1, value - 1))} onNext={() => setMemberPage((value) => Math.min(memberPageCount, value + 1))} />
            </AdminDataTable>
          </section>

          <div className="hidden grid gap-5">
            {setup && (
              <section className="rounded-[28px] border border-[#d8e0ec] bg-white p-6 shadow-[0_10px_30px_rgba(16,24,40,0.06)]">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#1d2939]">Onboarding progress</h2>
                    <p className="mt-1 text-sm text-[#667085]">Next action: {setup.next_action ? formatLabel(setup.next_action) : 'Organization ready'}</p>
                  </div>
                  <span className="text-2xl font-bold tracking-[-0.04em] text-[#205dae]">{completion}%</span>
                </div>

                <div className="mt-4 h-2 overflow-hidden rounded-full bg-[#eef1f5]">
                  <div className="h-full rounded-full bg-[linear-gradient(90deg,#205dae,#8c76e8)] transition-[width] duration-500" style={{ width: `${completion}%` }} />
                </div>

                <div className="mt-5 space-y-2.5">
                  {(setup.required_steps || []).map((step) => {
                    const complete = setup.completed_steps.includes(step)
                    return (
                      <div key={step} className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 text-sm ${complete ? 'border-[#b7e4c7] bg-[#ecfdf3] text-[#087443]' : 'border-[#e4e7ec] bg-[#f8faff] text-[#475467]'}`}>
                        <span className={`grid size-6 place-items-center rounded-full text-xs font-bold ${complete ? 'bg-[#22a06b] text-white' : 'bg-white text-[#98a2b3] border border-[#d7deea]'}`}>
                          {complete ? '✓' : '•'}
                        </span>
                        <span className="font-medium">{formatLabel(step)}</span>
                      </div>
                    )
                  })}
                </div>
              </section>
            )}
          </div>
        </div>

        <OrganizationResources organization={activeOrganization} />
        <section className="rounded-[28px] border border-[#f3c7c2] bg-[#fff8f7] p-6 shadow-[0_6px_20px_rgba(180,35,24,0.05)]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#fee4e2] text-[#b42318]"><Trash2 size={18} /></span>
              <div><h2 className="font-bold text-[#912018]">Danger zone</h2><p className="mt-1 text-sm text-[#b42318]">Permanently delete this organization. Organizations with workspaces cannot be deleted.</p></div>
            </div>
            <button onClick={() => setShowDelete(true)} className="shrink-0 rounded-2xl border border-[#e7a6a0] bg-white px-4 py-2.5 text-sm font-bold text-[#b42318] transition hover:bg-[#fee4e2]">Delete organization</button>
          </div>
        </section>
      </div>

      {showInvite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/50 p-4" role="dialog" aria-modal="true" aria-labelledby="invite-member-title" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setShowInvite(false) }}>
          <div className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="grid size-12 place-items-center rounded-2xl bg-[linear-gradient(145deg,#eef5ff,#ffffff)] text-[#205dae] shadow-sm">
                  <UserPlus size={20} />
                </div>
                <h2 id="invite-member-title" className="mt-4 text-xl font-bold text-[#1d2939]">Invite a member</h2>
                <p className="mt-2 text-sm leading-6 text-[#667085]">Add a new teammate to this organization and assign their access level.</p>
              </div>
              <button onClick={() => setShowInvite(false)} disabled={busy} aria-label="Close invite modal" className="grid size-10 place-items-center rounded-2xl border border-[#d7deea] bg-white text-[#667085] shadow-sm hover:bg-[#f4f7fb] disabled:opacity-50">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={inviteUser} className="mt-6 space-y-4">
              <Field label="Full name" name="name" placeholder="QA Engineer" required />
              <Field label="Email" name="email" type="email" placeholder="engineer@company.com" required />

              <label className="block text-sm font-semibold text-[#344054]">
                Role
                <div className="relative mt-2">
                  <select
                    name="role"
                    className="h-11 w-full appearance-none rounded-2xl border border-[#d7deea] bg-[#f8faff] px-3.5 pr-10 text-[15px] text-[#152033] outline-none transition focus:border-[#76a9ff] focus:bg-white focus:ring-2 focus:ring-[#eaf1ff]"
                  >
                    {(roles.length ? roles : [{ id: 'qe_engineer', code: 'qe_engineer', display_name: 'QE Engineer', description: '' }]).map((role) => <option key={role.id} value={role.code}>{role.display_name}</option>)}
                  </select>
                  <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#667085]" />
                </div>
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowInvite(false)} disabled={busy} className="rounded-2xl px-4 py-2.5 text-sm font-semibold text-[#475467] hover:bg-[#f2f4f7] disabled:opacity-50">Cancel</button>
                <button disabled={busy} className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(135deg,#205dae,#8c76e8)] px-5 text-sm font-semibold text-white shadow-[0_10px_22px_rgba(74,107,203,0.28)] transition hover:brightness-105 disabled:opacity-50">
                  {busy && <LoaderCircle size={16} className="animate-spin" />}
                  {busy ? 'Sending…' : 'Send invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/50 p-4" role="dialog" aria-modal="true" aria-labelledby="create-organization-title" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setShowCreate(false) }}>
          <div className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="grid size-12 place-items-center rounded-2xl bg-[linear-gradient(145deg,#eef5ff,#ffffff)] text-[#205dae] shadow-sm">
                  <Building2 size={20} />
                </div>
                <h2 id="create-organization-title" className="mt-4 text-xl font-bold text-[#1d2939]">Create organization</h2>
                <p className="mt-2 text-sm leading-6 text-[#667085]">Provision a new customer organization from the WisdomBridge owner workspace.</p>
              </div>
              <button onClick={() => setShowCreate(false)} disabled={busy} aria-label="Close create organization modal" className="grid size-10 place-items-center rounded-2xl border border-[#d7deea] bg-white text-[#667085] shadow-sm hover:bg-[#f4f7fb] disabled:opacity-50">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={createOrganization} className="mt-6 space-y-4">
              {panelError && <ErrorBanner message={panelError} />}
              <Field label="Organization name" name="name" placeholder="Acme Quality Engineering" required />
              <Field label="Organization slug" name="slug" placeholder="acme-quality" required />
              <Field label="Administrator name" name="contactName" placeholder="QA Administrator" required />
              <Field label="Administrator email" name="contactEmail" type="email" placeholder="admin@company.com" required />

              <label className="block text-sm font-semibold text-[#344054]">
                Plan
                <div className="relative mt-2">
                  <select name="planId" className="h-11 w-full appearance-none rounded-2xl border border-[#d7deea] bg-[#f8faff] px-3.5 pr-10 text-[15px] text-[#152033] outline-none transition focus:border-[#76a9ff] focus:bg-white focus:ring-2 focus:ring-[#eaf1ff]">
                    <option value="trial">Trial</option>
                    <option value="enterprise-trial">Enterprise trial</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                  <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#667085]" />
                </div>
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} disabled={busy} className="rounded-2xl px-4 py-2.5 text-sm font-semibold text-[#475467] hover:bg-[#f2f4f7] disabled:opacity-50">Cancel</button>
                <button disabled={busy} className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(135deg,#205dae,#8c76e8)] px-5 text-sm font-semibold text-white shadow-[0_10px_22px_rgba(74,107,203,0.28)] transition hover:brightness-105 disabled:opacity-50">
                  {busy && <LoaderCircle size={16} className="animate-spin" />}
                  {busy ? 'Creating…' : 'Create organization'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCompanyAdminInvite && selectedCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/50 p-4" role="dialog" aria-modal="true" aria-labelledby="invite-company-admin-title" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) { setShowCompanyAdminInvite(false); setSelectedCompany(null) } }}>
          <div className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="grid size-12 place-items-center rounded-2xl bg-[linear-gradient(145deg,#f3efff,#ffffff)] text-[#6d55d8] shadow-sm">
                  <UserPlus size={20} />
                </div>
                <h2 id="invite-company-admin-title" className="mt-4 text-xl font-bold text-[#1d2939]">Assign company admin</h2>
                <p className="mt-2 text-sm leading-6 text-[#667085]">Invite or replace the company admin for <strong className="text-[#344054]">{selectedCompany.company_name}</strong>.</p>
              </div>
              <button onClick={() => { setShowCompanyAdminInvite(false); setSelectedCompany(null) }} disabled={busy} aria-label="Close company admin modal" className="grid size-10 place-items-center rounded-2xl border border-[#d7deea] bg-white text-[#667085] shadow-sm hover:bg-[#f4f7fb] disabled:opacity-50">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={inviteCompanyAdmin} className="mt-6 space-y-4">
              <Field label="Admin name" name="name" placeholder="Company Admin" required />
              <Field label="Admin email" name="email" type="email" placeholder={selectedCompany.company_admin_email || 'admin@company.com'} required />

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => { setShowCompanyAdminInvite(false); setSelectedCompany(null) }} disabled={busy} className="rounded-2xl px-4 py-2.5 text-sm font-semibold text-[#475467] hover:bg-[#f2f4f7] disabled:opacity-50">Cancel</button>
                <button disabled={busy} className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(135deg,#205dae,#8c76e8)] px-5 text-sm font-semibold text-white shadow-[0_10px_22px_rgba(74,107,203,0.28)] transition hover:brightness-105 disabled:opacity-50">
                  {busy && <LoaderCircle size={16} className="animate-spin" />}
                  {busy ? 'Saving…' : 'Save admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showSuspendCompany && selectedCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/50 p-4" role="dialog" aria-modal="true" aria-labelledby="suspend-company-title" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) { setShowSuspendCompany(false); setSelectedCompany(null); setSuspendReason('') } }}>
          <div className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-2xl">
            <span className="grid size-12 place-items-center rounded-2xl bg-[#fee4e2] text-[#b42318]"><Ban size={22} /></span>
            <h2 id="suspend-company-title" className="mt-4 text-xl font-bold text-[#1d2939]">Suspend {selectedCompany.company_name}?</h2>
            <p className="mt-2 text-sm leading-6 text-[#667085]">This uses the backend super-admin company suspend flow. Add a short reason for the audit trail.</p>
            <textarea
              autoFocus
              rows={4}
              value={suspendReason}
              onChange={(event) => setSuspendReason(event.target.value)}
              placeholder="Reason for suspension"
              className="mt-4 w-full rounded-2xl border border-[#d7deea] px-3.5 py-3 outline-none transition focus:border-[#e7a6a0] focus:ring-2 focus:ring-[#fee4e2]"
            />
            <div className="mt-5 flex justify-end gap-3">
              <button onClick={() => { setShowSuspendCompany(false); setSelectedCompany(null); setSuspendReason('') }} disabled={busy} className="rounded-2xl px-4 py-2.5 text-sm font-semibold text-[#475467] hover:bg-[#f2f4f7]">Cancel</button>
              <button onClick={suspendCompany} disabled={busy || suspendReason.trim().length < 3} className="inline-flex items-center gap-2 rounded-2xl bg-[#b42318] px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">{busy && <LoaderCircle size={16} className="animate-spin" />}{busy ? 'Suspending…' : 'Suspend company'}</button>
            </div>
          </div>
        </div>
      )}

      {showDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/50 p-4" role="dialog" aria-modal="true" aria-labelledby="delete-organization-title">
          <div className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-2xl">
            <span className="grid size-12 place-items-center rounded-2xl bg-[#fee4e2] text-[#b42318]"><Trash2 size={22} /></span>
            <h2 id="delete-organization-title" className="mt-4 text-xl font-bold text-[#1d2939]">Delete {activeOrganization.name}?</h2>
            <p className="mt-2 text-sm leading-6 text-[#667085]">This action cannot be undone. Enter <strong className="text-[#344054]">{activeOrganization.name}</strong> to confirm.</p>
            <input autoFocus value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} className="mt-4 h-11 w-full rounded-2xl border border-[#d7deea] px-3.5 outline-none transition focus:border-[#e7a6a0] focus:ring-2 focus:ring-[#fee4e2]" aria-label="Organization name confirmation" />
            <div className="mt-5 flex justify-end gap-3">
              <button onClick={() => { setShowDelete(false); setDeleteConfirmation('') }} disabled={busy} className="rounded-2xl px-4 py-2.5 text-sm font-semibold text-[#475467] hover:bg-[#f2f4f7]">Cancel</button>
              <button onClick={deleteOrganization} disabled={busy || deleteConfirmation !== activeOrganization.name} className="inline-flex items-center gap-2 rounded-2xl bg-[#b42318] px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">{busy && <LoaderCircle size={16} className="animate-spin" />}{busy ? 'Deletingâ€¦' : 'Delete permanently'}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function PageHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header>
      <h1 className="text-2xl font-bold text-[#1a1c1e]">{title}</h1>
      <p className="mt-1 text-sm text-[#5e6674]">{subtitle}</p>
    </header>
  )
}

function RoleDropdown({ userName, value, roles, disabled, onChange }: { userName: string; value: string; roles: AssignableRole[]; disabled: boolean; onChange: (role: string) => void }) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ top: 0, left: 0, width: 240 })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const selected = roles.find((role) => role.code === value)

  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const closeOutside = (event: MouseEvent) => { const target = event.target as Node; if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) close() }
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    document.addEventListener('mousedown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => { window.removeEventListener('resize', close); window.removeEventListener('scroll', close, true); document.removeEventListener('mousedown', closeOutside); document.removeEventListener('keydown', closeOnEscape) }
  }, [open])

  function toggle() {
    if (disabled) return
    const rect = triggerRef.current?.getBoundingClientRect()
    if (rect) setPosition({ top: rect.bottom + 6, left: rect.left, width: Math.max(rect.width, 240) })
    setOpen((current) => !current)
  }

  return (
    <>
      <button ref={triggerRef} type="button" aria-label={`Role for ${userName}`} aria-haspopup="listbox" aria-expanded={open} disabled={disabled} onClick={toggle} className={`flex h-10 w-full items-center justify-between rounded-xl border px-3 text-left text-xs font-semibold shadow-sm outline-none transition ${open ? 'border-[#8b79e6] bg-white text-[#5941bd] ring-3 ring-[#e9e4ff]' : 'border-[#d3cafb] bg-[linear-gradient(180deg,#f7f4ff,#eeeaff)] text-[#6d55d8] hover:border-[#aa9aed] hover:bg-[#e9e3ff]'} disabled:cursor-not-allowed disabled:opacity-50`}>
        <span className="truncate">{selected?.display_name || formatLabel(value)}</span><ChevronDown size={14} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && typeof document !== 'undefined' && createPortal(
        <div ref={menuRef} role="listbox" aria-label={`Available roles for ${userName}`} className="fixed z-[200] max-h-72 overflow-y-auto rounded-2xl border border-[#d3cafb] bg-white p-1.5 shadow-[0_18px_45px_rgba(58,43,116,0.22)]" style={{ top: position.top, left: position.left, width: position.width }}>
          {roles.map((role) => {
            const active = role.code === value
            return <button key={role.id} type="button" role="option" aria-selected={active} onClick={() => { onChange(role.code); setOpen(false) }} className={`flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs transition ${active ? 'bg-[#eeeaff] font-bold text-[#5941bd]' : 'text-[#475467] hover:bg-[#f5f3ff] hover:text-[#6d55d8]'}`}><span className="min-w-0 flex-1 truncate">{role.display_name}</span>{active && <Check size={14} className="shrink-0 text-[#6d55d8]" />}</button>
          })}
        </div>,
        document.body
      )}
    </>
  )
}

function Field({ label, name, type = 'text', placeholder, required }: { label: string; name: string; type?: string; placeholder: string; required?: boolean }) {
  return (
    <label className="block text-sm font-semibold text-[#344054]">
      {label}
      <input
        name={name}
        type={type}
        placeholder={placeholder}
        required={required}
        className="mt-2 h-11 w-full rounded-2xl border border-[#d7deea] bg-[#f8faff] px-3.5 text-[15px] text-[#152033] outline-none transition focus:border-[#76a9ff] focus:bg-white focus:ring-2 focus:ring-[#eaf1ff]"
      />
    </label>
  )
}

function MetricCard({ label, value, tone, icon }: { label: string; value: string; tone: 'green' | 'blue' | 'purple' | 'amber'; icon: React.ReactNode }) {
  const styles = {
    green: { accent: '#087443', background: 'linear-gradient(135deg,#ddf8e8,#c5f0d8)', border: '#b4e5ca' },
    blue: { accent: '#205dae', background: 'linear-gradient(135deg,#e8f1ff,#d6e7ff)', border: '#bfd5fb' },
    purple: { accent: '#6247c7', background: 'linear-gradient(135deg,#eeeaff,#ded7ff)', border: '#d3cafb' },
    amber: { accent: '#9a6200', background: 'linear-gradient(135deg,#f6d896,#edbd67)', border: '#e2b75f' },
  }[tone]

  return (
    <div className="flex min-h-[90px] items-center justify-between rounded-2xl border px-4 py-3 shadow-[0_4px_14px_rgba(16,24,40,0.05)]" style={{ background: styles.background, borderColor: styles.border }}>
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.08em]" style={{ color: styles.accent }}>{label}</p>
        <p className="mt-1 text-3xl font-bold tracking-[-0.04em] text-[#1d2939]">{value}</p>
      </div>
      <span className="grid size-9 place-items-center rounded-full bg-white/75 shadow-sm" style={{ color: styles.accent }}>{icon}</span>
    </div>
  )
}

function StatusPill({ value }: { value: string }) {
  const normalized = (value || '').toLowerCase()
  const tone = /active|ready|completed|invited/.test(normalized)
    ? 'bg-[#dcfae6] text-[#087443]'
    : /suspend|reject|fail|disable|archive/.test(normalized)
      ? 'bg-[#fee4e2] text-[#b42318]'
      : 'bg-[#eaf1ff] text-[#205dae]'
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] ${tone}`}>{formatLabel(value)}</span>
}

function TableHead({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <th className={`px-4 py-3 text-[11px] font-bold uppercase tracking-[0.06em] text-[#667085] ${className}`}>{children}</th>
}

function TableCell({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <td className={`px-4 py-3.5 text-sm text-[#475467] ${className}`}>{children}</td>
}

function TablePagination({ currentPage, pageCount, total, pageSize, onPrevious, onNext }: { currentPage: number; pageCount: number; total: number; pageSize: number; onPrevious: () => void; onNext: () => void }) {
  const from = total === 0 ? 0 : (currentPage - 1) * pageSize + 1
  const to = Math.min(currentPage * pageSize, total)
  return (
    <div className="flex items-center justify-between border-t border-[#e7ecf3] bg-white px-5 py-4">
      <p className="text-xs text-[#667085]">Showing {from}–{to} of {total}</p>
      <div className="flex items-center gap-3">
        <button type="button" onClick={onPrevious} disabled={currentPage === 1} className="grid size-9 place-items-center rounded-xl border border-[#d7deea] bg-white text-[#667085] disabled:opacity-40"><ChevronLeft size={16} /></button>
        <span className="text-xs font-semibold text-[#344054]">Page {currentPage} of {pageCount}</span>
        <button type="button" onClick={onNext} disabled={currentPage === pageCount} className="grid size-9 place-items-center rounded-xl border border-[#d7deea] bg-white text-[#667085] disabled:opacity-40"><ChevronRight size={16} /></button>
      </div>
    </div>
  )
}

function ErrorBanner({ message }: { message: string }) {
  return <div className="rounded-2xl border border-[#f3c7c2] bg-[#fff1ef] px-4 py-3 text-sm text-[#b42318] shadow-[0_4px_14px_rgba(180,35,24,0.06)]">{message}. Confirm the platform backend is running on port 8000.</div>
}

function CenteredMessage({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="flex flex-1 items-center justify-center bg-[#f4f6fb] px-6">
      <div className="rounded-[28px] border border-[#d8e0ec] bg-white px-8 py-10 text-center shadow-[0_10px_30px_rgba(16,24,40,0.06)]">
        <p className="text-lg font-bold text-[#1d2939]">{title}</p>
        <p className="mt-2 text-sm text-[#667085]">{detail}</p>
      </div>
    </div>
  )
}

function FeatureRow({ icon, title, detail }: { icon: React.ReactNode; title: string; detail: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-[#e7ecf3] bg-[#fbfcff] px-4 py-3.5">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-[#eaf1ff] text-[#205dae]">{icon}</span>
      <div>
        <p className="text-sm font-semibold text-[#1d2939]">{title}</p>
        <p className="mt-1 text-xs leading-5 text-[#667085]">{detail}</p>
      </div>
    </div>
  )
}

function formatLabel(value?: string | null) {
  if (!value) return '—'
  return value.replace(/[_-]+/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase())
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function formatRoles(roles?: string[] | null) {
  if (!roles?.length) return '—'
  return roles.map((role) => formatLabel(role)).join(', ')
}
