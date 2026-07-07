'use client'

import { TestCase } from '@/lib/types'

interface Props {
  text?: string
  tests: TestCase[]
}

export default function ExistingTestsCard({ text, tests }: Props) {
  return (
    <div className="shadow-emerald overflow-hidden" style={{ border: '1px solid var(--outline-variant)', borderRadius: '0.5rem', background: 'var(--surface-container-lowest, #fff)' }}>
      <div className="px-4 py-3 flex items-center gap-2" style={{ background: 'var(--surface)', borderBottom: '1px solid var(--outline-variant)' }}>
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: 'var(--primary)' }}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
        </svg>
        <span className="text-sm font-semibold" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>Existing Xray Test Cases</span>
        <span className="ml-auto text-xs" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>{tests.length} linked</span>
      </div>

      {text && <div className="px-4 pt-3 text-sm" style={{ color: 'var(--on-surface-variant)' }}>{text}</div>}

      <div>
        {tests.map((tc, idx) => (
          <div key={tc.id} className="px-4 py-3" style={{ borderTop: idx > 0 ? '1px solid var(--surface-container-low, #eff4ff)' : undefined }}>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold flex-shrink-0" style={{ color: 'var(--primary-dark, #00458e)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>{tc.id}</span>
              <span className="text-sm font-semibold" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>{tc.title}</span>
              <span className="ml-auto text-xs font-medium px-2 py-0.5 rounded-full" style={{ background: 'var(--surface-container-high, #dce9ff)', color: 'var(--on-surface-variant)', fontSize: '11px' }}>Linked</span>
            </div>
            <p className="text-xs mt-1" style={{ color: 'var(--outline)' }}>{tc.description}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
