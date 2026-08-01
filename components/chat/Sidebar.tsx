'use client'

import { Conversation } from '@/lib/types'
import { useToast } from '@/components/ui/ToastProvider'

interface Props {
  conversations: Conversation[]
  activeId: string
  activeScreen: 'chat' | 'integrations' | 'script-library' | 'organization' | 'preferences'
  collapsed: boolean
  canOpenOrganization: boolean
  onNew: () => void
  onToggleCollapse: () => void
  onSelect: (id: string) => void
  onOpenScriptLibrary: () => void
  onOpenIntegrations: () => void
  onOpenOrganization: () => void
  onGoHome: () => void
}

function NavItem({ icon, label, active, badge, onClick }: {
  icon: React.ReactNode; label: string; active?: boolean; badge?: string; onClick?: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all"
      style={{
        background: active ? 'linear-gradient(90deg,#eaf1ff,#f1edff)' : 'transparent',
        color: active ? '#325fb5' : '#4e6077',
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
  canOpenOrganization,
  onNew,
  onToggleCollapse,
  onSelect,
  onOpenIntegrations,
  onOpenScriptLibrary,
  onOpenOrganization,
  onGoHome,
}: Props) {
  const toast = useToast()
  return (
    <aside
      className="flex-shrink-0 flex flex-col h-full transition-all duration-200"
      style={{
        width: collapsed ? '72px' : '256px',
        background: 'linear-gradient(180deg,#ffffff 0%,#fbfcff 55%,#f6f3ff 100%)',
        borderRight: '1px solid #dfe5ee',
        boxShadow: '4px 0 18px rgba(50,71,112,0.04)',
      }}
    >

      {/* Logo */}
      <div className="px-3 pt-5 pb-4 flex items-center gap-2">
        <button onClick={onGoHome} className="flex items-center flex-1 text-left transition-opacity hover:opacity-75 overflow-hidden">
          <span className="text-xl font-extrabold whitespace-nowrap" style={{ background: 'linear-gradient(100deg,#205dae,#7459dd)', WebkitBackgroundClip: 'text', color: 'transparent', fontFamily: 'var(--font-display)' }}>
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
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="3.5" y="4" width="6" height="16" rx="1.5" stroke="currentColor" strokeWidth="1.8" opacity={collapsed ? 1 : 0.55} />
            <rect x="11" y="4" width="9.5" height="16" rx="1.5" stroke="currentColor" strokeWidth="1.8" opacity={collapsed ? 0.55 : 1} />
          </svg>
        </button>
      </div>

      {/* New Conversation CTA */}
      <div className="px-3 pb-4">
        <button
          onClick={onNew}
          className="w-full flex items-center justify-center gap-2 px-3 py-3 rounded-full text-sm font-semibold transition-all shadow-md hover:shadow-lg hover:brightness-105 active:scale-95"
          style={{ background: 'linear-gradient(110deg,#205dae,#7256da)', color: '#ffffff', boxShadow: '0 8px 18px rgba(72,82,190,0.22)' }}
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
        {canOpenOrganization && (
          <NavItem
            active={activeScreen === 'organization'}
            onClick={onOpenOrganization}
            label={collapsed ? '' : 'Organization'}
            icon={<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M3 21h18M5 21V7l7-4 7 4v14M9 10h1m4 0h1m-6 4h1m4 0h1m-6 4h6" /></svg>}
          />
        )}
        <NavItem
          active={activeScreen === 'script-library'}
          onClick={() => { toast.info('Opening Script Library'); onOpenScriptLibrary() }}
          label={collapsed ? '' : 'Script Library'}
          icon={<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M8 6h10M8 10h10M8 14h6M4 4h16v16H4z" /></svg>}
        />
        <NavItem
          active={activeScreen === 'integrations'}
          onClick={() => { toast.info('Opening Integrations'); onOpenIntegrations() }}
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

    </aside>
  )
}


