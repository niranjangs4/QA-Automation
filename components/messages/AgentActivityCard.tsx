'use client'

import { AgentActivity } from '@/lib/types'

interface Props {
  agents: AgentActivity[]
}

export default function AgentActivityCard({ agents }: Props) {
  if (agents.length === 0) return null

  const isReasoning = agents.some((agent) => agent.state === 'working')

  return (
    <div className="py-1">
      <div className="font-mono text-[11px] font-semibold text-[#344054]">
        {isReasoning ? 'Reasoning...' : 'Thinking...'}
      </div>
    </div>
  )
}
