'use client'

import { AutomationScript, TestPlatform } from '@/lib/types'
import { useState } from 'react'

interface Props {
  text?: string
  /** Single script (back-compat) */
  script?: AutomationScript
  /** Multiple scripts shown as tabs */
  scripts?: AutomationScript[]
  interactive?: boolean
  /** Healed-review mode changes copy & button labels */
  mode?: 'generate' | 'heal'
  onApprove: () => void
  onModify: () => void
}

const PLATFORM_LABEL: Record<TestPlatform, string> = {
  web: 'Web',
  desktop: 'Desktop',
  'mobile-android': 'Android',
  'mobile-ios': 'iOS',
}

export default function ScriptCard({ text, script, scripts, interactive = true, mode = 'generate', onApprove, onModify }: Props) {
  const list = scripts && scripts.length > 0 ? scripts : script ? [script] : []
  const [active, setActive] = useState(0)
  const [copied, setCopied] = useState(false)
  const current = list[Math.min(active, list.length - 1)]

  if (!current) return null

  async function handleCopy() {
    await navigator.clipboard.writeText(current.code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const isHeal = mode === 'heal'

  return (
    <div className="shadow-emerald overflow-hidden" style={{ border: '1px solid var(--outline-variant)', borderRadius: '0.5rem', background: 'var(--surface-container-lowest, #fff)' }}>
      {/* Header */}
      <div className="px-4 py-3 flex items-center gap-2 flex-wrap" style={{ background: 'var(--surface)', borderBottom: '1px solid var(--outline-variant)' }}>
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: isHeal ? 'var(--secondary, #4e6077)' : 'var(--primary)' }}>
          {isHeal ? (
            <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
          ) : (
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
          )}
        </svg>
        <span className="text-sm font-semibold" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>
          {isHeal ? 'Healed Script — Review' : 'Automation Scripts'}
        </span>
        <span className="ml-auto text-xs font-medium px-2 py-0.5 rounded-full" style={{ background: 'var(--primary-muted, #eaf1ff)', color: 'var(--secondary, #4e6077)', fontFamily: 'var(--font-jetbrains-mono, monospace)', fontSize: '11px' }}>
          Playwright · {PLATFORM_LABEL[current.platform]}
        </span>
      </div>

      {text && <div className="px-4 pt-3 text-sm" style={{ color: 'var(--on-surface-variant)' }}>{text}</div>}

      {/* Healing summary */}
      {current.healed && current.healingSummary && (
        <div className="mx-4 mt-3 rounded px-3 py-2 flex items-start gap-2" style={{ background: 'var(--secondary-container, #cfe1fd)', border: '1px solid rgba(32,93,174,0.2)' }}>
          <svg className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: 'var(--secondary, #4e6077)' }}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
          <p className="text-xs" style={{ color: 'var(--on-secondary-container, #37485e)' }}>{current.healingSummary}</p>
        </div>
      )}

      {/* Tabs (multi-script) */}
      {list.length > 1 && (
        <div className="flex gap-1 px-3 pt-3 overflow-x-auto">
          {list.map((s, i) => (
            <button
              key={s.testCaseId}
              onClick={() => setActive(i)}
              className="text-xs px-2.5 py-1 rounded-t font-medium flex-shrink-0 transition-colors"
              style={{
                background: i === active ? '#1a1c1e' : 'var(--surface-container-low, #eff4ff)',
                color: i === active ? '#e6edf5' : 'var(--on-surface-variant)',
                fontFamily: 'var(--font-jetbrains-mono, monospace)',
              }}
            >
              {s.testCaseId}
            </button>
          ))}
        </div>
      )}

      {/* Code block */}
      <div className="relative" style={{ paddingLeft: list.length > 1 ? '0.75rem' : 0, paddingRight: list.length > 1 ? '0.75rem' : 0 }}>
        <div className="flex items-center justify-between px-4 py-2" style={{ background: '#1a2d3e' }}>
          <span className="text-xs" style={{ color: 'rgba(234,241,255,0.5)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>{current.testCaseId}.spec.ts — {current.testCaseTitle}</span>
          <button onClick={handleCopy} className="flex items-center gap-1.5 text-xs transition-colors" style={{ color: 'rgba(234,241,255,0.45)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}
            onMouseEnter={(e) => (e.currentTarget.style.color = 'rgba(234,241,255,0.9)')}
            onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(234,241,255,0.45)')}>
            {copied ? (
              <>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                Copied!
              </>
            ) : (
              <>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                Copy
              </>
            )}
          </button>
        </div>
        <pre className="overflow-x-auto text-xs leading-relaxed max-h-64" style={{ background: '#1a1c1e', color: '#e6edf5', fontFamily: 'var(--font-jetbrains-mono, monospace)', padding: '1rem' }}>
          <code>{current.code}</code>
        </pre>
      </div>

      {/* Actions */}
      {interactive && (
        <div className="px-4 py-3 flex gap-2" style={{ borderTop: '1px solid var(--surface-container-low, #eff4ff)' }}>
          <button onClick={onApprove} className="flex items-center gap-1.5 px-3 py-1.5 text-white text-sm font-medium transition-colors" style={{ background: 'var(--primary)', borderRadius: '0.25rem' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--primary-hover, #1a4f97)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--primary)')}>
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {isHeal ? 'Approve healed script' : 'Approve & Execute'}
          </button>
          <button onClick={onModify} className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium border transition-colors" style={{ background: 'var(--primary-muted, #eaf1ff)', borderColor: 'var(--secondary-container)', color: 'var(--secondary)', borderRadius: '0.25rem' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--secondary-container, #cfe1fd)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--primary-muted, #eaf1ff)')}>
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
