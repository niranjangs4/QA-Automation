'use client'

import { AgentActivity, AgentState } from '@/lib/types'

interface Props {
  agents: AgentActivity[]
}

const STATE_STYLE: Record<AgentState, { dot: string; label: string }> = {
  idle: { dot: 'var(--outline-variant)', label: 'var(--outline)' },
  working: { dot: 'var(--primary)', label: 'var(--on-surface)' },
  done: { dot: 'var(--secondary, #4e6077)', label: 'var(--on-surface-variant)' },
  error: { dot: 'var(--error)', label: 'var(--on-error-container, #93000a)' },
}

export default function AgentActivityCard({ agents }: Props) {
  return (
    <div
      className="overflow-hidden"
      style={{ border: '1px solid var(--outline-variant)', borderRadius: '0.5rem', background: 'var(--surface-container-low, #eff4ff)' }}
    >
      <div className="px-3 py-2 flex items-center gap-2" style={{ borderBottom: '1px solid var(--outline-variant)' }}>
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: 'var(--primary)' }}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
        <span className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', letterSpacing: '0.05em' }}>
          Agent activity
        </span>
      </div>
      <div className="px-3 py-2 space-y-1.5">
        {agents.map((a) => {
          const style = STATE_STYLE[a.state]
          return (
            <div key={a.key} className="flex items-center gap-2.5">
              {a.state === 'working' ? (
                <span className="inline-block w-3 h-3 border-2 rounded-full animate-spin flex-shrink-0" style={{ borderColor: 'var(--outline-variant)', borderTopColor: 'var(--primary)' }} />
              ) : a.state === 'done' ? (
                <svg className="w-3 h-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3} style={{ color: style.dot }}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: style.dot }} />
              )}
              <span className="text-xs font-medium flex-shrink-0" style={{ color: style.label, minWidth: '108px' }}>{a.label} Agent</span>
              <span className="text-xs truncate" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', fontSize: '11px' }}>{a.detail}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
