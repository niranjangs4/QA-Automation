'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import { Check, ChevronDown, ChevronRight, Pencil, Trash2 } from 'lucide-react'
import { TestCase } from '@/lib/types'

interface Props {
  text?: string
  testCases: TestCase[]
  /** When false, the card is read-only (a historical render) */
  interactive?: boolean
  onApprove: (selectedIds: string[]) => void
  onUploadToJira?: (selectedIds: string[]) => void
  onModify: () => void
  onCancel?: () => void
  onEdit?: (testCase: TestCase, changes: Partial<TestCase>) => void
  onDelete?: (testCase: TestCase) => void
}

const PRIORITY_BADGE: Record<string, string> = {
  High: 'bg-orange-100 text-orange-700',
  Medium: 'bg-yellow-100 text-yellow-700',
  Low: 'bg-blue-100 text-blue-700',
}

function normalizeCase(testCase: TestCase, index: number): TestCase {
  const rawSteps = Array.isArray(testCase?.steps) ? testCase.steps : []
  const jiraKey = testCase?.jiraKey ?? null
  const source = testCase?.source ?? (testCase?.existing ? 'jira' : 'generated')
  return {
    ...testCase,
    id: String(testCase?.id || `test-case-${index + 1}`),
    source,
    sourceStoryKey: testCase?.sourceStoryKey ?? null,
    jiraKey,
    jiraSyncStatus: testCase?.jiraSyncStatus ?? (jiraKey ? 'SYNCED' : 'NOT_UPLOADED'),
    jiraIssueUrl: testCase?.jiraIssueUrl ?? null,
    syncError: testCase?.syncError ?? null,
    title: String(testCase?.title || `Generated test case ${index + 1}`),
    description: String(testCase?.description || 'Generated from the imported requirement.'),
    steps: rawSteps.map((step) => {
      if (typeof step === 'string') return step
      if (step && typeof step === 'object') {
        const value = step as unknown as Record<string, unknown>
        return String(value.action || value.step || value.description || 'Complete this test step.')
      }
      return String(step || 'Complete this test step.')
    }),
    expectedResult: String(testCase?.expectedResult || 'Expected behavior should match the requirement.'),
    priority: ['High', 'Medium', 'Low'].includes(testCase?.priority) ? testCase.priority : 'Medium',
  }
}

