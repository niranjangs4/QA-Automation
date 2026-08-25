/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from 'next/server'
import { backendAiJson } from '@/lib/backend-ai'
import { appendLog, createExecution, updateExecution } from '@/lib/execution-store'
import { runPlaywrightExecution, type RunnableScript } from '@/lib/playwright-runner'
import type { AutomationFramework, AutomationScript, ExecutionResult, JiraStory, Message, TestCase, TestCaseConfig, TestPlatform, WorkflowProgress, WorkflowStage } from '@/lib/types'

const PLATFORM_API_URL = (process.env.NEXT_PUBLIC_PLATFORM_API_URL || 'http://localhost:8000').replace(/\/$/, '')

type TurnRequest = {
  user_text: string
  stage: WorkflowStage
  workflow_action?: string
  jira?: { base_url?: string; email?: string; api_token?: string; project_key?: string } | null
  tenant_id?: string | null
  organization_id?: string | null
  workspace_id?: string | null
  project_id?: string | null
  engine?: {
    testCount?: number
    testCases?: TestCase[]
    platform?: TestPlatform
    workflowId?: string | null
    resetFromWorkflowId?: string | null
    storyKey?: string | null
    resetFromStoryKey?: string | null
    workspaceId?: string | null
    projectId?: string | null
    selectedTestCaseIds?: string[]
    approvedFilePaths?: string[]
    automationScripts?: AutomationScript[]
    storyDraft?: JiraStory | null
    testConfig?: TestCaseConfig
    framework?: AutomationFramework
    testCaseEdit?: { id: string; rowVersion: number; changes: Partial<TestCase> }
    scriptEdit?: { filePath: string; content: string }
    testCaseDeleteId?: string
  }
}

type CustomerWorkflow = {
  selected_story?: any
  source_story?: any
  workflow?: { workflow_id?: string } | null
  current_step?: string
  steps?: Array<{ id: string; title: string; status: string; enabled?: boolean; summary?: Record<string, unknown> }>
  testcase_summary?: Record<string, any>
  jira_upload_summary?: Record<string, any>
  automation_summary?: Record<string, any>
  execution_summary?: Record<string, any>
  validation?: { status?: string; commands?: Array<{ command?: string; exit_code?: number; stderr?: string; stdout?: string }> }
  report?: Record<string, any>
  git_delivery_summary?: Record<string, any>
  jira_update_summary?: Record<string, any>
}

