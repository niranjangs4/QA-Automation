'use client'

import { useMemo, useState } from 'react'
import { Check, ChevronDown, ChevronRight, Circle, LoaderCircle, X } from 'lucide-react'
import { WorkflowProgress, WorkflowProgressStep } from '@/lib/types'

type MajorKey =
  | 'jira'
  | 'analysis'
  | 'test_cases'
  | 'automation'
  | 'publish'

type GroupStatus = 'completed' | 'current' | 'failed' | 'pending'

const ACTIVE_BLUE = '#2563eb'
const COMPLETE_GREEN = '#16a34a'
const WAITING_GREY = '#d8dee8'
const FAILED_RED = '#b42318'
const ACTIVE_SOFT = '#eaf2ff'
const COMPLETE_SOFT = '#eaf8f0'
const ACTIVE_RING = '#dbeafe'
const DIAGRAMS_ENABLED = (process.env.NEXT_PUBLIC_PROGRESS_Diagrams || process.env.NEXT_PUBLIC_PROGRESS_DIAGRAMS || '').toLowerCase() === 'true'

function hasStage(step: WorkflowProgressStep, stages: string[]) {
  return stages.includes(step.id.toUpperCase())
}

const MAJOR_STEPS: Array<{
  key: MajorKey
  title: string
  description: string
  match: (step: WorkflowProgressStep) => boolean
}> = [
  { key: 'jira', title: 'Jira Intake', description: 'Import the story and collect source context', match: (step) => hasStage(step, ['DRAFT', 'ISSUE_FETCHING', 'ISSUE_FETCHED', 'ISSUE_FETCH_FAILED']) },
  { key: 'analysis', title: 'Requirement & Plan', description: 'Analyze the requirement and define QA coverage', match: (step) => hasStage(step, ['REQUIREMENT_ANALYZING', 'REQUIREMENT_NEEDS_CLARIFICATION', 'REQUIREMENT_READY', 'REQUIREMENT_ANALYSIS_FAILED', 'QA_PLAN_GENERATING', 'QA_PLAN_READY', 'QA_PLAN_FAILED']) },
  { key: 'test_cases', title: 'Test Cases', description: 'Generate, review, approve, and sync test cases', match: (step) => hasStage(step, ['TESTCASES_GENERATING', 'TESTCASES_GENERATION_FAILED', 'TESTCASES_AWAITING_REVIEW', 'TESTCASES_REJECTED', 'TESTCASES_APPROVED', 'JIRA_UPLOAD_QUEUED', 'JIRA_UPLOAD_RUNNING', 'JIRA_UPLOAD_PARTIALLY_COMPLETED', 'JIRA_UPLOAD_COMPLETED', 'JIRA_UPLOAD_FAILED']) },
  { key: 'automation', title: 'Automation', description: 'Build, review, execute, and recover automation', match: (step) => hasStage(step, ['AUTOMATION_STALE', 'AUTOMATION_READY', 'AUTOMATION_GENERATING', 'AUTOMATION_GENERATED', 'AUTOMATION_GENERATION_FAILED', 'CODE_REVIEW_RUNNING', 'CODE_REVIEW_FAILED', 'CODE_REVIEW_CHANGES_REQUIRED', 'CODE_REVIEW_APPROVED', 'EXECUTION_QUEUED', 'EXECUTION_RUNNING', 'EXECUTION_PARTIALLY_PASSED', 'EXECUTION_FAILED', 'EXECUTION_CANCELLED', 'RESULT_PROCESSING', 'DEFECT_REQUIRED', 'DEFECT_DUPLICATE_REVIEW', 'DEFECT_FIX_READY', 'DEFECT_RETEST_QUEUED', 'DEFECT_RETESTING', 'DEFECT_VERIFIED', 'DEFECT_REOPENED', 'ENVIRONMENT_BLOCKED', 'INFRASTRUCTURE_BLOCKED', 'TEST_DATA_BLOCKED', 'INTEGRATION_BLOCKED', 'INCIDENT_RESOLVED', 'FLAKY_REVIEW_REQUIRED', 'QUARANTINE_PENDING', 'QUARANTINED', 'REENABLE_PENDING', 'CLASSIFICATION_REVIEW_REQUIRED', 'HEALING_REQUIRED', 'HEALING_RUNNING', 'HEALING_PATCH_CREATED', 'HEALING_FAILED', 'FIX_COMMITTED', 'RERUN_QUEUED', 'ALL_PASSED']) },
  { key: 'publish', title: 'Publish & Report', description: 'Publish changes and produce the final QA result', match: (step) => hasStage(step, ['FINAL_PUSH_READY', 'FINAL_PUSH_RUNNING', 'FINAL_PUSH_FAILED', 'FINAL_PUSHED', 'REPORT_GENERATING', 'REPORT_READY', 'REPORT_FAILED', 'COMPLETED', 'CANCELLED', 'ARCHIVED']) },
]

