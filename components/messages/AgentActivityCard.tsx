'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { AgentActivity, AgentState } from '@/lib/types'

interface Props {
  agents: AgentActivity[]
}

const STATE_LABEL: Record<AgentState, string> = {
  idle: 'queued',
  working: 'running',
  done: 'done',
  error: 'error',
}

const STATE_COLOR: Record<AgentState, string> = {
  idle: 'text-[#98a2b3]',
  working: 'text-[#205dae]',
  done: 'text-[#16845b]',
  error: 'text-[#b42318]',
}

export default function AgentActivityCard({ agents }: Props) {
  const defaultExpanded = useMemo(() => new Set(agents.filter((agent) => agent.state === 'working').map((agent) => agent.key)), [agents])
  const [expanded, setExpanded] = useState<Set<string>>(defaultExpanded)

  useEffect(() => {
    setExpanded((current) => {
      const next = new Set(current)
      agents.forEach((agent) => {
        if (agent.state === 'working') next.add(agent.key)
      })
      return next
    })
  }, [agents])

  if (agents.length === 0) return null

  const toggle = (key: string) => {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return (
    <div className="space-y-1.5 py-1">
      {agents.map((agent, index) => {
        const key = `${agent.key}-${index}`
        const isExpanded = expanded.has(agent.key) || expanded.has(key)

        return (
          <div key={key} className="font-mono text-[11px] text-[#667085]">
            <button
              type="button"
              onClick={() => toggle(isExpanded && expanded.has(agent.key) ? agent.key : key)}
              className="flex w-full items-center gap-2 py-0.5 text-left"
            >
              <span className="grid size-4 shrink-0 place-items-center text-[#667085]">
                {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold text-[#344054]">{agent.label}</span>
              <span className={`shrink-0 ${STATE_COLOR[agent.state]}`}>
                {agent.state === 'working' ? 'running...' : STATE_LABEL[agent.state]}
              </span>
            </button>

            {isExpanded && (
              <div className="ml-6 whitespace-pre-wrap break-words pb-1 pt-0.5 leading-5 text-[#667085]">
                {agent.detail}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
