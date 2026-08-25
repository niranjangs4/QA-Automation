'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePathname, useRouter } from 'next/navigation'
import { Bell, BriefcaseBusiness, Building2, Check, ChevronDown, LogOut, PanelRightClose, UserRound, Workflow } from 'lucide-react'
import { AuthSession, clearSession, getStoredSession } from '@/lib/auth-api'
import { DemoIncident, DemoNotification, organizationApi } from '@/lib/organization-api'
import { useOrganization } from '@/components/organization/OrganizationProvider'

export default function AppActivityChrome() {
  const router = useRouter()
  const pathname = usePathname()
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
  const [session, setSession] = useState<AuthSession | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)

  useEffect(() => {
    const syncSession = () => setSession(getStoredSession())
    const frame = window.requestAnimationFrame(syncSession)
    window.addEventListener('wisdombridge:auth-changed', syncSession)
    window.addEventListener('storage', syncSession)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('wisdombridge:auth-changed', syncSession)
      window.removeEventListener('storage', syncSession)
    }
  }, [])

  const isPublicLandingRoute = pathname === '/' || pathname === '/landingpage' || pathname === '/login'
  if (!session || isPublicLandingRoute) return null

  const organizationName = activeOrganization?.name || session.user.organization_name || (session.user.roles.includes('super_admin') ? 'WisdomBridge' : 'Not selected')
  const workspaceName = activeWorkspace?.name || 'Workspace not selected'
  const projectName = activeProject?.name || 'Project not selected'
  const canSwitchOrganization = session.user.roles.includes('super_admin') && organizations.length > 1
  const canSwitchWorkspace = workspaces.length > 1
  const canSwitchProject = projects.length > 1

  function logout() {
    clearSession()
    setDrawerOpen(false)
    router.push('/')
  }

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-[80] h-12 border-b border-[#d8e0ec] bg-white/95 text-[#172033] shadow-[0_3px_10px_rgba(16,24,40,0.05)] backdrop-blur">
        <div className="flex h-full min-w-0 items-center pl-3 pr-3 sm:px-5 lg:pl-[272px] lg:pr-6">
          <div className="ml-auto flex min-w-0 items-center overflow-x-auto">
            <ContextValue icon={<UserRound size={15} />} value={session.user.name || session.user.email} title={session.user.email} />
            {canSwitchOrganization ? (
              <ContextSelect
                icon={<Building2 size={15} />}
                ariaLabel="Switch organization"
                value={activeOrganization?.tenant_id || ''}
                options={organizations.map((organization) => ({ value: organization.tenant_id, label: organization.name }))}
                disabled={loading}
                onChange={(value) => {
                  const next = organizations.find((organization) => organization.tenant_id === value)
                  if (next) selectOrganization(next)
                }}
              />
            ) : <ContextValue icon={<Building2 size={15} />} value={organizationName} title="Organization" />}
            {canSwitchWorkspace ? (
              <ContextSelect
                icon={<BriefcaseBusiness size={15} />}
                ariaLabel="Switch workspace"
                value={activeWorkspace?.id || ''}
                options={workspaces.map((workspace) => ({ value: workspace.id, label: workspace.name }))}
                disabled={scopeLoading}
                onChange={(value) => selectWorkspace(workspaces.find((workspace) => workspace.id === value) ?? null)}
              />
            ) : <ContextValue icon={<BriefcaseBusiness size={15} />} value={workspaceName} title="Workspace" />}
            {canSwitchProject ? (
              <ContextSelect
                icon={<Workflow size={15} />}
                ariaLabel="Switch project"
                value={activeProject?.id || ''}
                options={projects.map((project) => ({ value: project.id, label: project.name }))}
                disabled={scopeLoading}
                onChange={(value) => selectProject(projects.find((project) => project.id === value) ?? null)}
              />
            ) : <ContextValue icon={<Workflow size={15} />} value={projectName} title="Project" />}
          </div>
          <div className="ml-3 flex shrink-0 items-center gap-1 border-l border-[#e4e8ef] pl-3">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="relative grid size-8 place-items-center rounded-md text-[#667085] transition hover:bg-[#eef4ff] hover:text-[#205dae]"
            aria-label="Open notifications"
            title="Notifications"
          >
            <Bell size={19} />
            <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-[#d92d20]" />
          </button>
          <button
            type="button"
            onClick={logout}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-[#b42318] transition hover:bg-[#fff1ef]"
          >
            <LogOut size={15} />
            Logout
          </button>
          </div>
        </div>
      </header>

      <NotificationDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} tenantId={activeOrganization?.tenant_id || session.user.tenant_id || null} />
    </>
  )
}

function ContextValue({ icon, value, title }: { icon: React.ReactNode; value: string; title: string }) {
  return (
    <div className="flex h-7 max-w-[220px] shrink-0 items-center gap-1.5 border-r border-[#e4e8ef] px-3 first:pl-0" title={title}>
      <span className="shrink-0 text-[#5b7fb5]">{icon}</span>
      <p className="min-w-0 truncate text-xs font-semibold text-[#344054]">{value}</p>
    </div>
  )
}