type TestCaseList = { items?: any[] }
type LinkedCasesResponse = {
  existing_cases?: any[]
  backend_logs?: string[]
}
type GeneratedScriptResponse = {
  id?: string
  test_case_id?: string
  language?: string
  platform?: string
  file_name?: string | null
  code?: string
}
type StoryDetail = {
  key?: string
  issue_key?: string
  title?: string
  summary?: string
  description?: string
  issue_type?: string
  status?: string
  priority?: string
  acceptanceCriteria?: string[]
  acceptance_criteria?: string[]
  jira_url?: string
  external_url?: string
}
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
  let recoveryStage: WorkflowStage = 'awaiting_jira'
  let recoveryPatch: Record<string, unknown> = {}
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
    recoveryStage = stage
    recoveryPatch = { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, storyDraft: engine.storyDraft || null, testCases: engine.testCases || [] }
    const workflowHeaders = platformHeaders(tenantId, authorization)
    const requestedIssueKey = parseStrictIssueKey(text)
    const looksLikePaddedIssueKey = /\b[A-Z][A-Z0-9]+-0\d+\b/i.test(text)
    if (looksLikePaddedIssueKey) {
      return invalidIssueKeyResponse()
    }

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

    if (requestedIssueKey && requestedIssueKey !== engine.storyKey) {
      return startStoryWorkflow({
        issueKey: requestedIssueKey,
        projectId,
        workspaceId,
        tenantId,
        workflowHeaders,
        jira: body.jira,
        testCount: engine.testCount,
        resetFromStoryKey: engine.storyKey || engine.resetFromStoryKey,
        resetFromWorkflowId: engine.resetFromWorkflowId,
      })
    }

    if (!engine.workflowId) {
      const issueKey = requestedIssueKey
      if (!issueKey) {
        return invalidIssueKeyResponse()
      }

      return startStoryWorkflow({
        issueKey,
        projectId,
        workspaceId,
        tenantId,
        workflowHeaders,
        jira: body.jira,
        testCount: engine.testCount,
        resetFromStoryKey: engine.resetFromStoryKey,
        resetFromWorkflowId: engine.resetFromWorkflowId,
      })
    }

    if (stage === 'reviewing_story') {
      const syncRequested = /update jira|sync.*jira|jira.*sync/i.test(text)
      if (syncRequested) {
        const draft = engine.storyDraft
        if (!draft) {
          throw new Error('The edited Jira story is missing. Reopen the story review and try again.')
        }
        const updated = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/story`, {
          method: 'PATCH',
          headers: workflowHeaders,
          body: JSON.stringify({
            summary: draft.title,
            description: draft.description,
            acceptance_criteria: draft.acceptanceCriteria,
          }),
        })
        const updatedStory = mapStory(updated.selected_story || updated.source_story || draft)
        return NextResponse.json({
          messages: [
            assistantText(`${updatedStory.key} was updated in Jira. Review the saved values, then choose Use Story to continue.`),
            { id: makeId('story-review'), role: 'assistant', content: { type: 'story_review', text: `Review ${updatedStory.key}`, jiraStory: updatedStory }, timestamp: new Date().toISOString() },
          ],
          nextStage: 'reviewing_story',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: updatedStory.key, storyDraft: updatedStory },
          workflowProgress: await resolveWorkflowProgress(projectId, engine.workflowId, tenantId, updated, workflowHeaders),
        })
      }
      const linkedCases = engine.storyKey ? await fetchLinkedTestCases(engine.storyKey, workflowHeaders, body.jira).catch(() => []) : []
      if (linkedCases.length > 0) {
        return NextResponse.json({
          messages: [
            assistantText(`Found ${linkedCases.length} existing Jira-linked test case(s) for ${engine.storyKey}. Review or automate them, or request modifications if you need new coverage.`),
            { id: makeId('cases'), role: 'assistant', content: { type: 'test_cases', text: 'Fetched existing linked test cases from Jira. Generate new cases only if these do not cover the story.', testCases: linkedCases }, timestamp: new Date().toISOString() },
          ],
          nextStage: 'reviewing_tests',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, storyDraft: engine.storyDraft || null, testCases: linkedCases, selectedTestCaseIds: selectedIds(linkedCases) },
        })
      }
      return NextResponse.json({
        messages: [
          assistantText(`Using ${engine.storyKey || 'the validated Jira story'} as the source for test generation. Configure the generated test set before I create anything.`),
          testConfigMessage(engine.storyKey || 'the Jira story', engine.testConfig),
        ],
        nextStage: 'configuring_tests',
        patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, storyDraft: engine.storyDraft || null },
      })
    }

    if (stage === 'configuring_tests') {
      const config = normalizeTestConfig(engine.testConfig, text)
      const generated = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/generate-testcases`, {
        method: 'POST',
        headers: workflowHeaders,
        body: JSON.stringify({
          categories: backendCategories(config.categories),
          targets: ['Functional'],
          number_of_testcases: clampCount(config.count),
          include_positive: config.categories.includes('Positive'),
          include_negative: config.categories.includes('Negative'),
          include_boundary: config.categories.includes('Boundary'),
        }),
      })
      const workflowId = generated.workflow?.workflow_id || engine.workflowId || null
      const testCases = workflowId ? await fetchTestCases(projectId, workflowId, workflowHeaders) : []
      return NextResponse.json({
        messages: [
          assistantText(`${testCases.length || config.count} test case(s) were generated for ${engine.storyKey || 'the validated Jira story'}. Review, edit, regenerate, upload to Jira, or continue to automation.`),
          { id: makeId('cases'), role: 'assistant', content: { type: 'test_cases', text: 'Jira upload is optional. Generated rows stay local until you upload them.', testCases }, timestamp: new Date().toISOString() },
        ],
        nextStage: 'reviewing_tests',
        patch: { projectId, workspaceId, workflowId, storyKey: engine.storyKey, testCases, selectedTestCaseIds: selectedIds(testCases), testConfig: config, approvedFilePaths: [] },
        workflowProgress: await resolveWorkflowProgress(projectId, workflowId, tenantId, generated, workflowHeaders),
      })
    }

    if (stage === 'reviewing_tests' || (stage !== 'reviewing_script' && stage !== 'ready_for_execution' && isTestcaseReviewIntent(text, engine))) {
      if (isAddTestCaseIntent(text) && engine.workflowId) {
        const value = testCaseFromChat(text, engine.storyKey)
        await api(`/api/v1/projects/${projectId}/qa-workflows/${engine.workflowId}/test-cases`, { method: 'POST', headers: workflowHeaders, body: JSON.stringify({ ...value, reason: 'Added from the QA Automation conversation input.' }) })
        const refreshed = await fetchTestCases(projectId, engine.workflowId, workflowHeaders)
        return NextResponse.json({ messages: [assistantText(`Added "${value.title}" to the durable review set from your chat instruction.`), { id: makeId('cases'), role: 'assistant', content: { type: 'test_cases', text: 'Continue reviewing the updated set, or describe another test case in the chat.', testCases: refreshed }, timestamp: new Date().toISOString() }], nextStage: 'reviewing_tests', patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: refreshed } })
      }
      if (engine.testCaseDeleteId && engine.workflowId) {
        await api(`/api/v1/projects/${projectId}/jira/customer-workflow/reject-testcases`, { method: 'POST', headers: workflowHeaders, body: JSON.stringify({ test_case_ids: [engine.testCaseDeleteId], reason: 'Removed from the conversation review set.' }) })
        const refreshed = await fetchTestCases(projectId, engine.workflowId, workflowHeaders)
        return NextResponse.json({ messages: [assistantText(`Removed ${engine.testCaseDeleteId} from the review set.`), { id: makeId('cases'), role: 'assistant', content: { type: 'test_cases', text: 'Continue reviewing the remaining test cases.', testCases: refreshed }, timestamp: new Date().toISOString() }], nextStage: 'reviewing_tests', patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: refreshed, testCaseDeleteId: undefined } })
      }
      if (engine.testCaseEdit && engine.workflowId) {
        const { id, rowVersion, changes } = engine.testCaseEdit
        await api(`/api/v1/projects/${projectId}/qa-workflows/${engine.workflowId}/test-cases/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: workflowHeaders,
          body: JSON.stringify({
            row_version: rowVersion,
            title: changes.title,
            description: changes.description,
            overall_expected_result: changes.expectedResult,
            priority: changes.priority,
            reason: 'Edited from the QA Automation conversation.',
          }),
        })
        const refreshed = await fetchTestCases(projectId, engine.workflowId, workflowHeaders)
        return NextResponse.json({
          messages: [assistantText(`Saved changes to ${id}. Any existing Jira upload or automation preview for this test case is now marked outdated.`), { id: makeId('cases'), role: 'assistant', content: { type: 'test_cases', text: 'Continue reviewing the persisted test cases.', testCases: refreshed }, timestamp: new Date().toISOString() }],
          nextStage: 'reviewing_tests',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: refreshed, testCaseEdit: undefined },
        })
      }
      const selected = (engine.testCases || []).filter((tc) => tc.selected !== false)
      if (!selected.length) {
        return NextResponse.json({
          messages: [assistantText('Select at least one test case before continuing to automation.')],
          nextStage: 'reviewing_tests',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [] },
        })
      }

      const uploadRequested = /upload\b.*\bjira|\bjira\b.*\bupload/i.test(text)
      if (uploadRequested) {
        const uploadable = selected.filter((item) => !item.jiraKey && item.jiraSyncStatus !== 'SYNCED')
        if (!uploadable.length) {
          return NextResponse.json({
            messages: [
              assistantText('All selected test cases are already uploaded to Jira. I skipped the duplicate upload.'),
              { id: makeId('cases'), role: 'assistant', content: { type: 'test_cases', text: 'No new Jira upload was needed. Continue to automation when ready.', testCases: engine.testCases || [] }, timestamp: new Date().toISOString() },
            ],
            nextStage: 'reviewing_tests',
            patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [], selectedTestCaseIds: selected.map((item) => item.id) },
          })
        }

        await api(`/api/v1/projects/${projectId}/jira/customer-workflow/approve-testcases`, {
          method: 'POST',
          headers: workflowHeaders,
          body: JSON.stringify({ test_case_ids: uploadable.map((item) => item.id), reason: 'Approved from QA chat before optional Jira upload.' }),
        })

        const uploaded = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/upload-testcases`, {
          method: 'POST',
          headers: workflowHeaders,
          body: JSON.stringify({ test_case_ids: uploadable.map((item) => item.id), reason: 'Optional Jira upload requested from QA chat.' }),
        })
        const refreshed = mergeUploadedJiraKeys(
          await fetchTestCases(projectId, engine.workflowId!, workflowHeaders),
          uploadable,
          uploaded,
        )
        const merged = preserveUploadedState(refreshed, selected)
        return NextResponse.json({
          messages: [
            assistantText(uploadSummaryText(uploaded)),
            { id: makeId('cases'), role: 'assistant', content: { type: 'test_cases', text: 'Jira upload is complete for the selected rows. You can continue to automation when ready.', testCases: merged }, timestamp: new Date().toISOString() },
          ],
          nextStage: 'reviewing_tests',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: merged, selectedTestCaseIds: selectedIds(merged) },
          workflowProgress: await resolveWorkflowProgress(projectId, engine.workflowId, tenantId, uploaded, workflowHeaders),
        })
      }

      const approveRequested = /approve the selected test cases|approve and automate|automate/i.test(text)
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
            { id: makeId('cases'), role: 'assistant', content: { type: 'test_cases', text: `Updated generated test cases for Jira story ${engine.storyKey || 'the imported story'}. Jira upload remains optional.`, testCases: refreshed }, timestamp: new Date().toISOString() },
          ],
          nextStage: 'reviewing_tests',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: refreshed, selectedTestCaseIds: selectedIds(refreshed) },
          workflowProgress: await resolveWorkflowProgress(projectId, engine.workflowId, tenantId, regenerated, workflowHeaders),
        })
      }

      const durableForApproval = await getDurableWorkflow(projectId, engine.workflowId, workflowHeaders)
      if (durableForApproval?.next_permitted_actions?.includes('approve_testcases')) {
        await api(`/api/v1/projects/${projectId}/jira/customer-workflow/approve-testcases`, {
          method: 'POST',
          headers: workflowHeaders,
          body: JSON.stringify({ test_case_ids: selected.map((item) => item.id), reason: 'Approved from QA chat before script configuration.' }),
        })
      }

      return NextResponse.json({
        messages: [
          assistantText('Select the test cases and framework for automation. All currently selected test cases are selected by default.'),
          { id: makeId('script-config'), role: 'assistant', content: { type: 'script_config', testCases: selected, scriptConfig: { selectedTestCaseIds: selected.map((item) => item.id), workspaceId, projectId, framework: engine.framework || 'pytest-playwright' } }, timestamp: new Date().toISOString() },
        ],
        nextStage: 'configuring_scripts',
        patch: {
          projectId,
          workspaceId,
          workflowId: engine.workflowId,
          storyKey: engine.storyKey,
          testCases: engine.testCases || [],
          selectedTestCaseIds: selected.map((item) => item.id),
          approvedFilePaths: [],
          automationScripts: [],
        },
      })
    }

    if (stage === 'configuring_scripts') {
      const selected = (engine.testCases || []).filter((tc) => (engine.selectedTestCaseIds || []).includes(tc.id) || tc.selected !== false)
      if (!selected.length) {
        return NextResponse.json({
          messages: [assistantText('Select at least one test case before generating automation scripts.')],
          nextStage: 'configuring_scripts',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [] },
        })
      }
      const preview = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/automation-preview`, {
        method: 'POST',
        headers: workflowHeaders,
        body: JSON.stringify({ test_case_ids: selected.map((item) => item.id), framework: engine.framework || 'pytest-playwright' }),
      })
      let previewForDisplay = preview
      let persistenceDeferred = false
      let scripts = mapScripts(previewForDisplay, selected, engine.platform || 'web')
      if (!scripts.length) {
        previewForDisplay = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow`, { headers: workflowHeaders })
        scripts = mapScripts(previewForDisplay, selected, engine.platform || 'web')
      }
      if (!scripts.length) {
        scripts = await generateScriptsFallback(selected, engine, workflowHeaders)
        await persistGeneratedScripts(projectId, scripts, workflowHeaders).catch((error) => {
          if (error instanceof PlatformApiError && error.status === 404 && error.message.includes('Generated file not found')) {
            persistenceDeferred = true
            return
          }
          throw error
        })
      }
      if (!scripts.length) {
        return NextResponse.json({
          messages: [assistantText('Automation generation did not return script code. The selected cases may not be automation-eligible yet, or the backend script generator returned an empty response.')],
          nextStage: 'configuring_scripts',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [], selectedTestCaseIds: selected.map((item) => item.id), framework: engine.framework || 'pytest-playwright' },
          workflowProgress: await resolveWorkflowProgress(projectId, engine.workflowId, tenantId, previewForDisplay, workflowHeaders),
        })
      }
      return NextResponse.json({
        messages: [
          assistantText(`Automation scripts were generated for ${selected.length} selected test case(s) using ${frameworkLabel(engine.framework)}. Review or edit them before headed execution.`),
          { id: makeId('scripts'), role: 'assistant', content: { type: 'script', text: persistenceDeferred ? 'Generated scripts ready for review. Backend storage will be retried when you execute the selected scripts.' : 'Generated scripts ready for review. Execution will run in headed mode.', scripts }, timestamp: new Date().toISOString() },
        ],
        nextStage: 'reviewing_script',
        patch: {
          projectId,
          workspaceId,
          workflowId: engine.workflowId,
          storyKey: engine.storyKey,
          testCases: engine.testCases || [],
          selectedTestCaseIds: selected.map((item) => item.id),
          framework: engine.framework || 'pytest-playwright',
          automationScripts: scripts,
          approvedFilePaths: scripts.map((script) => script.filePath).filter(Boolean),
        },
        workflowProgress: await resolveWorkflowProgress(projectId, engine.workflowId, tenantId, previewForDisplay, workflowHeaders),
      })
    }

    if (stage === 'reviewing_script') {
      const requestedTestCaseIds = new Set(engine.selectedTestCaseIds || [])
      const selected = (engine.testCases || []).filter((tc) => requestedTestCaseIds.size
        ? requestedTestCaseIds.has(tc.id)
        : tc.selected !== false)
      if (!selected.length) {
        return NextResponse.json({
          messages: [assistantText('I could not find the approved test cases for automation. Please go back and reselect them.')],
          nextStage: 'reviewing_tests',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [] },
        })
      }

      const selectedScripts = selectAutomationScripts(
        engine.automationScripts || [],
        engine.approvedFilePaths || [],
        selected.map((item) => item.id),
        engine.framework,
      )
      if (selectedScripts.length) {
        await persistGeneratedScripts(projectId, selectedScripts, workflowHeaders)
      }

      let workflow = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow`, {
        headers: workflowHeaders,
      })
      let files = selectedScripts.length
        ? previewFilesFromScripts(selectedScripts, engine.framework)
        : extractPreviewFiles(workflow)
      const requestedFilePaths = new Set(engine.approvedFilePaths || [])
      if (requestedFilePaths.size) {
        files = files.filter((file) => requestedFilePaths.has(file.path))
      }
      if (!files.length) {
        return NextResponse.json({
          messages: [assistantText('No automation preview files are available yet. I kept the workflow in the script review step.')],
          nextStage: 'reviewing_script',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [] },
          workflowProgress: await resolveWorkflowProgress(projectId, engine.workflowId, tenantId, workflow, workflowHeaders),
        })
      }
      if (engine.scriptEdit) {
        const scriptEdit = engine.scriptEdit
        workflow = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/generated-file`, {
          method: 'PATCH', headers: workflowHeaders,
          body: JSON.stringify({ file_path: scriptEdit.filePath, content: scriptEdit.content, included: true, approved: false }),
        })
        const mappedEditedScripts = mapScripts(workflow, selected, engine.platform || 'web')
        const cachedEditedScripts = (engine.automationScripts || []).map((script) =>
          script.filePath === scriptEdit.filePath
            ? { ...script, code: scriptEdit.content }
            : script)
        const editedScripts = mappedEditedScripts.length ? mappedEditedScripts : cachedEditedScripts
        return NextResponse.json({
          messages: [assistantText(`Saved ${scriptEdit.filePath}. Validation is now stale until you approve the scripts again.`), { id: makeId('scripts'), role: 'assistant', content: { type: 'script', text: 'Edited scripts ready for review.', scripts: editedScripts }, timestamp: new Date().toISOString() }],
          nextStage: 'reviewing_script',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [], selectedTestCaseIds: selected.map((item) => item.id), automationScripts: editedScripts, approvedFilePaths: editedScripts.map((script) => script.filePath).filter(Boolean), scriptEdit: undefined },
          workflowProgress: await resolveWorkflowProgress(projectId, engine.workflowId, tenantId, workflow, workflowHeaders),
        })
      }
      const approveRequested = /execute selected scripts|execute.*script|approve the script and run all tests|approve & execute|approve/i.test(text)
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
        const mappedRevisedScripts = mapScripts(workflow, selected, engine.platform || 'web')
        const revisedScripts = mappedRevisedScripts.length ? mappedRevisedScripts : selectedScripts
        return NextResponse.json({
          messages: [
            assistantText('I applied your latest script instructions in the AI-native backend. Review the revised automation preview below before executing it.'),
            { id: makeId('scripts'), role: 'assistant', content: { type: 'script', text: 'Revised scripts ready for review.', scripts: revisedScripts }, timestamp: new Date().toISOString() },
          ],
          nextStage: 'reviewing_script',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [], selectedTestCaseIds: selected.map((item) => item.id), automationScripts: revisedScripts, approvedFilePaths: revisedScripts.map((script) => script.filePath).filter(Boolean) },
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

      let progressOverride: WorkflowProgress | null = null
      let validated: CustomerWorkflow | null = null
      const durableBeforeValidation = await getDurableWorkflow(projectId, engine.workflowId, workflowHeaders)
      if (durableBeforeValidation?.next_permitted_actions?.includes('approve_code_review')) {
        const approved = await api<DurableWorkflow>(`/api/v1/projects/${projectId}/qa-workflows/${engine.workflowId}/actions/approve_code_review`, {
          method: 'POST',
          headers: workflowHeaders,
          body: JSON.stringify({
            reason: 'Approved generated automation scripts from the chat review.',
            inputs: { approved_file_paths: files.map((file) => file.path), selectedCount: selected.length },
          }),
        })
        progressOverride = progressFromDurable(approved)
      }

      if (!progressOverride) {
        validated = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/validate-code`, {
          method: 'POST',
          headers: workflowHeaders,
          body: JSON.stringify({ approved_file_paths: files.map((file) => file.path) }),
        })
      }

      if (validated && validated.validation?.status !== 'PASSED') {
        const errors = (validated.validation?.commands || []).filter((item) => item.exit_code !== 0).map((item) => item.stderr || item.stdout || item.command).filter(Boolean).join(' ')
        const mappedValidationScripts = mapScripts(validated, selected, engine.platform || 'web')
        const validationScripts = mappedValidationScripts.length ? mappedValidationScripts : selectedScripts
        return NextResponse.json({
          messages: [{ id: makeId('validation'), role: 'assistant', content: { type: 'validation_result', statusState: 'error', statusText: `Script validation failed.${errors ? ` ${errors}` : ''}` }, timestamp: new Date().toISOString() }, { id: makeId('scripts'), role: 'assistant', content: { type: 'script', text: 'Request changes, then validate again.', scripts: validationScripts }, timestamp: new Date().toISOString() }],
          nextStage: 'reviewing_script',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [], selectedTestCaseIds: selected.map((item) => item.id), approvedFilePaths: files.map((file) => file.path), automationScripts: validationScripts },
          workflowProgress: await resolveWorkflowProgress(projectId, engine.workflowId, tenantId, validated, workflowHeaders),
        })
      }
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

      let backendExecutionUnavailable = Boolean(pushWarning)
      if (!backendExecutionUnavailable) {
        await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/run-tests`, {
          method: 'POST',
          headers: workflowHeaders,
          body: JSON.stringify({ test_case_ids: selected.map((item) => item.id), run_api: false, run_ui: true, headed: true }),
        }).catch((error) => {
          if (error instanceof PlatformApiError && error.status === 409 && /push generated automation before execution/i.test(error.message)) {
            backendExecutionUnavailable = true
            return null
          }
          throw error
        })
      }

      if (backendExecutionUnavailable) {
        const executableScripts = selectedScripts.length
          ? selectedScripts
          : automationScriptsFromPreviewFiles(files, selected, engine.platform || 'web')
        const executionId = queueLocalHeadedExecution(executableScripts, new URL(request.url).origin)
        return NextResponse.json({
          messages: [
            assistantText('Git publishing was unavailable, so I started the selected scripts directly in headed Playwright mode. The browser window and live execution status are shown below.'),
            { id: makeId('live-execution'), role: 'assistant', content: { type: 'live_execution', executionId, executionTitle: `${executableScripts.length} selected script(s)` }, timestamp: new Date().toISOString() },
          ],
          nextStage: 'executing',
          patch: {
            projectId,
            workspaceId,
            workflowId: engine.workflowId,
            storyKey: engine.storyKey,
            testCases: engine.testCases || [],
            selectedTestCaseIds: selected.map((item) => item.id),
            approvedFilePaths: files.map((file) => file.path),
            automationScripts: executableScripts,
          },
          workflowProgress: progressOverride || await resolveWorkflowProgress(projectId, engine.workflowId, tenantId, workflow, workflowHeaders),
        })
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
          { id: makeId('status'), role: 'assistant', content: { type: 'workflow_status', statusState: 'success', statusText: 'Execution completed. Results are stored locally; publishing results to Jira is optional.' }, timestamp: new Date().toISOString() },
        ],
        nextStage: 'awaiting_publish',
        patch: {
          projectId,
          workspaceId,
          workflowId: engine.workflowId,
          storyKey: engine.storyKey,
          testCases: engine.testCases || [],
          selectedTestCaseIds: selected.map((item) => item.id),
          approvedFilePaths: files.map((file) => file.path),
          automationScripts: selectedScripts.length ? selectedScripts : engine.automationScripts || [],
        },
        workflowProgress: await resolveWorkflowProgress(projectId!, engine.workflowId!, tenantId!, finalWorkflow, workflowHeaders),
      })
    }

    if (stage === 'ready_for_execution') {
      const selected = (engine.testCases || []).filter((tc) => (engine.selectedTestCaseIds || []).includes(tc.id))
      await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/push-code`, { method: 'POST', headers: workflowHeaders, body: JSON.stringify({ approved_file_paths: engine.approvedFilePaths || [], excluded_file_paths: [], edited_files: {} }) })
      await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/run-tests`, { method: 'POST', headers: workflowHeaders, body: JSON.stringify({ test_case_ids: selected.map((item) => item.id), run_api: false, run_ui: true, headed: true }) })
      const finalWorkflow = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow`, { headers: workflowHeaders })
      const classifications = await api<any[]>(`/api/v1/projects/${projectId}/qa-workflows/${engine.workflowId}/classifications`, { headers: workflowHeaders }).catch(() => [])
      const executionResults = mapExecutionResults(finalWorkflow, selected, classifications)
      return NextResponse.json({
        messages: [assistantText('Headed execution finished. Review the evidence and choose whether to publish the result to Jira.'), { id: makeId('results'), role: 'assistant', content: { type: 'execution_results', text: 'Headed execution completed.', executionResults }, timestamp: new Date().toISOString() }, { id: makeId('publish'), role: 'assistant', content: { type: 'publish_decision', storyKey: engine.storyKey || undefined }, timestamp: new Date().toISOString() }],
        nextStage: 'awaiting_publish',
        patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [], selectedTestCaseIds: selected.map((item) => item.id), approvedFilePaths: engine.approvedFilePaths || [] },
        workflowProgress: await resolveWorkflowProgress(projectId, engine.workflowId, tenantId, finalWorkflow, workflowHeaders),
      })
    }

    if (stage === 'awaiting_publish') {
      const publishRequested = /update jira|publish.*jira|jira.*update/i.test(text)
      if (/keep.*local|store.*local/i.test(text)) {
        return NextResponse.json({
          messages: [assistantText('Execution results were kept in QA Automation and the workflow is complete.'), { id: makeId('status'), role: 'assistant', content: { type: 'workflow_status', statusState: 'success', statusText: 'Workflow completed without publishing results to Jira.' }, timestamp: new Date().toISOString() }],
          nextStage: 'complete',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [], automationScripts: engine.automationScripts || [] },
        })
      }
      if (!publishRequested) {
        return NextResponse.json({
          messages: [assistantText('Execution results are stored locally. Share another Jira key to start a new workflow, or ask to update Jira when you are ready.')],
          nextStage: 'awaiting_publish',
          patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [] },
        })
      }
      const selected = (engine.testCases || []).filter((tc) => (engine.selectedTestCaseIds || []).includes(tc.id) || tc.selected !== false)
      await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/preview-jira-update`, {
        method: 'POST',
        headers: workflowHeaders,
        body: JSON.stringify({ test_case_ids: selected.map((item) => item.id), run_api: true, run_ui: true }),
      })
      const updated = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/update-jira`, {
        method: 'POST',
        headers: workflowHeaders,
        body: JSON.stringify({ test_case_ids: selected.map((item) => item.id), run_api: true, run_ui: true }),
      })
      return NextResponse.json({
        messages: [
          assistantText(`Execution results were published to Jira for ${engine.storyKey || 'the story'}.`),
          { id: makeId('status'), role: 'assistant', content: { type: 'workflow_status', statusState: 'success', statusText: 'Workflow completed and Jira was updated.' }, timestamp: new Date().toISOString() },
        ],
        nextStage: 'complete',
        patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [] },
        workflowProgress: await resolveWorkflowProgress(projectId, engine.workflowId, tenantId, updated, workflowHeaders),
      })
    }

    return NextResponse.json({
      messages: [assistantText('The workflow is ready. Continue from the latest visible step in the chat.')],
      nextStage: stage,
      patch: { projectId, workspaceId, workflowId: engine.workflowId, storyKey: engine.storyKey, testCases: engine.testCases || [] },
    })
  } catch (error: any) {
    return NextResponse.json({
      messages: [assistantText(readableError(error) || 'Unable to continue the AI-native workflow right now.')],
      nextStage: recoveryStage,
      patch: recoveryPatch,
    }, { status: 200 })
  }
}

async function startStoryWorkflow({
  issueKey,
  jira,
  projectId,
  resetFromStoryKey,
  resetFromWorkflowId,
  tenantId,
  testCount,
  workflowHeaders,
  workspaceId,
}: {
  issueKey: string
  jira?: TurnRequest['jira']
  projectId: string
  resetFromStoryKey?: string | null
  resetFromWorkflowId?: string | null
  tenantId: string
  testCount?: number
  workflowHeaders: HeadersInit
  workspaceId: string
}) {
  if (resetFromWorkflowId) {
    await resetPreviousWorkflow(projectId, resetFromWorkflowId, workflowHeaders)
  }

  const directStory = await fetchStoryDetail(issueKey, workflowHeaders, jira).catch(() => null)
  if (directStory && directStory.key !== issueKey) {
    return mismatchedStoryResponse(issueKey, directStory.key, projectId, workspaceId)
  }

  const imported = await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/import-story`, {
    method: 'POST',
    headers: workflowHeaders,
    body: JSON.stringify({
      issue_key: issueKey,
      title: directStory?.title,
      description: directStory?.description,
      acceptance_criteria: directStory?.acceptanceCriteria || [],
      requested_issue_key: issueKey,
      force_new_workflow: Boolean(resetFromStoryKey || resetFromWorkflowId),
      reset_workflow_id: resetFromWorkflowId || undefined,
      reset_story_key: resetFromStoryKey || undefined,
    }),
  })

  const workflowId = imported.workflow?.workflow_id || null
  const story = directStory || pickImportedStory(imported, issueKey)
  if (story.key !== issueKey) {
    return mismatchedStoryResponse(issueKey, story.key, projectId, workspaceId)
  }
  const linkedCases = await fetchLinkedTestCases(story.key, workflowHeaders, jira).catch(() => [])
  const resetText = resetFromStoryKey && resetFromStoryKey !== story.key ? `Started a new workflow for ${story.key}, replacing the in-progress ${resetFromStoryKey} context.` : `Started a workflow for ${story.key}.`
  const linkedMessage = linkedCases.length > 0
    ? assistantText(`${resetText} Jira validation succeeded. I also found ${linkedCases.length} existing linked test case(s) for ${story.key}.`)
    : assistantText(`${resetText} Jira validation succeeded; review the story before generating test cases.`)
  const messages: Message[] = [
    linkedMessage,
    { id: makeId('story-review'), role: 'assistant', content: { type: 'story_review', jiraStory: story }, timestamp: new Date() },
  ]
  if (linkedCases.length > 0) {
    messages.push({
      id: makeId('cases'),
      role: 'assistant',
      content: { type: 'test_cases', text: 'Fetched existing linked test cases from Jira. You can automate them directly or request modifications.', testCases: linkedCases },
      timestamp: new Date(),
    })
  }

  return NextResponse.json({
    messages,
    nextStage: linkedCases.length > 0 ? 'reviewing_tests' : 'reviewing_story',
    patch: {
      projectId,
      workspaceId,
      workflowId,
      resetFromWorkflowId: undefined,
      storyKey: story.key,
      resetFromStoryKey: undefined,
      storyDraft: story,
      testCases: linkedCases,
      selectedTestCaseIds: selectedIds(linkedCases),
      testConfig: { categories: ['Positive', 'Negative', 'Boundary'], count: clampCount(testCount ?? 6) },
      approvedFilePaths: [],
      automationScripts: [],
    },
    workflowProgress: markJiraIntakeComplete(await resolveWorkflowProgress(projectId, workflowId, tenantId, imported, workflowHeaders)),
  })
}

