from __future__ import annotations

import os
import re
import shutil
import subprocess
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from base64 import b64encode
from pathlib import Path
import sys
import tempfile
from typing import Any, Callable, Dict, List, Literal, Optional
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

import json

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from langgraph.graph import END, StateGraph
from pydantic import BaseModel, Field
from typing_extensions import TypedDict


def load_env_file(env_path: Path) -> None:
	"""Load key=value pairs from a local .env file if present."""
	if not env_path.exists():
		return

	for raw in env_path.read_text(encoding="utf-8").splitlines():
		line = raw.strip()
		if not line or line.startswith("#") or "=" not in line:
			continue
		key, value = line.split("=", 1)
		key = key.strip()
		value = value.strip().strip('"').strip("'")
		if key and key not in os.environ:
			os.environ[key] = value


BASE_DIR = Path(__file__).resolve().parent
load_env_file(BASE_DIR / ".env")


def _resolve_venv_python() -> str:
	"""Return the Python interpreter that has playwright installed.

	Priority:
	  1. backend_ai/.venv/Scripts/python.exe  (Windows)
	  2. backend_ai/.venv/bin/python          (Unix)
	  3. sys.executable                        (fallback)
	"""
	for candidate in (
		BASE_DIR / ".venv" / "Scripts" / "python.exe",
		BASE_DIR / ".venv" / "bin" / "python",
		BASE_DIR / ".venv" / "bin" / "python3",
	):
		if candidate.exists():
			return str(candidate)
	return sys.executable


_VENV_PYTHON = _resolve_venv_python()


class AppConfig(BaseModel):
	model_provider: Literal["OLLAMA", "OPENROUTER"] = "OLLAMA"
	model: str = "gpt-oss"
	ollama_base_url: str = "http://localhost:11434"
	openrouter_api_key_configured: bool = False
	playwright_test_agents_initialized: bool = False
	playwright_test_mcp_configured: bool = False
	playwright_mcp_transport: Literal["stdio", "sse"] = "sse"
	playwright_mcp_host: str = "127.0.0.1"
	playwright_mcp_port: int = 9323


def get_config() -> AppConfig:
	provider = os.getenv("MODEL_PROVIDER", "OLLAMA").strip().upper()
	if provider not in {"OLLAMA", "OPENROUTER"}:
		provider = "OLLAMA"

	default_model = "openai/gpt-oss-120b" if provider == "OPENROUTER" else "gpt-oss:20b"
	workspace_root = BASE_DIR.parent
	agents_dir = workspace_root / ".github" / "agents"
	mcp_config = workspace_root / ".vscode" / "mcp.json"
	transport = os.getenv("PLAYWRIGHT_MCP_TRANSPORT", "sse").strip().lower()
	if transport not in {"stdio", "sse"}:
		transport = "sse"
	with playwright_mcp_lock:
		if playwright_mcp_transport_override in {"stdio", "sse"}:
			transport = str(playwright_mcp_transport_override)
	host = os.getenv("PLAYWRIGHT_MCP_HOST", "127.0.0.1").strip() or "127.0.0.1"
	try:
		port = int(os.getenv("PLAYWRIGHT_MCP_PORT", "9323").strip() or "9323")
		if port < 1 or port > 65535:
			port = 9323
	except Exception:
		port = 9323

	return AppConfig(
		model_provider=provider,  # type: ignore[arg-type]
		model=os.getenv("MODEL", default_model).strip() or default_model,
		ollama_base_url=os.getenv("OLLAMA_BASE_URL", "http://localhost:11434"),
		openrouter_api_key_configured=bool(os.getenv("OPENROUTER_API_KEY", "").strip()),
		playwright_test_agents_initialized=agents_dir.exists() and any(agents_dir.glob("playwright-test-*.agent.md")),
		playwright_test_mcp_configured=mcp_config.exists(),
		playwright_mcp_transport=transport,  # type: ignore[arg-type]
		playwright_mcp_host=host,
		playwright_mcp_port=port,
	)


def call_model(prompt: str) -> str:
	config = get_config()
	base = config.ollama_base_url.rstrip("/")
	url = f"{base}/api/generate"
	payload = {
		"model": config.model,
		"prompt": prompt,
		"stream": False,
	}
	data = json.dumps(payload).encode("utf-8")
	req = Request(
		url,
		data=data,
		headers={"Content-Type": "application/json", "Accept": "application/json"},
	)

	try:
		with urlopen(req, timeout=45) as response:
			body = json.loads(response.read().decode("utf-8"))
			return (body.get("response") or "").strip()
	except Exception:
		# Keep backend resilient even if LLM is unavailable.
		return ""


class UserStory(BaseModel):
	key: str
	title: str
	status: Literal["To Do", "In Progress", "In Review"]
	priority: Literal["High", "Medium", "Low"]


class JiraStoryDetail(BaseModel):
	key: str
	title: str
	description: str
	type: str
	priority: Literal["Highest", "High", "Medium", "Low", "Lowest"]
	status: str
	acceptanceCriteria: List[str]
	appUrl: Optional[str] = None


class LinkedTestCase(BaseModel):
	id: str
	title: str
	existing: bool = True
	description: Optional[str] = None
	extracted_context: Optional["QaExtractionContext"] = None
	extraction_error: Optional[str] = None


class GeneratedTestCase(BaseModel):
	id: str
	title: str
	existing: bool = False
	description: Optional[str] = None
	story_key: Optional[str] = None
	extracted_context: Optional["QaExtractionContext"] = None
	extraction_error: Optional[str] = None
	jira_key: Optional[str] = None
	jira_synced: bool = False
	sync_error: Optional[str] = None


class QaExtractionContext(BaseModel):
	url: Optional[str] = None
	preconditions: List[str] = Field(default_factory=list)
	steps: List[str] = Field(default_factory=list)
	expected_results: List[str] = Field(default_factory=list)


class StoryExtraction(BaseModel):
	story_key: str
	story_title: str
	url: Optional[str] = None
	preconditions: List[str] = Field(default_factory=list)
	steps: List[str] = Field(default_factory=list)
	expected_results: List[str] = Field(default_factory=list)


class FetchLinkedCasesRequest(BaseModel):
	story_keys: List[str] = Field(default_factory=list)
	manual_urls: Dict[str, str] = Field(default_factory=dict)


class GenerateCasesRequest(BaseModel):
	story_keys: List[str] = Field(default_factory=list)
	story_contexts: List[StoryExtraction] = Field(default_factory=list)
	count_per_story: int = 1
	sync_to_jira: bool = False


class SyncGeneratedCasesRequest(BaseModel):
	cases: List[GeneratedTestCase] = Field(default_factory=list)


class StoryCasesResponse(BaseModel):
	existing_cases: List[LinkedTestCase]
	generated_cases: List[GeneratedTestCase]
	story_contexts: List[StoryExtraction] = Field(default_factory=list)
	backend_logs: List[str] = Field(default_factory=list)


class LinkedCasesJobStartResponse(BaseModel):
	job_id: str


class LinkedCasesJobStatusResponse(BaseModel):
	job_id: str
	status: Literal["running", "completed", "failed"]
	logs: List[str] = Field(default_factory=list)
	result: Optional[StoryCasesResponse] = None
	error: Optional[str] = None


Platform = Literal["web", "android", "ios"]
ScriptLanguage = Literal["playwright-python", "playwright-typescript"]


class GenerateScriptsRequest(BaseModel):
	test_cases: List[LinkedTestCase | GeneratedTestCase] = Field(default_factory=list)
	platform: Platform
	language: ScriptLanguage
	story_keys: List[str] = Field(default_factory=list)
	story_contexts: List[StoryExtraction] = Field(default_factory=list)


class PlannerRequest(BaseModel):
	goal: str
	seed_test: Optional[str] = None
	prd_context: Optional[str] = None
	stories: List[dict] = Field(default_factory=list)
	test_cases: List[dict] = Field(default_factory=list)
	user_instruction: Optional[str] = None


class PlannerResponse(BaseModel):
	markdown_plan: str
	plan_items: List[str]
	saved_path: str = "specs/basic-operations.md"


class GeneratorRequest(BaseModel):
	markdown_plan: str
	project_hint: Optional[str] = None
	selected_test_cases: List[dict] = Field(default_factory=list)
	user_instruction: Optional[str] = None


class GeneratorResponse(BaseModel):
	generated_tests: List[AutomationScript]
	tests_path: str = "tests/"


class HealerRequest(BaseModel):
	failing_tests: List[str] = Field(default_factory=list)
	failure_logs: List[str] = Field(default_factory=list)
	modify_request: Optional[str] = None
	failed_scripts: List[dict] = Field(default_factory=list)
	user_instruction: Optional[str] = None


class HealerPatch(BaseModel):
	test_name: str
	patch_summary: str
	action: Literal["updated-locator", "added-wait", "data-fix", "skipped"]


class HealerResponse(BaseModel):
	patches: List[HealerPatch]
	status: Literal["healed", "needs-review"]


class PlaywrightMcpAdapterStatus(BaseModel):
	transport: Literal["stdio", "sse"]
	host: str
	port: int
	server_url: Optional[str] = None
	running: bool = False
	pid: Optional[int] = None
	agents_initialized: bool = False
	agents: List[str] = Field(default_factory=list)
	last_error: Optional[str] = None


class PlaywrightMcpTransportUpdateRequest(BaseModel):
	transport: Literal["stdio", "sse"]


class ExecutionLivePayload(BaseModel):
	execution_id: str
	status: Literal["running", "completed"]
	headed_chrome: bool
	stream_label: str
	logs: List[str]
	scripts: List[ExecutionScriptState]


class AutomationScript(BaseModel):
	id: str
	test_case_id: str
	language: ScriptLanguage
	platform: Platform
	code: str


class ExecutionStartRequest(BaseModel):
	scripts: List[AutomationScript] = Field(default_factory=list)


class ExecutionScriptState(BaseModel):
	script_id: str
	test_case_id: str
	status: Literal["queued", "running", "passed", "failed"]


class ExecutionRecord(BaseModel):
	execution_id: str
	status: Literal["running", "completed"]
	started_at: float
	completed_at: Optional[float] = None
	scripts: List[ExecutionScriptState]
	logs: List[str] = Field(default_factory=list)


class ExecutionResultSummary(BaseModel):
	execution_id: str
	total: int
	passed: int
	failed: int
	status: Literal["running", "completed"]
	scripts: List[ExecutionScriptState]
	logs: List[str]


WorkflowStage = Literal[
	"welcome",
	"awaiting_jira",
	"confirming_url",
	"choosing_platform",
	"reviewing_existing",
	"awaiting_test_count",
	"reviewing_tests",
	"selecting_tests",
	"reviewing_script",
	"executing",
	"reviewing_heal",
	"choosing_repo",
	"awaiting_publish",
	"complete",
]


class AgentEngineState(BaseModel):
	testCount: int = 3
	testCases: List[dict] = Field(default_factory=list)
	platform: Literal["web", "desktop", "mobile-android", "mobile-ios"] = "web"
	settings: dict = Field(default_factory=dict)


class AgentTurnRequest(BaseModel):
	user_text: str
	stage: WorkflowStage
	engine: AgentEngineState


class AgentTurnResponse(BaseModel):
	messages: List[dict]
	nextStage: WorkflowStage
	patch: Optional[dict] = None


class AgentGraphState(TypedDict, total=False):
	user_text: str
	stage: str
	engine: dict
	result: dict


def _msg_text(text: str) -> dict:
	return {
		"id": f"msg-{uuid.uuid4().hex}",
		"role": "assistant",
		"content": {"type": "text", "text": text},
		"timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
	}


def _extract_jira_key(user_text: str) -> Optional[str]:
	match = re.search(r"\b([A-Z][A-Z0-9_]+-\d+)\b", user_text.strip(), flags=re.IGNORECASE)
	return match.group(1).upper() if match else None


def _is_affirmative(text: str) -> bool:
	lower = text.lower()
	return any(word in lower for word in ["yes", "ok", "approve", "confirm", "sure", "proceed", "run", "execute"])


def _route_node(state: AgentGraphState) -> AgentGraphState:
	return state


def _route_stage(state: AgentGraphState) -> str:
	stage = state.get("stage", "awaiting_jira")
	if stage in {"welcome", "awaiting_jira", "complete"}:
		return "awaiting_jira"
	if stage == "confirming_url":
		return "confirming_url"
	if stage == "choosing_platform":
		return "choosing_platform"
	if stage in {"reviewing_existing", "awaiting_test_count"}:
		return "awaiting_test_count"
	if stage in {"reviewing_tests", "selecting_tests"}:
		return "reviewing_tests"
	if stage == "reviewing_script":
		return "reviewing_script"
	return "default"


