'use client'

import { useState } from 'react'
import { AutomationFramework, ScriptGenerationConfig, TestCase } from '@/lib/types'

interface Props {
  testCases: TestCase[]
  workspaceId?: string | null
  projectId?: string | null
  interactive?: boolean
  onGenerate: (config: ScriptGenerationConfig) => void
  onCancel?: () => void
}

const FRAMEWORKS: Array<{ value: AutomationFramework; label: string }> = [
  { value: 'pytest-playwright', label: 'Pytest + Playwright' },
  { value: 'typescript-playwright', label: 'TypeScript + Playwright Test' },
]

export default function ScriptConfigCard({ testCases, workspaceId, projectId, interactive = true, onGenerate, onCancel }: Props) {
  const [selected, setSelected] = useState<Record<string, boolean>>(() => Object.fromEntries(testCases.map((item) => [item.id, item.selected ?? true])))
  const [framework, setFramework] = useState<AutomationFramework>('pytest-playwright')
  const selectedIds = testCases.filter((item) => selected[item.id]).map((item) => item.id)
  const allSelected = selectedIds.length === testCases.length

  function toggleAll() {
    const next = !allSelected
    setSelected(Object.fromEntries(testCases.map((item) => [item.id, next])))
  }

  return (
    <div className="rounded-lg border border-[#dbe5f3] bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#e7edf6] bg-[#f8fbff] px-4 py-3">
        <p className="text-sm font-bold text-[#172033]">Script Generation</p>
        <span className="rounded bg-[#eaf1ff] px-2 py-0.5 text-xs font-bold text-[#205dae]">{selectedIds.length} of {testCases.length} selected</span>
        <span className="rounded bg-[#eef5f1] px-2 py-0.5 text-xs font-semibold text-[#087443]">Headed execution enforced</span>
      </div>
      <div className="grid gap-4 px-4 py-3">
        <div className="grid gap-2 md:grid-cols-2">
          <div className="rounded border border-[#edf1f7] px-3 py-2">
            <p className="text-xs font-bold uppercase text-[#667085]">Workspace</p>
            <p className="mt-1 text-sm font-semibold text-[#172033]">{workspaceId || 'Current workspace'}</p>
          </div>
          <div className="rounded border border-[#edf1f7] px-3 py-2">
            <p className="text-xs font-bold uppercase text-[#667085]">Project</p>
            <p className="mt-1 text-sm font-semibold text-[#172033]">{projectId || 'Current project'}</p>
          </div>
        </div>
        <label className="grid max-w-sm gap-1 text-xs font-bold uppercase text-[#667085]">
          Framework
          <select disabled={!interactive} value={framework} onChange={(event) => setFramework(event.target.value as AutomationFramework)} className="h-9 rounded border border-[#cfd8e7] px-3 text-sm font-semibold text-[#172033]">
            {FRAMEWORKS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-xs font-bold uppercase text-[#667085]">Selected Test Cases</p>
            <button disabled={!interactive} onClick={toggleAll} className="text-xs font-bold text-[#205dae]">{allSelected ? 'Deselect all' : 'Select all'}</button>
          </div>
          <div className="grid max-h-52 gap-1 overflow-auto pr-1">
            {testCases.map((item) => (
              <label key={item.id} className="flex items-center gap-2 rounded border border-[#edf1f7] px-3 py-2 text-sm text-[#344054]">
                <input disabled={!interactive} type="checkbox" checked={Boolean(selected[item.id])} onChange={() => setSelected((current) => ({ ...current, [item.id]: !current[item.id] }))} />
                <span className="min-w-0 flex-1 truncate">{item.title}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
      {interactive && (
        <div className="flex flex-wrap gap-2 border-t border-[#edf1f7] px-4 py-3">
          <button disabled={!selectedIds.length} onClick={() => onGenerate({ selectedTestCaseIds: selectedIds, workspaceId, projectId, framework })} className="rounded bg-[#205dae] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40">Generate Scripts</button>
          <button onClick={onCancel} className="rounded border border-[#fed7aa] bg-white px-3 py-1.5 text-sm font-semibold text-[#b45309]">Cancel</button>
        </div>
      )}
    </div>
  )
}