function ContextSelect({
  icon,
  value,
  options,
  onChange,
  disabled,
  ariaLabel,
}: {
  icon: React.ReactNode
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
  disabled: boolean
  ariaLabel: string
}) {
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0 })
  const selected = options.find((option) => option.value === value)

  useEffect(() => {
    if (!open) return
    const dismiss = (event: MouseEvent) => {
      const target = event.target as Node
      if (!buttonRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', dismiss)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', dismiss)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function toggleMenu() {
    if (disabled || !buttonRef.current) return
    const rect = buttonRef.current.getBoundingClientRect()
    setPosition({ top: rect.bottom + 6, left: rect.left, width: Math.max(rect.width, 224) })
    setOpen((current) => !current)
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleMenu}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        className="flex h-7 max-w-[230px] shrink-0 items-center gap-1.5 border-r border-[#e4e8ef] px-3 text-left text-[#5b7fb5] transition hover:bg-[#f5f8fd] disabled:cursor-default"
      >
        <span className="shrink-0">{icon}</span>
        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-[#344054]">{selected?.label || 'Not selected'}</span>
        <ChevronDown size={14} className={`shrink-0 text-[#667085] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={menuRef}
          role="menu"
          aria-label={ariaLabel}
          className="fixed z-[160] overflow-hidden rounded-lg border border-[#cfd8e6] bg-white py-1 shadow-[0_16px_36px_rgba(16,24,40,0.18)]"
          style={{ top: position.top, left: position.left, width: position.width }}
        >
          {options.map((option) => {
            const active = option.value === value
            return (
              <button
                key={option.value}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => { onChange(option.value); setOpen(false) }}
                className={`flex min-h-9 w-full items-center gap-3 px-3 text-left text-xs transition ${active ? 'bg-[#eaf1ff] font-semibold text-[#205dae]' : 'text-[#475467] hover:bg-[#f6f8fc]'}`}
              >
                <span className="grid size-4 shrink-0 place-items-center text-[#205dae]">{active && <Check size={14} />}</span>
                <span className="truncate">{option.label}</span>
              </button>
            )
          })}
        </div>,
        document.body
      )}
    </>
  )
}

function NotificationDrawer({ open, onClose, tenantId }: { open: boolean; onClose: () => void; tenantId: string | null }) {
  const [notifications, setNotifications] = useState<DemoNotification[]>([])
  const [incidents, setIncidents] = useState<DemoIncident[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await organizationApi.demoOperations()
      setNotifications(data.notifications)
      setIncidents(data.incidents)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications')
      setNotifications([])
      setIncidents([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [open, load])

  const visibleNotifications = useMemo(
    () => notifications.filter((item) => !tenantId || !item.tenant_id || item.tenant_id === tenantId),
    [notifications, tenantId]
  )
  const visibleIncidents = useMemo(
    () => incidents.filter((item) => !tenantId || !item.company_id || item.company_id === tenantId),
    [incidents, tenantId]
  )

  return (
    <div className={`fixed inset-0 z-[90] ${open ? 'pointer-events-auto' : 'pointer-events-none'}`} aria-hidden={!open}>
      <div className={`absolute inset-0 bg-[#101828]/30 transition-opacity ${open ? 'opacity-100' : 'opacity-0'}`} onMouseDown={onClose} />
      <section className={`absolute right-0 top-0 flex h-full w-full max-w-[420px] flex-col border-l border-[#d8e0ec] bg-white text-[#172033] shadow-[-20px_0_50px_rgba(16,24,40,0.20)] transition-transform duration-200 ${open ? 'translate-x-0' : 'translate-x-full'}`}>
        <header className="flex items-start justify-between gap-4 border-b border-[#e6ebf2] px-5 py-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#205dae]">Activity</p>
            <h2 className="mt-1 text-lg font-bold text-[#1d2939]">Notifications</h2>
            <p className="mt-1 text-sm text-[#667085]">Tenant alerts, approvals, and operational events.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-lg border border-[#d7deea] bg-white text-[#667085] hover:bg-[#f8faff]" aria-label="Close notifications">
            <PanelRightClose size={18} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5">
          {loading && <p className="rounded-lg bg-[#f6f8fc] px-4 py-3 text-sm font-medium text-[#667085]">Loading notifications...</p>}
          {error && <p className="rounded-lg border border-[#f3c7c2] bg-[#fff8f7] px-4 py-3 text-sm font-medium text-[#b42318]">{error}</p>}
          {!loading && !error && (
            <div className="space-y-3">
              {visibleNotifications.length === 0 && visibleIncidents.length === 0 && (
                <p className="rounded-lg bg-[#f6f8fc] px-4 py-4 text-sm text-[#667085]">No notifications for the current tenant.</p>
              )}
              {visibleNotifications.map((item) => (
                <NotificationCard key={item.notification_id} title={item.title} detail={item.message} tone={item.status === 'unread' ? 'info' : 'neutral'} />
              ))}
              {visibleIncidents.map((item) => (
                <NotificationCard key={item.id} title={item.title} detail={item.description} tone={item.severity === 'critical' ? 'danger' : 'warning'} />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

function NotificationCard({ title, detail, tone }: { title: string; detail: string; tone: 'info' | 'neutral' | 'warning' | 'danger' }) {
  const toneClass = tone === 'danger'
    ? 'border-[#f3c7c2] bg-[#fff8f7]'
    : tone === 'warning'
      ? 'border-[#f6dc9f] bg-[#fffaf0]'
      : tone === 'info'
        ? 'border-[#bdd7ff] bg-[#f3f8ff]'
        : 'border-[#e5eaf1] bg-[#fbfcff]'

  return (
    <article className={`rounded-lg border px-4 py-3 ${toneClass}`}>
      <h3 className="text-sm font-bold text-[#1d2939]">{title}</h3>
      <p className="mt-1 text-sm leading-6 text-[#667085]">{detail}</p>
    </article>
  )
}