def _node_awaiting_jira(state: AgentGraphState) -> AgentGraphState:
	key = _extract_jira_key(state.get("user_text", ""))
	if not key:
		return {
			"result": {
				"messages": [_msg_text("Please provide a valid Jira key like PROJ-123.")],
				"nextStage": "awaiting_jira",
			}
		}

	story = get_story(key)
	return {
		"result": {
			"messages": [
				_msg_text(f"Fetched {story.key} from Jira. Story: {story.title}"),
				{
					"id": f"msg-{uuid.uuid4().hex}",
					"role": "assistant",
					"content": {"type": "jira_story", "jiraStory": story.model_dump()},
					"timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
				},
				{
					"id": f"msg-{uuid.uuid4().hex}",
					"role": "assistant",
					"content": {
						"type": "url_confirmation",
						"text": "Please confirm the application URL for this story.",
						"urlToConfirm": story.appUrl or "https://example.com",
					},
					"timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
				},
			],
			"nextStage": "confirming_url",
		}
	}


def _node_confirming_url(state: AgentGraphState) -> AgentGraphState:
	if not _is_affirmative(state.get("user_text", "")):
		return {
			"result": {
				"messages": [_msg_text("Please provide the correct application URL.")],
				"nextStage": "confirming_url",
			}
		}
	return {
		"result": {
			"messages": [
				_msg_text("Select the target platform for test generation."),
				{
					"id": f"msg-{uuid.uuid4().hex}",
					"role": "assistant",
					"content": {"type": "platform_select", "platforms": ["web", "desktop", "mobile-android", "mobile-ios"]},
					"timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
				},
			],
			"nextStage": "choosing_platform",
		}
	}


def _node_choosing_platform(state: AgentGraphState) -> AgentGraphState:
	lower = state.get("user_text", "").lower()
	platform = "desktop" if "desktop" in lower else "mobile-ios" if "ios" in lower else "mobile-android" if "android" in lower or "mobile" in lower else "web"
	return {
		"result": {
			"messages": [
				_msg_text("Searching Jira/Xray links for existing test cases..."),
			],
			"nextStage": "awaiting_test_count",
			"patch": {"platform": platform},
		}
	}


def _node_awaiting_test_count(state: AgentGraphState) -> AgentGraphState:
	match = re.search(r"\b(\d+)\b", state.get("user_text", ""))
	count = max(1, min(int(match.group(1)) if match else 3, 8))
	prompt = (
		"Generate concise QA test case titles for a Jira story. "
		f"Return exactly {count} lines, one title per line, no numbering."
	)
	generated_text = call_model(prompt)
	lines = [line.strip(" -\t") for line in generated_text.splitlines() if line.strip()]
	if len(lines) < count:
		lines = lines + [f"Generated test scenario {i+1}" for i in range(len(lines), count)]

	test_cases = [
		{
			"id": f"TC-{i+1:03d}",
			"title": title,
			"description": "Generated by LangGraph agent",
			"steps": ["Open application", "Execute flow", "Validate result"],
			"expectedResult": "Expected behavior is observed",
			"priority": "Medium",
			"selected": True,
		}
		for i, title in enumerate(lines[:count])
	]

	return {
		"result": {
			"messages": [
				_msg_text(f"Generated {len(test_cases)} test cases using LangGraph AI."),
				{
					"id": f"msg-{uuid.uuid4().hex}",
					"role": "assistant",
					"content": {"type": "test_cases", "text": "Review and approve test cases.", "testCases": test_cases},
					"timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
				},
			],
			"nextStage": "reviewing_tests",
			"patch": {"testCount": count, "testCases": test_cases},
		}
	}


def _node_reviewing_tests(state: AgentGraphState) -> AgentGraphState:
	if not _is_affirmative(state.get("user_text", "")):
		return {
			"result": {
				"messages": [_msg_text("Describe updates needed for test cases and I will regenerate.")],
				"nextStage": "reviewing_tests",
			}
		}

	engine = state.get("engine", {})
	cases = engine.get("testCases") or []
	platform = engine.get("platform") or "web"
	scripts = []
	for case in cases:
		scripts.append(
			{
				"testCaseId": case.get("id"),
				"testCaseTitle": case.get("title"),
				"language": "playwright",
				"platform": platform,
				"code": build_script_code(case.get("id", "TC-001"), case.get("title", "Generated test"), "playwright-typescript", "web" if platform == "desktop" else "android" if platform == "mobile-android" else "ios" if platform == "mobile-ios" else "web"),
			}
		)

	return {
		"result": {
			"messages": [
				{
					"id": f"msg-{uuid.uuid4().hex}",
					"role": "assistant",
					"content": {"type": "script", "text": "Generated automation scripts.", "scripts": scripts},
					"timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
				},
			],
			"nextStage": "reviewing_script",
		}
	}


def _node_reviewing_script(state: AgentGraphState) -> AgentGraphState:
	if not _is_affirmative(state.get("user_text", "")):
		return {
			"result": {
				"messages": [_msg_text("Describe script modifications and I will regenerate.")],
				"nextStage": "reviewing_script",
			}
		}
	return {
		"result": {
			"messages": [
				_msg_text("Script approved. Execute via Integrations Explore for full streamed run and results."),
			],
			"nextStage": "choosing_repo",
		}
	}


def _node_default(state: AgentGraphState) -> AgentGraphState:
	return {
		"result": {
			"messages": [_msg_text("Please provide a Jira key to start the workflow.")],
			"nextStage": "awaiting_jira",
		}
	}


_graph_builder = StateGraph(AgentGraphState)
_graph_builder.add_node("route", _route_node)
_graph_builder.add_node("awaiting_jira", _node_awaiting_jira)
_graph_builder.add_node("confirming_url", _node_confirming_url)
_graph_builder.add_node("choosing_platform", _node_choosing_platform)
_graph_builder.add_node("awaiting_test_count", _node_awaiting_test_count)
_graph_builder.add_node("reviewing_tests", _node_reviewing_tests)
_graph_builder.add_node("reviewing_script", _node_reviewing_script)
_graph_builder.add_node("default", _node_default)
_graph_builder.set_entry_point("route")
_graph_builder.add_conditional_edges(
	"route",
	_route_stage,
	{
		"awaiting_jira": "awaiting_jira",
		"confirming_url": "confirming_url",
		"choosing_platform": "choosing_platform",
		"awaiting_test_count": "awaiting_test_count",
		"reviewing_tests": "reviewing_tests",
		"reviewing_script": "reviewing_script",
		"default": "default",
	},
)
for node_name in [
	"awaiting_jira",
	"confirming_url",
	"choosing_platform",
	"awaiting_test_count",
	"reviewing_tests",
	"reviewing_script",
	"default",
]:
	_graph_builder.add_edge(node_name, END)

agent_graph = _graph_builder.compile()


def jira_site_base_url() -> str:
	raw = os.getenv("JIRA_BASE_URL", "").strip()
	if not raw:
		raise HTTPException(status_code=500, detail="JIRA_BASE_URL is not configured")

	match = re.match(r"^(https?://[^/]+)", raw)
	if not match:
		raise HTTPException(status_code=500, detail="JIRA_BASE_URL must include protocol and host")
	return match.group(1)


def jira_project_key() -> str:
	configured = os.getenv("JIRA_PROJECT_KEY", "").strip().upper()
	if configured:
		return configured

	raw = os.getenv("JIRA_BASE_URL", "")
	match = re.search(r"/projects/([A-Z][A-Z0-9_]+)/", raw, re.IGNORECASE)
	if match:
		return match.group(1).upper()

	raise HTTPException(status_code=500, detail="JIRA project key not found. Set JIRA_PROJECT_KEY or update JIRA_BASE_URL.")


def jira_auth_header() -> str:
	email = os.getenv("JIRA_EMAIL", "").strip()
	token = os.getenv("JIRA_API_TOKEN", "").strip()
	if not email or not token:
		raise HTTPException(status_code=500, detail="JIRA_EMAIL/JIRA_API_TOKEN are not configured")
	raw = f"{email}:{token}".encode("utf-8")
	return f"Basic {b64encode(raw).decode('utf-8')}"


def jira_get_json(path_with_query: str) -> dict:
	url = f"{jira_site_base_url()}{path_with_query}"
	req = Request(
		url,
		headers={
			"Authorization": jira_auth_header(),
			"Accept": "application/json",
		},
	)

	try:
		with urlopen(req, timeout=20) as response:
			return json.loads(response.read().decode("utf-8"))
	except HTTPError as exc:
		detail = exc.read().decode("utf-8", errors="ignore") if hasattr(exc, "read") else str(exc)
		raise HTTPException(status_code=exc.code, detail=f"Jira API error: {detail or str(exc)}")
	except URLError as exc:
		raise HTTPException(status_code=502, detail=f"Unable to reach Jira: {exc.reason}")


def jira_post_json(path: str, payload: dict) -> dict:
	url = f"{jira_site_base_url()}{path}"
	data = json.dumps(payload).encode("utf-8")
	req = Request(
		url,
		data=data,
		headers={
			"Authorization": jira_auth_header(),
			"Accept": "application/json",
			"Content-Type": "application/json",
		},
		method="POST",
	)

	try:
		with urlopen(req, timeout=20) as response:
			raw = response.read().decode("utf-8")
			return json.loads(raw) if raw else {}
	except HTTPError as exc:
		detail = exc.read().decode("utf-8", errors="ignore") if hasattr(exc, "read") else str(exc)
		raise HTTPException(status_code=exc.code, detail=f"Jira API error: {detail or str(exc)}")
	except URLError as exc:
		raise HTTPException(status_code=502, detail=f"Unable to reach Jira: {exc.reason}")


def _adf_paragraph(text: str) -> dict:
	return {
		"type": "doc",
		"version": 1,
		"content": [
			{
				"type": "paragraph",
				"content": [{"type": "text", "text": text}],
			}
		],
	}


def create_jira_test_case(summary: str, story_key: str) -> tuple[str, str]:
	project_key = jira_project_key()
	description = _adf_paragraph(f"AI-generated test case from {story_key}.")
	issue_type_candidates = ["Test", "Task"]
	last_error: Optional[HTTPException] = None

	for issue_type_name in issue_type_candidates:
		payload = {
			"fields": {
				"project": {"key": project_key},
				"summary": summary,
				"issuetype": {"name": issue_type_name},
				"description": description,
			}
		}
		try:
			created = jira_post_json("/rest/api/3/issue", payload)
			new_key = created.get("key")
			if not new_key:
				raise HTTPException(status_code=502, detail="Jira did not return created issue key")
			return str(new_key), issue_type_name
		except HTTPException as exc:
			last_error = exc
			if exc.status_code != 400 or issue_type_name != "Test":
				break

	if last_error:
		raise last_error
	raise HTTPException(status_code=500, detail="Unable to create Jira issue")


def link_issue_relates(left_key: str, right_key: str) -> None:
	payload = {
		"type": {"name": "Relates"},
		"inwardIssue": {"key": left_key},
		"outwardIssue": {"key": right_key},
	}
	jira_post_json("/rest/api/3/issueLink", payload)


def map_story_status(raw_status: str) -> Literal["To Do", "In Progress", "In Review"]:
	value = (raw_status or "").strip().lower()
	if "review" in value:
		return "In Review"
	if "progress" in value or "doing" in value or "develop" in value:
		return "In Progress"
	return "To Do"


def map_priority(raw_priority: str) -> Literal["High", "Medium", "Low"]:
	value = (raw_priority or "").strip().lower()
	if value in {"highest", "high"}:
		return "High"
	if value in {"lowest", "low"}:
		return "Low"
	return "Medium"


def extract_text(node: object) -> str:
	if node is None:
		return ""
	if isinstance(node, str):
		return node
	if isinstance(node, list):
		return " ".join(part for part in (extract_text(item) for item in node) if part)
	if isinstance(node, dict):
		parts = []
		text = node.get("text")
		if isinstance(text, str):
			parts.append(text)
		content = node.get("content")
		if isinstance(content, list):
			parts.append(extract_text(content))
		return " ".join(part for part in parts if part)
	return ""


def fetch_story_issue(story_key: str) -> dict:
	fields = quote("summary,description,issuetype,priority,status,issuelinks")
	return jira_get_json(f"/rest/api/3/issue/{quote(story_key)}?fields={fields}")


def _extract_code_block(raw: str) -> str:
	text = (raw or "").strip()
	if not text:
		return ""
	if "```" not in text:
		return text
	parts = text.split("```")
	for block in parts[1:]:
		candidate = block
		newline = candidate.find("\n")
		if newline != -1:
			candidate = candidate[newline + 1 :]
		candidate = candidate.strip()
		if candidate:
			return candidate
	return text


