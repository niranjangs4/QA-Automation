'use client'

import { useState } from 'react'
import { JiraStory } from '@/lib/types'

interface Props {
  story: JiraStory
  interactive?: boolean
  onUse: (story: JiraStory) => void
  onSync: (story: JiraStory) => void
  onCancel?: () => void
}

export default function StoryReviewCard({ story, interactive = true, onUse, onSync, onCancel }: Props) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(story)

  return (
    <div className="overflow-hidden rounded-lg border border-[#dbe5f3] bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#e7edf6] bg-[#f8fbff] px-4 py-3">
        <span className="text-sm font-bold text-[#172033]">Jira Story Review</span>
        <span className="rounded bg-[#eaf1ff] px-2 py-0.5 text-xs font-bold text-[#205dae]">{draft.key}</span>
        <span className="rounded bg-[#eef5f1] px-2 py-0.5 text-xs font-semibold text-[#087443]">Validated</span>
      </div>
      <div className="grid gap-3 px-4 py-3 text-sm text-[#344054]">
        {editing ? (
          <>
            <label className="grid gap-1 text-xs font-semibold text-[#667085]">
              Summary
              <input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} className="h-9 rounded border border-[#cfd8e7] px-3 text-sm text-[#172033]" />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[#667085]">
              Description
              <textarea value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} className="min-h-24 rounded border border-[#cfd8e7] px-3 py-2 text-sm text-[#172033]" />
            </label>
          </>
        ) : (
          <>
            <div>
              <p className="text-xs font-bold uppercase text-[#667085]">Summary</p>
              <p className="mt-1 font-semibold text-[#172033]">{draft.title}</p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-[#667085]">Description</p>
              <FormattedDescription value={draft.description} />
            </div>
          </>
        )}
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded bg-[#f2f4f7] px-2 py-1">Type: {draft.type}</span>
          <span className="rounded bg-[#f2f4f7] px-2 py-1">Status: {draft.status}</span>
          <span className="rounded bg-[#fff7e6] px-2 py-1">Priority: {draft.priority}</span>
        </div>
      </div>
      {interactive && (
        <div className="flex flex-wrap gap-2 border-t border-[#edf1f7] px-4 py-3">
          <button onClick={() => onUse(draft)} className="rounded bg-[#205dae] px-3 py-1.5 text-sm font-semibold text-white">Use Story</button>
          <button onClick={() => setEditing((value) => !value)} className="rounded border border-[#cbd8ea] bg-white px-3 py-1.5 text-sm font-semibold text-[#344054]">{editing ? 'Save Locally' : 'Edit Story'}</button>
          <button onClick={() => onSync(draft)} className="rounded border border-[#bde5ce] bg-white px-3 py-1.5 text-sm font-semibold text-[#087443]">Update Jira</button>
          <button onClick={onCancel} className="rounded border border-[#fed7aa] bg-white px-3 py-1.5 text-sm font-semibold text-[#b45309]">Cancel</button>
        </div>
      )}
    </div>
  )
}

function FormattedDescription({ value }: { value: string }) {
  const lines = normalizeDescriptionLines(value)
  return (
    <div className="mt-2 space-y-2 leading-6 text-[#344054]">
      {lines.map((line, index) => {
        const isHeading = /^(User Story|URL|Business Value|In Scope|Out of Scope|Acceptance Criteria(?: \(Gherkin\))?|Non-Functional Requirements|Definition of Done)$/i.test(line)
        const numbered = line.match(/^(\d+)\.\s+(.+)$/)
        const bullet = line.match(/^[-*]\s+(.+)$/)

        if (isHeading) {
          return <h4 key={`${line}-${index}`} className="pt-2 text-xs font-bold uppercase text-[#205dae] first:pt-0">{line}</h4>
        }
        if (numbered) {
          return <p key={`${line}-${index}`} className="pl-4 text-sm"><span className="font-bold text-[#172033]">{numbered[1]}.</span> {numbered[2]}</p>
        }
        if (bullet) {
          return <p key={`${line}-${index}`} className="pl-4 text-sm"><span className="font-bold text-[#172033]">-</span> {bullet[1]}</p>
        }
        return <p key={`${line}-${index}`} className="text-sm">{line}</p>
      })}
    </div>
  )
}

const DESCRIPTION_HEADINGS = [
  'User Story',
  'URL',
  'Business Value',
  'Preconditions',
  'In Scope',
  'Out of Scope',
  'Acceptance Criteria',
  'Non-Functional Requirements',
  'Definition of Done',
]

function normalizeDescriptionLines(value: string) {
  const compacted = value.replace(/\r/g, '').split('\n').map((line) => line.trim()).filter(Boolean)
  const source = compacted.length > 1 ? compacted.join('\n') : value.replace(/\s+/g, ' ').trim()
  const headingPattern = new RegExp(`\\b(${DESCRIPTION_HEADINGS.map(escapeRegExp).join('|')})\\b`, 'g')
  return source
    .replace(headingPattern, '\n$1\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
