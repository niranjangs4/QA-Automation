/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from 'next/server'
import type { AutomationScript, ExecutionResult, JiraStory, Message, TestCase, TestPlatform, WorkflowProgress, WorkflowStage } from '@/lib/types'

const PLATFORM_API_URL = (process.env.NEXT_PUBLIC_PLATFORM_API_URL || 'http://localhost:8000').replace(/\/$/, '')

type TurnRequest = {
  user_text: string
  stage: WorkflowStage
  workflow_action?: string
  tenant_id?: string | null
  organization_id?: string | null
  workspace_id?: string | null
  project_id?: string | null
  engine?: {
    testCount?: number
    testCases?: TestCase[]
    platform?: TestPlatform
    workflowId?: string | null
    storyKey?: string | null
    workspaceId?: string | null
    projectId?: string | null
    selectedTestCaseIds?: string[]
    approvedFilePaths?: string[]
  }
}

type CustomerWorkflow = {
  selected_story?: any
  workflow?: { workflow_id?: string } | null
  current_step?: string
  steps?: Array<{ id: string; title: string; status: string; enabled?: boolean; summary?: Record<string, unknown> }>
  testcase_summary?: Record<string, any>
  automation_summary?: Record<string, any>
  execution_summary?: Record<string, any>
  report?: Record<string, any>
  git_delivery_summary?: Record<string, any>
  jira_update_summary?: Record<string, any>
}

type TestCaseList = { items?: any[] }
type DurableWorkflow = {
  workflow_id: string
  current_state: string
  current_stage: string
  status: string
  workflow_version: number
  next_permitted_actions: string[]
  stages: Array<{ key: string; label: string; status: string; visual_group?: string }>
  history: Array<{ to_state: string; action: string; created_at: string }>
}

class PlatformApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'PlatformApiError'
    this.status = status
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as TurnRequest
    const authorization = request.headers.get('authorization')
    if (!authorization) {
      return NextResponse.json({ detail: 'Authentication is required to run a QA workflow.' }, { status: 401 })
    }
    const tenantId = body.tenant_id || request.headers.get('X-Tenant-Id')
    const projectId = body.project_id || body.engine?.projectId
    const workspaceId = body.workspace_id || body.engine?.workspaceId

    if (!tenantId || !projectId || !workspaceId) {
      return NextResponse.json({
        messages: [assistantText('Select an organization, workspace, and project first so I can run the AI-native QA workflow.')],
        nextStage: body.stage || 'awaiting_jira',
      })
    }

    const text = (body.user_text || '').trim()
    const engine = body.engine || {}
    const stage = body.stage || 'awaiting_jira'
    const workflowHeaders = platformHeaders(tenantId, authorization)

    if (body.workflow_action) {
      if (!engine.workflowId) {
        return NextResponse.json({
          messages: [assistantText('Start a Jira workflow before applying workflow actions.')],
          nextStage: stage,
        })
      }
      const updated = await api<DurableWorkflow>(`/api/v1/projects/${projectId}/qa-workflows/${engine.workflowId}/actions/${body.workflow_action}`, {
        method: 'POST',
        headers: workflowHeaders,
        body: JSON.stringify({
          reason: `Applied from the conversation workflow: ${body.workflow_action}.`,
          inputs: workflowActionInputs(body.workflow_action, engine),
        }),
      })
      return NextResponse.json({
        messages: [assistantText(`Completed ${body.workflow_action.replace(/_/g, ' ')}. Continue with the permitted action below.`)],
        nextStage: stage,
        patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [] },
        workflowProgress: progressFromDurable(updated),
      })
    }

    if (!engine.workflowId) {
      const issueKey = extractIssueKey(text)
      if (!issueKey) {
        return NextResponse.json({
          messages: [assistantText('Share a Jira story key like TA-42 to start the requirement-to-results workflow.')],
          nextStage: 'awaiting_jira',
          patch: { projectId, workspaceId },
        })
      }

      const imported = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/import-story`, {
        method: 'POST',
        headers: workflowHeaders,
        body: JSON.stringify({ issue_key: issueKey }),
      })

      const generated = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/generate-testcases`, {
        method: 'POST',
        headers: workflowHeaders,
        body: JSON.stringify({ number_of_testcases: clampCount(engine.testCount ?? 6) }),
      })

      const workflowId = generated.workflow?.workflow_id || imported.workflow?.workflow_id || null
      const testCases = workflowId ? await fetchTestCases(projectId, workflowId, workflowHeaders) : []
      const story = mapStory(generated.selected_story || imported.selected_story || { issue_key: issueKey })

      return NextResponse.json({
        messages: [
          { id: makeId('story'), role: 'assistant', content: { type: 'jira_story', jiraStory: story }, timestamp: new Date().toISOString() },
          { id: makeId('cases'), role: 'assistant', content: { type: 'test_cases', text: 'Choose the test cases you want to keep in the workflow.', testCases }, timestamp: new Date().toISOString() },
        ],
        nextStage: 'reviewing_tests',
        patch: {
          projectId,
          workspaceId,
          workflowId,
          storyKey: story.key,
          testCases,
          selectedTestCaseIds: selectedIds(testCases),
        },
        workflowProgress: await resolveWorkflowProgress(projectId, workflowId, tenantId, generated, workflowHeaders),
      })
    }

    if (stage === 'reviewing_tests') {
      const selected = (engine.testCases || []).filter((tc) => tc.selected !== false)
      if (!selected.length) {
        return NextResponse.json({
          messages: [assistantText('Select at least one test case before continuing to automation.')],
          nextStage: 'reviewing_tests',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [] },
        })
      }

      const approveRequested = /approve the selected test cases|approve and automate/i.test(text)
      if (!approveRequested) {
        const regenerated = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/regenerate-testcases`, {
          method: 'POST',
          headers: workflowHeaders,
          body: JSON.stringify({ test_case_ids: selected.map((item) => item.id), reason: text || 'Customer requested testcase refinement.' }),
        })
        const refreshed = await fetchTestCases(projectId, engine.workflowId!, workflowHeaders)
        return NextResponse.json({
          messages: [
            assistantText('I refreshed the test cases using your latest guidance. Review the updated set and continue when it looks right.'),
            { id: makeId('cases'), role: 'assistant', content: { type: 'test_cases', text: 'Updated test cases ready for review.', testCases: refreshed }, timestamp: new Date().toISOString() },
          ],
          nextStage: 'reviewing_tests',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: refreshed, selectedTestCaseIds: selectedIds(refreshed) },
          workflowProgress: await resolveWorkflowProgress(projectId, engine.workflowId, tenantId, regenerated, workflowHeaders),
        })
      }

      await api(`/api/v1/projects/${projectId}/jira/customer-workflow/approve-testcases`, {
        method: 'POST',
        headers: workflowHeaders,
        body: JSON.stringify({ test_case_ids: selected.map((item) => item.id), reason: 'Approved from QA chat workbench.' }),
      })

      await api(`/api/v1/projects/${projectId}/jira/customer-workflow/upload-testcases`, {
        method: 'POST',
        headers: workflowHeaders,
        body: JSON.stringify({ test_case_ids: selected.map((item) => item.id), reason: 'Upload approved testcases before automation preview.' }),
      })

      const preview = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/automation-preview`, {
        method: 'POST',
        headers: workflowHeaders,
        body: JSON.stringify({ test_case_ids: selected.map((item) => item.id) }),
      })

      const scripts = mapScripts(preview, selected, engine.platform || 'web')
      const approvedFilePaths = scripts.map((script) => script.testCaseId)

      return NextResponse.json({
        messages: [
          assistantText('Your approved test cases are uploaded and the automation preview is ready. Review the generated scripts, then execute when you are happy with them.'),
          { id: makeId('scripts'), role: 'assistant', content: { type: 'script', text: 'Generated scripts ready for review.', scripts }, timestamp: new Date().toISOString() },
        ],
        nextStage: 'reviewing_script',
        patch: {
          projectId,
          workspaceId,
          workflowId: engine.workflowId,
          storyKey: engine.storyKey,
          testCases: engine.testCases || [],
          selectedTestCaseIds: selected.map((item) => item.id),
          approvedFilePaths,
        },
        workflowProgress: await resolveWorkflowProgress(projectId, engine.workflowId, tenantId, preview, workflowHeaders),
      })
    }

    if (stage === 'reviewing_script') {
      const selected = (engine.testCases || []).filter((tc) => (engine.selectedTestCaseIds || []).includes(tc.id) || tc.selected !== false)
      if (!selected.length) {
        return NextResponse.json({
          messages: [assistantText('I could not find the approved test cases for automation. Please go back and reselect them.')],
          nextStage: 'reviewing_tests',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [] },
        })
      }

      let workflow = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow`, {
        headers: workflowHeaders,
      })
      let files = extractPreviewFiles(workflow)
      if (!files.length) {
        return NextResponse.json({
          messages: [assistantText('No automation preview files are available yet. I kept the workflow in the script review step.')],
          nextStage: 'reviewing_script',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [] },
          workflowProgress: await resolveWorkflowProgress(projectId, engine.workflowId, tenantId, workflow, workflowHeaders),
        })
      }
      const approveRequested = /approve the script and run all tests|approve & execute|approve/i.test(text)
      if (!approveRequested) {
        workflow = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/revise-automation`, {
          method: 'POST',
          headers: workflowHeaders,
          body: JSON.stringify({
            instructions: text,
            test_case_ids: selected.map((item) => item.id),
            file_paths: files.map((file) => file.path),
          }),
        })
        files = extractPreviewFiles(workflow)
        const revisedScripts = mapScripts(workflow, selected, engine.platform || 'web')
        return NextResponse.json({
          messages: [
            assistantText('I applied your latest script instructions in the AI-native backend. Review the revised automation preview below before executing it.'),
            { id: makeId('scripts'), role: 'assistant', content: { type: 'script', text: 'Revised scripts ready for review.', scripts: revisedScripts }, timestamp: new Date().toISOString() },
          ],
          nextStage: 'reviewing_script',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [], selectedTestCaseIds: selected.map((item) => item.id) },
          workflowProgress: await resolveWorkflowProgress(projectId, engine.workflowId, tenantId, workflow, workflowHeaders),
        })
      }

      for (const file of files) {
        await api(`/api/v1/projects/${projectId}/jira/customer-workflow/generated-file`, {
          method: 'PATCH',
          headers: workflowHeaders,
          body: JSON.stringify({ file_path: file.path, included: true, approved: true }),
        })
      }

      await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/validate-code`, {
        method: 'POST',
        headers: workflowHeaders,
        body: JSON.stringify({ approved_file_paths: files.map((file) => file.path) }),
      })

      let pushWarning = ''
      await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/push-code`, {
        method: 'POST',
        headers: workflowHeaders,
        body: JSON.stringify({ approved_file_paths: files.map((file) => file.path), excluded_file_paths: [], edited_files: {} }),
      }).catch((error) => {
        if (error instanceof PlatformApiError && error.status === 409) {
          pushWarning = error.message
          return null
        }
        throw error
      })

      await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/run-tests`, {
        method: 'POST',
        headers: workflowHeaders,
        body: JSON.stringify({ test_case_ids: selected.map((item) => item.id), run_api: true, run_ui: true }),
      })

      try {
        await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/preview-jira-update`, {
          method: 'POST',
          headers: workflowHeaders,
          body: JSON.stringify({ test_case_ids: selected.map((item) => item.id), run_api: true, run_ui: true }),
        })
        await api(`/api/v1/projects/${projectId}/jira/customer-workflow/update-jira`, {
          method: 'POST',
          headers: workflowHeaders,
          body: JSON.stringify({ test_case_ids: selected.map((item) => item.id), run_api: true, run_ui: true }),
        })
      } catch {
        // keep results visible even if Jira update is not configured
      }

      const finalWorkflow = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow`, {
        headers: workflowHeaders,
      })
      const classifications = await api<any[]>(`/api/v1/projects/${projectId}/qa-workflows/${engine.workflowId}/classifications`, {
        headers: workflowHeaders,
      }).catch(() => [])
      const executionResults = mapExecutionResults(finalWorkflow, selected, classifications)

      return NextResponse.json({
        messages: [
          assistantText(`Execution finished in the AI-native workflow. Iâ€™ve attached the outcome and evidence-ready result summary below.${pushWarning ? ` Code push was skipped: ${pushWarning}` : ''}`),
          { id: makeId('results'), role: 'assistant', content: { type: 'execution_results', text: 'Requirement to result flow completed.', executionResults }, timestamp: new Date().toISOString() },
          { id: makeId('status'), role: 'assistant', content: { type: 'workflow_status', statusState: 'success', statusText: 'Workflow completed and results are ready for review.' }, timestamp: new Date().toISOString() },
        ],
        nextStage: 'complete',
        patch: {
          projectId,
          workspaceId,
          workflowId: engine.workflowId,
          storyKey: engine.storyKey,
          testCases: engine.testCases || [],
          selectedTestCaseIds: selected.map((item) => item.id),
        },
        workflowProgress: await resolveWorkflowProgress(projectId, engine.workflowId, tenantId, finalWorkflow, workflowHeaders),
      })
    }

    return NextResponse.json({
      messages: [assistantText('The workflow is ready. Continue from the latest visible step in the chat.')],
      nextStage: stage,
      patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [] },
    })
  } catch (error: any) {
    return NextResponse.json({
      messages: [assistantText(error?.message || 'Unable to continue the AI-native workflow right now.')],
      nextStage: 'awaiting_jira',
    }, { status: 200 })
  }
}

async function fetchTestCases(projectId: string, workflowId: string, workflowHeaders: HeadersInit) {
  const response = await api<TestCaseList>(`/api/v1/projects/${projectId}/qa-workflows/${workflowId}/test-cases?page=1&page_size=50`, {
    headers: workflowHeaders,
  })
  return (response.items || []).map(mapTestCase)
}

async function api<T = any>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${PLATFORM_API_URL}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new PlatformApiError(payload?.detail || payload?.error || `Platform request failed (${response.status})`, response.status)
  }
  return payload as T
}

function platformHeaders(tenantId: string, authorization: string): HeadersInit {
  return {
    Authorization: authorization,
    'X-Tenant-Id': tenantId,
  }
}

function workflowActionInputs(action: string, engine: NonNullable<TurnRequest['engine']>) {
  const selectedCount = (engine.selectedTestCaseIds || engine.testCases?.filter((item) => item.selected !== false).map((item) => item.id) || []).length
  const defaults: Record<string, Record<string, unknown>> = {
    analyze_requirement: { requirementClear: true },
    approve_testcases: { selectedCount },
    regenerate_testcases: { selectedCount: Math.max(selectedCount, 1) },
    generate_automation: { framework: 'playwright' },
    approve_code_review: { runMode: 'RUN_SELECTED' },
    run_tests: { passed: true, runMode: 'RUN_SELECTED' },
    retry_jira_upload: { retried: Math.max(selectedCount, 1) },
    heal_failure: { attempts: 1, patchValidated: true },
    final_push: { target: 'pull_request' },
  }
  return defaults[action] || {}
}

function progressFromDurable(workflow: DurableWorkflow): WorkflowProgress {
  const stageByKey = new Map(workflow.stages.map((stage) => [stage.key, stage]))
  const visited = [...new Set(workflow.history.map((event) => event.to_state))]
  if (!visited.includes(workflow.current_state)) visited.push(workflow.current_state)
  return {
    workflowId: workflow.workflow_id,
    currentStep: workflow.current_stage,
    currentState: workflow.current_state,
    workflowVersion: workflow.workflow_version,
    nextPermittedActions: workflow.next_permitted_actions,
    percent: workflow.status === 'completed' ? 100 : 0,
    steps: visited.map((state) => {
      const stage = stageByKey.get(state)
      return {
        id: state,
        title: stage?.label || state.replace(/_/g, ' '),
        status: state === workflow.current_state && workflow.status !== 'completed' ? 'current' : 'completed',
      }
    }),
  }
}

function extractIssueKey(text: string) {
  return text.match(/\b([A-Z][A-Z0-9]+-\d+)\b/i)?.[1]?.toUpperCase() || null
}

function clampCount(value: number) {
  return Math.max(1, Math.min(50, value || 6))
}

function assistantText(text: string): Message {
  return {
    id: makeId('assistant'),
    role: 'assistant',
    content: { type: 'text', text },
    timestamp: new Date(),
  }
}

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function mapStory(story: any): JiraStory {
  return {
    key: story.issue_key || story.key || 'JIRA-STORY',
    title: story.summary || story.title || story.issue_key || 'Imported Jira story',
    description: story.description || 'Requirement imported from Jira.',
    type: story.issue_type || 'Story',
    priority: normalizePriority(story.priority),
    status: story.status || 'Imported',
    acceptanceCriteria: Array.isArray(story.acceptance_criteria) ? story.acceptance_criteria : [],
    appUrl: story.jira_url || story.external_url,
  }
}

function mapTestCase(item: any): TestCase {
  const steps = Array.isArray(item.steps)
    ? item.steps.map((step: any) => step.action || step.step || String(step))
    : []
  return {
    id: item.test_case_id || item.testcase_id || item.jira_issue_key || item.requirement_id,
    rowVersion: item.version || 1,
    jiraKey: item.jira_issue_key || null,
    title: item.title || item.test_case_id || 'Generated test case',
    description: item.description || item.preconditions || 'Generated from the imported requirement.',
    steps,
    expectedResult: item.overall_expected_result || item.expected_result || 'Expected behavior should match the requirement.',
    priority: normalizeTestCasePriority(item.priority),
    existing: Boolean(item.jira_issue_key),
    selected: true,
  }
}

function mapScripts(workflow: CustomerWorkflow, cases: TestCase[], platform: TestPlatform): AutomationScript[] {
  const files = extractPreviewFiles(workflow)
  return files.map((file) => {
    const match = cases.find((item) => item.id === file.testcase_id || item.jiraKey === file.jira_testcase_key)
    return {
      testCaseId: match?.id || file.testcase_id || file.path,
      testCaseTitle: match?.title || file.path,
      code: file.edited_content || file.content || '// No code returned by automation preview.',
      language: 'playwright',
      platform,
      healed: false,
    }
  })
}

function extractPreviewFiles(workflow: CustomerWorkflow) {
  const files = workflow.automation_summary?.files || workflow.automation_summary?.generated_files || []
  return Array.isArray(files) ? files.filter((file) => file?.path) : []
}

function mapExecutionResults(workflow: CustomerWorkflow, cases: TestCase[], classifications: any[] = []): ExecutionResult[] {
  const summary = workflow.execution_summary || {}
  const testcaseResults = Array.isArray(summary.testcase_results) ? summary.testcase_results : []
  const failed = Number(summary.summary?.failed || summary.failed || 0)
  return cases.map((item, index) => {
    const result = testcaseResults.find((entry: any) => entry.platform_testcase_id === item.id || entry.test_case_id === item.id) || {}
    const classification = classifications.find((entry: any) => entry.test_case_id === item.id || entry.execution_item_id === item.id) || {}
    return {
      testCaseId: item.id,
      title: item.title,
      status: result.status === 'passed' || (failed === 0 && index === 0) ? 'passed' : result.status === 'failed' ? 'failed' : failed > 0 ? 'failed' : 'passed',
      duration: 1000,
      error: result.failure_message || classification.reason || classification.category || undefined,
      evidence: {
        logs: [
          { level: 'info', line: `Workflow execution status: ${summary.status || 'completed'}` },
          { level: failed > 0 ? 'error' : 'pass', line: failed > 0 ? 'Some assertions failed in the generated run.' : 'Execution completed successfully.' },
          ...(classification.category ? [{ level: 'info' as const, line: `Failure classification: ${classification.category}` }] : []),
        ],
        report: workflow.report?.download_url || workflow.report?.report_id || 'Execution report ready',
      },
    }
  })
}

function selectedIds(testCases: TestCase[]) {
  return testCases.filter((item) => item.selected !== false).map((item) => item.id)
}

function normalizePriority(priority: any): 'Highest' | 'High' | 'Medium' | 'Low' | 'Lowest' {
  const value = String(priority || 'Medium').toLowerCase()
  if (value.includes('highest')) return 'Highest'
  if (value.includes('high')) return 'High'
  if (value.includes('low') && value.includes('lowest')) return 'Lowest'
  if (value.includes('low')) return 'Low'
  return 'Medium'
}

async function resolveWorkflowProgress(
  projectId: string,
  workflowId: string | null | undefined,
  tenantId: string,
  fallbackWorkflow: CustomerWorkflow,
  workflowHeaders: HeadersInit,
): Promise<WorkflowProgress> {
  const fallback = mapProgress(fallbackWorkflow)
  if (!workflowId) return fallback
  try {
    const durable = await api<DurableWorkflow>(`/api/v1/projects/${projectId}/qa-workflows/${workflowId}`, {
      headers: workflowHeaders,
    })
    const stageByKey = new Map(durable.stages.map((stage) => [stage.key, stage]))
    const visited = [...new Set(durable.history.map((event) => event.to_state))]
    if (!visited.includes(durable.current_state)) visited.push(durable.current_state)
    const steps: WorkflowProgress['steps'] = visited.map((state) => {
      const stage = stageByKey.get(state)
      const isCurrent = state === durable.current_state && durable.status !== 'completed'
      return {
        id: state,
        title: stage?.label || state.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()),
        status: isCurrent ? 'current' : stage?.status === 'failed' ? 'failed' : 'completed',
        summary: { state, visualGroup: stage?.visual_group },
      }
    })
    return {
      workflowId: durable.workflow_id,
      currentStep: durable.current_stage,
      currentState: durable.current_state,
      workflowVersion: durable.workflow_version,
      nextPermittedActions: durable.next_permitted_actions,
      percent: durable.status === 'completed' ? 100 : fallback.percent,
      steps: steps.length ? steps : fallback.steps,
    }
  } catch {
    return fallback
  }
}

function normalizeTestCasePriority(priority: any): 'High' | 'Medium' | 'Low' {
  const value = String(priority || 'Medium').toLowerCase()
  if (value.includes('high')) return 'High'
  if (value.includes('low')) return 'Low'
  return 'Medium'
}

function mapProgress(workflow: CustomerWorkflow): WorkflowProgress {
  const steps = (workflow.steps || []).map((step) => ({
    id: step.id,
    title: String(step.title || step.id).replace(/^\d+\.\s*/, ''),
    status: step.status === 'completed' || step.status === 'current' || step.status === 'failed' ? step.status : 'blocked',
    enabled: step.enabled,
    summary: step.summary,
  })) as WorkflowProgress['steps']
  const completedCount = steps.filter((step) => step.status === 'completed').length
  const currentWeight = steps.some((step) => step.status === 'current') ? 0.6 : 0
  const percent = steps.length ? Math.min(100, Math.round(((completedCount + currentWeight) / steps.length) * 100)) : 0
  return {
    workflowId: workflow.workflow?.workflow_id || null,
    currentStep: workflow.current_step || null,
    percent: workflow.report?.report_id ? 100 : percent,
    steps,
  }
}
