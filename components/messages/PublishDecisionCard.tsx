'use client'

interface Props { storyKey?: string; interactive?: boolean; onPublish: () => void; onKeepLocal: () => void }

export default function PublishDecisionCard({ storyKey, interactive = true, onPublish, onKeepLocal }: Props) {
  return (
    <div className="rounded-lg border border-[#dbe5f3] bg-white shadow-sm">
      <div className="border-b border-[#e7edf6] bg-[#f8fbff] px-4 py-3 text-sm font-bold text-[#172033]">Publish Results</div>
      <div className="px-4 py-3 text-sm text-[#344054]">Choose whether to publish the execution status and report to {storyKey || 'Jira'} or keep the results only in QA Automation.</div>
      {interactive && <div className="flex flex-wrap gap-2 border-t border-[#edf1f7] px-4 py-3">
        <button onClick={onPublish} className="rounded bg-[#205dae] px-3 py-1.5 text-sm font-semibold text-white">Publish to Jira</button>
        <button onClick={onKeepLocal} className="rounded border border-[#cbd8ea] bg-white px-3 py-1.5 text-sm font-semibold text-[#344054]">Keep Results Local</button>
      </div>}
    </div>
  )
}
