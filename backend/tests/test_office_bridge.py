"""Unit and API tests for Scion Virtual Office backend."""
from __future__ import annotations

import sys
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app
from config import Settings
from demo_adapter import DemoSimulator
from models import (
    build_office_snapshot,
    build_replay_events,
    classify_role,
    extract_task_group,
    normalize_office_status,
)
from scion_client import ScionClient


class FakeScionClient(ScionClient):
    """Deterministic offline stub simulating Scion v0.4.x Hub payloads."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.sent: list[dict[str, str]] = []

    async def close(self) -> None:
        return None

    async def check_health(self) -> dict[str, object]:
        return {
            "connected": True,
            "status": "healthy",
            "scionVersion": "0.4.0",
            "uptime": "10h",
            "endpoint": "http://127.0.0.1:8080",
            "error": None,
        }

    async def fetch_snapshot(self, project_id: str | None = None) -> dict[str, object]:
        return build_office_snapshot(
            mode="live",
            hub_status=await self.check_health(),
            projects=[
                {
                    "id": "proj-acme",
                    "name": "acme-app",
                    "slug": "acme-app",
                    "gitRemote": "github.com/example/acme-app",
                }
            ],
            raw_agents=[
                {
                    "id": "ag-arch-1",
                    "name": "acme-task-215-architect-c3c916ae",
                    "template": "acme-persona-architect",
                    "project": "acme-app",
                    "projectId": "proj-acme",
                    "phase": "stopped",
                    "activity": "completed",
                    "model": "gemini-pro",
                    "resolvedHarness": "antigravity",
                    "created": "2026-12-18T18:21:41Z",
                    "updated": "2026-12-18T18:37:45Z",
                },
                {
                    "id": "ag-dev-2",
                    "name": "acme-task-215-developer-17f3d36a",
                    "template": "acme-persona-developer",
                    "project": "acme-app",
                    "projectId": "proj-acme",
                    "phase": "running",
                    "activity": "working",
                    "model": "gemini-pro",
                    "resolvedHarness": "antigravity",
                    "created": "2026-12-18T21:41:50Z",
                    "updated": "2026-12-19T00:05:34Z",
                },
                {
                    "id": "ag-dev-1",
                    "name": "acme-task-210-developer-aaaa1111",
                    "template": "acme-persona-developer",
                    "project": "acme-app",
                    "projectId": "proj-acme",
                    "phase": "stopped",
                    "activity": "limits_exceeded",
                    "model": "gemini-pro",
                    "resolvedHarness": "antigravity",
                    "created": "2026-12-17T10:00:00Z",
                    "updated": "2026-12-17T11:00:00Z",
                },
            ],
            raw_messages=[
                {
                    "id": "m-1",
                    "projectId": "proj-acme",
                    "sender": "agent:acme-task-215-developer-17f3d36a",
                    "senderId": "ag-dev-2",
                    "recipient": "user:operator",
                    "recipientId": "user:operator",
                    "agentId": "ag-dev-2",
                    "msg": "Implementing widget tests for Issue #215.",
                    "createdAt": "2026-12-19T00:05:00Z",
                }
            ],
            raw_templates=[
                {"id": "t-1", "name": "acme-persona-architect"},
                {"id": "t-2", "name": "acme-persona-developer"},
            ],
            scion_public_url="https://scion.example.ts.net:10443",
            allow_send_message=True,
            selected_project_id=project_id,
        )

    async def send_message(
        self,
        *,
        agent_id: str,
        agent_name: str,
        message: str,
        project_id: str | None = None,
    ) -> dict[str, object]:
        self.sent.append({"agent_id": agent_id, "agent_name": agent_name, "message": message})
        return {"ok": True, "via": "stub", "target": agent_name or agent_id}

    async def fetch_history_snapshot(self, project_id: str | None = None) -> dict[str, object]:
        return await self.fetch_snapshot(project_id=project_id)


def _test_settings(tmp_path: Path) -> Settings:
    return Settings(
        scion_hub_url="http://127.0.0.1:8080",
        scion_public_url="https://scion.example.ts.net:10443",
        scion_hub_token=None,
        scion_hub_token_file=tmp_path / "missing-token",
        scion_cli_path="scion",
        scion_project_dir=None,
        github_repo="",
        github_token=None,
        github_token_file=None,
        poll_interval_seconds=60.0,
        allow_send_message=True,
        default_mode="live",
        host="127.0.0.1",
        port=8090,
        static_dir=tmp_path / "dist",
    )


def test_role_classification_across_factories() -> None:
    assert classify_role("acme-persona-pm", "acme-pm")["department"] == "strategy"
    assert classify_role("startup-orchestrator", "orch")["department"] == "strategy"
    assert classify_role("acme-persona-ux", "ux")["department"] == "design"
    assert classify_role("acme-persona-architect", "arch")["department"] == "architecture"
    assert classify_role("acme-persona-developer", "dev")["department"] == "engineering"
    assert classify_role("acme-persona-security-privacy", "sec")["department"] == "qa_release"
    assert classify_role("custom-ml-researcher", "ml-1")["roleKey"] == "custom_ml_researcher"


def test_status_normalization_and_task_group() -> None:
    assert normalize_office_status("running", "working") == "working"
    assert normalize_office_status("running", "waiting_for_input") == "waiting"
    assert normalize_office_status("stopped", "limits_exceeded") == "error"
    assert normalize_office_status("stopped", "completed") == "completed"
    assert normalize_office_status("stopped", "") == "idle"
    assert extract_task_group("acme-task-215-developer-17f3d36a") == "acme-task-215"
    assert extract_task_group("acme-product-manager") is None


def test_snapshot_role_grouping_and_handoffs(tmp_path: Path) -> None:
    settings = _test_settings(tmp_path)
    stub = FakeScionClient(settings)
    app = create_app(settings=settings, client=stub, demo=DemoSimulator())

    with TestClient(app) as client:
        resp = client.get("/api/snapshot?mode=live")
        assert resp.status_code == 200
        snap = resp.json()
        assert snap["counts"]["total"] == 3
        assert snap["counts"]["working"] == 1
        assert snap["counts"]["error"] == 1
        assert snap["counts"]["completed"] == 1

        dev_rep = next(a for a in snap["agents"] if a["id"] == "ag-dev-2")
        assert dev_rep["isRoleRepresentative"] is True
        assert dev_rep["runCount"] == 2
        assert dev_rep["scionUrl"] == "https://scion.example.ts.net:10443/agents/ag-dev-2"

        assert any(
            h["fromAgentId"] == "ag-arch-1" and h["toAgentId"] == "ag-dev-2"
            for h in snap["handoffs"]
        )

        replay = client.get("/api/replay?mode=live").json()["events"]
        assert len(replay) >= 4
        assert [e["ts"] for e in replay] == sorted(e["ts"] for e in replay)

        post = client.post(
            "/api/agents/ag-dev-2/message",
            json={
                "message": "Please focus on offline tests.",
                "agentName": "acme-task-215-developer-17f3d36a",
            },
        )
        assert post.status_code == 200
        assert stub.sent[0]["agent_id"] == "ag-dev-2"


def test_demo_mode_snapshot_and_reply(tmp_path: Path) -> None:
    settings = _test_settings(tmp_path)
    stub = FakeScionClient(settings)
    app = create_app(settings=settings, client=stub, demo=DemoSimulator())

    with TestClient(app) as client:
        snap = client.get("/api/snapshot?mode=demo").json()
        assert snap["mode"] == "demo"
        assert len(snap["agents"]) == 8
        assert len(build_replay_events(snap)) > 0

        reply = client.post(
            "/api/agents/demo-pm-01/message",
            json={"message": "Ship it!", "mode": "demo"},
        )
        assert reply.status_code == 200
        assert reply.json()["via"] == "demo_simulator"


def test_storybook_sprints_endpoint_live_and_demo(tmp_path: Path) -> None:
    settings = _test_settings(tmp_path)
    stub = FakeScionClient(settings)
    app = create_app(settings=settings, client=stub, demo=DemoSimulator())

    with TestClient(app) as client:
        live = client.get("/api/sprints?mode=live")
        assert live.status_code == 200
        live_data = live.json()
        sprint_ids = [s["id"] for s in live_data["sprints"]]
        assert "sprint-215" in sprint_ids
        assert "sprint-210" in sprint_ids
        assert "full-studio-reel" in sprint_ids
        ep215 = next(s for s in live_data["sprints"] if s["id"] == "sprint-215")
        assert ep215["badge"] == "Multi-Agent Relay"
        assert any(b["kind"] == "handoff" for b in ep215["beats"])
        assert all(b["narration"] and b["headline"] for b in ep215["beats"])
        assert all(b.get("starkNarration") and b.get("starkHeadline") for b in ep215["beats"])
        assert len(live_data["castGuide"]) >= 8

        demo = client.get("/api/sprints?mode=demo")
        assert demo.status_code == 200
        demo_data = demo.json()
        demo_ids = [s["id"] for s in demo_data["sprints"]]
        assert "sprint-42" in demo_ids
        assert "sprint-41" in demo_ids
        ep41 = next(s for s in demo_data["sprints"] if s["id"] == "sprint-41")
        assert ep41["outcome"] == "plot_twist"
        assert any(b["mood"] == "plot_twist" for b in ep41["beats"])


def test_github_project_dashboard_demo_and_cross_join(tmp_path: Path) -> None:
    settings = _test_settings(tmp_path)
    stub = FakeScionClient(settings)
    app = create_app(settings=settings, client=stub, demo=DemoSimulator())

    with TestClient(app) as client:
        resp = client.get("/api/github/dashboard?mode=demo")
        assert resp.status_code == 200
        data = resp.json()
        assert data["mode"] == "demo"
        assert data["kpis"]["totalIssues"] == 6
        assert data["kpis"]["mergedPrs"] == 4
        assert data["kpis"]["scionLinkedIssues"] >= 2
        assert len(data["dimensions"]["categories"]) >= 2
        assert len(data["dimensions"]["impacts"]) >= 3
        issue42 = next(i for i in data["issues"] if i["number"] == 42)
        assert issue42["sprintId"] == "sprint-42"
        assert len(issue42["scionRuns"]) >= 4
        assert len(issue42["linkedPrs"]) == 1