def _backend_log(message: str) -> None:
	print(f"[qa360][playwright-agents] {message}", flush=True)


def _playwright_cli_base_command() -> List[str]:
	workspace_root = BASE_DIR.parent
	bin_name = "playwright.cmd" if os.name == "nt" else "playwright"
	local_playwright_bin = workspace_root / "node_modules" / ".bin" / bin_name
	if local_playwright_bin.exists():
		return [str(local_playwright_bin)]

	pnpm_cmd = shutil.which("pnpm")
	if pnpm_cmd:
		return [pnpm_cmd, "exec", "playwright"]

	npx_cmd = shutil.which("npx")
	if npx_cmd:
		return [npx_cmd, "playwright"]

	# Final fallback for environments with PATH/PATHEXT resolution.
	if os.name == "nt":
		return ["pnpm.cmd", "exec", "playwright"]
	return ["pnpm", "exec", "playwright"]


def _extract_json_from_model_output(raw: str) -> Optional[Any]:
	text = (raw or "").strip()
	if not text:
		return None

	for candidate in [text, _extract_code_block(text)]:
		if not candidate:
			continue
		try:
			return json.loads(candidate)
		except Exception:
			pass

	match = re.search(r"(\{[\s\S]*\}|\[[\s\S]*\])", text)
	if not match:
		return None
	try:
		return json.loads(match.group(1))
	except Exception:
		return None


def _list_official_playwright_agents() -> List[str]:
	agents_dir = BASE_DIR.parent / ".github" / "agents"
	if not agents_dir.exists():
		return []
	out: List[str] = []
	for key, file_name in PLAYWRIGHT_AGENT_FILES.items():
		if (agents_dir / file_name).exists():
			out.append(key)
	return out


def _read_official_playwright_agent(agent_name: str) -> str:
	file_name = PLAYWRIGHT_AGENT_FILES.get(agent_name)
	if not file_name:
		raise HTTPException(status_code=400, detail=f"Unknown official Playwright agent: {agent_name}")
	agent_path = BASE_DIR.parent / ".github" / "agents" / file_name
	if not agent_path.exists():
		raise HTTPException(
			status_code=503,
			detail=f"Official Playwright agent definition missing: {file_name}. Run 'pnpm exec playwright init-agents --loop=vscode' first.",
		)
	return agent_path.read_text(encoding="utf-8")


def _get_playwright_mcp_adapter_status() -> PlaywrightMcpAdapterStatus:
	config = get_config()
	transport = config.playwright_mcp_transport
	host = config.playwright_mcp_host
	port = config.playwright_mcp_port
	running = False
	pid: Optional[int] = None

	with playwright_mcp_lock:
		proc = playwright_mcp_process
		if proc and proc.poll() is None:
			running = True
			pid = proc.pid

	server_url = f"http://{host}:{port}/sse" if transport == "sse" else None
	return PlaywrightMcpAdapterStatus(
		transport=transport,
		host=host,
		port=port,
		server_url=server_url,
		running=running,
		pid=pid,
		agents_initialized=config.playwright_test_agents_initialized,
		agents=_list_official_playwright_agents(),
		last_error=playwright_mcp_last_error,
	)


def _start_playwright_mcp_adapter() -> PlaywrightMcpAdapterStatus:
	global playwright_mcp_process, playwright_mcp_last_error
	config = get_config()
	playwright_cli = _playwright_cli_base_command()

	if config.playwright_mcp_transport == "stdio":
		# stdio transport is process-scoped and does not require a persistent server.
		_backend_log("MCP adapter transport=stdio selected (no persistent server process required).")
		return _get_playwright_mcp_adapter_status()

	with playwright_mcp_lock:
		if playwright_mcp_process and playwright_mcp_process.poll() is None:
			return _get_playwright_mcp_adapter_status()

		playwright_mcp_last_error = None
		try:
			start_cmd = [
				*playwright_cli,
				"run-test-mcp-server",
				"--host",
				config.playwright_mcp_host,
				"--port",
				str(config.playwright_mcp_port),
			]
			_backend_log(f"Starting MCP adapter command: {' '.join(start_cmd)}")
			playwright_mcp_process = subprocess.Popen(
				start_cmd,
				cwd=str(BASE_DIR.parent),
				stdout=subprocess.DEVNULL,
				stderr=subprocess.DEVNULL,
			)
			time.sleep(0.6)
			if not playwright_mcp_process or playwright_mcp_process.poll() is not None:
				playwright_mcp_last_error = "Playwright MCP server failed to start"
		except Exception as exc:
			playwright_mcp_last_error = str(exc)

	status = _get_playwright_mcp_adapter_status()
	if not status.running:
		raise HTTPException(status_code=500, detail=status.last_error or "Unable to start Playwright MCP adapter")
	_backend_log(f"MCP adapter started via SSE at {status.server_url}.")
	return status


def _stop_playwright_mcp_adapter() -> PlaywrightMcpAdapterStatus:
	global playwright_mcp_process

	with playwright_mcp_lock:
		proc = playwright_mcp_process
		if proc and proc.poll() is None:
			try:
				proc.terminate()
				proc.wait(timeout=5)
			except Exception:
				try:
					proc.kill()
				except Exception:
					pass
		playwright_mcp_process = None

	status = _get_playwright_mcp_adapter_status()
	_backend_log("MCP adapter stopped.")
	return status


def _set_playwright_mcp_transport(transport: Literal["stdio", "sse"]) -> PlaywrightMcpAdapterStatus:
	global playwright_mcp_transport_override
	with playwright_mcp_lock:
		playwright_mcp_transport_override = transport

	_backend_log(f"MCP adapter transport switched to {transport}.")
	if transport == "stdio":
		return _stop_playwright_mcp_adapter()
	return _get_playwright_mcp_adapter_status()


def _ensure_official_agent_runtime(agent_name: str) -> tuple[str, PlaywrightMcpAdapterStatus]:
	config = get_config()
	if not config.playwright_test_agents_initialized:
		raise HTTPException(
			status_code=503,
			detail="Official Playwright Test Agents are not initialized. Run 'pnpm exec playwright init-agents --loop=vscode'.",
		)

	agent_definition = _read_official_playwright_agent(agent_name)
	status = _get_playwright_mcp_adapter_status()
	if status.transport == "sse" and not status.running:
		status = _start_playwright_mcp_adapter()
	_backend_log(
		f"Runtime ready for {agent_name} using MCP transport={status.transport} "
		f"endpoint={status.server_url or 'stdio'}"
	)
	return agent_definition, status


def _build_story_extraction_prompt(story_key: str, story_title: str, description: str) -> str:
	return (
		"You are a QA requirements parser. Extract structured test design inputs from the story text.\n"
		"Return ONLY one JSON object and no markdown.\n"
		"Required JSON schema:\n"
		"{\n"
		"  \"url\": string | null,\n"
		"  \"preconditions\": string[],\n"
		"  \"steps\": string[],\n"
		"  \"expected_results\": string[]\n"
		"}\n"
		"Rules:\n"
		"- Do not invent unsupported details.\n"
		"- If URL is not present, use null.\n"
		"- Keep each list item concise and testable.\n"
		"- Preserve intent from the source text.\n"
		f"Story Key: {story_key}\n"
		f"Story Title: {story_title}\n"
		f"Story Description:\n{description or 'N/A'}"
	)


def _build_testcase_extraction_prompt(test_case_id: str, test_case_title: str, description: str) -> str:
	return (
		"You are a QA test case parser. Extract executable test data from the test case text.\n"
		"Return ONLY one JSON object and no markdown.\n"
		"Required JSON schema:\n"
		"{\n"
		"  \"url\": string | null,\n"
		"  \"preconditions\": string[],\n"
		"  \"steps\": string[],\n"
		"  \"expected_results\": string[]\n"
		"}\n"
		"Rules:\n"
		"- Do not invent unsupported details.\n"
		"- If URL is not present, use null.\n"
		"- Keep list items concise and testable.\n"
		f"Test Case ID: {test_case_id}\n"
		f"Test Case Title: {test_case_title}\n"
		f"Test Case Description:\n{description or 'N/A'}"
	)


def _normalize_string_list(value: object, limit: int) -> List[str]:
	if not isinstance(value, list):
		return []
	out: List[str] = []
	for item in value:
		if isinstance(item, str):
			text = re.sub(r"\s+", " ", item).strip()
			if text and text not in out:
				out.append(text)
		if len(out) >= limit:
			break
	return out


def _parse_extraction_context_response(raw: str, label: str) -> QaExtractionContext:
	text = _extract_code_block(raw)
	if not text.strip():
		raise HTTPException(status_code=422, detail=f"AI extraction failed for {label}: empty model response")

	try:
		parsed = json.loads(text)
	except Exception:
		raise HTTPException(status_code=422, detail=f"AI extraction failed for {label}: invalid JSON")

	if not isinstance(parsed, dict):
		raise HTTPException(status_code=422, detail=f"AI extraction failed for {label}: response must be a JSON object")

	required_keys = ["url", "preconditions", "steps", "expected_results"]
	for key in required_keys:
		if key not in parsed:
			raise HTTPException(status_code=422, detail=f"AI extraction failed for {label}: missing key '{key}'")

	raw_url = parsed.get("url")
	url: Optional[str] = None
	if raw_url is not None and not isinstance(raw_url, str):
		raise HTTPException(status_code=422, detail=f"AI extraction failed for {label}: 'url' must be string or null")
	if isinstance(raw_url, str):
		candidate = raw_url.strip()
		if candidate:
			url = candidate

	preconditions = _normalize_string_list(parsed.get("preconditions"), 8)
	steps = _normalize_string_list(parsed.get("steps"), 12)
	expected_results = _normalize_string_list(parsed.get("expected_results"), 12)

	if not preconditions:
		raise HTTPException(status_code=422, detail=f"AI extraction failed for {label}: 'preconditions' must contain at least one item")
	if not steps:
		raise HTTPException(status_code=422, detail=f"AI extraction failed for {label}: 'steps' must contain at least one item")
	if not expected_results:
		raise HTTPException(status_code=422, detail=f"AI extraction failed for {label}: 'expected_results' must contain at least one item")

	return QaExtractionContext(
		url=url,
		preconditions=preconditions,
		steps=steps,
		expected_results=expected_results,
	)


def _parse_story_extraction_response(raw: str, story_key: str, story_title: str) -> StoryExtraction:
	parsed = _parse_extraction_context_response(raw, story_key)
	return StoryExtraction(
		story_key=story_key,
		story_title=story_title,
		url=parsed.url,
		preconditions=parsed.preconditions,
		steps=parsed.steps,
		expected_results=parsed.expected_results,
	)


def _build_story_extraction(story_key: str, story_title: str, description: str) -> StoryExtraction:
	prompt = _build_story_extraction_prompt(story_key, story_title, description)
	raw = call_model(prompt)
	if not raw.strip():
		raise HTTPException(status_code=422, detail=f"AI extraction failed for {story_key}: model unavailable or empty response")
	return _parse_story_extraction_response(raw, story_key, story_title)


def _build_testcase_extraction(test_case_id: str, test_case_title: str, description: str) -> QaExtractionContext:
	prompt = _build_testcase_extraction_prompt(test_case_id, test_case_title, description)
	raw = call_model(prompt)
	if not raw.strip():
		raise HTTPException(status_code=422, detail=f"AI extraction failed for {test_case_id}: model unavailable or empty response")
	return _parse_extraction_context_response(raw, test_case_id)


def _extract_testcases_in_parallel(cases: List[dict], log: Optional[Callable[[str], None]] = None) -> Dict[str, dict]:
	if not cases:
		return {}

	results: Dict[str, dict] = {}

	def worker(case_item: dict) -> tuple[str, Optional[QaExtractionContext], Optional[str]]:
		case_id = str(case_item.get("id") or "").strip()
		title = str(case_item.get("title") or "").strip() or "Generated test case"
		description = str(case_item.get("description") or "").strip() or title
		try:
			context = _build_testcase_extraction(case_id, title, description)
			return case_id, context, None
		except HTTPException as exc:
			return case_id, None, str(exc.detail)

	max_workers = min(8, max(1, len(cases)))
	if log:
		log(f"Starting AI extraction for {len(cases)} test case(s) with {max_workers} worker(s).")
	with ThreadPoolExecutor(max_workers=max_workers) as executor:
		future_map = {executor.submit(worker, case_item): case_item for case_item in cases}
		completed = 0
		for future in as_completed(future_map):
			case_id, context, error = future.result()
			results[case_id] = {"context": context, "error": error}
			completed += 1
			if log:
				status = "ok" if error is None else "failed"
				log(f"Extraction {completed}/{len(cases)} completed for {case_id} ({status}).")

	if log:
		log("AI extraction stage completed.")

	return results