function statusOutput(step: WorkflowProgressStep) {
  if (step.summary) {
    const reason = step.summary.reason || step.summary.output || step.summary.message
    if (reason) return String(reason)
  }

  const label = `${step.id} ${step.title}`.toLowerCase()
  const action = label.includes('jira upload')
    ? 'Synced the approved test cases back to Jira so traceability stays attached to the source story.'
    : label.includes('ready for automation')
      ? 'Confirmed the reviewed test cases are ready to become automation work.'
      : label.includes('automation generator')
        ? 'Preparing reusable Playwright/POM code from the selected test cases and project context.'
        : label.includes('pom') || label.includes('reusable automation')
          ? 'Created the reusable automation structure and page-object style test files.'
          : label.includes('review agent') || label.includes('code review')
            ? 'Reviewing generated files for correctness, selectors, assertions, and execution readiness.'
            : label.includes('execute')
              ? 'Running the generated tests and collecting execution evidence.'
              : label.includes('final') || label.includes('report')
                ? 'Preparing the final QA result, report, and publishable workflow output.'
                : label.includes('qa plan ready')
                  ? 'Prepared the QA plan and made it available for test generation.'
                  : label.includes('planner') || label.includes('qa_plan_generating') || label.includes('qa plan')
                    ? 'Created a QA plan from the requirement so test generation has clear coverage goals.'
                    : label.includes('test generator')
                      ? 'Deriving functional scenarios and expected checks from the imported requirement.'
                      : label.includes('generated testcase') || label.includes('approve selected')
                        ? 'Waiting for your review so only the selected cases continue into automation.'
                        : label.includes('requirement')
                          ? 'Analyzed the imported story and converted it into testable requirement context.'
                          : label.includes('issue') || label.includes('story') || label.includes('jira')
                            ? 'Reading Jira context and preparing it as the workflow input.'
                            : 'Preparing this workflow step.'

  if (step.status === 'completed') return action
  if (step.status === 'current') return action
  if (step.status === 'failed') return `${action} This step failed and needs attention.`
  if (step.status === 'blocked') return `${action} This step is blocked.`
  return `Waiting to start. ${action}`
}

function groupSteps(steps: WorkflowProgressStep[]) {
  return MAJOR_STEPS.map((major, index) => {
    const grouped = steps.filter((step) => major.match(step))
    const fallback = steps[index] && !MAJOR_STEPS.some((item, itemIndex) => itemIndex !== index && item.match(steps[index]))
      ? [steps[index]]
      : []
    const detailSteps = grouped.length ? grouped : fallback
    const hasCurrent = detailSteps.some((step) => step.status === 'current')
    const hasFailed = detailSteps.some((step) => step.status === 'failed')
    const hasCompleted = detailSteps.length > 0 && detailSteps.every((step) => step.status === 'completed')

    return {
      ...major,
      detailSteps,
      status: (hasFailed ? 'failed' : hasCurrent ? 'current' : hasCompleted ? 'completed' : 'pending') as GroupStatus,
    }
  })
}

