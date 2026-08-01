# Issue Draft

Title: Integrate QA-Automation frontend chat workbench with AI-native Test Engineering Platform backend

## Summary

Replace the current local `backend_ai /agent/turn` chat flow in the QA-Automation frontend with the workflow-driven backend in `AI-native-Test-Engineering-Platform/backend`, while preserving the user-facing QA workbench experience and aligning it to the enterprise workflow defined in:

- `docs/00_Master/04_QA_Workflow_Visual_Map.md`
- `docs/00_Master/03_Enterprise_Big_Picture_Blueprint.md`
- `docs/30_UI/02_Chat_Workbench_and_Information_Architecture.md`

This work should cover both:

1. frontend integration to already-available AI-native APIs, and
2. backend API development for missing chat/session/message capabilities that the frontend needs but the AI-native backend does not yet expose.

## Why

The current frontend chat workbench is still coupled to a local custom backend endpoint:

- `backend_ai/main.py`
- `POST /agent/turn`

That flow is useful for demoing, but it is not aligned with the enterprise backend architecture, tenant-scoped workflow model, or durable QA workflow APIs in the AI-native platform.

We need the frontend to use the AI-native backend as the system of truth for:

- Jira story import / requirement context
- testcase generation and review workflow
- Jira upload
- automation generation / preview / validation / push
- execution and result progression
- reporting / audit / workflow status

## Product / workflow alignment

Per `04_QA_Workflow_Visual_Map.md`, the user-visible chain must stay explicit:

`Jira -> Requirement -> Testcases -> Jira Upload -> Automation -> Review -> Execution -> Healing Loop -> Git -> Report`

Per `02_Chat_Workbench_and_Information_Architecture.md`, the chat workbench is not just a textbox; it is the orchestration surface for:

- Insert Jira ID
- Fetch Issue Details
- Generated Testcase Grid
- Automation Actions
- Commit History Panel

Therefore the integration must support both:

- conversational UX in the frontend, and
- durable workflow state / auditable progression in the backend.

## Current frontend state

Current frontend chat experience is driven by:

- `components/chat/ChatInterface.tsx`
- `app/api/agent/turn/route.ts`
- local fallback backend: `backend_ai/main.py`

The frontend currently expects a conversational response shape like:

- `messages[]`
- `nextStage`
- `patch`

The frontend is also stage-driven with custom states like:

- `awaiting_jira`
- `confirming_url`
- `choosing_platform`
- `awaiting_test_count`
- `reviewing_tests`
- `reviewing_script`

This does not yet match the AI-native backend’s workflow model.

## Existing AI-native backend APIs we can integrate now

The AI-native backend already exposes useful workflow-oriented APIs in:

### Integration workbench

- `GET /api/v1/projects/{project_id}/jira/workspace`
- `GET /api/v1/projects/{project_id}/jira/customer-workflow`
- `POST /api/v1/projects/{project_id}/jira/customer-workflow/search`
- `POST /api/v1/projects/{project_id}/jira/customer-workflow/import-story`
- `POST /api/v1/projects/{project_id}/jira/customer-workflow/generate-testcases`
- `POST /api/v1/projects/{project_id}/jira/customer-workflow/approve-testcases`
- `POST /api/v1/projects/{project_id}/jira/customer-workflow/reject-testcases`
- `POST /api/v1/projects/{project_id}/jira/customer-workflow/regenerate-testcases`
- `POST /api/v1/projects/{project_id}/jira/customer-workflow/upload-testcases`
- `POST /api/v1/projects/{project_id}/jira/customer-workflow/retry-upload`
- `POST /api/v1/projects/{project_id}/jira/customer-workflow/automation-preview`
- `POST /api/v1/projects/{project_id}/jira/customer-workflow/validate-code`
- `POST /api/v1/projects/{project_id}/jira/customer-workflow/push-code`
- `POST /api/v1/projects/{project_id}/jira/customer-workflow/run-tests`
- `POST /api/v1/projects/{project_id}/jira/customer-workflow/preview-jira-update`
- `POST /api/v1/projects/{project_id}/jira/customer-workflow/update-jira`

### QA workflow state machine

- `POST /api/v1/projects/{project_id}/qa-workflows`
- `GET /api/v1/projects/{project_id}/qa-workflows`
- `GET /api/v1/projects/{project_id}/qa-workflows/{workflow_id}`
- `POST /api/v1/projects/{project_id}/qa-workflows/{workflow_id}/actions/{action}`
- `GET /api/v1/projects/{project_id}/qa-workflows/{workflow_id}/test-cases`
- `GET /api/v1/projects/{project_id}/qa-workflows/{workflow_id}/test-cases/{test_case_id}`
- `POST /api/v1/projects/{project_id}/qa-workflows/{workflow_id}/reports`
- `GET /api/v1/projects/{project_id}/qa-workflows/{workflow_id}/reports`
- operational monitoring endpoints under `/operations/*`

### Supporting APIs

- connectors / Jira / GitHub mappings in `integration_workbench.py`
- orchestrator workflow APIs in `orchestrator.py`
- QE resource APIs in `qe_resources.py`
- publishing endpoints for Jira / GitHub result publishing

## Gaps / missing backend capabilities

The AI-native backend appears workflow-rich, but it does **not** yet expose a true frontend-facing chat/session/message API that maps naturally to the current chat UI.

We likely need to add a dedicated chat workbench API layer, for example:

### 1. Chat session / conversation APIs

- create conversation/session
- list conversations for current tenant/project
- get one conversation
- persist message history
- restore workbench state after refresh/navigation

Suggested endpoints:

- `POST /api/v1/projects/{project_id}/chat-workbench/conversations`
- `GET /api/v1/projects/{project_id}/chat-workbench/conversations`
- `GET /api/v1/projects/{project_id}/chat-workbench/conversations/{conversation_id}`

### 2. Message turn API

A backend endpoint that accepts one user input and returns:

- assistant messages
- updated workflow stage
- next actions
- visible workflow state
- related artifacts (story, testcase grid, automation preview, execution summary, report links)

Suggested endpoint:

- `POST /api/v1/projects/{project_id}/chat-workbench/conversations/{conversation_id}/turns`

### 3. Streaming / progress API

The docs explicitly require that no AI action should feel invisible and every long-running action needs visible progress.

We likely need one of:

- SSE stream
- websocket stream
- pollable event feed

Suggested options:

- `GET /api/v1/projects/{project_id}/chat-workbench/conversations/{conversation_id}/events`
- or SSE stream equivalent

### 4. Unified frontend payload contract

We need a normalized response contract for the frontend message renderer so the backend can return:

- plain assistant text
- status update cards
- selectable testcase grid payloads
- automation preview payloads
- execution progress payloads
- report / evidence payloads

### 5. Commit history panel API

The docs call out a commit history panel, but we need to verify whether there is already a clean read API for frontend use. If not, add it.

Suggested endpoint:

- `GET /api/v1/projects/{project_id}/chat-workbench/conversations/{conversation_id}/commits`

### 6. Cancellation / retry / resume

Long-running AI workflow actions should support:

- cancel
- retry
- resume / continue

This may reuse orchestrator/job APIs, but the frontend needs a stable chat-workbench-facing abstraction.

## Proposed implementation plan

### Phase 1 — discovery + contract definition

- Map current frontend chat states and payloads from `components/chat/ChatInterface.tsx`
- Map equivalent AI-native workflow states and response objects
- Decide whether the frontend should:
  - integrate directly to `integration_workbench` + `qa_workflow` endpoints, or
  - use a new dedicated `chat-workbench` backend facade
- Define a frontend-safe response contract for messages, cards, workflow progress, errors, and actions

### Phase 2 — backend adapter / missing APIs

- Add missing chat workbench conversation endpoints
- Add turn/message endpoint
- Add streamed or pollable progress feed
- Add durable message/workflow state persistence
- Expose commit/report summary reads if not already available in a frontend-friendly way
- Keep tenant / organization / workspace / project scope mandatory on all flows

### Phase 3 — frontend integration

- Replace calls to:
  - `POST /agent/turn`
  - local Next.js fallback route `app/api/agent/turn/route.ts`
- Create a new frontend integration client for AI-native workbench APIs
- Store conversation ID / workflow ID in frontend conversation state
- Render backend workflow stages into current chat UI without losing the polished UX
- Preserve organization / workspace / project context from sidebar selection

### Phase 4 — workflow UI alignment

- Ensure user-visible stages reflect the visual map
- Surface progress, next actions, retry, and rollback affordances
- Make long-running actions observable in chat
- Show durable report / evidence / commit references in the conversation

### Phase 5 — deprecate local custom backend

- retire or feature-flag `backend_ai/main.py /agent/turn`
- remove frontend dependency on local-only staged chat backend
- keep a development fallback only if explicitly needed

## Frontend deliverables

- AI-native chat/workbench API client
- conversation/workflow state model update
- message renderer support for backend-native payloads
- loading/progress/error states for long-running actions
- durable restore of conversation after page reload/navigation
- chat-to-workflow traceability across:
  - Jira story
  - testcase selection
  - automation preview
  - execution
  - report

## Backend deliverables

- chat-workbench conversation/session endpoints
- turn processing endpoint
- progress/events feed
- frontend-oriented response schemas
- durable persistence for chat/workbench state
- commit/report/workflow summary reads where missing
- contract tests for chat-workbench APIs

## Acceptance criteria

- Frontend chat no longer depends on local `backend_ai /agent/turn`
- A user can start from Jira story input and continue through the QA workflow using AI-native backend APIs
- Workflow progress is visible and durable across refresh/navigation
- User can review/edit/select testcases and continue the flow without losing state
- Automation, execution, healing, Git/report progression are visible in the chat/workbench surface
- All API calls are tenant-aware and scoped to organization/workspace/project context
- Missing APIs required by the frontend are implemented in the AI-native backend as part of this work
- The implementation is aligned with:
  - `04_QA_Workflow_Visual_Map.md`
  - `03_Enterprise_Big_Picture_Blueprint.md`
  - `02_Chat_Workbench_and_Information_Architecture.md`

## Suggested labels

- `enhancement`
- `frontend`
- `backend`
- `integration`
- `chat-workbench`
- `qa-workflow`
- `needs-api`

## Suggested checklist

- [ ] Audit current frontend chat flow and payload model
- [ ] Confirm target backend contract strategy (direct workflow APIs vs chat-workbench facade)
- [ ] Design conversation/session schema
- [ ] Add missing backend conversation/turn/progress APIs
- [ ] Add frontend AI-native integration client
- [ ] Replace `/agent/turn` usage
- [ ] Bind conversation to org/workspace/project context
- [ ] Render durable workflow progress in chat
- [ ] Expose report / commit / evidence summary in chat
- [ ] Add integration tests
- [ ] Remove or feature-flag old local chat backend

## Notes

- This issue should explicitly allow backend API development where the current AI-native backend does not yet expose the chat-workbench contract needed by the frontend.
- The UI should preserve the current polished QA-Automation experience, but the backend source of truth should move to the AI-native Test Engineering Platform.