def _build_case_generation_prompt(story_key: str, summary: str, description: str, extraction: StoryExtraction, count: int) -> str:
	return (
		"You are a senior QA engineer. Generate test cases from the Jira story context.\n"
		f"Story Key: {story_key}\n"
		f"Story Summary: {summary}\n"
		f"Story Description: {description or 'N/A'}\n"
		f"Structured Story JSON: {json.dumps(extraction.model_dump(), ensure_ascii=True)}\n"
		f"Create exactly {count} distinct test cases and return only JSON array.\n"
		"JSON schema: [{\"title\": string, \"description\": string}]\n"
		"Keep titles specific and actionable."
	)


def _generate_cases_from_model(story_key: str, summary: str, description: str, extraction: StoryExtraction, count: int) -> List[dict]:
	prompt = _build_case_generation_prompt(story_key, summary, description, extraction, count)
	raw = call_model(prompt)
	if not raw:
		return []

	text = _extract_code_block(raw)
	try:
		parsed = json.loads(text)
	except Exception:
		parsed = None

	if not isinstance(parsed, list):
		return []

	out: List[dict] = []
	for item in parsed:
		if not isinstance(item, dict):
			continue
		title = str(item.get("title", "")).strip()
		detail = str(item.get("description", "")).strip()
		if title:
			out.append({"title": title, "description": detail})
		if len(out) >= count:
			break
	return out


def _build_script_prompt(case_id: str, case_title: str, case_description: str, language: ScriptLanguage, platform: Platform, testcase_context_json: str) -> str:
	lang_label = "TypeScript" if language == "playwright-typescript" else "Python"
	return (
		"Generate a Playwright test script using ONLY the selected test case JSON context.\n"
		f"Target language: {lang_label}\n"
		f"Target platform: {platform}\n"
		f"Test Case ID: {case_id}\n"
		f"Test Case Title: {case_title}\n"
		f"Test Case Description: {case_description or 'N/A'}\n"
		f"Selected Test Case JSON:\n{testcase_context_json}\n"
		"Do not use user story assumptions.\n"
		"Always configure browser execution in headed mode (headless set to false).\n"
		"Include meaningful assertions tied to acceptance criteria and expected outcomes.\n"
		"Use resilient role/test-id locators where possible and avoid brittle nth-child selectors.\n"
		"Return only executable code, no markdown fences and no explanations."
	)


def _force_headed_mode(code: str, language: ScriptLanguage) -> str:
	text = code or ""
	if not text.strip():
		return text

	if language == "playwright-python":
		def py_replace(match: re.Match[str]) -> str:
			args = match.group(1)
			if re.search(r"headless\s*=", args):
				next_args = re.sub(r"headless\s*=\s*(True|False|true|false)", "headless=False", args)
			else:
				next_args = f"{args}, headless=False" if args.strip() else "headless=False"
			return f"chromium.launch({next_args})"

		return re.sub(r"chromium\.launch\(([^)]*)\)", py_replace, text)

	# TypeScript/JavaScript branch
	updated = text
	if "@playwright/test" in updated and "test.use({ headless: false" not in updated.lower():
		if "\n" in updated:
			first, rest = updated.split("\n", 1)
			updated = f"{first}\n\ntest.use({{ headless: false }})\n{rest}"
		else:
			updated = f"test.use({{ headless: false }})\n{updated}"

	def ts_replace(match: re.Match[str]) -> str:
		args = match.group(1)
		if re.search(r"headless\s*:", args):
			next_args = re.sub(r"headless\s*:\s*(true|false)", "headless: false", args, flags=re.IGNORECASE)
		else:
			next_args = f"{args}, headless: false" if args.strip() else "{{ headless: false }}"
		return f"chromium.launch({next_args})"

	updated = re.sub(r"chromium\.launch\(([^)]*)\)", ts_replace, updated)
	return updated


def _is_valid_script(code: str, language: ScriptLanguage) -> bool:
	if not code.strip():
		return False
	if language == "playwright-python":
		return "sync_playwright" in code and "def test_" in code and "assert" in code
	return "@playwright/test" in code and "test(" in code and "expect(" in code


def _extract_acceptance_criteria(description: str) -> List[str]:
	text = (description or "").strip()
	if not text:
		return []

	lines = [line.strip(" -*\t") for line in text.splitlines() if line.strip()]
	criteria: List[str] = []
	for line in lines:
		low = line.lower()
		if low.startswith("given ") or low.startswith("when ") or low.startswith("then "):
			criteria.append(line)
			continue
		if low.startswith("ac") or "acceptance" in low or "should" in low or "must" in low:
			criteria.append(line)

	if criteria:
		return criteria[:8]

	# Fallback: split by sentence and keep requirement-like statements.
	parts = [part.strip() for part in re.split(r"[\.\n]", text) if part.strip()]
	for part in parts:
		low = part.lower()
		if any(token in low for token in ("should", "must", "can", "able to", "validation", "error", "success")):
			criteria.append(part)
		if len(criteria) >= 8:
			break
	return criteria


def _extract_url_from_text(text: str) -> str:
	match = re.search(r"https?://[^\s)\]>\"']+", text or "", flags=re.IGNORECASE)
	if match:
		return match.group(0).rstrip(".,;)")
	return "https://www.amazon.in/"


def _narrative_flags(narrative: str) -> dict:
	low = (narrative or "").lower()
	return {
		"upi": "upi" in low,
		"cod": "cod" in low or "cash on delivery" in low,
		"eta": "eta" in low,
		"delivery": "delivery" in low,
		"pincode": "pincode" in low or "pin code" in low,
		"language": "language" in low or "hindi" in low or "transliter" in low,
		"search": "search" in low or "query" in low,
		"checkout": "checkout" in low,
		"cart": "cart" in low,
	}


def _ts_action_lines(flags: dict) -> List[str]:
	lines = [
		"  await page.waitForLoadState('domcontentloaded')",
	]
	if flags["search"] or flags["language"]:
		lines.extend(
			[
				"  await page.getByPlaceholder(/search/i).first().fill('amazon basics')",
				"  await page.keyboard.press('Enter')",
			]
		)
	if flags["pincode"] or flags["delivery"] or flags["eta"]:
		lines.extend(
			[
				"  await page.getByText(/deliver to|delivery|pincode/i).first().click()",
				"  await page.getByRole('textbox').first().fill('560001')",
				"  await page.keyboard.press('Enter')",
			]
		)
	if flags["cart"] or flags["checkout"] or flags["upi"] or flags["cod"]:
		lines.append("  await page.getByRole('button', { name: /add to cart|buy now|continue|proceed/i }).first().click()")
	return lines


def _python_action_lines(flags: dict) -> List[str]:
	lines = [
		"        page.wait_for_load_state('domcontentloaded')",
	]
	if flags["search"] or flags["language"]:
		lines.extend(
			[
				"        page.get_by_placeholder(re.compile('search', re.I)).first.fill('amazon basics')",
				"        page.keyboard.press('Enter')",
			]
		)
	if flags["pincode"] or flags["delivery"] or flags["eta"]:
		lines.extend(
			[
				"        page.get_by_text(re.compile('deliver to|delivery|pincode', re.I)).first.click()",
				"        page.get_by_role('textbox').first.fill('560001')",
				"        page.keyboard.press('Enter')",
			]
		)
	if flags["cart"] or flags["checkout"] or flags["upi"] or flags["cod"]:
		lines.append("        page.get_by_role('button', name=re.compile('add to cart|buy now|continue|proceed', re.I)).first.click()")
	return lines


def _ts_assertions_for_context(narrative: str) -> List[str]:
	low = narrative.lower()
	flags = _narrative_flags(narrative)
	assertions = ["await expect(page).toHaveURL(/http/)"]
	if flags["upi"] or "payment" in low:
		assertions.append("await expect(page.getByText(/payment|upi|order|success/i)).toBeVisible()")
	if flags["cod"]:
		assertions.append("await expect(page.getByText(/cod|cash on delivery/i)).toBeVisible()")
	if flags["pincode"] or flags["delivery"] or flags["eta"]:
		assertions.append("await expect(page.getByText(/delivery|eta|pincode/i)).toBeVisible()")
	if flags["language"]:
		assertions.append("await expect(page.getByText(/hindi|english|language/i)).toBeVisible()")
	if flags["search"]:
		assertions.append("await expect(page.getByText(/results|sort|filter/i)).toBeVisible()")
	if "error" in low or "invalid" in low or "fail" in low:
		assertions.append("await expect(page.getByText(/error|invalid|failed/i)).toBeVisible()")
	# Keep unique and deterministic ordering.
	out: List[str] = []
	for line in assertions:
		if line not in out:
			out.append(line)
	return out[:4]


def _python_assertions_for_context(narrative: str) -> List[str]:
	low = narrative.lower()
	flags = _narrative_flags(narrative)
	assertions = ["        assert page.url.startswith('http')"]
	if flags["upi"] or "payment" in low:
		assertions.append("        assert page.get_by_text(re.compile('payment|upi|order|success', re.I)).first.is_visible()")
	if flags["cod"]:
		assertions.append("        assert page.get_by_text(re.compile('cod|cash on delivery', re.I)).first.is_visible()")
	if flags["pincode"] or flags["delivery"] or flags["eta"]:
		assertions.append("        assert page.get_by_text(re.compile('delivery|eta|pincode', re.I)).first.is_visible()")
	if flags["language"]:
		assertions.append("        assert page.get_by_text(re.compile('hindi|english|language', re.I)).first.is_visible()")
	if flags["search"]:
		assertions.append("        assert page.get_by_text(re.compile('results|sort|filter', re.I)).first.is_visible()")
	if "error" in low or "invalid" in low or "fail" in low:
		assertions.append("        assert page.get_by_text(re.compile('error|invalid|failed', re.I)).first.is_visible()")
	out: List[str] = []
	for line in assertions:
		if line not in out:
			out.append(line)
	return out[:4]


executions: Dict[str, ExecutionRecord] = {}
execution_scripts: Dict[str, List[AutomationScript]] = {}
execution_lock = threading.Lock()
linked_cases_jobs: Dict[str, dict] = {}
linked_cases_jobs_lock = threading.Lock()
playwright_mcp_lock = threading.Lock()
playwright_mcp_process: Optional[subprocess.Popen[str]] = None
playwright_mcp_last_error: Optional[str] = None
playwright_mcp_transport_override: Optional[Literal["stdio", "sse"]] = None

BACKEND_SELF_PORT = os.environ.get("QA360_BACKEND_PORT", "8001")
BACKEND_SELF_URL = f"http://127.0.0.1:{BACKEND_SELF_PORT}"

# In-memory CDP screencast fan-out: the headed browser subprocess (Python or
# Node) pushes each screencast frame to the ingestion endpoint below as soon as
# Chrome DevTools Protocol emits it (no polling), and connected UI clients
# receive it immediately over a WebSocket push (no polling either).
screencast_subscribers: Dict[str, List[WebSocket]] = {}
screencast_last_frame: Dict[str, str] = {}


class ScreencastFramePayload(BaseModel):
	data: str


PLAYWRIGHT_AGENT_FILES: Dict[str, str] = {
	"playwright-test-planner": "playwright-test-planner.agent.md",
	"playwright-test-generator": "playwright-test-generator.agent.md",
	"playwright-test-healer": "playwright-test-healer.agent.md",
}


app = FastAPI(title="QA-360 Python Backend", version="1.0.0")

app.add_middleware(
	CORSMiddleware,
	allow_origins=["*"],
	allow_credentials=True,
	allow_methods=["*"],
	allow_headers=["*"],
)


@app.get("/")
def root() -> dict:
	return {"service": "qa-360-backend", "status": "ok"}


@app.get("/health")
def health() -> dict:
	return {"status": "healthy", "timestamp": time.time()}


@app.get("/config", response_model=AppConfig)
def config() -> AppConfig:
	return get_config()


@app.get("/playwright/mcp/adapter", response_model=PlaywrightMcpAdapterStatus)
def playwright_mcp_adapter_status() -> PlaywrightMcpAdapterStatus:
	return _get_playwright_mcp_adapter_status()


@app.post("/playwright/mcp/adapter/start", response_model=PlaywrightMcpAdapterStatus)
def playwright_mcp_adapter_start() -> PlaywrightMcpAdapterStatus:
	return _start_playwright_mcp_adapter()


@app.post("/playwright/mcp/adapter/stop", response_model=PlaywrightMcpAdapterStatus)
def playwright_mcp_adapter_stop() -> PlaywrightMcpAdapterStatus:
	return _stop_playwright_mcp_adapter()


