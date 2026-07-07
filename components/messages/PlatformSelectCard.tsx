'use client'

import { TestPlatform } from '@/lib/types'

interface Props {
  platforms: TestPlatform[]
  interactive?: boolean
  onSelect: (platform: TestPlatform) => void
}

const META: Record<TestPlatform, { label: string; sub: string; icon: React.ReactNode }> = {
  web: {
    label: 'Web',
    sub: 'Browser / Playwright',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0zM3.6 9h16.8M3.6 15h16.8M12 3a15 15 0 010 18M12 3a15 15 0 000 18" />
    ),
  },
  desktop: {
    label: 'Desktop',
    sub: 'Windows / macOS app',
    icon: <path strokeLinecap="round" strokeLinejoin="round" d="M9 17v2m6-2v2M3 13h18M5 5h14a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2z" />,
  },
  'mobile-android': {
    label: 'Android',
    sub: 'Mobile / Appium',
    icon: <path strokeLinecap="round" strokeLinejoin="round" d="M12 18h.01M8 21h8a1 1 0 001-1V4a1 1 0 00-1-1H8a1 1 0 00-1 1v16a1 1 0 001 1z" />,
  },
  'mobile-ios': {
    label: 'iOS',
    sub: 'Mobile / Appium',
    icon: <path strokeLinecap="round" strokeLinejoin="round" d="M12 18h.01M8 21h8a1 1 0 001-1V4a1 1 0 00-1-1H8a1 1 0 00-1 1v16a1 1 0 001 1z" />,
  },
}

export default function PlatformSelectCard({ platforms, interactive = true, onSelect }: Props) {
  return (
    <div className="shadow-emerald overflow-hidden" style={{ border: '1px solid var(--outline-variant)', borderRadius: '0.5rem', background: 'var(--surface-container-lowest, #fff)' }}>
      <div className="px-4 py-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
        {platforms.map((p) => {
          const m = META[p]
          return (
            <button
              key={p}
              onClick={() => interactive && onSelect(p)}
              disabled={!interactive}
              className="flex flex-col items-center gap-1.5 px-3 py-3 rounded transition-colors disabled:cursor-default"
              style={{ background: 'var(--surface)', border: '1px solid var(--outline-variant)' }}
              onMouseEnter={(e) => { if (interactive) { e.currentTarget.style.borderColor = 'var(--primary)'; e.currentTarget.style.background = 'var(--primary-muted, #eaf1ff)' } }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--outline-variant)'; e.currentTarget.style.background = 'var(--surface)' }}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} style={{ color: 'var(--primary)' }}>
                {m.icon}
              </svg>
              <span className="text-sm font-medium" style={{ color: 'var(--on-surface)' }}>{m.label}</span>
              <span className="text-xs text-center" style={{ color: 'var(--outline)', fontSize: '10px' }}>{m.sub}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
