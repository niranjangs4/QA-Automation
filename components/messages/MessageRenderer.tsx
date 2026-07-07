'use client'

import { MessageContent, TestPlatform } from '@/lib/types'
import WorkflowStatus from './WorkflowStatus'
import AgentActivityCard from './AgentActivityCard'
import JiraStoryCard from './JiraStoryCard'
import UrlConfirmationCard from './UrlConfirmationCard'
import ExistingTestsCard from './ExistingTestsCard'
import PlatformSelectCard from './PlatformSelectCard'
import TestCasesCard from './TestCasesCard'
import ScriptCard from './ScriptCard'
import ExecutionResultsCard from './ExecutionResultsCard'
import RepoSelectCard from './RepoSelectCard'
import PublishSummaryCard from './PublishSummaryCard'
import TextMessage from './TextMessage'

interface Props {
  content: MessageContent
  /** Whether interactive controls in this message are still live */
  interactive?: boolean
  onAction?: (action: string, payload?: unknown) => void
}

export default function MessageRenderer({ content, interactive = true, onAction }: Props) {
  switch (content.type) {
    case 'workflow_status':
      return <WorkflowStatus statusText={content.statusText!} statusState={content.statusState} />
    case 'agent_activity':
      return <AgentActivityCard agents={content.agents ?? []} />
    case 'jira_story':
      return <JiraStoryCard story={content.jiraStory!} />
    case 'url_confirmation':
      return (
        <UrlConfirmationCard
          url={content.urlToConfirm!}
          text={content.text}
          interactive={interactive}
          onConfirm={() => onAction?.('confirm_url')}
          onChange={() => onAction?.('change_url')}
        />
      )
    case 'existing_tests':
      return <ExistingTestsCard text={content.text} tests={content.existingTests ?? []} />
    case 'platform_select':
      return (
        <PlatformSelectCard
          platforms={content.platforms ?? ['web', 'desktop', 'mobile-android', 'mobile-ios']}
          interactive={interactive}
          onSelect={(p: TestPlatform) => onAction?.('select_platform', p)}
        />
      )
    case 'test_cases':
      return (
        <TestCasesCard
          text={content.text}
          testCases={content.testCases!}
          interactive={interactive}
          onApprove={(ids) => onAction?.('approve_tests', ids)}
          onModify={() => onAction?.('modify_tests')}
        />
      )
    case 'script':
      return (
        <ScriptCard
          text={content.text}
          script={content.script}
          scripts={content.scripts}
          interactive={interactive}
          mode="generate"
          onApprove={() => onAction?.('approve_script')}
          onModify={() => onAction?.('modify_script')}
        />
      )
    case 'healed_script':
      return (
        <ScriptCard
          text={content.text}
          script={content.script}
          interactive={interactive}
          mode="heal"
          onApprove={() => onAction?.('approve_heal')}
          onModify={() => onAction?.('modify_heal')}
        />
      )
    case 'execution_results':
      return <ExecutionResultsCard text={content.text} results={content.executionResults!} />
    case 'repo_select':
      return (
        <RepoSelectCard
          repositories={content.repositories ?? []}
          interactive={interactive}
          onPublish={(choice) => onAction?.('publish_repo', choice)}
        />
      )
    case 'publish_summary':
      return <PublishSummaryCard text={content.text} summary={content.publishSummary!} />
    case 'text':
    default:
      return <TextMessage text={content.text || ''} streaming={content.streaming} />
  }
}