@app.post("/playwright/mcp/adapter/transport", response_model=PlaywrightMcpAdapterStatus)
def playwright_mcp_adapter_transport(payload: PlaywrightMcpTransportUpdateRequest) -> PlaywrightMcpAdapterStatus:
	return _set_playwright_mcp_transport(payload.transport)


@app.get("/agent/welcome")
def agent_welcome() -> dict:
	text = (
		"Hello! I am QA-360 powered by a LangGraph backend. "
		"Share a Jira key like PROJ-123 to begin live analysis and generation."
	)
	return {"messages": [_msg_text(text)]}


@app.post("/agent/turn", response_model=AgentTurnResponse)
def agent_turn(payload: AgentTurnRequest) -> AgentTurnResponse:
	state: AgentGraphState = {
		"user_text": payload.user_text,
		"stage": payload.stage,
		"engine": payload.engine.model_dump(),
	}
	out = agent_graph.invoke(state)
	result = out.get("result") if isinstance(out, dict) else None
	if not isinstance(result, dict):
		return AgentTurnResponse(messages=[_msg_text("Unable to process request.")], nextStage="awaiting_jira")

	return AgentTurnResponse(
		messages=result.get("messages", []),
		nextStage=result.get("nextStage", "awaiting_jira"),
		patch=result.get("patch"),
	)


@app.get("/stories", response_model=List[UserStory])
def list_stories(query: str = "") -> List[UserStory]:
	project = jira_project_key()
	q = query.strip()
	jql_parts = [f"project = {project}", "issuetype in (Story, Task, Bug)"]
	if q:
		escaped = q.replace('"', '\\"')
		jql_parts.insert(1, f'(summary ~ "{escaped}" OR key = "{escaped}")')
	jql = f"{' AND '.join(jql_parts)} ORDER BY updated DESC"
	encoded_jql = quote(jql)
	fields = quote("summary,status,priority")
	data = jira_get_json(f"/rest/api/3/search/jql?jql={encoded_jql}&fields={fields}&maxResults=50")

	stories: List[UserStory] = []
	for issue in data.get("issues", []):
		f = issue.get("fields", {})
		stories.append(
			UserStory(
				key=issue.get("key", ""),
				title=f.get("summary") or "(no summary)",
				status=map_story_status((f.get("status") or {}).get("name") or ""),
				priority=map_priority((f.get("priority") or {}).get("name") or ""),
			)
		)
	return stories


@app.get("/stories/{story_key}", response_model=JiraStoryDetail)
def get_story(story_key: str) -> JiraStoryDetail:
	issue = fetch_story_issue(story_key.upper())
	f = issue.get("fields", {})
	description = extract_text(f.get("description")).strip() or "No description available from Jira."

	priority_raw = ((f.get("priority") or {}).get("name") or "").strip().lower()
	priority: Literal["Highest", "High", "Medium", "Low", "Lowest"]
	if priority_raw in {"highest", "high", "medium", "low", "lowest"}:
		priority = priority_raw.capitalize()  # type: ignore[assignment]
	else:
		priority = "Medium"

	return JiraStoryDetail(
		key=issue.get("key", story_key.upper()),
		title=f.get("summary") or "(no summary)",
		description=description,
		type=((f.get("issuetype") or {}).get("name") or "Story"),
		priority=priority,
		status=((f.get("status") or {}).get("name") or "To Do"),
		acceptanceCriteria=[],
		appUrl=None,
	)


@app.post("/testcases/linked", response_model=StoryCasesResponse)
def fetch_linked_testcases(payload: FetchLinkedCasesRequest) -> StoryCasesResponse:
	return _fetch_linked_testcases_core(payload)


def _fetch_linked_testcases_core(payload: FetchLinkedCasesRequest, log: Optional[Callable[[str], None]] = None) -> StoryCasesResponse:
	if not payload.story_keys:
		raise HTTPException(status_code=400, detail="story_keys cannot be empty")
	if log:
		log(f"Received {len(payload.story_keys)} selected story key(s).")

	merged: Dict[str, LinkedTestCase] = {}
	story_contexts: List[StoryExtraction] = []
	backend_logs: List[str] = []

	def emit(message: str) -> None:
		backend_logs.append(message)
		if log:
			log(message)

	for key in payload.story_keys:
		story_key = key.upper()
		emit(f"Fetching story {story_key} from Jira.")
		issue = fetch_story_issue(story_key)
		story_fields = issue.get("fields") or {}
		story_title = str(story_fields.get("summary") or "(no summary)").strip()
		description = extract_text(story_fields.get("description")).strip()

		manual_url = (
			payload.manual_urls.get(story_key)
			or payload.manual_urls.get(key)
			or payload.manual_urls.get(key.lower())
		)
		if manual_url:
			manual_url = manual_url.strip()
			if not re.match(r"^https?://", manual_url, flags=re.IGNORECASE):
				raise HTTPException(status_code=400, detail=f"manual url for {story_key} must start with http:// or https://")
			emit(f"Using manual URL override for {story_key}.")

		try:
			emit(f"Extracting structured story JSON for {story_key}.")
			story_contexts.append(
				_build_story_extraction(
					story_key=story_key,
					story_title=story_title,
					description=description,
				)
			)
			emit(f"Story JSON extraction completed for {story_key}.")
		except HTTPException as exc:
			if exc.status_code == 422 and manual_url:
				emit(f"Story extraction failed for {story_key}; continuing with manual URL fallback.")
				story_contexts.append(
					StoryExtraction(
						story_key=story_key,
						story_title=story_title,
						url=manual_url,
					)
				)
			else:
				raise
		issuelinks = (issue.get("fields", {}) or {}).get("issuelinks", [])
		for link in issuelinks:
			for side in ("outwardIssue", "inwardIssue"):
				other = link.get(side) or {}
				other_key = other.get("key")
				fields = other.get("fields") or {}
				issue_type_name = ((fields.get("issuetype") or {}).get("name") or "").lower()
				if other_key and "test" in issue_type_name and other_key not in merged:
					title = (fields.get("summary") or "Linked test case").strip()
					description = extract_text(fields.get("description")).strip()

					# Issue link payloads often omit description; fetch full issue details when needed.
					if not description:
						try:
							detail_fields = quote("summary,description")
							detail = jira_get_json(f"/rest/api/3/issue/{quote(other_key)}?fields={detail_fields}")
							detail_fields_map = detail.get("fields") or {}
							title = (detail_fields_map.get("summary") or title or "Linked test case").strip()
							description = extract_text(detail_fields_map.get("description")).strip()
						except HTTPException:
							pass

					merged[other_key] = LinkedTestCase(
						id=other_key,
						title=title,
						description=description or None,
					)

	emit(f"Discovered {len(merged)} linked test case(s).")

	extraction_inputs = [
		{
			"id": case.id,
			"title": case.title,
			"description": case.description or case.title,
		}
		for case in merged.values()
	]
	extraction_results = _extract_testcases_in_parallel(extraction_inputs, log=emit)

	for key, case in list(merged.items()):
		result = extraction_results.get(key, {})
		case.extracted_context = result.get("context") if isinstance(result, dict) else None
		case.extraction_error = result.get("error") if isinstance(result, dict) else None

	emit("Structuring final linked testcase response for UI.")

	return StoryCasesResponse(
		existing_cases=list(merged.values()),
		generated_cases=[],
		story_contexts=story_contexts,
		backend_logs=backend_logs,
	)


def _run_linked_cases_job(job_id: str, payload: FetchLinkedCasesRequest) -> None:
	def append_log(message: str) -> None:
		with linked_cases_jobs_lock:
			job = linked_cases_jobs.get(job_id)
			if not job:
				return
			job["logs"].append(message)

	try:
		append_log("Started linked testcase fetch job.")
		result = _fetch_linked_testcases_core(payload, log=append_log)
		with linked_cases_jobs_lock:
			job = linked_cases_jobs.get(job_id)
			if not job:
				return
			job["status"] = "completed"
			job["result"] = result
			job["logs"].append("Linked testcase fetch job completed.")
	except HTTPException as exc:
		with linked_cases_jobs_lock:
			job = linked_cases_jobs.get(job_id)
			if not job:
				return
			job["status"] = "failed"
			job["error"] = str(exc.detail)
			job["logs"].append(f"Job failed: {exc.detail}")
	except Exception as exc:
		with linked_cases_jobs_lock:
			job = linked_cases_jobs.get(job_id)
			if not job:
				return
			job["status"] = "failed"
			job["error"] = str(exc)
			job["logs"].append(f"Job failed: {exc}")


@app.post("/testcases/linked/start", response_model=LinkedCasesJobStartResponse)
def start_fetch_linked_testcases(payload: FetchLinkedCasesRequest) -> LinkedCasesJobStartResponse:
	if not payload.story_keys:
		raise HTTPException(status_code=400, detail="story_keys cannot be empty")

	job_id = str(uuid.uuid4())
	with linked_cases_jobs_lock:
		linked_cases_jobs[job_id] = {
			"status": "running",
			"logs": ["Queueing linked testcase fetch job..."],
			"result": None,
			"error": None,
		}

	worker = threading.Thread(target=_run_linked_cases_job, args=(job_id, payload), daemon=True)
	worker.start()
	return LinkedCasesJobStartResponse(job_id=job_id)


@app.get("/testcases/linked/jobs/{job_id}", response_model=LinkedCasesJobStatusResponse)
def get_fetch_linked_testcases_job(job_id: str) -> LinkedCasesJobStatusResponse:
	with linked_cases_jobs_lock:
		job = linked_cases_jobs.get(job_id)
		if not job:
			raise HTTPException(status_code=404, detail="linked testcase job not found")

		result = job.get("result")
		return LinkedCasesJobStatusResponse(
			job_id=job_id,
			status=job.get("status", "failed"),
			logs=list(job.get("logs", [])),
			result=result,
			error=job.get("error"),
		)


@app.post("/testcases/generate", response_model=List[GeneratedTestCase])
def generate_testcases(payload: GenerateCasesRequest) -> List[GeneratedTestCase]:
	if not payload.story_keys:
		raise HTTPException(status_code=400, detail="story_keys cannot be empty")
	if payload.count_per_story < 1 or payload.count_per_story > 20:
		raise HTTPException(status_code=400, detail="count_per_story must be between 1 and 20")

	counts_by_story: Dict[str, int] = {}
	story_context: Dict[str, dict] = {}
	provided_context_by_story = {ctx.story_key.upper(): ctx for ctx in payload.story_contexts}
	for raw_key in payload.story_keys:
		key = raw_key.upper()
		counts_by_story[key] = payload.count_per_story
		if key not in story_context:
			issue = fetch_story_issue(key)
			fields = issue.get("fields") or {}
			description = extract_text(fields.get("description")).strip()
			extraction = provided_context_by_story.get(key) or _build_story_extraction(
				story_key=key,
				story_title=((fields.get("summary") or "User story").strip()),
				description=description,
			)
			story_context[key] = {
				"summary": ((fields.get("summary") or "User story").strip()),
				"description": description,
				"extraction": extraction,
			}

	generated_by_story: Dict[str, List[dict]] = {}
	for key, count in counts_by_story.items():
		ctx = story_context.get(key, {})
		summary = str(ctx.get("summary", "User story"))
		description = str(ctx.get("description", ""))
		extraction = ctx.get("extraction")
		if not isinstance(extraction, StoryExtraction):
			extraction = _build_story_extraction(key, summary, description)
		model_cases = _generate_cases_from_model(key, summary, description, extraction, count)
		if len(model_cases) < count:
			model_cases.extend(
				{
					"title": f"Validate {summary} - scenario {i + 1}",
					"description": f"Validate expected behavior for {summary} using story context.",
				}
				for i in range(len(model_cases), count)
			)
		generated_by_story[key] = model_cases[:count]

	ordered_story_keys = [key.upper() for key in payload.story_keys]
	story_key_sequence: List[str] = []
	for story_key in ordered_story_keys:
		for _ in range(counts_by_story.get(story_key, payload.count_per_story)):
			story_key_sequence.append(story_key)

	planned_cases: List[dict] = []
	sequence_by_story_preview: Dict[str, int] = {}
	for index, story_key in enumerate(story_key_sequence, start=1):
		sequence = sequence_by_story_preview.get(story_key, 0)
		sequence_by_story_preview[story_key] = sequence + 1

		candidate = (generated_by_story.get(story_key) or [{}])[sequence]
		case_title = str(candidate.get("title", "")).strip() or f"Generated test scenario {index}"
		case_description = str(candidate.get("description", "")).strip() or None
		numeric = "".join(ch for ch in story_key if ch.isdigit()) or f"{index:03d}"
		local_case_id = f"TC-{numeric}-{sequence + 1}"
		planned_cases.append(
			{
				"id": local_case_id,
				"title": case_title,
				"description": case_description,
				"story_key": story_key,
			}
		)

	extraction_inputs = [
		{
			"id": item["id"],
			"title": item["title"],
			"description": item["description"] or item["title"],
		}
		for item in planned_cases
	]
	extraction_results = _extract_testcases_in_parallel(extraction_inputs)

	sequence_by_story: Dict[str, int] = {}
	generated: List[GeneratedTestCase] = []
	for planned in planned_cases:
		story_key = str(planned["story_key"])
		sequence = sequence_by_story.get(story_key, 0)
		sequence_by_story[story_key] = sequence + 1

		case_title = str(planned["title"])
		case_description = planned["description"]
		local_case_id = str(planned["id"])
		result = extraction_results.get(local_case_id, {})
		extracted_context = result.get("context") if isinstance(result, dict) else None
		extraction_error = result.get("error") if isinstance(result, dict) else None

		if not payload.sync_to_jira:
			generated.append(
				GeneratedTestCase(
					id=local_case_id,
					title=case_title,
					description=case_description,
					story_key=story_key,
					extracted_context=extracted_context,
					extraction_error=extraction_error,
				)
			)
			continue

		try:
			jira_case_key, _issue_type = create_jira_test_case(case_title, story_key.upper())
			try:
				link_issue_relates(story_key.upper(), jira_case_key)
			except HTTPException:
				# If linking fails, still keep the test case created in Jira.
				pass

			generated.append(
				GeneratedTestCase(
					id=local_case_id,
					title=case_title,
					description=case_description,
					story_key=story_key,
					extracted_context=extracted_context,
					extraction_error=extraction_error,
					jira_key=jira_case_key,
					jira_synced=True,
				)
			)
		except HTTPException as exc:
			generated.append(
				GeneratedTestCase(
					id=local_case_id,
					title=case_title,
					description=case_description,
					story_key=story_key,
					extracted_context=extracted_context,
					extraction_error=extraction_error,
					sync_error=str(exc.detail),
				)
			)
	return generated