async function fetchTestCases(projectId: string, workflowId: string, workflowHeaders: HeadersInit) {
  const response = await api<TestCaseList>(`/api/v1/projects/${projectId}/qa-workflows/${workflowId}/test-cases?page=1&page_size=50`, {
    headers: workflowHeaders,
  })
  return (response.items || []).filter((item) => !['REJECTED', 'SUPERSEDED'].includes(String(item.review_status || '').toUpperCase())).map(mapTestCase)
}

async function getDurableWorkflow(projectId: string, workflowId: string | null | undefined, workflowHeaders: HeadersInit) {
  if (!workflowId) return null
  return api<DurableWorkflow>(`/api/v1/projects/${projectId}/qa-workflows/${workflowId}`, {
    headers: workflowHeaders,
  }).catch(() => null)
}

async function resetPreviousWorkflow(projectId: string, workflowId: string, workflowHeaders: HeadersInit) {
  await api(`/api/v1/projects/${projectId}/qa-workflows/${workflowId}/actions/cancel_workflow`, {
    method: 'POST',
    headers: workflowHeaders,
    body: JSON.stringify({ reason: 'Starting a different Jira story from the chat.' }),
  }).catch(() => null)
}

async function fetchStoryDetail(issueKey: string, workflowHeaders: HeadersInit, jira?: TurnRequest['jira']) {
  if (!jira) return null
  const story = await backendAiJson<StoryDetail>('/stories/detail', {
    method: 'POST',
    headers: workflowHeaders,
    body: JSON.stringify({ story_key: issueKey, jira }),
  })
  return mapStory({ ...story, issue_key: story.issue_key || story.key || issueKey })
}

