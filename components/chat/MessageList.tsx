'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { AgentActivity, Message, WorkflowProgress } from '@/lib/types'
import MessageRenderer from '../messages/MessageRenderer'
import AgentActivityCard from '../messages/AgentActivityCard'
import WorkflowProgressCard from '../messages/WorkflowProgressCard'

interface Props {
  messages: Message[]
  isProcessing?: boolean
  processingAgents?: AgentActivity[]
  progressDesign?: 'center' | 'right'
  onAction: (action: string, payload?: unknown) => void
}

const INITIAL_QA_PROGRESS: WorkflowProgress = {
  percent: 0,
  steps: [
    { id: 'DRAFT', title: 'Jira Story / Bug / Requirement', status: 'pending' },
    { id: 'ISSUE_FETCHING', title: 'Fetch Issue Details', status: 'pending' },
    { id: 'ISSUE_FETCHED', title: 'Issue Snapshot Fetched', status: 'pending' },
    { id: 'REQUIREMENT_ANALYZING', title: 'Requirement Agent', status: 'pending' },
    { id: 'REQUIREMENT_READY', title: 'Requirement Clear', status: 'pending' },
    { id: 'QA_PLAN_GENERATING', title: 'Planner Agent Creates QA Plan', status: 'pending' },
    { id: 'QA_PLAN_READY', title: 'QA Plan Ready', status: 'pending' },
    { id: 'TESTCASES_GENERATING', title: 'Test Generator Agent', status: 'pending' },
    { id: 'TESTCASES_AWAITING_REVIEW', title: 'Generated Testcase Grid', status: 'pending' },
    { id: 'TESTCASES_APPROVED', title: 'Approve Selected Testcases', status: 'pending' },
    { id: 'JIRA_UPLOAD_COMPLETED', title: 'Jira Upload Completed', status: 'pending' },
    { id: 'AUTOMATION_READY', title: 'Ready For Automation', status: 'pending' },
    { id: 'AUTOMATION_GENERATING', title: 'Automation Generator Agent', status: 'pending' },
    { id: 'AUTOMATION_GENERATED', title: 'Create POM / Reusable Automation Code', status: 'pending' },
    { id: 'CODE_REVIEW_RUNNING', title: 'Review Agent', status: 'pending' },
    { id: 'EXECUTION_RUNNING', title: 'Execute Tests', status: 'pending' },
    { id: 'COMPLETED', title: 'Final QA Result', status: 'pending' },
  ],
}

const CONFIGURED_PROGRESS_DESIGN = (process.env.NEXT_PUBLIC_PROGRESS_DESIGN || process.env.progress_design || 'center').toLowerCase()

export default function MessageList({ messages, isProcessing, processingAgents = [], progressDesign, onAction }: Props) {
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const design = progressDesign ?? (CONFIGURED_PROGRESS_DESIGN === 'right' ? 'right' : 'center')
  const rightRail = design === 'right'

  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return

    const frame = window.requestAnimationFrame(() => {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: 'smooth',
      })
    })

    return () => window.cancelAnimationFrame(frame)
  }, [messages, isProcessing])

  const visibleMessages = useMemo(() => {
    if (!rightRail) return messages
    return messages.filter((message) => !['workflow_status', 'workflow_progress'].includes(message.content.type))
  }, [messages, rightRail])

  const latestProgress = useMemo(() => {
    return [...messages].reverse().find((message) => message.content.workflowProgress)?.content.workflowProgress ?? INITIAL_QA_PROGRESS
  }, [messages])


  const lastId = visibleMessages[visibleMessages.length - 1]?.id
  const firstAssistantId = visibleMessages.find((message) => message.role === 'assistant')?.id

  return (
    <div className="flex min-h-0 flex-1 bg-transparent">
      <div ref={scrollContainerRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="space-y-5 px-6 py-6">
          {visibleMessages.map((message) => {
            const transparentAssistant = message.role === 'assistant' && (message.content.type === 'agent_activity' || message.content.type === 'jira_story')

            return (
              <div key={message.id} className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`${message.role === 'user'
                    ? 'max-w-[78%] rounded-2xl rounded-tr-sm px-4 py-2.5 text-white'
                    : transparentAssistant ? 'min-w-0 px-0 py-0' : 'ui-surface min-w-0 px-5 py-4'
                  }`}
                  style={message.role === 'user'
                    ? { background: 'linear-gradient(125deg,#205dae,#6756d7)', boxShadow: '0 8px 20px rgba(72,82,190,.18)' }
                    : { width: rightRail ? '92%' : '82%' }
                  }
                >
                  {message.role === 'user' ? (
                    <p className="text-sm leading-relaxed">{message.content.text}</p>
                  ) : (
                    <>
                      <MessageRenderer
                        content={message.content}
                        interactive={message.id === lastId && !isProcessing}
                        onAction={onAction}
                      />
                      {!rightRail && message.id === firstAssistantId && message.content.type !== 'workflow_progress' && (
                        <div className="mt-4">
                          <WorkflowProgressCard progress={INITIAL_QA_PROGRESS} />
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )
          })}

          {isProcessing && (
            <div className="flex justify-start gap-3">
              <div className="min-w-0" style={{ width: '82%' }}>
                <AgentActivityCard agents={processingAgents} />
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {rightRail && (
        <ProgressRightRail progress={latestProgress} />
      )}
    </div>
  )
}

function ProgressRightRail({ progress }: { progress: WorkflowProgress }) {
  const [collapsed, setCollapsed] = useState(false)
  const [showLogs, setShowLogs] = useState(true)

  return (
    <aside className={`${collapsed ? 'w-12' : 'w-[360px]'} hidden shrink-0 border-l border-[#dde5f0] bg-white/88 transition-[width] duration-200 lg:flex lg:flex-col`}>
      <button
        type="button"
        onClick={() => setCollapsed((value) => !value)}
        className="flex h-12 items-center justify-between border-b border-[#edf1f7] px-4 text-left"
        title={collapsed ? 'Expand QA progress' : 'Collapse QA progress'}
      >
        {collapsed ? (
          <span className="mx-auto rotate-90 whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.12em] text-[#667085]">QA</span>
        ) : (
          <>
            <span className="text-sm font-bold text-[#152033]">QA progress</span>
            <span className="text-xs text-[#667085]">{progress.percent}%</span>
          </>
        )}
      </button>

      {!collapsed && (
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <WorkflowProgressCard progress={progress} />

        </div>
      )}
    </aside>
  )
}