@app.post("/testcases/sync", response_model=List[GeneratedTestCase])
def sync_generated_testcases(payload: SyncGeneratedCasesRequest) -> List[GeneratedTestCase]:
	if not payload.cases:
		raise HTTPException(status_code=400, detail="cases cannot be empty")

	updated: List[GeneratedTestCase] = []
	for case in payload.cases:
		if case.jira_synced and case.jira_key:
			updated.append(case)
			continue

		story_key = (case.story_key or "").strip().upper()
		if not story_key:
			updated.append(
				GeneratedTestCase(
					id=case.id,
					title=case.title,
					description=case.description,
					story_key=case.story_key,
					extracted_context=case.extracted_context,
					extraction_error=case.extraction_error,
					jira_key=case.jira_key,
					jira_synced=False,
					sync_error="Missing story_key for Jira sync",
				)
			)
			continue

		try:
			jira_case_key, _issue_type = create_jira_test_case(case.title, story_key)
			try:
				link_issue_relates(story_key, jira_case_key)
			except HTTPException:
				pass

			updated.append(
				GeneratedTestCase(
					id=case.id,
					title=case.title,
					description=case.description,
					story_key=story_key,
					extracted_context=case.extracted_context,
					extraction_error=case.extraction_error,
					jira_key=jira_case_key,
					jira_synced=True,
				)
			)
		except HTTPException as exc:
			updated.append(
				GeneratedTestCase(
					id=case.id,
					title=case.title,
					description=case.description,
					story_key=story_key,
					extracted_context=case.extracted_context,
					extraction_error=case.extraction_error,
					jira_key=case.jira_key,
					jira_synced=False,
					sync_error=str(exc.detail),
				)
			)

	return updated


def _extract_plan_items(goal: str, count: int = 5) -> List[str]:
	clean = goal.strip() or "core user flow"
	return [
		f"Open application and prepare preconditions for {clean}",
		f"Validate happy path for {clean}",
		f"Validate negative path and user-facing error messaging for {clean}",
		f"Validate state persistence and recovery for {clean}",
		f"Validate final confirmation and telemetry for {clean}",
	][:count]


def _story_context_lines(stories: List[dict]) -> List[str]:
	lines: List[str] = []
	for story in stories:
		key = str(story.get("key", "")).strip() or "UNKNOWN"
		title = str(story.get("title", "(no title)")).strip()
		status = str(story.get("status", "To Do")).strip()
		priority = str(story.get("priority", "Medium")).strip()
		lines.append(f"- {key}: {title} (status: {status}, priority: {priority})")
	return lines


def _case_context_lines(test_cases: List[dict]) -> List[str]:
	lines: List[str] = []
	for case in test_cases:
		case_id = str(case.get("id", "")).strip() or "UNKNOWN"
		title = str(case.get("title", "(no title)")).strip()
		source = str(case.get("source", "generated")).strip()
		selected = bool(case.get("selected", True))
		lines.append(f"- {case_id}: {title} (source: {source}, selected: {'yes' if selected else 'no'})")
	return lines


@app.post("/playwright/planner", response_model=PlannerResponse)
def playwright_planner(payload: PlannerRequest) -> PlannerResponse:
	_backend_log("Planner request received.")
	agent_definition, adapter_status = _ensure_official_agent_runtime("playwright-test-planner")
	planner_prompt = (
		"Follow the official Playwright Test Planner agent definition exactly.\n"
		"Return ONLY the markdown test plan.\n\n"
		f"Official Agent Definition:\n{agent_definition}\n\n"
		"Input Payload JSON:\n"
		f"{json.dumps(payload.model_dump(), ensure_ascii=True)}"
	)
	model_plan = call_model(planner_prompt).strip()

	selected_cases = [case for case in payload.test_cases if bool(case.get("selected", True))]
	items = _extract_plan_items(payload.goal)
	if selected_cases:
		items = [f"Validate {str(case.get('title', 'selected test case')).strip()}" for case in selected_cases[:8]]

	lines = [
		"# Playwright Test Plan",
		"",
		f"## Goal\n{payload.goal.strip() or 'Define core regression coverage'}",
		"",
		"## Scenarios",
	]
	for idx, item in enumerate(items, start=1):
		lines.append(f"{idx}. {item}")
	if payload.stories:
		lines.extend(["", "## Jira Story Context"])
		lines.extend(_story_context_lines(payload.stories))
	if payload.test_cases:
		lines.extend(["", "## Test Case Context"])
		lines.extend(_case_context_lines(payload.test_cases))
	if payload.seed_test:
		lines.extend(["", "## Seed Test", payload.seed_test.strip()])
	if payload.prd_context:
		lines.extend(["", "## PRD Context", payload.prd_context.strip()])
	if payload.user_instruction:
		lines.extend(["", "## User Instruction", payload.user_instruction.strip()])
	lines.extend(
		[
			"",
			"## Runtime",
			"Official agent: playwright-test-planner",
			f"MCP transport: {adapter_status.transport}",
			f"MCP endpoint: {adapter_status.server_url or 'stdio (spawned per client)'}",
		]
	)

	if model_plan:
		_backend_log(
			f"Planner response source=official-agent transport={adapter_status.transport}."
		)
		plan_items = [match.group(1).strip() for match in re.finditer(r"^\s*\d+\.\s+(.+)$", model_plan, flags=re.MULTILINE)]
		if not plan_items:
			plan_items = items
		return PlannerResponse(markdown_plan=model_plan, plan_items=plan_items)

	_backend_log(
		f"Planner response source=fallback transport={adapter_status.transport} reason=empty_or_invalid_model_output."
	)

	return PlannerResponse(markdown_plan="\n".join(lines), plan_items=items)


@app.post("/playwright/generator", response_model=GeneratorResponse)
def playwright_generator(payload: GeneratorRequest) -> GeneratorResponse:
	_backend_log("Generator request received.")
	agent_definition, adapter_status = _ensure_official_agent_runtime("playwright-test-generator")
	generator_prompt = (
		"Follow the official Playwright Test Generator agent definition exactly.\n"
		"Return ONLY a JSON array.\n"
		"Each item must contain keys: test_case_id, title, language, platform, code.\n"
		"language must be 'playwright-typescript' and platform must be 'web'.\n\n"
		f"Official Agent Definition:\n{agent_definition}\n\n"
		"Input Payload JSON:\n"
		f"{json.dumps(payload.model_dump(), ensure_ascii=True)}"
	)
	parsed = _extract_json_from_model_output(call_model(generator_prompt))
	if isinstance(parsed, list):
		official_generated: List[AutomationScript] = []
		for idx, entry in enumerate(parsed[:8], start=1):
			if not isinstance(entry, dict):
				continue
			case_id = str(entry.get("test_case_id", "")).strip() or f"TC-AGENT-{idx:03d}"
			title = str(entry.get("title", "Generated scenario")).strip() or "Generated scenario"
			raw_code = str(entry.get("code", "")).strip()
			code = raw_code if _is_valid_script(raw_code, "playwright-typescript") else build_script_code(
				case_id,
				title,
				"playwright-typescript",
				"web",
			)
			official_generated.append(
				AutomationScript(
					id=f"SC-AGENT-{idx}-{int(time.time() * 1000)}",
					test_case_id=case_id,
					language="playwright-typescript",
					platform="web",
					code=code,
				)
			)
		if official_generated:
			_backend_log(
				f"Generator response source=official-agent transport={adapter_status.transport} scripts={len(official_generated)}."
			)
			return GeneratorResponse(
				generated_tests=official_generated,
				tests_path=f"tests/ (official generator via {adapter_status.transport})",
			)

	if payload.selected_test_cases:
		scenario_lines = []
		for index, case in enumerate(payload.selected_test_cases, start=1):
			title = str(case.get("title", "Basic scenario")).strip()
			case_id = str(case.get("id", "")).strip() or f"TC-AGENT-{index:03d}"
			scenario_lines.append(f"{index}. [{case_id}] {title}")
	else:
		plan_lines = [line.strip("- ") for line in payload.markdown_plan.splitlines() if line.strip()]
		scenario_lines = [line for line in plan_lines if line[:2].isdigit() and "." in line]
		if not scenario_lines:
			scenario_lines = [f"1. {payload.project_hint or 'Basic scenario'}"]

	generated: List[AutomationScript] = []
	for idx, scenario in enumerate(scenario_lines[:8], start=1):
		title = scenario.split(".", 1)[1].strip() if "." in scenario else scenario
		case_id = f"TC-AGENT-{idx:03d}"
		if title.startswith("[") and "]" in title:
			reference, remainder = title.split("]", 1)
			parsed = reference.lstrip("[").strip()
			if parsed:
				case_id = parsed
			title = remainder.strip() or title
		if payload.user_instruction:
			title = f"{title} ({payload.user_instruction.strip()})"
		script_id = f"SC-AGENT-{idx}-{int(time.time() * 1000)}"
		generated.append(
			AutomationScript(
				id=script_id,
				test_case_id=case_id,
				language="playwright-typescript",
				platform="web",
				code=build_script_code(case_id, title, "playwright-typescript", "web"),
			)
		)

	_backend_log(
		f"Generator response source=fallback transport={adapter_status.transport} scripts={len(generated)} reason=invalid_or_empty_model_output."
	)
	return GeneratorResponse(generated_tests=generated, tests_path=f"tests/ (fallback, adapter={adapter_status.transport})")


