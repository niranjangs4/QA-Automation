'use client'

import { Conversation } from '@/lib/types'

interface Props {
  conversations: Conversation[]
  activeId: string
  activeScreen: 'chat' | 'workflow' | 'integrations'
  collapsed: boolean
  userEmail: string
  onNew: () => void
  onToggleCollapse: () => void
  onSelect: (id: string) => void
  onOpenSettings: () => void
  onOpenWorkflow: () => void
  onOpenIntegrations: () => void
  onGoHome: () => void
}

function timeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

function NavItem({ icon, label, active, badge, onClick }: {
  icon: React.ReactNode; label: string; active?: boolean; badge?: string; onClick?: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all"
      style={{
        background: active ? 'rgba(74,144,217,0.12)' : 'transparent',
        color: active ? '#4a90d9' : '#4e6077',
        fontWeight: active ? 600 : 400,
      }}
      onMouseEnter={e => { if (!active) { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(74,144,217,0.08)'; (e.currentTarget as HTMLButtonElement).style.color = '#4a90d9'; } }}
      onMouseLeave={e => { if (!active) { (e.currentTarget as HTMLButtonElement).style.background = 'transparent'; (e.currentTarget as HTMLButtonElement).style.color = '#4e6077'; } }}
    >
      <span className="w-4 h-4 flex-shrink-0" style={{ color: active ? '#4a90d9' : '#727783' }}>{icon}</span>
      <span className="flex-1 text-left">{label}</span>
      {badge && (
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: '#2c6fba', color: '#fff', letterSpacing: '0.05em' }}>{badge}</span>
      )}
    </button>
  )
}

export default function Sidebar({
  conversations,
  activeId,
  activeScreen,
  collapsed,
  userEmail,
  onNew,
  onToggleCollapse,
  onSelect,
  onOpenSettings,
  onOpenWorkflow,
  onOpenIntegrations,
  onGoHome,
}: Props) {
  const userName = 'QA Engineer'
  const initial = (userEmail?.[0] ?? 'Q').toUpperCase()

  return (
    <aside
      className="flex-shrink-0 flex flex-col h-full transition-all duration-200"
      style={{
        width: collapsed ? '72px' : '256px',
        background: '#ffffff',
        borderRight: '1px solid #e8edf5',
      }}
    >

      {/* Logo */}
      <div className="px-3 pt-5 pb-4 flex items-center gap-2">
        <button onClick={onGoHome} className="flex items-center flex-1 text-left transition-opacity hover:opacity-75 overflow-hidden">
          <span className="text-xl font-bold whitespace-nowrap" style={{ color: '#205dae', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>
            {collapsed ? 'Q' : 'QA 360'}
          </span>
        </button>
        <button
          onClick={onToggleCollapse}
          className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
          style={{ color: '#4e6077' }}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(74,144,217,0.08)'; (e.currentTarget as HTMLButtonElement).style.color = '#4a90d9'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'transparent'; (e.currentTarget as HTMLButtonElement).style.color = '#4e6077'; }}
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            {collapsed ? (
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            )}
          </svg>
        </button>
      </div>

      {/* New Conversation CTA */}
      <div className="px-3 pb-4">
        <button
          onClick={onNew}
          className="w-full flex items-center justify-center gap-2 px-3 py-3 rounded-full text-sm font-semibold transition-all shadow-md hover:shadow-lg hover:brightness-105 active:scale-95"
          style={{ background: '#205dae', color: '#ffffff' }}
          title="New conversation"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          {!collapsed && 'New Conversation'}
        </button>
      </div>

      {/* Nav items */}
      <div className="px-3 space-y-0.5">
        <NavItem
          active={activeScreen === 'workflow'}
          onClick={onOpenWorkflow}
          badge={activeScreen !== 'workflow' ? 'NEW' : undefined}
          label={collapsed ? '' : 'QA Workflow'}
          icon={<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>}
        />
        <NavItem
          label={collapsed ? '' : 'Analytics'}
          icon={<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>}
        />
        <NavItem
          active={activeScreen === 'integrations'}
          onClick={onOpenIntegrations}
          label={collapsed ? '' : 'Integrations'}
          icon={<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><circle cx="12" cy="12" r="3" strokeLinecap="round" /><path strokeLinecap="round" strokeLinejoin="round" d="M12 3v3m0 12v3M3 12h3m12 0h3m-3.88-5.12-2.12 2.12M8 8 5.88 5.88m10.24 10.24-2.12-2.12M8 16l-2.12 2.12" /></svg>}
        />
      </div>

      {/* Recent conversations */}
      <div className="flex-1 overflow-y-auto px-3 mt-6">
        {!collapsed && <p className="text-xs font-bold uppercase px-2 pb-2" style={{ color: '#b0b8c4', letterSpacing: '0.1em' }}>Recent</p>}
        {!collapsed && conversations.map((conv) => (
          <button
            key={conv.id}
            onClick={() => onSelect(conv.id)}
            className="w-full text-left px-3 py-3 rounded-xl transition-colors mb-1"
            style={{
              background: conv.id === activeId ? '#f0f5ff' : 'transparent',
            }}
            onMouseEnter={e => { if (conv.id !== activeId) (e.currentTarget as HTMLButtonElement).style.background = '#f7f9fc' }}
            onMouseLeave={e => { if (conv.id !== activeId) (e.currentTarget as HTMLButtonElement).style.background = 'transparent' }}
          >
            <p className="text-sm font-medium truncate" style={{ color: '#1a1c1e' }}>{conv.title}</p>
            <p className="text-xs truncate mt-0.5" style={{ color: '#9aa0aa' }}>{conv.preview}</p>
          </button>
        ))}
      </div>

      {/* Footer */}
      <div className="px-3 py-3" style={{ borderTop: '1px solid #e8edf5' }}>
        <button
          onClick={onOpenSettings}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors mb-1"
          style={{ color: '#4e6077' }}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(74,144,217,0.08)'; (e.currentTarget as HTMLButtonElement).style.color = '#4a90d9'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'transparent'; (e.currentTarget as HTMLButtonElement).style.color = '#4e6077'; }}
        >
          <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          {!collapsed && 'Settings'}
        </button>

        {/* User card */}
        <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg" style={{ background: 'rgba(74,144,217,0.07)', justifyContent: collapsed ? 'center' : 'flex-start' }}>
          <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0" style={{ background: '#4a90d9' }}>
            {initial}
          </div>
          {!collapsed && (
            <>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold truncate" style={{ color: '#1a1c1e' }}>{userName}</p>
                <p className="text-xs truncate" style={{ color: '#8c9198' }}>{userEmail}</p>
              </div>
              <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: '#aab0bb' }}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 9l4-4 4 4m0 6l-4 4-4-4" />
              </svg>
            </>
          )}
        </div>
      </div>
    </aside>
  )
}


