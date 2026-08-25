'use client'

interface Props {
  selectedCount: number
  interactive?: boolean
  onRun: () => void
  onCancel?: () => void
}

export default function ExecutionConfigCard({ selectedCount, interactive = true, onRun, onCancel }: Props) {
  return (
    <div className="rounded-lg border border-[#dbe5f3] bg-white shadow-sm">
      <div className="border-b border-[#e7edf6] bg-[#f8fbff] px-4 py-3">
        <p className="text-sm font-bold text-[#172033]">Execution</p>
      </div>
      <div className="grid gap-3 px-4 py-3 text-sm text-[#344054]">
        <div className="flex flex-wrap gap-2">
          <span className="rounded bg-[#eef5f1] px-2 py-1 text-xs font-bold text-[#087443]">Mode: Headed</span>
          <span className="rounded bg-[#eaf1ff] px-2 py-1 text-xs font-bold text-[#205dae]">{selectedCount} selected test case(s)</span>
        </div>
        <p>The scripts passed validation and are ready to run with browser UI enabled.</p>
      </div>
      {interactive && <div className="flex flex-wrap gap-2 border-t border-[#edf1f7] px-4 py-3">
        <button onClick={onRun} className="rounded bg-[#205dae] px-3 py-1.5 text-sm font-semibold text-white">Run Headed Tests</button>
        <button onClick={onCancel} className="rounded border border-[#fed7aa] bg-white px-3 py-1.5 text-sm font-semibold text-[#b45309]">Cancel</button>
      </div>}
    </div>
  )
}
