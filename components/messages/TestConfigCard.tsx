'use client'

import { useState } from 'react'
import { TestCaseConfig } from '@/lib/types'

const OPTIONS = ['Positive', 'Negative', 'Boundary', 'Regression', 'E2E']

interface Props {
  config?: TestCaseConfig
  interactive?: boolean
  onGenerate: (config: TestCaseConfig) => void
  onCancel?: () => void
}

export default function TestConfigCard({ config, interactive = true, onGenerate, onCancel }: Props) {
  const [categories, setCategories] = useState<string[]>(config?.categories?.length ? config.categories : ['Positive', 'Negative', 'Boundary'])
  const [count, setCount] = useState(config?.count || 6)

  function toggle(category: string) {
    setCategories((current) => current.includes(category) ? current.filter((item) => item !== category) : [...current, category])
  }

  return (
    <div className="rounded-lg border border-[#dbe5f3] bg-white shadow-sm">
      <div className="border-b border-[#e7edf6] bg-[#f8fbff] px-4 py-3">
        <p className="text-sm font-bold text-[#172033]">Test Case Configuration</p>
      </div>
      <div className="grid gap-4 px-4 py-3">
        <div>
          <p className="mb-2 text-xs font-bold uppercase text-[#667085]">Categories</p>
          <div className="flex flex-wrap gap-2">
            {OPTIONS.map((category) => {
              const selected = categories.includes(category)
              return (
                <button key={category} type="button" disabled={!interactive} onClick={() => toggle(category)} className={`rounded border px-3 py-1.5 text-sm font-semibold ${selected ? 'border-[#205dae] bg-[#eaf1ff] text-[#205dae]' : 'border-[#d7deea] bg-white text-[#475467]'}`}>
                  {category}
                </button>
              )
            })}
          </div>
        </div>
        <label className="grid max-w-44 gap-1 text-xs font-bold uppercase text-[#667085]">
          Number of Test Cases
          <input disabled={!interactive} type="number" min={1} max={50} value={count} onChange={(event) => setCount(Number(event.target.value || 1))} className="h-9 rounded border border-[#cfd8e7] px-3 text-sm font-semibold text-[#172033]" />
        </label>
      </div>
      {interactive && (
        <div className="flex flex-wrap gap-2 border-t border-[#edf1f7] px-4 py-3">
          <button disabled={!categories.length} onClick={() => onGenerate({ categories, count })} className="rounded bg-[#205dae] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40">Generate {count} Test Cases</button>
          <button onClick={onCancel} className="rounded border border-[#fed7aa] bg-white px-3 py-1.5 text-sm font-semibold text-[#b45309]">Cancel</button>
        </div>
      )}
    </div>
  )
}
