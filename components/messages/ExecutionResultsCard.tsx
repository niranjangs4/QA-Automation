'use client'

import { useState } from 'react'
import { ExecutionResult, ExecutionStatus, ExecutionEvidence } from '@/lib/types'

interface Props {
  text?: string
  results: ExecutionResult[]
}

const STATUS_CONFIG: Record<ExecutionStatus, { label: string; badgeBg: string; badgeText: string; icon: React.ReactNode }> = {
  passed: {
    label: 'Passed',
    badgeBg: 'var(--primary-muted, #eaf1ff)',
    badgeText: 'var(--secondary, #4e6077)',
    icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} style={{ color: 'var(--primary)' }}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>,
  },
  failed: {
    label: 'Failed',
    badgeBg: 'var(--error-container, #ffdad6)',
    badgeText: 'var(--on-error-container, #93000a)',
    icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} style={{ color: 'var(--error)' }}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>,
  },
  healing: {
    label: 'Healing…',
    badgeBg: '#fffbeb',
    badgeText: '#92400e',
    icon: <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: '#d97706' }}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>,
  },
  healed: {
    label: 'Healed',
    badgeBg: 'var(--secondary-container, #cfe1fd)',
    badgeText: 'var(--secondary, #4e6077)',
    icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: 'var(--secondary, #4e6077)' }}><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>,
  },
  skipped: {
    label: 'Skipped',
    badgeBg: 'var(--surface-container-high, #dce9ff)',
    badgeText: 'var(--outline)',
    icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: 'var(--outline)' }}><path strokeLinecap="round" strokeLinejoin="round" d="M13 5l7 7-7 7M5 5l7 7-7 7" /></svg>,
  },
}

const LOG_COLOR: Record<string, string> = {
  info: 'rgba(234,241,255,0.65)',
  warn: '#fbbf24',
  error: '#fca5a5',
  pass: '#86efac',
}

