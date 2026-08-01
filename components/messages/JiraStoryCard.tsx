'use client'

import { JiraStory } from '@/lib/types'

interface Props {
  story: JiraStory
}


export default function JiraStoryCard({ story }: Props) {
  return (
    <div className="py-1 font-mono text-[11px] text-[#667085]">
      <div className="flex w-full items-start gap-2 py-0.5">
        <span className="mt-1 size-1.5 shrink-0 rounded-full bg-[#16845b]" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <span className="min-w-0 font-semibold text-[#344054]">Read Jira story {story.key} and prepared requirement context</span>
            <span className="shrink-0 text-[#16845b]">done</span>
          </div>
          <div className="mt-0.5 max-w-3xl leading-5 text-[#667085]">
            Used the imported story details as the source for test generation, then moved into generating test cases for review.
          </div>
        </div>
      </div>
    </div>
  )
}

