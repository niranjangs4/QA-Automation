'use client'

interface Props {
  url: string
  text?: string
  interactive?: boolean
  onConfirm: () => void
  onChange: () => void
}

export default function UrlConfirmationCard({ url, text, interactive = true, onConfirm, onChange }: Props) {
  return (
    <div className="shadow-emerald overflow-hidden" style={{ border: '1px solid var(--outline-variant)', borderRadius: '0.5rem', background: 'var(--surface-container-lowest, #fff)' }}>
      <div className="px-4 py-3 space-y-3">
        {text && <p className="text-sm" style={{ color: 'var(--on-surface-variant)' }}>{text}</p>}
        <div
          className="flex items-center gap-2 px-3 py-2 rounded"
          style={{ background: 'var(--surface)', border: '1px solid var(--outline-variant)' }}
        >
          <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: 'var(--outline)' }}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9" />
          </svg>
          <span
            className="text-sm break-all"
            style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-jetbrains-mono, monospace)', fontSize: '12px' }}
          >{url}</span>
        </div>
        {interactive && (
        <div className="flex gap-2">
          <button
            onClick={onConfirm}
            className="flex items-center gap-1.5 px-3 py-1.5 text-white text-sm font-medium rounded transition-colors"
            style={{ background: 'var(--primary)', borderRadius: '0.25rem' }}
            onMouseEnter={e => (e.currentTarget.style.background = 'var(--primary-hover, #1a4f97)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'var(--primary)')}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
            Confirm URL
          </button>
          <button
            onClick={onChange}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded border transition-colors"
            style={{ background: 'var(--primary-muted, #eaf1ff)', borderColor: 'var(--secondary-container)', color: 'var(--secondary)', borderRadius: '0.25rem' }}
            onMouseEnter={e => (e.currentTarget.style.background = 'var(--secondary-container, #cfe1fd)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'var(--primary-muted, #eaf1ff)')}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            Change URL
          </button>
        </div>
        )}
      </div>
    </div>
  )
}