function formatDuration(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`
}

export default function ExecutionResultsCard({ text, results }: Props) {
  const passed = results.filter((r) => r.status === 'passed' || r.status === 'healed').length
  const failed = results.filter((r) => r.status === 'failed').length
  const healed = results.filter((r) => r.status === 'healed').length
  const totalMs = results.reduce((sum, r) => sum + r.duration, 0)

  return (
    <div className="shadow-emerald overflow-hidden" style={{ border: '1px solid var(--outline-variant)', borderRadius: '0.5rem', background: 'var(--surface-container-lowest, #fff)' }}>
      {/* Header */}
      <div className="px-4 py-3 flex items-center gap-2" style={{ background: 'var(--surface)', borderBottom: '1px solid var(--outline-variant)' }}>
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: 'var(--primary)' }}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
        <span className="text-sm font-semibold" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>Execution Results</span>
        <span className="ml-auto text-xs" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>{formatDuration(totalMs)} total</span>
      </div>

      {text && <div className="px-4 pt-3 text-sm" style={{ color: 'var(--on-surface-variant)' }}>{text}</div>}

      {/* Summary bar */}
      <div className="px-4 py-2 flex gap-4" style={{ borderBottom: '1px solid var(--surface-container-low, #eff4ff)' }}>
        <span className="text-xs font-medium" style={{ color: 'var(--secondary, #4e6077)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>✅ {passed} passed</span>
        {healed > 0 && <span className="text-xs font-medium" style={{ color: 'var(--on-secondary-container, #37485e)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>🔧 {healed} healed</span>}
        {failed > 0 && <span className="text-xs font-medium" style={{ color: 'var(--on-error-container, #93000a)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>❌ {failed} failed</span>}
      </div>

      {/* Results */}
      <div>
        {results.map((result, idx) => (
          <ResultRow key={result.testCaseId} result={result} first={idx === 0} />
        ))}
      </div>
    </div>
  )
}

function ResultRow({ result, first }: { result: ExecutionResult; first: boolean }) {
  const [open, setOpen] = useState(false)
  const config = STATUS_CONFIG[result.status]
  const hasEvidence = !!result.evidence

  return (
    <div className="px-4 py-3 space-y-2" style={{ borderTop: first ? undefined : '1px solid var(--surface-container-low, #eff4ff)' }}>
      <div className="flex items-center gap-2">
        {config.icon}
        <span className="text-xs font-semibold" style={{ color: 'var(--primary-dark, #00458e)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>{result.testCaseId}</span>
        <span className="text-sm flex-1 min-w-0 truncate" style={{ color: 'var(--on-surface)' }}>{result.title}</span>
        <span className="text-xs font-medium px-2 py-0.5 rounded-full flex-shrink-0" style={{ background: config.badgeBg, color: config.badgeText, fontFamily: 'var(--font-jetbrains-mono, monospace)', fontSize: '11px' }}>{config.label}</span>
        <span className="text-xs flex-shrink-0" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>{formatDuration(result.duration)}</span>
      </div>

      {result.error && (
        <div className="ml-6 rounded px-3 py-2" style={{ background: 'var(--error-container, #ffdad6)', border: '1px solid rgba(186,26,26,0.15)' }}>
          <p className="text-xs font-medium mb-0.5" style={{ color: 'var(--on-error-container, #93000a)' }}>Error</p>
          <p className="text-xs" style={{ color: 'var(--on-error-container, #93000a)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>{result.error}</p>
        </div>
      )}

      {result.healingApplied && result.healingDescription && (
        <div className="ml-6 rounded px-3 py-2 flex items-start gap-2" style={{ background: 'var(--secondary-container, #cfe1fd)', border: '1px solid rgba(32,93,174,0.2)' }}>
          <svg className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: 'var(--secondary, #4e6077)' }}><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
          <div>
            <p className="text-xs font-medium mb-0.5" style={{ color: 'var(--primary-dark, #00458e)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>Self-Healed</p>
            <p className="text-xs" style={{ color: 'var(--on-secondary-container, #37485e)' }}>{result.healingDescription}</p>
          </div>
        </div>
      )}

      {hasEvidence && (
        <div className="ml-6">
          <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--primary-dark, #00458e)' }}>
            <svg className="w-3.5 h-3.5 transition-transform" style={{ transform: open ? 'rotate(90deg)' : 'none' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
            {open ? 'Hide evidence' : 'View evidence — screenshots, video, logs & report'}
          </button>
          {open && <Evidence evidence={result.evidence!} />}
        </div>
      )}
    </div>
  )
}

function Evidence({ evidence }: { evidence: ExecutionEvidence }) {
  return (
    <div className="mt-2 space-y-3 rounded p-3" style={{ background: 'var(--surface)', border: '1px solid var(--outline-variant)' }}>
      {/* Screenshots */}
      {evidence.screenshots && evidence.screenshots.length > 0 && (
        <div>
          <p className="text-xs font-medium uppercase mb-1.5" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', letterSpacing: '0.05em', fontSize: '10px' }}>Screenshots</p>
          <div className="flex gap-2 flex-wrap">
            {evidence.screenshots.map((s, i) => (
              <div key={i} className="w-36 rounded overflow-hidden" style={{ border: '1px solid var(--outline-variant)', background: '#fff' }}>
                {/* Mock browser frame */}
                <div className="flex items-center gap-1 px-1.5 py-1" style={{ background: 'var(--surface-container-high, #dce9ff)' }}>
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#f87171' }} />
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#fbbf24' }} />
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--primary)' }} />
                  <span className="ml-1 text-[9px] truncate" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>{s.label}</span>
                </div>
                <div className="h-20 flex items-center justify-center" style={{ background: 'linear-gradient(135deg, var(--surface-container-low, #eff4ff), var(--primary-muted, #eaf1ff))' }}>
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} style={{ color: 'var(--outline-variant)' }}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
                <p className="text-[10px] px-1.5 py-1 truncate" style={{ color: 'var(--on-surface-variant)' }}>{s.caption}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Video */}
      {evidence.video && (
        <div>
          <p className="text-xs font-medium uppercase mb-1.5" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', letterSpacing: '0.05em', fontSize: '10px' }}>Recording</p>
          <div className="flex items-center gap-3 rounded px-3 py-2" style={{ background: '#1a1c1e' }}>
            <button className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: 'var(--primary)' }}>
              <svg className="w-4 h-4 text-white ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
            </button>
            <div className="flex-1">
              <div className="h-1 rounded-full overflow-hidden" style={{ background: 'rgba(234,241,255,0.15)' }}>
                <div className="h-full" style={{ width: '0%', background: 'var(--primary)' }} />
              </div>
              <p className="text-[10px] mt-1" style={{ color: 'rgba(234,241,255,0.5)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>{evidence.video.label} · {evidence.video.durationSec}s</p>
            </div>
          </div>
        </div>
      )}

      {/* Logs */}
      {evidence.logs && evidence.logs.length > 0 && (
        <div>
          <p className="text-xs font-medium uppercase mb-1.5" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)', letterSpacing: '0.05em', fontSize: '10px' }}>Execution log</p>
          <pre className="overflow-x-auto text-[11px] leading-relaxed rounded p-2.5" style={{ background: '#1a1c1e', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>
            {evidence.logs.map((l, i) => (
              <div key={i} style={{ color: LOG_COLOR[l.level] }}>
                <span style={{ color: 'rgba(234,241,255,0.3)' }}>{String(i + 1).padStart(2, '0')}  </span>
                <span style={{ color: 'rgba(234,241,255,0.4)' }}>[{l.level.toUpperCase()}] </span>
                {l.line}
              </div>
            ))}
          </pre>
        </div>
      )}

      {/* Report */}
      {evidence.report && (
        <a
          className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded cursor-pointer"
          style={{ background: 'var(--primary-muted, #eaf1ff)', color: 'var(--secondary, #4e6077)', border: '1px solid var(--secondary-container)' }}
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
          {evidence.report}
        </a>
      )}
    </div>
  )
}
