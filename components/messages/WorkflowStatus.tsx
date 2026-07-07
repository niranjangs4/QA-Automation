'use client'

interface Props {
  statusText: string
  statusState?: 'loading' | 'success' | 'error'
}

export default function WorkflowStatus({ statusText, statusState = 'success' }: Props) {
  return (
    <div className="flex items-center gap-2.5 text-sm py-0.5" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', fontSize: '12px', letterSpacing: '0.01em' }}>
      {statusState === 'loading' ? (
        <span className="inline-block w-4 h-4 border-2 rounded-full animate-spin flex-shrink-0" style={{ borderColor: 'var(--outline-variant)', borderTopColor: 'var(--primary)' }} />
      ) : statusState === 'error' ? (
        <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: 'var(--error)' }}>
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      ) : (
        <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} style={{ color: 'var(--primary)' }}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      )}
      <span className="italic">{statusText}</span>
    </div>
  )
}