function ProgressDiagram({ groups, progress }: { groups: ReturnType<typeof groupSteps>; progress: WorkflowProgress }) {
  const currentIndex = groups.findIndex((group) => group.status === 'current')
  const firstPendingIndex = groups.findIndex((group) => group.status === 'pending')
  const visibleActiveIndex = currentIndex >= 0 ? currentIndex : firstPendingIndex >= 0 ? firstPendingIndex : groups.length - 1
  const current = groups[visibleActiveIndex]
  const [detailsOpen, setDetailsOpen] = useState(currentIndex >= 0)
  const activeDetails = current?.detailSteps ?? []

  return (
    <section aria-label="QA workflow diagram" className="overflow-hidden border-y border-[#e6eaf2] bg-white px-5 py-5">
      <div className="mb-7 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[#151923]">QA progress</h2>
          <p className="mt-1 text-sm text-[#667085]">Follow the workflow from Jira requirement to published QA evidence</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-bold text-[#111827]">{progress.percent}%</p>
          <p className="mt-0.5 text-xs font-medium text-[#667085]">{current?.title}</p>
        </div>
      </div>

      <div className="overflow-x-auto px-2 pb-4 pt-3">
        <div className="relative flex min-w-[760px] items-start justify-between">
          <div className="absolute left-[8%] right-[8%] top-6 h-1 rounded-full bg-[#edf0f5]" />
          <div
            className="absolute left-[8%] top-6 h-1 rounded-full bg-gradient-to-r from-[#22c55e] via-[#06b6d4] to-[#6366f1] transition-all duration-700"
            style={{ width: `${Math.max(0, Math.min(84, visibleActiveIndex * 21))}%` }}
          />
          {groups.map((group, index) => {
            const completed = group.status === 'completed'
            const active = group.status === 'current'
            const failed = group.status === 'failed'
            const tone = failed ? 'failed' : completed ? 'complete' : active ? 'active' : 'waiting'

            return (
              <div key={group.key} className={`qa-stage qa-stage-${tone}`}>
                <div className="qa-stage-marker">
                  {completed ? <Check size={18} strokeWidth={3} /> : failed ? <X size={18} strokeWidth={3} /> : <span className="qa-stage-number">{index + 1}</span>}
                </div>
                <span className="qa-stage-label">{group.title}</span>
                <span className="qa-stage-description">{group.description}</span>
                {active && <span className="qa-you-are-here">YOU ARE HERE</span>}
              </div>
            )
          })}
        </div>
      </div>

      <div className="mt-2 border-t border-[#edf0f5] pt-3">
        <button type="button" onClick={() => setDetailsOpen((open) => !open)} className="flex w-full items-center justify-between py-2 text-left">
          <span>
            <span className="block text-sm font-semibold text-[#172033]">{currentIndex >= 0 ? `${current?.title} activity` : 'Workflow activity'}</span>
            <span className="mt-0.5 block text-xs text-[#667085]">{activeDetails.length ? `${activeDetails.length} reasoning and action steps` : 'Waiting for this stage to begin'}</span>
          </span>
          <span className="grid size-8 place-items-center rounded-full bg-[#f3f5f9] text-[#475467]">
            {detailsOpen ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
          </span>
        </button>
        {detailsOpen && activeDetails.length > 0 && (
          <div className="mt-1 grid gap-2 pb-1 sm:grid-cols-2">
            {activeDetails.map((step) => (
              <div key={step.id} className="border-l-2 border-[#8b5cf6] bg-[#faf9ff] px-3 py-2">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-xs font-semibold text-[#344054]">{step.title}</span>
                  <span className="shrink-0 font-mono text-[10px] uppercase text-[#7c3aed]">{step.status}</span>
                </div>
                <p className="mt-1 text-xs leading-5 text-[#667085]">{statusOutput(step)}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <style jsx>{`
        .qa-stage {
          position: relative;
          z-index: 1;
          display: flex;
          width: 16%;
          flex-direction: column;
          align-items: center;
          text-align: center;
        }
        .qa-stage-marker {
          display: grid;
          width: 52px;
          height: 52px;
          place-items: center;
          border: 4px solid #fff;
          border-radius: 999px;
          background: #eef1f5;
          color: #98a2b3;
          box-shadow: 0 0 0 1px #e4e7ec;
        }
        .qa-stage-complete .qa-stage-marker {
          background: linear-gradient(135deg, #22c55e, #10b981);
          color: #fff;
          box-shadow: 0 0 0 5px #dcfce7;
        }
        .qa-stage-active .qa-stage-marker {
          background: linear-gradient(135deg, #06b6d4, #6366f1 55%, #8b5cf6);
          color: #fff;
          box-shadow: 0 0 0 7px #ede9fe, 0 8px 22px rgba(99, 102, 241, .28);
          animation: qaStagePulse 1.8s ease-in-out infinite;
        }
        .qa-stage-failed .qa-stage-marker {
          background: #ef4444;
          color: #fff;
          box-shadow: 0 0 0 5px #fee2e2;
        }
        .qa-stage-number {
          font-size: 14px;
          font-weight: 800;
        }
        .qa-stage-label {
          display: block;
          margin-top: 13px;
          color: #172033;
          font-size: 13px;
          font-weight: 700;
          line-height: 1.3;
        }
        .qa-stage-description {
          display: block;
          margin-top: 5px;
          color: #667085;
          font-size: 11px;
          line-height: 1.45;
        }
        .qa-you-are-here {
          margin-top: 8px;
          color: #6d28d9;
          font: 700 9px var(--font-jetbrains-mono), monospace;
          letter-spacing: .06em;
        }
        @keyframes qaStagePulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.06); }
        }
      `}</style>
    </section>
  )
}

export default function WorkflowProgressCard({ progress }: { progress: WorkflowProgress }) {
  const groups = useMemo(() => groupSteps(progress.steps), [progress.steps])
  const currentGroup = groups.find((group) => group.status === 'current')
  const activeGroup = currentGroup ?? groups.find((group) => group.status === 'pending') ?? groups[groups.length - 1]
  const [expanded, setExpanded] = useState<Set<MajorKey>>(() => new Set(currentGroup ? [currentGroup.key] : []))

  const toggle = (key: MajorKey) => {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  if (DIAGRAMS_ENABLED) {
    return <ProgressDiagram groups={groups} progress={progress} />
  }

  return (
    <section aria-label="QA workflow progress" className="overflow-hidden rounded-sm border border-[#e6edf7] bg-white px-7 py-6 shadow-[0_16px_34px_rgba(15,23,42,.10)]">
      <div className="mb-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-[#151923]">QA progress</h2>
            <p className="mt-2 text-sm text-[#667085]">Track the automation workflow from Jira intake to final QA output</p>
          </div>
          <div className="min-w-24 text-right">
            <p className="text-sm font-semibold" style={{ color: currentGroup ? ACTIVE_BLUE : progress.percent > 0 ? COMPLETE_GREEN : '#151923' }}>{progress.percent >= 100 ? 'Complete' : `${progress.percent}%`}</p>
            <p className="mt-1 text-xs text-[#98a2b3]">{activeGroup?.title}</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#eef1f5]">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.max(progress.percent > 0 ? 5 : 0, Math.min(progress.percent, 100))}%`,
                  background: 'linear-gradient(90deg,#2563eb,#16a34a)',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      <ol className="space-y-0">
        {groups.map((group, index) => {
          const active = group.status === 'current'
          const completed = group.status === 'completed'
          const failed = group.status === 'failed'
          const pending = group.status === 'pending'
          const isExpanded = expanded.has(group.key)
          const isLast = index === groups.length - 1

          return (
            <li key={group.key} className="relative grid grid-cols-[2rem_1fr] gap-3 pb-7 last:pb-0">
              {!isLast && (
                <span
                  className={`qa-progress-line absolute left-[0.95rem] top-7 h-[calc(100%-1.75rem)] w-px ${completed ? 'qa-progress-line-complete' : active ? 'qa-progress-line-active' : 'qa-progress-line-waiting'}`}
                />
              )}

              <span
                className={`relative z-10 grid size-8 place-items-center rounded-full ${pending ? 'bg-[#fafafa]' : ''}`}
                style={pending ? { color: WAITING_GREY } : {
                  background: failed ? '#fee4e2' : completed ? COMPLETE_SOFT : ACTIVE_SOFT,
                  color: failed ? FAILED_RED : completed ? COMPLETE_GREEN : ACTIVE_BLUE,
                  boxShadow: active ? `0 0 0 8px ${ACTIVE_RING}` : undefined,
                }}
              >
                {completed ? <Check size={16} strokeWidth={3} /> : failed ? <X size={16} strokeWidth={3} /> : active ? <span className="size-2.5 rounded-full bg-[#2563eb]" /> : pending ? <Circle size={8} fill="currentColor" strokeWidth={0} /> : <LoaderCircle size={14} />}
              </span>

              <div className="min-w-0 pt-0.5">
                <button type="button" onClick={() => toggle(group.key)} className="flex w-full items-start justify-between gap-3 text-left">
                  <span className="min-w-0">
                    <span className={`block text-sm font-semibold ${pending ? 'text-[#2f3747]' : ''}`} style={pending ? undefined : { color: failed ? FAILED_RED : completed ? COMPLETE_GREEN : ACTIVE_BLUE }}>{group.title}</span>
                    <span className="mt-1 block text-sm leading-5 text-[#667085]">{group.description}</span>
                  </span>
                  <span className="mt-0.5 flex shrink-0 items-center gap-2">
                    <span className={`text-xs ${failed ? 'text-[#b42318]' : pending ? 'text-[#98a2b3]' : ''}`} style={!failed && !pending ? { color: completed ? COMPLETE_GREEN : ACTIVE_BLUE } : undefined}>{completed ? 'done' : active ? 'running...' : failed ? 'failed' : 'waiting'}</span>
                    <span className="grid size-5 place-items-center text-[#98a2b3]">{isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</span>
                  </span>
                </button>

                {isExpanded && (
                  <div className="mt-3 space-y-3 border-l border-[#eef1f5] pl-4">
                    {(group.detailSteps.length ? group.detailSteps : [{ id: group.key, title: group.title, status: group.status } as WorkflowProgressStep]).map((step) => (
                      <div key={step.id} className="font-mono text-[11px] leading-5">
                        <div className="flex items-start justify-between gap-3">
                          <span className="min-w-0 font-semibold text-[#344054]">{step.title}</span>
                          <span className={`shrink-0 ${step.status === 'completed' ? 'text-[#16845b]' : step.status === 'current' ? 'text-[#205dae]' : step.status === 'failed' ? 'text-[#b42318]' : 'text-[#98a2b3]'}`}>{step.status}</span>
                        </div>
                        <div className="mt-0.5 text-[#667085]">{statusOutput(step)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      <style jsx>{`
        @keyframes qaProgressLineFlow {
          0% { background-position: 0 0; }
          100% { background-position: 0 220%; }
        }
        .qa-progress-line {
          background-repeat: repeat-y;
        }
        .qa-progress-line-waiting {
          background-color: #d8dee8;
        }
        .qa-progress-line-complete {
          background-color: #16a34a;
        }
        .qa-progress-line-active {
          background-image: linear-gradient(180deg, #2563eb 0%, #16a34a 50%, #2563eb 100%);
          background-size: 100% 220%;
          animation: qaProgressLineFlow 1.15s linear infinite;
        }
      `}</style>
    </section>
  )
}
