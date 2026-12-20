"""FastAPI bridge and static frontend host for Scion Virtual Office."""
from __future__ import annotations

import asyncio
import json
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, AsyncGenerator

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from config import Settings
from demo_adapter import DemoSimulator
from github_client import GitHubDashboardClient, build_demo_github_dashboard
from models import build_replay_events
from scion_client import ScionBridgeError, ScionClient
from storybook import build_sprint_episodes


class SendMessageRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    agentName: str | None = None
    projectId: str | None = None
    mode: str | None = None


class OfficeStateHub:
    """Polls Scion Hub periodically and fans out SSE updates to connected browsers."""

    def __init__(self, settings: Settings, client: ScionClient, demo: DemoSimulator) -> None:
        self.settings = settings
        self.client = client
        self.demo = demo
        self.latest_live_snapshot: dict[str, Any] | None = None
        self._live_fingerprint: str = ""
        self._subscribers: set[asyncio.Queue[str]] = set()
        self._poll_task: asyncio.Task[None] | None = None

    async def start(self) -> None:
        await self.refresh_live()
        self._poll_task = asyncio.create_task(self._poll_loop())

    async def stop(self) -> None:
        if self._poll_task:
            self._poll_task.cancel()
            try:
                await self._poll_task
            except asyncio.CancelledError:
                pass

    @staticmethod
    def _fingerprint(snapshot: dict[str, Any]) -> str:
        # Stable digest ignoring volatile timestamps like generatedAt/serverTime.
        core = {
            "hub": snapshot.get("hub", {}).get("connected"),
            "counts": snapshot.get("counts"),
            "agents": [
                (
                    a.get("id"),
                    a.get("phase"),
                    a.get("activity"),
                    a.get("officeStatus"),
                    a.get("updatedAt"),
                    a.get("latestSpeech"),
                )
                for a in snapshot.get("agents", [])
            ],
            "topMessages": [m.get("id") for m in snapshot.get("messages", [])[:15]],
        }
        return json.dumps(core, sort_keys=True)

    async def refresh_live(self) -> dict[str, Any]:
        snapshot = await self.client.fetch_snapshot()
        self.latest_live_snapshot = snapshot
        fp = self._fingerprint(snapshot)
        if fp != self._live_fingerprint:
            self._live_fingerprint = fp
            payload = f"event: snapshot\ndata: {json.dumps(snapshot)}\n\n"
            for queue in list(self._subscribers):
                try:
                    queue.put_nowait(payload)
                except asyncio.QueueFull:
                    pass
        return snapshot

    async def _poll_loop(self) -> None:
        while True:
            try:
                await asyncio.sleep(self.settings.poll_interval_seconds)
                await self.refresh_live()
            except asyncio.CancelledError:
                raise
            except Exception:
                await asyncio.sleep(self.settings.poll_interval_seconds)

    def subscribe(self) -> asyncio.Queue[str]:
        queue: asyncio.Queue[str] = asyncio.Queue(maxsize=32)
        self._subscribers.add(queue)
        return queue

    def unsubscribe(self, queue: asyncio.Queue[str]) -> None:
        self._subscribers.discard(queue)