function mismatchedStoryResponse(issueKey: string, returnedKey: string, projectId: string, workspaceId: string) {
  return NextResponse.json({
    messages: [assistantText(`I asked Jira for ${issueKey}, but the backend returned ${returnedKey}. I stopped here so the wrong story is not shown. Please verify the Jira connection project key and backend Jira lookup for ${issueKey}.`)],
    nextStage: 'awaiting_jira',
    patch: {
      projectId,
      workspaceId,
      workflowId: null,
      resetFromWorkflowId: undefined,
      storyKey: null,
      resetFromStoryKey: undefined,
      storyDraft: null,
      testCases: [],
      selectedTestCaseIds: [],
      approvedFilePaths: [],
      automationScripts: [],
    },
  })
}

function pickImportedStory(workflow: CustomerWorkflow, issueKey: string) {
  const candidates = [workflow.selected_story, workflow.source_story].filter(Boolean)
  const matching = candidates.find((candidate) => mapStory(candidate).key === issueKey)
  return mapStory(matching || candidates[0] || { issue_key: issueKey })
}

async function fetchLinkedTestCases(storyKey: string, workflowHeaders: HeadersInit, jira?: TurnRequest['jira']) {
  const response = await backendAiJson<LinkedCasesResponse>('/testcases/linked', {
    method: 'POST',
    headers: workflowHeaders,
    body: JSON.stringify({ story_keys: [storyKey], manual_urls: {}, ...(jira ? { jira } : {}) }),
  })
  return (response.existing_cases || []).map((item) => mapLinkedTestCase(item, storyKey))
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
    throw new PlatformApiError(formatErrorValue(payload?.detail || payload?.error || `Platform request failed (${response.status})`), response.status)
  }
  return payload as T
}

