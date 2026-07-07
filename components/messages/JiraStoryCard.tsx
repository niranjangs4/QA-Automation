'use client'

import { JiraStory } from '@/lib/types'

interface Props {
  story: JiraStory
}

const PRIORITY_COLORS: Record<string, string> = {
  Highest: 'bg-red-100 text-red-700',
  High: 'bg-orange-100 text-orange-700',
  Medium: 'bg-yellow-100 text-yellow-700',
  Low: 'bg-blue-100 text-blue-700',
  Lowest: 'bg-slate-100 text-slate-600',
}

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  'In Progress': { bg: '#eff4ff', text: 'var(--primary-dark, #00458e)' },
  'To Do':       { bg: 'var(--surface-container-high, #dce9ff)', text: 'var(--on-surface-variant)' },
  Done:          { bg: '#eaf1ff', text: 'var(--secondary, #4e6077)' },
  'In Review':   { bg: '#f5f3ff', text: '#6d28d9' },
}

export default function JiraStoryCard({ story }: Props) {
  const priorityClass = PRIORITY_COLORS[story.priority] ?? 'bg-slate-100 text-slate-600'
  const statusStyle = STATUS_COLORS[story.status] ?? { bg: 'var(--surface-container)', text: 'var(--on-surface-variant)' }

  return (
    <div className="shadow-emerald overflow-hidden" style={{ border: '1px solid var(--outline-variant)', borderRadius: '0.5rem', background: 'var(--surface-container-lowest, #fff)' }}>
      {/* Header */}
      <div className="px-4 py-3 flex items-center gap-3" style={{ background: 'var(--surface)', borderBottom: '1px solid var(--outline-variant)' }}>
        <div className="flex items-center gap-2">
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24" style={{ color: 'var(--primary)' }}>
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v8zm4 0h-2V8h2v8z" />
          </svg>
          <span
            className="text-sm font-semibold"
            style={{ color: 'var(--primary-dark, #00458e)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}
          >{story.key}</span>
        </div>
        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${priorityClass}`}>
          {story.priority}
        </span>
        <span
          className="text-xs font-medium px-2 py-0.5 rounded-full"
          style={{ background: statusStyle.bg, color: statusStyle.text }}
        >
          {story.status}
        </span>
        <span
          className="text-xs ml-auto"
          style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', fontSize: '11px' }}
        >{story.type}</span>
      </div>

      {/* Body */}
      <div className="px-4 py-3 space-y-3">
        <h3 className="text-sm font-semibold" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>{story.title}</h3>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--on-surface-variant)' }}>{story.description}</p>

        {story.acceptanceCriteria && story.acceptanceCriteria.length > 0 && (
          <div>
            <p
              className="text-xs font-medium uppercase tracking-wider mb-2"
              style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', letterSpacing: '0.05em' }}
            >
              Acceptance Criteria
            </p>
            <ul className="space-y-1.5">
              {story.acceptanceCriteria.map((criterion, i) => (
                <li key={i} className="flex items-start gap-2 text-sm" style={{ color: 'var(--on-surface)' }}>
                  <svg
                    className="w-4 h-4 flex-shrink-0 mt-0.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                    style={{ color: 'var(--primary)' }}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                  {criterion}
                </li>
              ))}
            </ul>
          </div>
        )}

        {story.appUrl && (
          <div className="flex items-center gap-2 pt-1" style={{ borderTop: '1px solid var(--surface-container-low, #eff4ff)' }}>
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: 'var(--outline)' }}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
            </svg>
            <span className="text-xs" style={{ color: 'var(--outline)' }}>App URL:</span>
            <span
              className="text-xs"
              style={{ color: 'var(--primary-dark, #00458e)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}
            >{story.appUrl}</span>
          </div>
        )}
      </div>
    </div>
  )
}