def create_app(
    settings: Settings | None = None,
    client: ScionClient | None = None,
    demo: DemoSimulator | None = None,
    gh_client: GitHubDashboardClient | None = None,
) -> FastAPI:
    cfg = settings or Settings.from_env()
    scion_client = client or ScionClient(cfg)
    demo_sim = demo or DemoSimulator(scion_public_url=cfg.scion_public_url)
    github_client = gh_client or GitHubDashboardClient(cfg)
    hub = OfficeStateHub(cfg, scion_client, demo_sim)

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
        await hub.start()
        try:
            yield
        finally:
            await hub.stop()
            await scion_client.close()
            await github_client.close()

    app = FastAPI(
        title="Scion Virtual Office",
        version="0.1.0",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
        allow_methods=["GET", "POST"],
        allow_headers=["*"],
    )

    @app.get("/api/health")
    async def api_health() -> dict[str, Any]:
        live_health = await scion_client.check_health()
        return {
            "ok": True,
            "service": "scion-chatdev-office",
            "defaultMode": cfg.default_mode,
            "scionPublicUrl": cfg.scion_public_url,
            "allowSendMessage": cfg.allow_send_message,
            "hub": live_health,
        }

    @app.get("/api/snapshot")
    async def api_snapshot(
        mode: str | None = Query(default=None, pattern="^(live|demo)$"),
        project: str | None = Query(default=None),
    ) -> dict[str, Any]:
        active_mode = mode or cfg.default_mode
        if active_mode == "demo":
            return demo_sim.snapshot()
        if project:
            return await scion_client.fetch_snapshot(project_id=project)
        if hub.latest_live_snapshot is None:
            return await hub.refresh_live()
        return hub.latest_live_snapshot

    @app.get("/api/replay")
    async def api_replay(
        mode: str | None = Query(default=None, pattern="^(live|demo)$"),
        project: str | None = Query(default=None),
    ) -> dict[str, Any]:
        active_mode = mode or cfg.default_mode
        snap = (
            demo_sim.snapshot()
            if active_mode == "demo"
            else (
                await scion_client.fetch_snapshot(project_id=project)
                if project
                else (hub.latest_live_snapshot or await hub.refresh_live())
            )
        )
        return {
            "mode": active_mode,
            "events": build_replay_events(snap),
        }

    @app.get("/api/sprints")
    async def api_sprints(
        mode: str | None = Query(default=None, pattern="^(live|demo)$"),
        project: str | None = Query(default=None),
    ) -> dict[str, Any]:
        active_mode = mode or cfg.default_mode
        snap = (
            demo_sim.history_snapshot()
            if active_mode == "demo"
            else await scion_client.fetch_history_snapshot(project_id=project)
        )
        payload = build_sprint_episodes(snap)
        payload["agents"] = snap.get("agents", [])
        return payload

    @app.get("/api/github/dashboard")
    async def api_github_dashboard(
        mode: str | None = Query(default=None, pattern="^(live|demo)$"),
        refresh: bool = Query(default=False),
        repo: str | None = Query(default=None),
    ) -> dict[str, Any]:
        active_mode = mode or cfg.default_mode
        if active_mode == "demo":
            demo_snap = demo_sim.history_snapshot()
            return build_demo_github_dashboard(demo_snap.get("agents", []))
        live_snap = hub.latest_live_snapshot or await hub.refresh_live()
        return await github_client.fetch_dashboard(
            scion_agents=live_snap.get("agents", []),
            force_refresh=refresh,
            repo_override=repo,
        )

    @app.get("/api/stream")
    async def api_stream(
        mode: str | None = Query(default=None, pattern="^(live|demo)$"),
    ) -> StreamingResponse:
        active_mode = mode or cfg.default_mode

        async def demo_generator() -> AsyncGenerator[str, None]:
            while True:
                snap = demo_sim.snapshot()
                yield f"event: snapshot\ndata: {json.dumps(snap)}\n\n"
                await asyncio.sleep(1.5)

        async def live_generator() -> AsyncGenerator[str, None]:
            queue = hub.subscribe()
            try:
                initial = hub.latest_live_snapshot or await hub.refresh_live()
                yield f"event: snapshot\ndata: {json.dumps(initial)}\n\n"
                while True:
                    try:
                        chunk = await asyncio.wait_for(queue.get(), timeout=15.0)
                        yield chunk
                    except asyncio.TimeoutError:
                        yield ": keepalive\n\n"
            finally:
                hub.unsubscribe(queue)

        return StreamingResponse(
            demo_generator() if active_mode == "demo" else live_generator(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )

    @app.post("/api/agents/{agent_id}/message")
    async def api_send_message(
        agent_id: str, body: SendMessageRequest
    ) -> dict[str, Any]:
        active_mode = body.mode or cfg.default_mode
        if active_mode == "demo":
            return demo_sim.send_message(agent_id, body.message)
        try:
            result = await scion_client.send_message(
                agent_id=agent_id,
                agent_name=body.agentName or "",
                message=body.message,
                project_id=body.projectId,
            )
            await hub.refresh_live()
            return result
        except ScionBridgeError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    static_dir: Path = cfg.static_dir
    assets_dir = static_dir / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa_fallback(full_path: str) -> Any:
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        candidate = (static_dir / full_path).resolve()
        if (
            full_path
            and candidate.is_file()
            and str(candidate).startswith(str(static_dir.resolve()))
        ):
            return FileResponse(candidate)
        index_html = static_dir / "index.html"
        if index_html.is_file():
            return FileResponse(index_html)
        return {
            "service": "scion-chatdev-office",
            "hint": "Frontend bundle not built yet. Run `npm run build` in frontend/.",
        }

    return app


app = create_app()