function readableError(error: any) {
  const raw = error?.message || error?.detail || error?.error
  return formatErrorValue(raw)
}

function formatErrorValue(value: unknown) {
  if (!value) return ''
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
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

function markJiraIntakeComplete(progress: WorkflowProgress): WorkflowProgress {
  return {
    ...progress,
    percent: Math.max(progress.percent, 18),
    steps: progress.steps.map((step) => (
      ['DRAFT', 'ISSUE_FETCHING', 'ISSUE_FETCHED'].includes(step.id.toUpperCase())
        ? { ...step, status: 'completed' as const }
        : step
    )),
  }
}

function parseStrictIssueKey(text: string) {
  const value = text.trim().toUpperCase()
  return /^[A-Z][A-Z0-9]+-[1-9][0-9]*$/.test(value) ? value : null
}

function invalidIssueKeyResponse() {
  return NextResponse.json({
    detail: 'Enter only the exact Jira story ID, for example TA-1 or TA-3. Do not include extra text, and do not use padded IDs like TA-01 or TA-001.',
  }, { status: 400 })
}

function clampCount(value: number) {
  return Math.max(1, Math.min(50, value || 6))
}

function normalizeTestConfig(config: TestCaseConfig | undefined, text: string): TestCaseConfig {
  const countFromText = text.match(/\b(\d{1,2})\b/)?.[1]
  return {
    categories: config?.categories?.length ? config.categories : ['Positive', 'Negative', 'Boundary'],
    count: clampCount(config?.count ?? Number(countFromText || 6)),
  }
}

function backendCategories(categories: string[]) {
  const normalized = categories.length ? categories : ['Positive', 'Negative', 'Boundary']
  return normalized.map((category) => category === 'E2E' ? 'End-to-End' : category)
}

function frameworkLabel(framework: AutomationFramework | undefined) {
  return framework === 'typescript-playwright' ? 'TypeScript + Playwright Test' : 'Pytest + Playwright'
}

function testConfigMessage(storyKey: string, config?: TestCaseConfig): Message {
  const normalized = normalizeTestConfig(config, '')
  return {
    id: makeId('test-config'),
    role: 'assistant',
    content: {
      type: 'test_config',
      text: `Configure test generation for ${storyKey}.`,
      testConfig: normalized,
    },
    timestamp: new Date(),
  }
}

function isTestcaseReviewIntent(text: string, engine: NonNullable<TurnRequest['engine']>) {
  if (!engine.workflowId || !engine.testCases?.length) return false
  return /approve|automate|upload\b.*\bjira|\bjira\b.*\bupload|modify|regenerate|refine/i.test(text)
}

function isAddTestCaseIntent(text: string) {
  return /\b(add|create|include)\b[\s\S]*\btest\s*case\b|\btest\s*case\b[\s\S]*\b(add|create|include)\b/i.test(text)
}

function testCaseFromChat(text: string, storyKey?: string | null) {
  const normalized = text.replace(/\s+/g, ' ').trim()
  const expectedMatch = normalized.match(/(?:expected\s*(?:result|outcome)|should\s+result\s+in)\s*:\s*([^;]+)/i)
  const descriptionMatch = normalized.match(/description\s*:\s*([^;]+)/i)
  const stepsMatch = normalized.match(/steps?\s*:\s*([^;]+)/i)
  const titleSource = normalized
    .replace(/^(please\s+)?(add|create|include)\s+(a|an|one)?\s*/i, '')
    .replace(/^test\s*case\s*(for|to|that)?\s*/i, '')
    .split(/;|description\s*:|expected\s*(?:result|outcome)\s*:|steps?\s*:/i)[0]
    .trim()
  const title = titleSource || `Additional coverage for ${storyKey || 'the Jira story'}`
  const expected = expectedMatch?.[1]?.trim() || `The behavior satisfies ${storyKey || 'the validated Jira story'} without unexpected side effects.`
  const stepActions = stepsMatch?.[1]?.split(/\s*(?:\||,|->)\s*/).filter(Boolean) || []
  const lowered = normalized.toLowerCase()
  const testType = lowered.includes('e2e') || lowered.includes('end to end') ? 'E2E' : lowered.includes('regression') ? 'Regression' : lowered.includes('boundary') ? 'Boundary' : lowered.includes('negative') ? 'Negative' : 'Functional'
  const priority = lowered.includes('high priority') ? 'High' : lowered.includes('low priority') ? 'Low' : 'Medium'
  return {
    title: title.slice(0, 500),
    description: (descriptionMatch?.[1]?.trim() || normalized).slice(0, 4000),
    overall_expected_result: expected.slice(0, 4000),
    priority,
    test_type: testType,
    automation_candidate: true,
    steps: stepActions.map((action, index) => ({ index: index + 1, action, expected_result: index === stepActions.length - 1 ? expected : 'The step completes successfully.' })),
  }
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
  const jiraKey = item.jira_issue_key || item.external_jira_id || item.jira_key || null
  const sourceStoryKey = item.source_jira_issue_key || item.requirement_id || item.metadata?.source_jira_issue_key || null
  const source = item.source === 'jira' || item.existing === true || (jiraKey && item.test_case_id === jiraKey) ? 'jira' : 'generated'
  return {
    id: item.test_case_id || item.testcase_id || item.jira_issue_key || item.requirement_id,
    rowVersion: item.version || 1,
    source,
    sourceStoryKey,
    jiraKey,
    jiraSyncStatus: item.jira_sync_status || (jiraKey ? 'SYNCED' : 'NOT_UPLOADED'),
    jiraIssueUrl: item.jira_issue_url || null,
    syncError: item.jira_last_error || item.sync_error || null,
    title: item.title || item.test_case_id || 'Generated test case',
    description: item.description || item.preconditions || 'Generated from the imported requirement.',
    steps,
    expectedResult: item.overall_expected_result || item.expected_result || 'Expected behavior should match the requirement.',
    priority: normalizeTestCasePriority(item.priority),
    existing: source === 'jira',
    selected: true,
  }
}

function mapLinkedTestCase(item: any, storyKey: string): TestCase {
  const jiraKey = firstString(item.jira_issue_key, item.external_jira_id, item.jira_key, item.jiraKey, item.key, item.xray_key, item.xrayKey)
  const extracted = item.extracted_context || {}
  const rawSteps = Array.isArray(item.steps)
    ? item.steps
    : Array.isArray(extracted.steps)
      ? extracted.steps
      : []
  return {
    id: firstString(item.test_case_id, item.testcase_id, item.id, jiraKey) || `linked-${storyKey}-${Date.now()}`,
    rowVersion: item.version || 1,
    source: 'jira',
    sourceStoryKey: firstString(item.source_jira_issue_key, item.story_key, item.storyKey, item.requirement_id, storyKey),
    jiraKey,
    jiraSyncStatus: 'SYNCED',
    jiraIssueUrl: item.jira_issue_url || item.url || null,
    syncError: item.sync_error || item.jira_last_error || null,
    title: firstString(item.title, item.name, item.summary, jiraKey) || 'Linked Jira test case',
    description: firstString(item.description, item.details, extracted.description) || 'Fetched from Jira as an existing linked test case.',
    steps: rawSteps.map((step: any) => {
      if (typeof step === 'string') return step
      if (step && typeof step === 'object') return String(step.action || step.step || step.description || 'Complete this test step.')
      return String(step || 'Complete this test step.')
    }),
    expectedResult: firstString(item.overall_expected_result, item.expected_result, extracted.expected_result, extracted.expected_results?.[0]) || 'Expected behavior should match the linked Jira test case.',
    priority: normalizeTestCasePriority(item.priority),
    existing: true,
    selected: true,
  }
}

function firstString(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}

function uploadSummaryText(workflow: CustomerWorkflow) {
  const summary = workflow.testcase_summary || {}
  const upload = workflow.jira_upload_summary || {}
  const uploaded = Number(upload.total || summary.uploaded || 0)
  const failed = Number(upload.failed_count || summary.failed || 0)
  const created = Number(upload.created_count || upload.created || 0)
  const updated = Number(upload.updated_count || upload.updated || 0)
  const keys = Array.isArray(upload.jira_keys) ? upload.jira_keys.filter(Boolean).join(', ') : ''
  const counts = [`${uploaded} uploaded`, `${created} created`, `${updated} updated`]
  if (failed) counts.push(`${failed} failed`)
  return `Approved test cases were uploaded to Jira (${counts.join(', ')}${keys ? `: ${keys}` : ''}). Automation preview is ready for review.`
}

function mergeUploadedJiraKeys(refreshed: TestCase[], selected: TestCase[], workflow: CustomerWorkflow) {
  const upload = workflow.jira_upload_summary || {}
  const jiraKeys = Array.isArray(upload.jira_keys) ? upload.jira_keys.filter(Boolean).map(String) : []
  const selectedById = new Map(selected.map((item) => [item.id, item]))

  return refreshed.map((item, index) => {
    if (item.jiraKey) return item
    const selectedCase = selectedById.get(item.id)
    const jiraKey = selectedCase?.jiraKey || jiraKeys[index] || null
    if (!jiraKey) return item
    return {
      ...item,
      jiraKey,
      jiraSyncStatus: 'SYNCED' as const,
      source: item.source || 'generated',
    }
  })
}

function preserveUploadedState(refreshed: TestCase[], previous: TestCase[]) {
  const previousById = new Map(previous.map((item) => [item.id, item]))
  return refreshed.map((item) => {
    const previousItem = previousById.get(item.id)
    if (item.jiraKey || !previousItem?.jiraKey) return item
    return {
      ...item,
      jiraKey: previousItem.jiraKey,
      jiraSyncStatus: previousItem.jiraSyncStatus || 'SYNCED',
      jiraIssueUrl: previousItem.jiraIssueUrl || item.jiraIssueUrl,
    }
  })
}

function mapScripts(workflow: CustomerWorkflow, cases: TestCase[], platform: TestPlatform): AutomationScript[] {
  const files = extractPreviewFiles(workflow)
  return files.map((file) => {
    const match = cases.find((item) => item.id === file.testcase_id || item.jiraKey === file.jira_testcase_key)
    return {
      filePath: file.path,
      testCaseId: match?.id || file.testcase_id || file.path,
      testCaseTitle: match?.title || file.path,
      code: forceHeadedAutomationSource(file.edited_content || file.content || '// No code returned by automation preview.'),
      language: 'playwright',
      platform,
      healed: false,
    }
  })
}

async function generateScriptsFallback(
  cases: TestCase[],
  engine: NonNullable<TurnRequest['engine']>,
  workflowHeaders: HeadersInit,
): Promise<AutomationScript[]> {
  const language = engine.framework === 'typescript-playwright' ? 'playwright-typescript' : 'playwright-python'
  const response = await backendAiJson<GeneratedScriptResponse[]>('/scripts/generate', {
    method: 'POST',
    headers: workflowHeaders,
    body: JSON.stringify({
      test_cases: cases.map(toScriptGeneratorTestCase),
      platform: 'web',
      language,
      story_keys: engine.storyKey ? [engine.storyKey] : [],
      user_instruction: `Generate executable ${frameworkLabel(engine.framework)} automation scripts for the selected test cases. Use headed-compatible Playwright flow and include clear assertions.`,
      existing_scripts: [],
    }),
  })

  return (Array.isArray(response) ? response : []).map((item, index) => {
    const match = cases.find((testCase) => testCase.id === item.test_case_id) || cases[index]
    const filePath = item.file_name || scriptFileName(match?.id || item.test_case_id || `generated-${index + 1}`, engine.framework)
    return {
      filePath,
      testCaseId: match?.id || item.test_case_id || `generated-${index + 1}`,
      testCaseTitle: match?.title || item.test_case_id || filePath,
      code: forceHeadedAutomationSource(item.code || '# No code returned by script generator.'),
      language: 'playwright' as const,
      platform: 'web' as const,
      healed: false,
    }
  }).filter((script) => script.code && !script.code.includes('No code returned'))
}

async function persistGeneratedScripts(
  projectId: string,
  scripts: AutomationScript[],
  workflowHeaders: HeadersInit,
) {
  for (const script of scripts) {
    await api<CustomerWorkflow>(`/api/v1/projects/${projectId}/jira/customer-workflow/generated-file`, {
      method: 'PATCH',
      headers: workflowHeaders,
      body: JSON.stringify({
        file_path: script.filePath || scriptFileName(script.testCaseId, 'pytest-playwright'),
        content: forceHeadedAutomationSource(script.code),
        test_case_id: script.testCaseId,
        test_case_title: script.testCaseTitle,
        language: script.language,
        platform: script.platform,
        included: true,
        approved: false,
      }),
    })
  }
}

function selectAutomationScripts(
  scripts: AutomationScript[],
  approvedFilePaths: string[],
  selectedTestCaseIds: string[],
  framework: AutomationFramework | undefined,
) {
  const requestedPaths = new Set(approvedFilePaths)
  const requestedIds = new Set(selectedTestCaseIds)

  return scripts
    .map((script, index) => {
      const testCaseId = script.testCaseId || `generated-${index + 1}`
      return {
        ...script,
        filePath: script.filePath || scriptFileName(testCaseId, framework),
        testCaseId,
      }
    })
    .filter((script) => script.code?.trim())
    .filter((script) => !requestedPaths.size || requestedPaths.has(script.filePath || ''))
    .filter((script) => !requestedIds.size || requestedIds.has(script.testCaseId))
}

function previewFilesFromScripts(scripts: AutomationScript[], framework: AutomationFramework | undefined) {
  return scripts.map((script) => ({
    path: script.filePath || scriptFileName(script.testCaseId, framework),
    content: forceHeadedAutomationSource(script.code),
    edited_content: undefined,
    testcase_id: script.testCaseId,
  }))
}

function automationScriptsFromPreviewFiles(files: any[], cases: TestCase[], platform: TestPlatform): AutomationScript[] {
  return files.map((file, index) => {
    const testCase = cases.find((item) => item.id === file.testcase_id) || cases[index]
    return {
      filePath: file.path,
      testCaseId: testCase?.id || file.testcase_id || `generated-${index + 1}`,
      testCaseTitle: testCase?.title || file.path || `Generated script ${index + 1}`,
      code: forceHeadedAutomationSource(file.edited_content || file.content || ''),
      language: 'playwright' as const,
      platform,
      healed: false,
    }
  }).filter((script) => script.code.trim())
}

function queueLocalHeadedExecution(scripts: AutomationScript[], appOrigin: string) {
  if (!scripts.length) {
    throw new Error('No selected script code is available for headed execution.')
  }

  const executionId = `exec-chat-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`
  const runnable: RunnableScript[] = scripts.map((script) => ({
    id: script.testCaseId,
    testCaseId: script.testCaseId,
    fileName: script.filePath,
    code: script.code,
    language: script.filePath?.toLowerCase().endsWith('.py') ? 'playwright-python' : 'playwright-typescript',
  }))
  createExecution({
    execution_id: executionId,
    status: 'queued',
    started_at: new Date().toISOString(),
    environment: 'local',
    browser: 'headed-chrome',
    scripts: runnable.map((script) => ({ script_id: script.id, test_case_id: script.testCaseId, status: 'queued' })),
    logs: ['Execution accepted. Launching the selected scripts in headed Playwright mode.'],
    latest_frame_base64: null,
    screenshots: [],
    report_context: {
      stories: [],
      test_cases: scripts.map((script) => ({ id: script.testCaseId, title: script.testCaseTitle })),
      platform: scripts[0]?.platform || 'web',
      language: runnable[0]?.language || 'playwright',
      environment: 'local',
    },
  })
  void runPlaywrightExecution(executionId, runnable, appOrigin, { headed: true }).catch((error) => {
    const message = error instanceof Error ? error.message : String(error)
    appendLog(executionId, `Execution failed to start: ${message}`)
    updateExecution(executionId, { status: 'failed' })
  })
  return executionId
}

function forceHeadedAutomationSource(code: string) {
  return code
    .replace(/headless\s*=\s*True/g, 'headless=False')
    .replace(/headless\s*=\s*true/g, 'headless=false')
    .replace(/headless\s*:\s*true/g, 'headless: false')
}

function toScriptGeneratorTestCase(testCase: TestCase) {
  return {
    id: testCase.id,
    test_case_id: testCase.id,
    jira_issue_key: testCase.jiraKey || undefined,
    title: testCase.title,
    description: testCase.description,
    steps: testCase.steps.map((step, index) => ({ index: index + 1, action: step, expected_result: index === testCase.steps.length - 1 ? testCase.expectedResult : 'Step completes successfully.' })),
    expected_result: testCase.expectedResult,
    overall_expected_result: testCase.expectedResult,
    priority: testCase.priority,
    source_jira_issue_key: testCase.sourceStoryKey || undefined,
  }
}

function scriptFileName(testCaseId: string, framework: AutomationFramework | undefined) {
  const safeId = testCaseId.replace(/[^a-z0-9_-]+/gi, '_').toLowerCase()
  return framework === 'typescript-playwright' ? `tests/${safeId}.spec.ts` : `tests/${safeId}_test.py`
}

function extractPreviewFiles(workflow: CustomerWorkflow) {
  const summary = workflow.automation_summary || {}
  const files = summary.files || summary.generated_files || summary.preview_files || summary.edited_files || summary.artifacts || []
  if (Array.isArray(files)) return files.flatMap((file, index) => extractPreviewFileCandidates(file, `generated-script-${index + 1}.spec.ts`))
  if (files && typeof files === 'object') {
    return Object.entries(files).flatMap(([path, value]) => extractPreviewFileCandidates({ ...(typeof value === 'object' && value ? value : { content: value }), path }, path))
  }
  return extractPreviewFileCandidates(workflow, 'generated-script.spec.ts')
}

function extractPreviewFileCandidates(value: unknown, fallbackPath: string): any[] {
  const seen = new Set<unknown>()
  const found: any[] = []

  const visit = (node: unknown, pathHint: string) => {
    if (!node || seen.has(node)) return
    if (typeof node === 'string') {
      if (looksLikeCode(node)) found.push(normalizePreviewFile({ path: pathHint, content: node }))
      return
    }
    if (typeof node !== 'object') return
    seen.add(node)

    if (Array.isArray(node)) {
      node.forEach((item, index) => visit(item, pathHint.replace(/(\.[^.]+)?$/, `-${index + 1}$1`)))
      return
    }

    const record = node as Record<string, unknown>
    const normalized = normalizePreviewFile(record)
    if (normalized.path && (normalized.content || normalized.edited_content)) {
      found.push(normalized)
    } else if (normalized.content || normalized.edited_content) {
      found.push({ ...normalized, path: pathHint })
    }

    for (const [key, child] of Object.entries(record)) {
      if (['content', 'code', 'source', 'script', 'edited_content', 'editedContent'].includes(key)) continue
      const childPath = key.includes('.') || key.includes('/') || key.includes('\\') ? key : pathHint
      visit(child, childPath)
    }
  }

  visit(value, fallbackPath)
  return dedupePreviewFiles(found)
}

function normalizePreviewFile(file: any) {
  const path = firstString(file?.path, file?.file_path, file?.filename, file?.name) || ''
  return {
    ...file,
    path,
    content: firstString(file?.content, file?.code, file?.source, file?.script) || file?.content || '',
    edited_content: firstString(file?.edited_content, file?.editedContent),
    testcase_id: firstString(file?.testcase_id, file?.test_case_id, file?.testCaseId, file?.platform_testcase_id),
    jira_testcase_key: firstString(file?.jira_testcase_key, file?.jiraKey, file?.jira_issue_key),
  }
}

function dedupePreviewFiles(files: any[]) {
  const byPath = new Map<string, any>()
  files.forEach((file, index) => {
    const path = file.path || `generated-script-${index + 1}.spec.ts`
    const content = file.edited_content || file.content || ''
    if (!content) return
    if (!byPath.has(path) || content.length > String(byPath.get(path).edited_content || byPath.get(path).content || '').length) {
      byPath.set(path, { ...file, path })
    }
  })
  return Array.from(byPath.values())
}

function looksLikeCode(value: string) {
  return /\b(test|expect|page|locator|describe|async|def|pytest|playwright)\b/.test(value) && value.includes('\n')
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