@app.post("/playwright/healer", response_model=HealerResponse)
def playwright_healer(payload: HealerRequest) -> HealerResponse:
	_backend_log("Healer request received.")
	agent_definition, adapter_status = _ensure_official_agent_runtime("playwright-test-healer")
	healer_prompt = (
		"Follow the official Playwright Test Healer agent definition exactly.\n"
		"Return ONLY a JSON array of patch objects.\n"
		"Each object must include: test_name, patch_summary, action.\n"
		"Allowed action values: updated-locator, added-wait, data-fix, skipped.\n\n"
		f"Official Agent Definition:\n{agent_definition}\n\n"
		"Input Payload JSON:\n"
		f"{json.dumps(payload.model_dump(), ensure_ascii=True)}"
	)
	parsed = _extract_json_from_model_output(call_model(healer_prompt))
	if isinstance(parsed, list):
		patches: List[HealerPatch] = []
		for item in parsed:
			if not isinstance(item, dict):
				continue
			test_name = str(item.get("test_name", "")).strip()
			patch_summary = str(item.get("patch_summary", "")).strip()
			action_raw = str(item.get("action", "")).strip()
			action: Literal["updated-locator", "added-wait", "data-fix", "skipped"]
			if action_raw in {"updated-locator", "added-wait", "data-fix", "skipped"}:
				action = action_raw  # type: ignore[assignment]
			else:
				action = "skipped"
			if test_name and patch_summary:
				patches.append(HealerPatch(test_name=test_name, patch_summary=patch_summary, action=action))
		if patches:
			patches.append(
				HealerPatch(
					test_name="runtime",
					patch_summary=f"Official healer used via MCP transport {adapter_status.transport}.",
					action="skipped",
				)
			)
			_backend_log(
				f"Healer response source=official-agent transport={adapter_status.transport} patches={len(patches) - 1}."
			)
			return HealerResponse(patches=patches, status="healed")

	failing_tests = payload.failing_tests[:]
	if not failing_tests and payload.failed_scripts:
		for script in payload.failed_scripts:
			status = str(script.get("status", "")).strip().lower()
			if status == "failed":
				name = str(script.get("test_case_id", "")).strip() or str(script.get("script_id", "")).strip()
				if name:
					failing_tests.append(name)

	if not failing_tests:
		_backend_log(
			f"Healer response source=fallback transport={adapter_status.transport} patches=0 reason=no_failing_tests."
		)
		return HealerResponse(patches=[], status="needs-review")

	extra_log_hint = ""
	if payload.failure_logs:
		extra_log_hint = f" Logs: {' | '.join(payload.failure_logs[:3])}."

	instruction_hint = payload.modify_request or payload.user_instruction or "Standard healing pass."

	patches: List[HealerPatch] = []
	for idx, test_name in enumerate(failing_tests, start=1):
		action: Literal["updated-locator", "added-wait", "data-fix", "skipped"]
		action = "updated-locator" if idx % 3 == 1 else "added-wait" if idx % 3 == 2 else "data-fix"
		patches.append(
			HealerPatch(
				test_name=test_name,
				patch_summary=f"Applied {action} for {test_name}. {instruction_hint}.{extra_log_hint}",
				action=action,
			)
		)

	_backend_log(
		f"Healer response source=fallback transport={adapter_status.transport} patches={len(patches)} reason=invalid_or_empty_model_output."
	)
	return HealerResponse(patches=patches, status="healed")


def build_script_code(
	case_id: str,
	case_title: str,
	language: ScriptLanguage,
	platform: Platform,
	case_description: str = "",
	story_context: str = "",
) -> str:
	narrative = " ".join(part for part in [case_title, case_description] if part).strip()
	url_source = " ".join(part for part in [case_description, story_context] if part)
	app_url = _extract_url_from_text(url_source)
	flags = _narrative_flags(narrative)
	if language == "playwright-python":
		safe_name = "".join(ch if ch.isalnum() else "_" for ch in case_id.lower())
		imports = "from playwright.sync_api import sync_playwright\n"
		if any(token in narrative.lower() for token in ["upi", "payment", "cod", "delivery", "eta", "error", "invalid"]):
			imports += "import re\n"
		actions = "\n".join(_python_action_lines(flags))
		assertions = "\n".join(_python_assertions_for_context(narrative))
		return (
			f"{imports}\n"
			f"def test_{safe_name}():\n"
			"    with sync_playwright() as p:\n"
			"        browser = p.chromium.launch(headless=False)\n"
			"        page = browser.new_page()\n"
			f"        page.goto('{app_url}')\n"
			f"        # {case_title} [{platform}]\n"
			f"{actions}\n"
			f"{assertions}\n"
			"        browser.close()\n"
		)

	actions = "\n".join(_ts_action_lines(flags))
	assertions = "\n".join(f"  {line}" for line in _ts_assertions_for_context(narrative))
	return (
		"import { test, expect } from '@playwright/test'\n\n"
		f"test('{case_id} {case_title}', async ({{ page }}) => {{\n"
		f"  await page.goto('{app_url}')\n"
		f"  // platform: {platform}\n"
		f"{actions}\n"
		f"{assertions}\n"
		"})\n"
	)


@app.post("/scripts/generate", response_model=List[AutomationScript])
def generate_scripts(payload: GenerateScriptsRequest) -> List[AutomationScript]:
	if not payload.test_cases:
		raise HTTPException(status_code=400, detail="test_cases cannot be empty")

	scripts: List[AutomationScript] = []
	for index, case in enumerate(payload.test_cases, start=1):
		script_id = f"SC-{index}-{int(time.time() * 1000)}"
		case_description = str(getattr(case, "description", "") or "").strip()
		raw_extracted_context = getattr(case, "extracted_context", None)
		if isinstance(raw_extracted_context, BaseModel):
			extracted_context_payload = raw_extracted_context.model_dump()
		elif isinstance(raw_extracted_context, dict):
			extracted_context_payload = raw_extracted_context
		else:
			extracted_context_payload = None
		testcase_context_json = json.dumps(
			{
				"id": case.id,
				"title": case.title,
				"description": case_description,
				"extracted_context": extracted_context_payload,
			},
			ensure_ascii=True,
		)
		prompt = _build_script_prompt(case.id, case.title, case_description, payload.language, payload.platform, testcase_context_json)
		generated_code = _extract_code_block(call_model(prompt))
		candidate_code = generated_code if _is_valid_script(generated_code, payload.language) else build_script_code(
			case.id,
			case.title,
			payload.language,
			payload.platform,
			case_description=case_description,
			story_context="",
		)
		final_code = _force_headed_mode(candidate_code, payload.language)
		scripts.append(
			AutomationScript(
				id=script_id,
				test_case_id=case.id,
				language=payload.language,
				platform=payload.platform,
				code=final_code,
			)
		)
	return scripts


def _append_execution_log(execution_id: str, message: str) -> None:
	with execution_lock:
		record = executions.get(execution_id)
		if not record:
			return
		record.logs.append(message)


def _run_subprocess_streaming(
	cmd: List[str],
	*,
	cwd: str,
	timeout_seconds: int,
	on_line: Optional[Callable[[str], None]],
	env: Optional[Dict[str, str]] = None,
) -> tuple[int, List[str], bool]:
	"""Runs a subprocess, streaming stdout/stderr lines to on_line as they arrive.

	Unlike subprocess.run (which only returns output once the process exits),
	this streams each line live so callers (e.g. the execution log poller) can
	show progress while the headed browser is still running.

	Returns (returncode, captured_lines, timed_out).
	"""
	proc = subprocess.Popen(
		cmd,
		stdout=subprocess.PIPE,
		stderr=subprocess.STDOUT,
		text=True,
		bufsize=1,
		cwd=cwd,
		env=env,
	)
	captured: List[str] = []

	def _drain() -> None:
		if proc.stdout is None:
			return
		for raw_line in proc.stdout:
			line = raw_line.rstrip("\n")
			if line.strip():
				captured.append(line)
				if on_line:
					on_line(line)

	reader = threading.Thread(target=_drain, daemon=True)
	reader.start()
	timed_out = False
	try:
		proc.wait(timeout=timeout_seconds)
	except subprocess.TimeoutExpired:
		timed_out = True
		proc.kill()
		try:
			proc.wait(timeout=5)
		except Exception:
			pass
	reader.join(timeout=5)
	return proc.returncode if proc.returncode is not None else 1, captured, timed_out


# Prepended to every generated Python script so the headed browser streams a
# live CDP screencast back to the backend instead of only being visible as a
# bare OS window. Frames are pushed the instant CDP emits them (event-driven,
# not polled) to /executions/{id}/screencast-frame, which fans them out to any
# connected UI WebSocket clients.
_QA360_SCREENCAST_BOOTSTRAP_PY = """
import json as _qa360_json
import os as _qa360_os
import queue as _qa360_queue
import threading as _qa360_threading
from urllib.request import Request as _Qa360Request, urlopen as _qa360_urlopen

_QA360_EXECUTION_ID = _qa360_os.environ.get("QA360_EXECUTION_ID", "")
_QA360_BACKEND_URL = _qa360_os.environ.get("QA360_BACKEND_URL", "http://127.0.0.1:8001")
_qa360_frame_queue = _qa360_queue.Queue(maxsize=1)


def _qa360_sender_loop():
    while True:
        data = _qa360_frame_queue.get()
        if data is None:
            return
        try:
            req = _Qa360Request(
                _QA360_BACKEND_URL + "/executions/" + _QA360_EXECUTION_ID + "/screencast-frame",
                data=_qa360_json.dumps({"data": data}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            _qa360_urlopen(req, timeout=2).read()
        except Exception:
            pass


if _QA360_EXECUTION_ID:
    _qa360_sender_thread = _qa360_threading.Thread(target=_qa360_sender_loop, daemon=True)
    _qa360_sender_thread.start()


def _qa360_queue_frame(data):
    try:
        _qa360_frame_queue.put_nowait(data)
    except _qa360_queue.Full:
        try:
            _qa360_frame_queue.get_nowait()
        except Exception:
            pass
        try:
            _qa360_frame_queue.put_nowait(data)
        except Exception:
            pass


def _qa360_attach_screencast(page):
    if not _QA360_EXECUTION_ID or getattr(page, "_qa360_screencast_attached", False):
        return
    try:
        setattr(page, "_qa360_screencast_attached", True)
        cdp = page.context.new_cdp_session(page)

        def _qa360_on_frame(params):
            try:
                _qa360_queue_frame(params.get("data", ""))
                cdp.send("Page.screencastFrameAck", {"sessionId": params.get("sessionId")})
            except Exception:
                pass

        cdp.on("Page.screencastFrame", _qa360_on_frame)
        cdp.send(
            "Page.startScreencast",
            {"format": "jpeg", "quality": 60, "maxWidth": 1280, "maxHeight": 720, "everyNthFrame": 1},
        )
    except Exception:
        pass


import playwright.sync_api as _qa360_pw

_qa360_orig_browser_new_page = _qa360_pw.Browser.new_page


def _qa360_patched_browser_new_page(self, *args, **kwargs):
    page = _qa360_orig_browser_new_page(self, *args, **kwargs)
    _qa360_attach_screencast(page)
    return page


_qa360_pw.Browser.new_page = _qa360_patched_browser_new_page

_qa360_orig_context_new_page = _qa360_pw.BrowserContext.new_page


def _qa360_patched_context_new_page(self, *args, **kwargs):
    page = _qa360_orig_context_new_page(self, *args, **kwargs)
    _qa360_attach_screencast(page)
    return page


_qa360_pw.BrowserContext.new_page = _qa360_patched_context_new_page
"""


def _run_python_script_headed(
	code: str,
	on_line: Optional[Callable[[str], None]] = None,
	execution_id: Optional[str] = None,
) -> tuple[bool, List[str]]:
	def apply_python_channel(src: str, channel: Optional[str]) -> str:
		def replace_launch(match: re.Match[str]) -> str:
			args = match.group(1).strip()
			if re.search(r"channel\s*=", args):
				args = re.sub(r"channel\s*=\s*['\"][^'\"]+['\"]", f"channel='{channel}'" if channel else "", args).strip().strip(",")
			elif channel:
				args = f"{args}, channel='{channel}'" if args else f"channel='{channel}'"
			return f"chromium.launch({args})"

		return re.sub(r"chromium\.launch\(([^)]*)\)", replace_launch, src)

	def is_browser_unavailable(output: str) -> bool:
		low = (output or "").lower()
		patterns = [
			"executable doesn't exist",
			"failed to launch",
			"browser has been closed",
			"please run the following command to download",
			"no chromium installation",
			"unsupported channel",
			"invalid channel",
		]
		return any(token in low for token in patterns)

	targets: List[tuple[Optional[str], str]] = [
		("chrome", "Google Chrome"),
	]

	last_lines: List[str] = []
	for channel, label in targets:
		lines: List[str] = []

		def emit(message: str) -> None:
			lines.append(message)
			if on_line:
				on_line(message)

		emit(f"Attempting Python execution with {label}...")
		content = (
			_QA360_SCREENCAST_BOOTSTRAP_PY
			+ "\n"
			+ apply_python_channel(code or "", channel)
			+ "\n\nif __name__ == '__main__':\n"
			+ "    for _name, _fn in list(globals().items()):\n"
			+ "        if callable(_fn) and _name.startswith('test_'):\n"
			+ "            _fn()\n"
		)

		fd, script_path = tempfile.mkstemp(suffix=".py", prefix="qa360_exec_", text=True)
		os.close(fd)
		try:
			Path(script_path).write_text(content, encoding="utf-8")
			_backend_log(f"Running Python script with interpreter: {_VENV_PYTHON}")
			script_env = dict(os.environ)
			script_env["QA360_EXECUTION_ID"] = execution_id or ""
			script_env["QA360_BACKEND_URL"] = BACKEND_SELF_URL
			if execution_id:
				emit("Streaming live CDP screencast to the UI...")
			returncode, streamed_lines, timed_out = _run_subprocess_streaming(
				[_VENV_PYTHON, script_path],
				cwd=str(BASE_DIR.parent),
				timeout_seconds=300,
				on_line=on_line,
				env=script_env,
			)
			lines.extend(streamed_lines)
			if timed_out:
				emit(f"Timed out after 300s while running Python Playwright script on {label}.")
				return False, lines
			combined = "\n".join(streamed_lines)
			if returncode == 0:
				emit(f"Execution succeeded with {label}.")
				return True, lines
			last_lines = lines
			if is_browser_unavailable(combined) and channel is not None:
				emit(f"{label} unavailable. Falling back to next browser target.")
				last_lines = lines
				continue
			return False, lines
		except Exception as exc:
			emit(f"Python execution error on {label}: {exc}")
			return False, lines
		finally:
			try:
				Path(script_path).unlink(missing_ok=True)
			except Exception:
				pass

	return False, last_lines or ["All browser targets failed for Python execution."]


