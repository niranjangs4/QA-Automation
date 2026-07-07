'use client'

import { useState } from 'react'
import { TestCase } from '@/lib/types'

interface Props {
  text?: string
  testCases: TestCase[]
  /** When false, the card is read-only (a historical render) */
  interactive?: boolean
  onApprove: (selectedIds: string[]) => void
  onModify: () => void
}

const PRIORITY_BADGE: Record<string, string> = {
  High: 'bg-orange-100 text-orange-700',
  Medium: 'bg-yellow-100 text-yellow-700',
  Low: 'bg-blue-100 text-blue-700',
}

export default function TestCasesCard({ text, testCases, interactive = true, onApprove, onModify }: Props) {
  const [selected, setSelected] = useState<Record<string, boolean>>(
    () => Object.fromEntries(testCases.map((tc) => [tc.id, tc.selected ?? true]))
  )

  const selectedIds = testCases.filter((tc) => selected[tc.id]).map((tc) => tc.id)
  const allSelected = selectedIds.length === testCases.length

  function toggle(id: string) {
    setSelected((prev) => ({ ...prev, [id]: !prev[id] }))
  }
  function toggleAll() {
    const next = !allSelected
    setSelected(Object.fromEntries(testCases.map((tc) => [tc.id, next])))
  }

  return (
    <div className="shadow-emerald overflow-hidden" style={{ border: '1px solid var(--outline-variant)', borderRadius: '0.5rem', background: 'var(--surface-container-lowest, #fff)' }}>
      {/* Header */}
      <div className="px-4 py-3 flex items-center gap-2" style={{ background: 'var(--surface)', borderBottom: '1px solid var(--outline-variant)' }}>
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: 'var(--primary)' }}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
        </svg>
        <span className="text-sm font-semibold" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>Generated Test Cases</span>
        {interactive ? (
          <button onClick={toggleAll} className="ml-auto text-xs font-medium" style={{ color: 'var(--primary-dark, #00458e)' }}>
            {allSelected ? 'Deselect all' : 'Select all'}
          </button>
        ) : (
          <span className="ml-auto text-xs" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>{testCases.length} cases</span>
        )}
      </div>

      {text && <div className="px-4 pt-3 text-sm" style={{ color: 'var(--on-surface-variant)' }}>{text}</div>}

      {/* Test cases */}
      <div>
        {testCases.map((tc, idx) => {
          const isOn = selected[tc.id]
          return (
            <div
              key={tc.id}
              className="px-4 py-3 space-y-2 transition-colors"
              style={{
                borderTop: idx > 0 ? '1px solid var(--surface-container-low, #eff4ff)' : undefined,
                background: interactive && isOn ? 'var(--primary-muted, #eaf1ff)' : undefined,
              }}
            >
              <div className="flex items-start gap-2.5">
                {interactive && (
                  <button
                    onClick={() => toggle(tc.id)}
                    className="mt-0.5 w-4 h-4 rounded flex items-center justify-center flex-shrink-0 transition-colors"
                    style={{
                      background: isOn ? 'var(--primary)' : 'transparent',
                      border: `1.5px solid ${isOn ? 'var(--primary)' : 'var(--outline)'}`,
                    }}
                    aria-label={`Select ${tc.id}`}
                  >
                    {isOn && (
                      <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </button>
                )}
                <span className="text-xs font-semibold mt-0.5 flex-shrink-0" style={{ color: 'var(--primary-dark, #00458e)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>{tc.id}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>{tc.title}</span>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${PRIORITY_BADGE[tc.priority] ?? 'bg-slate-100 text-slate-600'}`}>{tc.priority}</span>
                  </div>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--outline)' }}>{tc.description}</p>
                </div>
              </div>

              <div className="space-y-1" style={{ paddingLeft: interactive ? '38px' : '28px' }}>
                <p className="text-xs font-medium uppercase" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', letterSpacing: '0.05em', fontSize: '11px' }}>Steps</p>
                <ol className="space-y-0.5">
                  {tc.steps.map((step, i) => (
                    <li key={i} className="text-xs flex gap-2" style={{ color: 'var(--on-surface-variant)' }}>
                      <span className="flex-shrink-0" style={{ color: 'var(--outline)' }}>{i + 1}.</span>
                      {step}
                    </li>
                  ))}
                </ol>
                <p className="text-xs mt-1" style={{ color: 'var(--on-surface-variant)' }}>
                  <span className="font-medium" style={{ color: 'var(--on-surface)' }}>Expected: </span>
                  {tc.expectedResult}
                </p>
              </div>
            </div>
          )
        })}
      </div>

      {/* Actions */}
      {interactive && (
        <div className="px-4 py-3 flex items-center gap-2" style={{ borderTop: '1px solid var(--surface-container-low, #eff4ff)' }}>
          <button
            onClick={() => onApprove(selectedIds)}
            disabled={selectedIds.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 text-white text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ background: 'var(--primary)', borderRadius: '0.25rem' }}
            onMouseEnter={(e) => { if (selectedIds.length) e.currentTarget.style.background = 'var(--primary-hover, #1a4f97)' }}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--primary)')}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
            Automate {selectedIds.length} selected
          </button>
          <button
            onClick={onModify}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium border transition-colors"
            style={{ background: 'var(--primary-muted, #eaf1ff)', borderColor: 'var(--secondary-container)', color: 'var(--secondary)', borderRadius: '0.25rem' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--secondary-container, #cfe1fd)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--primary-muted, #eaf1ff)')}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            Request Modifications
          </button>
        </div>
      )}
    </div>
  )
}
