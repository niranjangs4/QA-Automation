'use client'

import { PublishSummary } from '@/lib/types'

interface Props {
  text?: string
  summary: PublishSummary
}

export default function PublishSummaryCard({ text, summary }: Props) {
  return (
    <div className="shadow-emerald overflow-hidden" style={{ border: '1px solid var(--secondary-container)', borderRadius: '0.5rem', background: 'var(--surface-container-lowest, #fff)' }}>
      <div className="px-4 py-3 flex items-center gap-2" style={{ background: 'var(--primary-muted, #eaf1ff)', borderBottom: '1px solid var(--secondary-container)' }}>
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} style={{ color: 'var(--primary)' }}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
        <span className="text-sm font-semibold" style={{ color: 'var(--primary-dark, #00458e)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>Published Successfully</span>
      </div>

      {text && <div className="px-4 pt-3 text-sm" style={{ color: 'var(--on-surface-variant)' }}>{text}</div>}

      <div className="px-4 py-3 space-y-3">
        {/* Repo */}
        <Row label="Repository">
          <span className="text-sm font-medium" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>{summary.repo.url}</span>
          {summary.repo.isNew && <span className="ml-2 text-xs px-2 py-0.5 rounded-full" style={{ background: 'var(--secondary-container, #cfe1fd)', color: 'var(--secondary, #4e6077)', fontSize: '10px' }}>created</span>}
        </Row>

        {/* Xray */}
        <Row label="Xray execution">
          <span className="text-sm font-medium" style={{ color: 'var(--primary-dark, #00458e)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>{summary.xrayTestExecutionKey}</span>
          {summary.jiraUpdated && <span className="ml-2 text-xs" style={{ color: 'var(--outline)' }}>· Jira story updated</span>}
        </Row>

        {/* Uploaded */}
        <div>
          <p className="text-xs font-medium uppercase mb-1.5" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', letterSpacing: '0.05em', fontSize: '10px' }}>Uploaded artifacts</p>
          <ul className="space-y-1">
            {summary.uploaded.map((u, i) => (
              <li key={i} className="flex items-center gap-2 text-sm" style={{ color: 'var(--on-surface)' }}>
                <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} style={{ color: 'var(--primary)' }}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                {u}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="text-xs font-medium uppercase flex-shrink-0" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', letterSpacing: '0.05em', fontSize: '10px', minWidth: '110px' }}>{label}</span>
      <span className="min-w-0">{children}</span>
    </div>
  )
}