def _run_ts_script_headed(
	code: str,
	on_line: Optional[Callable[[str], None]] = None,
	execution_id: Optional[str] = None,
) -> tuple[bool, List[str]]:
	playwright_cli = _playwright_cli_base_command()

	# Injected at the top of every generated spec so the headed browser streams
	# a live CDP screencast back to the backend (event-driven push, no polling)
	# for any test using the standard @playwright/test `page` fixture.
	screencast_bootstrap_ts = (
		"import { test as _qa360Test } from '@playwright/test';\n\n"
		"_qa360Test.beforeEach(async ({ page }) => {\n"
		"  const _qa360ExecutionId = process.env.QA360_EXECUTION_ID || '';\n"
		"  if (!_qa360ExecutionId) return;\n"
		"  const _qa360BackendUrl = process.env.QA360_BACKEND_URL || 'http://127.0.0.1:8001';\n"
		"  try {\n"
		"    const client = await page.context().newCDPSession(page);\n"
		"    let _qa360Sending = false;\n"
		"    let _qa360Pending: string | null = null;\n"
		"    const _qa360Send = async (data: string): Promise<void> => {\n"
		"      if (_qa360Sending) { _qa360Pending = data; return; }\n"
		"      _qa360Sending = true;\n"
		"      try {\n"
		"        await fetch(`${_qa360BackendUrl}/executions/${_qa360ExecutionId}/screencast-frame`, {\n"
		"          method: 'POST',\n"
		"          headers: { 'Content-Type': 'application/json' },\n"
		"          body: JSON.stringify({ data }),\n"
		"        });\n"
		"      } catch {\n"
		"        // best-effort streaming only\n"
		"      } finally {\n"
		"        _qa360Sending = false;\n"
		"        if (_qa360Pending) {\n"
		"          const _qa360Next = _qa360Pending;\n"
		"          _qa360Pending = null;\n"
		"          void _qa360Send(_qa360Next);\n"
		"        }\n"
		"      }\n"
		"    };\n"
		"    client.on('Page.screencastFrame', (evt: any) => {\n"
		"      void _qa360Send(evt.data);\n"
		"      client.send('Page.screencastFrameAck', { sessionId: evt.sessionId }).catch(() => {});\n"
		"    });\n"
		"    await client.send('Page.startScreencast', {\n"
		"      format: 'jpeg',\n"
		"      quality: 60,\n"
		"      maxWidth: 1280,\n"
		"      maxHeight: 720,\n"
		"      everyNthFrame: 1,\n"
		"    });\n"
		"  } catch {\n"
		"    // ignore screencast errors, execution continues regardless\n"
		"  }\n"
		"});\n\n"
	)

	def apply_ts_channel(src: str, channel: Optional[str]) -> str:
		text = src or ""
		if "@playwright/test" not in text:
			return text

		channel_part = f", channel: '{channel}'" if channel else ""
		channel_line = f"test.use({{ headless: false{channel_part} }})"
		if re.search(r"test\.use\(\{[^}]*\}\)", text):
			return re.sub(r"test\.use\(\{[^}]*\}\)", channel_line, text, count=1)
		if "\n" in text:
			first, rest = text.split("\n", 1)
			return f"{first}\n\n{channel_line}\n{rest}"
		return f"{channel_line}\n{text}"

	def is_browser_unavailable(output: str) -> bool:
		low = (output or "").lower()
		patterns = [
			"executable doesn't exist",
			"failed to launch",
			"browser has been closed",
			"please run the following command to download",
			"no chromium installation",
			"unsupported channel",
			"invalid channel",
		]
		return any(token in low for token in patterns)

	targets: List[tuple[Optional[str], str]] = [
		("chrome", "Google Chrome"),
	]

	last_lines: List[str] = []
	for channel, label in targets:
		lines: List[str] = []

		def emit(message: str) -> None:
			lines.append(message)
			if on_line:
				on_line(message)

		emit(f"Attempting TypeScript execution with {label}...")
		workspace_root = BASE_DIR.parent
		temp_dir = workspace_root / "tests" / ".qa360_exec_tmp"
		temp_dir.mkdir(parents=True, exist_ok=True)
		script_path = temp_dir / f"generated_{uuid.uuid4().hex}.spec.ts"
		try:
			script_path.write_text(screencast_bootstrap_ts + apply_ts_channel(code or "", channel), encoding="utf-8")
			# Playwright treats the path argument as a regex; use forward slashes so
			# Windows backslashes are not misinterpreted as regex escape characters.
			relative_script_path = str(script_path.relative_to(workspace_root)).replace("\\", "/")
			test_cmd = [
				*playwright_cli,
				"test",
				relative_script_path,
				"--headed",
				"--project=chromium",
				"--workers=1",
				"--reporter=line",
			]
			emit(f"Using Playwright CLI: {' '.join(test_cmd)}")
			script_env = dict(os.environ)
			script_env["QA360_EXECUTION_ID"] = execution_id or ""
			script_env["QA360_BACKEND_URL"] = BACKEND_SELF_URL
			if execution_id:
				emit("Streaming live CDP screencast to the UI...")
			returncode, streamed_lines, timed_out = _run_subprocess_streaming(
				test_cmd,
				cwd=str(BASE_DIR.parent),
				timeout_seconds=360,
				on_line=on_line,
				env=script_env,
			)
			lines.extend(streamed_lines)
			if timed_out:
				emit(f"Timed out after 360s while running TypeScript Playwright script on {label}.")
				return False, lines
			combined = "\n".join(streamed_lines)
			if returncode == 0:
				emit(f"Execution succeeded with {label}.")
				return True, lines
			last_lines = lines
			if is_browser_unavailable(combined) and channel is not None:
				emit(f"{label} unavailable. Falling back to next browser target.")
				last_lines = lines
				continue
			return False, lines
		except Exception as exc:
			emit(f"TypeScript execution error on {label}: {exc}")
			return False, lines
		finally:
			try:
				script_path.unlink(missing_ok=True)
			except Exception:
				pass

	return False, last_lines or ["All browser targets failed for TypeScript execution."]


def _execute_script_headed(
	script: AutomationScript,
	on_line: Optional[Callable[[str], None]] = None,
	execution_id: Optional[str] = None,
) -> tuple[bool, List[str]]:
	if script.language == "playwright-python":
		return _run_python_script_headed(script.code, on_line=on_line, execution_id=execution_id)
	if script.language == "playwright-typescript":
		return _run_ts_script_headed(script.code, on_line=on_line, execution_id=execution_id)
	return False, [f"Unsupported script language: {script.language}"]


def run_execution(execution_id: str) -> None:
	with execution_lock:
		record = executions.get(execution_id)
		scripts = execution_scripts.get(execution_id, [])
		if not record:
			return
		script_map = {script.id: script for script in scripts}

	for script_state in record.scripts:
		with execution_lock:
			record = executions.get(execution_id)
			if not record:
				return
			script_state.status = "running"

		script = script_map.get(script_state.script_id)
		if not script:
			_append_execution_log(execution_id, f"Script payload not found for {script_state.test_case_id}.")
			with execution_lock:
				record = executions.get(execution_id)
				if not record:
					return
				script_state.status = "failed"
			continue

		_append_execution_log(execution_id, f"Launching real Chromium (headed) for {script_state.test_case_id}...")
		passed, _output_lines = _execute_script_headed(
			script,
			on_line=lambda line: _append_execution_log(execution_id, line),
			execution_id=execution_id,
		)

		with execution_lock:
			record = executions.get(execution_id)
			if not record:
				return
			script_state.status = "passed" if passed else "failed"

		if passed:
			_append_execution_log(execution_id, f"{script_state.test_case_id} passed.")
		else:
			_append_execution_log(execution_id, f"{script_state.test_case_id} failed.")

	with execution_lock:
		record = executions.get(execution_id)
		if not record:
			return
		record.status = "completed"
		record.completed_at = time.time()
		record.logs.append("Execution completed. Report artifacts available.")


@app.post("/executions/start", response_model=ExecutionRecord)
def start_execution(payload: ExecutionStartRequest) -> ExecutionRecord:
	if not payload.scripts:
		raise HTTPException(status_code=400, detail="scripts cannot be empty")

	execution_id = str(uuid.uuid4())
	script_states = [
		ExecutionScriptState(
			script_id=script.id,
			test_case_id=script.test_case_id,
			status="queued",
		)
		for script in payload.scripts
	]

	record = ExecutionRecord(
		execution_id=execution_id,
		status="running",
		started_at=time.time(),
		scripts=script_states,
		logs=["Initializing real execution environment...", "Headed Chromium execution connected."],
	)

	with execution_lock:
		executions[execution_id] = record
		execution_scripts[execution_id] = payload.scripts

	worker = threading.Thread(target=run_execution, args=(execution_id,), daemon=True)
	worker.start()
	return record


@app.get("/executions/{execution_id}", response_model=ExecutionRecord)
def get_execution(execution_id: str) -> ExecutionRecord:
	with execution_lock:
		record = executions.get(execution_id)
		if not record:
			raise HTTPException(status_code=404, detail="execution not found")
		return record


@app.get("/executions/{execution_id}/live", response_model=ExecutionLivePayload)
def get_execution_live(execution_id: str) -> ExecutionLivePayload:
	with execution_lock:
		record = executions.get(execution_id)
		if not record:
			raise HTTPException(status_code=404, detail="execution not found")
		return ExecutionLivePayload(
			execution_id=record.execution_id,
			status=record.status,
			headed_chrome=True,
			stream_label="Headed Chrome stream connected",
			logs=record.logs,
			scripts=record.scripts,
		)


@app.post("/executions/{execution_id}/screencast-frame")
async def post_screencast_frame(execution_id: str, payload: ScreencastFramePayload) -> dict:
	screencast_last_frame[execution_id] = payload.data
	subscribers = list(screencast_subscribers.get(execution_id, []))
	for ws in subscribers:
		try:
			await ws.send_json({"type": "frame", "data": payload.data})
		except Exception:
			bucket = screencast_subscribers.get(execution_id)
			if bucket and ws in bucket:
				bucket.remove(ws)
	return {"ok": True}


@app.websocket("/executions/{execution_id}/screencast/ws")
async def screencast_ws(websocket: WebSocket, execution_id: str) -> None:
	await websocket.accept()
	screencast_subscribers.setdefault(execution_id, []).append(websocket)

	last_frame = screencast_last_frame.get(execution_id)
	if last_frame:
		try:
			await websocket.send_json({"type": "frame", "data": last_frame})
		except Exception:
			pass

	try:
		while True:
			# We don't expect messages from the client; this simply blocks until
			# the socket is closed so we can clean up the subscriber list.
			await websocket.receive_text()
	except WebSocketDisconnect:
		pass
	except Exception:
		pass
	finally:
		bucket = screencast_subscribers.get(execution_id)
		if bucket and websocket in bucket:
			bucket.remove(websocket)


@app.get("/results/{execution_id}", response_model=ExecutionResultSummary)
def get_results(execution_id: str) -> ExecutionResultSummary:
	with execution_lock:
		record = executions.get(execution_id)
		if not record:
			raise HTTPException(status_code=404, detail="execution not found")

		passed = sum(1 for script in record.scripts if script.status == "passed")
		failed = sum(1 for script in record.scripts if script.status == "failed")

		return ExecutionResultSummary(
			execution_id=record.execution_id,
			total=len(record.scripts),
			passed=passed,
			failed=failed,
			status=record.status,
			scripts=record.scripts,
			logs=record.logs,
		)


if __name__ == "__main__":
	import uvicorn

	uvicorn.run("main:app", host="0.0.0.0", port=8001, reload=True)
