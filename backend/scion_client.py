"""Async HTTP + CLI adapter for Google Scion Hub v0.4.x."""
from __future__ import annotations

import asyncio
import shutil
import subprocess
from typing import Any

import httpx

from config import Settings
from models import build_office_snapshot


class ScionBridgeError(RuntimeError):
    """Raised when Scion Hub communication fails."""


class ScionClient:
    """Reads live Scion Hub REST APIs and forwards optional human messages."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._client = httpx.AsyncClient(
            base_url=settings.scion_hub_url,
            timeout=httpx.Timeout(8.0, connect=3.0),
        )

    async def close(self) -> None:
        await self._client.aclose()

    def _headers(self) -> dict[str, str]:
        token = self.settings.read_token()
        headers = {"Accept": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        return headers

    async def _get_json(self, path: str, params: dict[str, Any] | None = None) -> Any:
        resp = await self._client.get(path, headers=self._headers(), params=params)
        resp.raise_for_status()
        return resp.json()

    async def check_health(self) -> dict[str, Any]:
        try:
            data = await self._get_json("/healthz")
            return {
                "connected": True,
                "status": data.get("status", "healthy"),
                "scionVersion": data.get("scionVersion") or data.get("version") or "",
                "uptime": data.get("uptime") or "",
                "endpoint": self.settings.scion_hub_url,
                "error": None,
            }
        except Exception as exc:
            return {
                "connected": False,
                "status": "unreachable",
                "scionVersion": "",
                "uptime": "",
                "endpoint": self.settings.scion_hub_url,
                "error": str(exc),
            }

    async def fetch_snapshot(self, project_id: str | None = None) -> dict[str, Any]:
        hub_health = await self.check_health()
        if not hub_health["connected"]:
            return build_office_snapshot(
                mode="live",
                hub_status=hub_health,
                projects=[],
                raw_agents=[],
                raw_messages=[],
                raw_templates=[],
                scion_public_url=self.settings.scion_public_url,
                allow_send_message=self.settings.allow_send_message,
                selected_project_id=project_id,
            )

        projects_task = self._safe_get("/api/v1/projects")
        agents_task = self._safe_get("/api/v1/agents")
        messages_task = self._safe_get("/api/v1/messages", {"limit": 500})
        templates_task = self._safe_get("/api/v1/templates")

        projects_raw, agents_raw, messages_raw, templates_raw = await asyncio.gather(
            projects_task, agents_task, messages_task, templates_task
        )

        projects = self._extract_list(projects_raw, ("projects", "items"))
        agents = self._extract_list(agents_raw, ("agents", "items"))
        messages = self._extract_list(messages_raw, ("items", "messages"))
        templates = self._extract_list(templates_raw, ("templates", "items"))

        return build_office_snapshot(
            mode="live",
            hub_status=hub_health,
            projects=projects,
            raw_agents=agents,
            raw_messages=messages,
            raw_templates=templates,
            scion_public_url=self.settings.scion_public_url,
            allow_send_message=self.settings.allow_send_message,
            selected_project_id=project_id,
        )

    async def fetch_history_snapshot(self, project_id: str | None = None) -> dict[str, Any]:
        """Fetch full historical agents + merged messages from all conversations for Sprint Replay."""
        hub_health = await self.check_health()
        if not hub_health["connected"]:
            return await self.fetch_snapshot(project_id=project_id)

        projects_raw, agents_raw, messages_raw, convs_raw, templates_raw = await asyncio.gather(
            self._safe_get("/api/v1/projects"),
            self._safe_get("/api/v1/agents"),
            self._safe_get("/api/v1/messages", {"limit": 500}),
            self._safe_get("/api/v1/conversations"),
            self._safe_get("/api/v1/templates"),
        )

        projects = self._extract_list(projects_raw, ("projects", "items"))
        agents = self._extract_list(agents_raw, ("agents", "items"))
        messages = self._extract_list(messages_raw, ("items", "messages"))
        conversations = self._extract_list(convs_raw, ("conversations", "items"))
        templates = self._extract_list(templates_raw, ("templates", "items"))

        # Merge messages from individual conversations (bounded concurrency) so no interaction is missed.
        sem = asyncio.Semaphore(6)

        async def _load_conv(cid: str) -> list[dict[str, Any]]:
            async with sem:
                data = await self._safe_get(f"/api/v1/conversations/{cid}/messages")
                return self._extract_list(data, ("items", "messages"))

        conv_ids = [c["id"] for c in conversations[:40] if c.get("id")]
        if conv_ids:
            conv_batches = await asyncio.gather(*(_load_conv(cid) for cid in conv_ids))
            seen_ids = {m.get("id") for m in messages if m.get("id")}
            for batch in conv_batches:
                for item in batch:
                    mid = item.get("id")
                    if mid and mid not in seen_ids:
                        seen_ids.add(mid)
                        messages.append(item)

        return build_office_snapshot(
            mode="live",
            hub_status=hub_health,
            projects=projects,
            raw_agents=agents,
            raw_messages=messages,
            raw_templates=templates,
            scion_public_url=self.settings.scion_public_url,
            allow_send_message=self.settings.allow_send_message,
            selected_project_id=project_id,
        )

    async def _safe_get(
        self, path: str, params: dict[str, Any] | None = None
    ) -> Any:
        try:
            return await self._get_json(path, params=params)
        except Exception:
            return {}

    @staticmethod
    def _extract_list(payload: Any, keys: tuple[str, ...]) -> list[dict[str, Any]]:
        if isinstance(payload, list):
            return [item for item in payload if isinstance(item, dict)]
        if isinstance(payload, dict):
            for key in keys:
                val = payload.get(key)
                if isinstance(val, list):
                    return [item for item in val if isinstance(item, dict)]
        return []

    async def send_message(
        self,
        *,
        agent_id: str,
        agent_name: str,
        message: str,
        project_id: str | None = None,
    ) -> dict[str, Any]:
        """Forward an operator message to a Scion agent using Scion CLI or Hub API."""
        if not self.settings.allow_send_message:
            raise ScionBridgeError("Sending messages is disabled by bridge policy.")
        text = message.strip()
        if not text:
            raise ScionBridgeError("Message cannot be empty.")

        cli = shutil.which(self.settings.scion_cli_path) or (
            self.settings.scion_cli_path
            if shutil.which(self.settings.scion_cli_path)
            else None
        )
        if not cli and self.settings.scion_cli_path.startswith("/"):
            from pathlib import Path

            if Path(self.settings.scion_cli_path).is_file():
                cli = self.settings.scion_cli_path

        if cli:
            target = f"@{agent_name}" if agent_name else agent_id
            cmd = [cli, "message", target, "-", "--non-interactive"]
            if project_id:
                cmd.extend(["--project", project_id])
            cwd = (
                str(self.settings.scion_project_dir)
                if self.settings.scion_project_dir
                and self.settings.scion_project_dir.is_dir()
                else None
            )
            proc = await asyncio.to_thread(
                subprocess.run,
                cmd,
                input=text,
                capture_output=True,
                text=True,
                timeout=20,
                cwd=cwd,
            )
            if proc.returncode == 0:
                return {
                    "ok": True,
                    "via": "scion_cli",
                    "target": target,
                    "stdout": proc.stdout.strip()[:400],
                }
            # Fallback to direct Hub REST endpoint if CLI target needs agent id.
            cli_err = (proc.stderr or proc.stdout).strip()[:300]
        else:
            cli_err = "scion CLI not found on host"

        # Fallback HTTP attempt against Scion Hub API.
        try:
            resp = await self._client.post(
                f"/api/v1/agents/{agent_id}/message",
                headers={**self._headers(), "Content-Type": "application/json"},
                json={"message": text},
            )
            if resp.status_code < 300:
                return {"ok": True, "via": "hub_api", "target": agent_id}
            raise ScionBridgeError(
                f"Scion rejected message (HTTP {resp.status_code}; CLI: {cli_err})"
            )
        except ScionBridgeError:
            raise
        except Exception as exc:
            raise ScionBridgeError(f"Failed to deliver message ({cli_err}; HTTP: {exc})")