export default function TestCasesCard({ text, testCases, interactive = true, onApprove, onUploadToJira, onModify, onCancel, onEdit, onDelete }: Props) {
  const normalizedPropCases = useMemo(() => (Array.isArray(testCases) ? testCases : []).map(normalizeCase), [testCases])
  const [cases, setCases] = useState(() => normalizedPropCases)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set())
  const [selected, setSelected] = useState<Record<string, boolean>>(
    () => Object.fromEntries(cases.map((tc) => [tc.id, tc.selected ?? true]))
  )

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setCases(normalizedPropCases)
      setSelected((current) => Object.fromEntries(normalizedPropCases.map((tc) => [tc.id, current[tc.id] ?? tc.selected ?? true])))
      setExpanded(new Set())
      setEditingId(null)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [normalizedPropCases])

  const selectedIds = cases.filter((tc) => selected[tc.id]).map((tc) => tc.id)
  const allSelected = selectedIds.length === cases.length
  const generatedCount = cases.filter((tc) => tc.source !== 'jira').length
  const jiraCount = cases.filter((tc) => tc.source === 'jira').length
  const uploadedCount = cases.filter((tc) => Boolean(tc.jiraKey)).length

  function toggle(id: string) {
    setSelected((prev) => ({ ...prev, [id]: !prev[id] }))
  }
  function toggleAll() {
    const next = !allSelected
    setSelected(Object.fromEntries(cases.map((tc) => [tc.id, next])))
  }
  function toggleDetails(index: number) {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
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
          <span className="ml-auto text-xs" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>{cases.length} cases</span>
        )}
      </div>

      {text && <div className="px-4 pt-3 text-sm" style={{ color: 'var(--on-surface-variant)' }}>{text}</div>}
      {!!cases.length && (
        <div className="px-4 pt-3">
          <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
            <span className="rounded-full bg-[#eef5ff] px-2.5 py-1 text-[#205dae]">Generated {generatedCount}</span>
            <span className="rounded-full bg-[#f2f4f7] px-2.5 py-1 text-[#475467]">Fetched from Jira {jiraCount}</span>
            <span className="rounded-full bg-[#e9f8ef] px-2.5 py-1 text-[#087443]">Uploaded to Jira {uploadedCount}</span>
          </div>
        </div>
      )}

      {/* Test cases */}
      {cases.length === 0 ? (
        <div className="px-4 py-8 text-center text-sm text-[#667085]">No generated test cases were returned.</div>
      ) : <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[#e5eaf2] bg-[#f8fafc] text-[10px] font-bold uppercase text-[#667085]">
              {interactive && <th className="w-11 px-4 py-2.5"><span className="sr-only">Select</span></th>}
              <th className="px-3 py-2.5">Test case</th>
              <th className="w-24 px-3 py-2.5">Priority</th>
              <th className="w-24 px-3 py-2.5">Steps</th>
              <th className="w-20 px-3 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
        {cases.map((tc, idx) => {
          const isOn = selected[tc.id]
          const editing = editingId === tc.id
          const isExpanded = expanded.has(idx)
          return (
            <Fragment key={`${tc.id}-${idx}`}>
              <tr className={`border-b border-[#e9edf4] transition-colors ${interactive && isOn ? 'bg-[#f3f7ff]' : 'bg-white hover:bg-[#fafbfc]'}`}>
                {interactive && <td className="px-4 py-3 align-middle">
                  <button
                    onClick={() => toggle(tc.id)}
                    className="grid size-4 place-items-center rounded transition-colors"
                    style={{
                      background: isOn ? 'var(--primary)' : 'transparent',
                      border: `1.5px solid ${isOn ? 'var(--primary)' : 'var(--outline)'}`,
                    }}
                    aria-label={`Select ${tc.title}`}
                  >
                    {isOn && <Check size={11} strokeWidth={4} className="text-white" />}
                  </button>
                </td>}
                <td className="px-3 py-3 align-middle">
                  <p className="text-xs font-semibold text-[#172033]">{tc.title}</p>
                  <p className="mt-1 line-clamp-1 text-[11px] text-[#667085]">{tc.description}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                    <span className="rounded bg-[#eef5ff] px-1.5 py-0.5 text-[#205dae]">{tc.source === 'jira' ? 'Fetched from Jira' : `Generated from ${tc.sourceStoryKey ?? 'Jira story'}`}</span>
                    <span className={`rounded px-1.5 py-0.5 ${tc.jiraKey ? 'bg-[#e9f8ef] text-[#087443]' : 'bg-[#fff4e5] text-[#9a5b00]'}`}>
                      {tc.jiraKey ? `Jira ${tc.jiraKey}` : 'Jira not uploaded'}
                    </span>
                    {tc.jiraSyncStatus && <span className="rounded bg-[#f2f4f7] px-1.5 py-0.5 text-[#667085]">{tc.jiraSyncStatus.replaceAll('_', ' ')}</span>}
                    {tc.syncError && <span className="rounded bg-[#fff1f0] px-1.5 py-0.5 text-[#b42318]">{tc.syncError}</span>}
                  </div>
                </td>
                <td className="px-3 py-3 align-middle">
                  <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${PRIORITY_BADGE[tc.priority] ?? 'bg-slate-100 text-slate-600'}`}>{tc.priority}</span>
                </td>
                <td className="px-3 py-3 align-middle text-xs text-[#475467]">{tc.steps.length} steps</td>
                <td className="px-3 py-3 align-middle">
                  <div className="flex items-center justify-end gap-1">
                    {interactive && onEdit && !editing && (
                      <button onClick={() => setEditingId(tc.id)} className="grid size-7 place-items-center rounded border border-[#d7e1f0] text-[#205dae] hover:bg-[#eaf1ff]" title="Edit test case" aria-label={`Edit ${tc.title}`}>
                        <Pencil size={13} />
                      </button>
                    )}
                    {interactive && onDelete && !editing && <button onClick={() => onDelete(tc)} className="grid size-7 place-items-center rounded border border-[#fed7d7] text-[#b42318] hover:bg-[#fff1f0]" title="Delete test case" aria-label={`Delete ${tc.title}`}><Trash2 size={13} /></button>}
                    <button onClick={() => toggleDetails(idx)} className="grid size-7 place-items-center rounded border border-[#d7e1f0] text-[#475467] hover:bg-[#f2f4f7]" title={isExpanded ? 'Hide details' : 'Show details'} aria-label={`${isExpanded ? 'Hide' : 'Show'} details for ${tc.title}`}>
                      {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </button>
                  </div>
                </td>
              </tr>
              {(isExpanded || editing) && (
                <tr className="border-b border-[#e9edf4] bg-[#fbfcff]">
                  <td colSpan={interactive ? 5 : 4} className="px-6 py-4">
                    {editing ? (
                      <InlineEditor
                        testCase={tc}
                        onCancel={() => setEditingId(null)}
                        onSave={(changes) => {
                          setCases((current) => current.map((item) => item.id === tc.id ? { ...item, ...changes } : item))
                          setEditingId(null)
                          onEdit?.(tc, changes)
                        }}
                      />
                    ) : (
                      <div className="grid gap-5 md:grid-cols-[1fr_minmax(220px,.55fr)]">
                        <div>
                          <p className="mb-2 font-mono text-[10px] font-bold uppercase text-[#667085]">Test steps</p>
                          <ol className="space-y-1.5">
                            {tc.steps.map((step, i) => (
                              <li key={i} className="flex gap-2 text-xs text-[#475467]">
                                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-[#eaf1ff] font-mono text-[10px] font-bold text-[#205dae]">{i + 1}</span>
                                <span className="pt-0.5">{step}</span>
                              </li>
                            ))}
                          </ol>
                        </div>
                        <div className="border-l-2 border-[#22c55e] bg-[#f3fcf6] px-3 py-2">
                          <p className="font-mono text-[10px] font-bold uppercase text-[#16845b]">Expected result</p>
                          <p className="mt-1 text-xs leading-5 text-[#475467]">{tc.expectedResult}</p>
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              )}
            </Fragment>
          )
        })}
          </tbody>
        </table>
      </div>}

      {/* Actions */}
      {interactive && (
        <div className="px-4 py-3" style={{ borderTop: '1px solid var(--surface-container-low, #eff4ff)' }}>
          <div className="flex flex-wrap items-center gap-2">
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
              onClick={() => onUploadToJira?.(selectedIds)}
              disabled={selectedIds.length === 0 || !onUploadToJira}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium border transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: '#fff', borderColor: '#bde5ce', color: '#087443', borderRadius: '0.25rem' }}
              onMouseEnter={(e) => { if (selectedIds.length) e.currentTarget.style.background = '#e9f8ef' }}
              onMouseLeave={(e) => (e.currentTarget.style.background = '#fff')}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-6-1.5L21 3m0 0h-5.25M21 3v5.25" />
              </svg>
              Upload selected to Jira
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
            <button
              onClick={onCancel}
              disabled={!onCancel}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium border transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: '#fff', borderColor: '#fed7aa', color: '#b45309', borderRadius: '0.25rem' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#fff7ed' }}
              onMouseLeave={(e) => (e.currentTarget.style.background = '#fff')}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
              Cancel
            </button>
          </div>
          <p className="mt-2 text-[11px] font-medium text-[#667085]">
            Jira upload is optional. Automate selected cases now, or upload them to Jira first for traceability.
          </p>
        </div>
      )}
    </div>
  )
}

function InlineEditor({ testCase, onCancel, onSave }: { testCase: TestCase; onCancel: () => void; onSave: (changes: Partial<TestCase>) => void }) {
  const [title, setTitle] = useState(testCase.title)
  const [description, setDescription] = useState(testCase.description)
  const [expectedResult, setExpectedResult] = useState(testCase.expectedResult)
  const [priority, setPriority] = useState(testCase.priority)
  return (
    <div className="grid gap-2 rounded border border-[#c9d8ee] bg-white p-3">
      <input value={title} onChange={(event) => setTitle(event.target.value)} className="h-9 rounded-lg border border-[#d7deea] px-3 text-sm" aria-label="Testcase title" />
      <textarea value={description} onChange={(event) => setDescription(event.target.value)} className="min-h-16 rounded-lg border border-[#d7deea] px-3 py-2 text-xs" aria-label="Testcase description" />
      <textarea value={expectedResult} onChange={(event) => setExpectedResult(event.target.value)} className="min-h-16 rounded-lg border border-[#d7deea] px-3 py-2 text-xs" aria-label="Expected result" />
      <div className="flex items-center gap-2">
        <select value={priority} onChange={(event) => setPriority(event.target.value as TestCase['priority'])} className="h-9 rounded-lg border border-[#d7deea] px-2 text-xs">
          <option>High</option><option>Medium</option><option>Low</option>
        </select>
        <button onClick={() => onSave({ title: title.trim(), description: description.trim(), expectedResult: expectedResult.trim(), priority })} disabled={!title.trim() || !expectedResult.trim()} className="h-9 rounded-lg bg-[#205dae] px-3 text-xs font-bold text-white disabled:opacity-40">Save</button>
        <button onClick={onCancel} className="h-9 rounded-lg border border-[#d7deea] px-3 text-xs font-bold text-[#475467]">Cancel</button>
      </div>
    </div>
  )
}
