"""Interactive Demo Simulation engine for previewing the Scion Virtual Office."""
from __future__ import annotations

import time
import uuid
from datetime import datetime, timezone
from typing import Any

from models import build_office_snapshot

DEMO_PROJECT = {
    "id": "demo-project-scion-studio",
    "name": "scion-demo-studio",
    "slug": "scion-demo-studio",
    "gitRemote": "github.com/example/scion-demo",
}

DEMO_PERSONAS = [
    ("demo-pm-01", "demo-task-42-pm-a1b2c3d4", "scion-persona-pm", "gemini-4-neon"),
    ("demo-arch-02", "demo-task-42-architect-b2c3d4e5", "scion-persona-architect", "gemini-4-neon"),
    ("demo-ux-03", "demo-task-42-ux-c3d4e5f6", "scion-persona-ux", "gemini-4-hydrogen"),
    ("demo-pd-04", "demo-task-42-product-designer-d4e5f6a7", "scion-persona-product-designer", "gemini-4-hydrogen"),
    ("demo-tl-05", "demo-task-42-tech-lead-e5f6a7b8", "scion-persona-tech-lead", "gemini-4-neon"),
    ("demo-dev-06", "demo-task-42-developer-f6a7b8c9", "scion-persona-developer", "gemini-4-neon"),
    ("demo-qa-07", "demo-task-42-qa-0718293a", "scion-persona-qa", "gemini-4-neon"),
    ("demo-sec-08", "demo-task-42-security-privacy-18293a4b", "scion-persona-security-privacy", "gemini-4-neon"),
]

# Scripted sprint beats: (active_map, sender_id, recipient_id, message_text)
SPRINT_BEATS: list[tuple[dict[str, tuple[str, str]], str, str, str]] = [
    (
        {"demo-pm-01": ("running", "working")},
        "demo-pm-01",
        "demo-arch-02",
        "Triaged Issue #42: Realtime Notification Digest. Handing scope brief to Architect.",
    ),
    (
        {
            "demo-pm-01": ("stopped", "completed"),
            "demo-arch-02": ("running", "working"),
            "demo-ux-03": ("running", "working"),
        },
        "demo-arch-02",
        "demo-ux-03",
        "Proposed SSE fan-out + cursor checkpointing. Syncing with UX on unread badge flow.",
    ),
    (
        {
            "demo-pm-01": ("stopped", "completed"),
            "demo-arch-02": ("stopped", "completed"),
            "demo-ux-03": ("running", "working"),
            "demo-pd-04": ("running", "working"),
        },
        "demo-ux-03",
        "demo-pd-04",
        "Mapped compact drawer interaction so users never lose spatial context on the floor.",
    ),
    (
        {
            "demo-pm-01": ("stopped", "completed"),
            "demo-arch-02": ("stopped", "completed"),
            "demo-ux-03": ("stopped", "completed"),
            "demo-pd-04": ("running", "waiting_for_input"),
            "demo-tl-05": ("running", "working"),
        },
        "demo-pd-04",
        "user:operator",
        "Need founder preference: should quiet hours default to 10pm local or opt-in?",
    ),
    (
        {
            "demo-pm-01": ("stopped", "completed"),
            "demo-arch-02": ("stopped", "completed"),
            "demo-ux-03": ("stopped", "completed"),
            "demo-pd-04": ("stopped", "completed"),
            "demo-tl-05": ("running", "working"),
            "demo-dev-06": ("running", "working"),
        },
        "demo-tl-05",
        "demo-dev-06",
        "Approved plan & API contract. Developer cleared to implement isolated worktree branch.",
    ),
    (
        {
            "demo-pm-01": ("stopped", "completed"),
            "demo-arch-02": ("stopped", "completed"),
            "demo-ux-03": ("stopped", "completed"),
            "demo-pd-04": ("stopped", "completed"),
            "demo-tl-05": ("stopped", "completed"),
            "demo-dev-06": ("running", "working"),
        },
        "demo-dev-06",
        "demo-qa-07",
        "Implemented SSE poller, unit tests passing (24/24). Handing candidate SHA to QA.",
    ),
    (
        {
            "demo-pm-01": ("stopped", "completed"),
            "demo-arch-02": ("stopped", "completed"),
            "demo-ux-03": ("stopped", "completed"),
            "demo-pd-04": ("stopped", "completed"),
            "demo-tl-05": ("stopped", "completed"),
            "demo-dev-06": ("stopped", "completed"),
            "demo-qa-07": ("running", "working"),
            "demo-sec-08": ("running", "working"),
        },
        "demo-qa-07",
        "demo-sec-08",
        "Verified live state transitions & replay scrubber. Security reviewing tailnet auth boundaries.",
    ),
    (
        {
            "demo-pm-01": ("stopped", "completed"),
            "demo-arch-02": ("stopped", "completed"),
            "demo-ux-03": ("stopped", "completed"),
            "demo-pd-04": ("stopped", "completed"),
            "demo-tl-05": ("stopped", "completed"),
            "demo-dev-06": ("stopped", "completed"),
            "demo-qa-07": ("stopped", "completed"),
            "demo-sec-08": ("stopped", "completed"),
        },
        "demo-sec-08",
        "demo-pm-01",
        "Security review green: loopback binding + bearer isolation confirmed. Ready for merge!",
    ),
]


class DemoSimulator:
    """Deterministic time-driven demo factory that also accepts live user replies."""

    def __init__(self, scion_public_url: str = "") -> None:
        self.started_at = time.time()
        self.scion_public_url = scion_public_url
        self._custom_messages: list[dict[str, Any]] = []
        self._beat_seconds = 5.5

    def _iso(self, ts: float) -> str:
        return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()

    def send_message(self, agent_id: str, message: str) -> dict[str, Any]:
        now = time.time()
        agent_name = next((n for aid, n, _, _ in DEMO_PERSONAS if aid == agent_id), agent_id)
        self._custom_messages.append(
            {
                "id": f"demo-user-{uuid.uuid4().hex[:8]}",
                "projectId": DEMO_PROJECT["id"],
                "sender": "user:operator",
                "senderId": "user:operator",
                "recipient": f"agent:{agent_name}",
                "recipientId": agent_id,
                "agentId": agent_id,
                "conversationId": f"conv-{agent_id}",
                "type": "message",
                "msg": message.strip(),
                "read": True,
                "createdAt": self._iso(now),
            }
        )
        self._custom_messages.append(
            {
                "id": f"demo-ack-{uuid.uuid4().hex[:8]}",
                "projectId": DEMO_PROJECT["id"],
                "sender": f"agent:{agent_name}",
                "senderId": agent_id,
                "recipient": "user:operator",
                "recipientId": "user:operator",
                "agentId": agent_id,
                "conversationId": f"conv-{agent_id}",
                "type": "message",
                "msg": f'Got it! Incorporating your note: "{message.strip()[:80]}"',
                "read": False,
                "createdAt": self._iso(now + 0.5),
            }
        )
        self._custom_messages = self._custom_messages[-30:]
        return {"ok": True, "via": "demo_simulator", "target": agent_name}

    def snapshot(self) -> dict[str, Any]:
        now = time.time()
        elapsed = now - self.started_at
        beat_idx = int(elapsed // self._beat_seconds) % len(SPRINT_BEATS)
        cycle_start = now - (elapsed % (self._beat_seconds * len(SPRINT_BEATS)))
        active_map, _, _, _ = SPRINT_BEATS[beat_idx]

        raw_agents: list[dict[str, Any]] = []
        for idx, (aid, name, template, model) in enumerate(DEMO_PERSONAS):
            phase, activity = active_map.get(aid, ("stopped", ""))
            created_ts = cycle_start + idx * 1.4
            updated_ts = now if phase == "running" else created_ts + 4.0
            raw_agents.append(
                {
                    "id": aid,
                    "slug": name,
                    "name": name,
                    "template": template,
                    "harness": "antigravity",
                    "resolvedHarness": "antigravity",
                    "model": model,
                    "project": DEMO_PROJECT["name"],
                    "projectId": DEMO_PROJECT["id"],
                    "phase": phase,
                    "activity": activity,
                    "containerStatus": "Up 2 minutes" if phase == "running" else "Exited (0)",
                    "detail": {"message": activity},
                    "created": self._iso(created_ts),
                    "updated": self._iso(updated_ts),
                    "lastActivityEvent": self._iso(updated_ts),
                }
            )

        raw_messages: list[dict[str, Any]] = []
        for idx in range(beat_idx + 1):
            _, sender_id, recipient_id, text = SPRINT_BEATS[idx]
            sender_name = next((n for aid, n, _, _ in DEMO_PERSONAS if aid == sender_id), sender_id)
            recipient_name = next(
                (f"agent:{n}" for aid, n, _, _ in DEMO_PERSONAS if aid == recipient_id),
                recipient_id,
            )
            msg_ts = cycle_start + idx * self._beat_seconds + 0.2
            raw_messages.append(
                {
                    "id": f"demo-beat-{idx}",
                    "projectId": DEMO_PROJECT["id"],
                    "sender": f"agent:{sender_name}",
                    "senderId": sender_id,
                    "recipient": recipient_name,
                    "recipientId": recipient_id,
                    "agentId": sender_id,
                    "conversationId": f"conv-{sender_id}",
                    "type": "message",
                    "msg": text,
                    "read": idx < beat_idx,
                    "createdAt": self._iso(msg_ts),
                }
            )
        raw_messages.extend(self._custom_messages)

        templates = [
            {"id": f"tpl-{idx}", "name": tpl, "slug": tpl}
            for idx, (_, _, tpl, _) in enumerate(DEMO_PERSONAS)
        ]

        return build_office_snapshot(
            mode="demo",
            hub_status={
                "connected": True,
                "status": "simulated",
                "scionVersion": "0.4.0-demo",
                "uptime": f"{int(elapsed)}s",
                "endpoint": "demo://virtual-studio",
                "error": None,
            },
            projects=[DEMO_PROJECT],
            raw_agents=raw_agents,
            raw_messages=raw_messages,
            raw_templates=templates,
            scion_public_url=self.scion_public_url,
            allow_send_message=True,
        )

    def history_snapshot(self) -> dict[str, Any]:
        """Return a multi-episode Demo archive (Episode #42 Relay + Episode #41 Midnight Bug Hunt)."""
        now = time.time()
        base42 = now - 3600
        base41 = now - 9000

        raw_agents: list[dict[str, Any]] = []
        raw_messages: list[dict[str, Any]] = []

        # Episode #42: Full 8-specialist Feature Factory Relay
        for idx, (aid, name, template, model) in enumerate(DEMO_PERSONAS):
            c_ts = base42 + idx * 180
            u_ts = c_ts + 160
            raw_agents.append(
                {
                    "id": aid,
                    "slug": name,
                    "name": name,
                    "template": template,
                    "harness": "antigravity",
                    "resolvedHarness": "antigravity",
                    "model": model,
                    "project": DEMO_PROJECT["name"],
                    "projectId": DEMO_PROJECT["id"],
                    "phase": "stopped",
                    "activity": "completed",
                    "containerStatus": "Exited (0)",
                    "detail": {"message": "completed"},
                    "created": self._iso(c_ts),
                    "updated": self._iso(u_ts),
                    "lastActivityEvent": self._iso(u_ts),
                }
            )
            if idx < len(SPRINT_BEATS):
                _, sender_id, recipient_id, text = SPRINT_BEATS[idx]
                sender_name = next((n for xid, n, _, _ in DEMO_PERSONAS if xid == sender_id), sender_id)
                recipient_name = next(
                    (f"agent:{n}" for xid, n, _, _ in DEMO_PERSONAS if xid == recipient_id),
                    recipient_id,
                )
                raw_messages.append(
                    {
                        "id": f"demo42-msg-{idx}",
                        "projectId": DEMO_PROJECT["id"],
                        "sender": f"agent:{sender_name}",
                        "senderId": sender_id,
                        "recipient": recipient_name,
                        "recipientId": recipient_id,
                        "agentId": sender_id,
                        "conversationId": f"conv-{sender_id}",
                        "type": "message",
                        "msg": text,
                        "read": True,
                        "createdAt": self._iso(c_ts + 60),
                    }
                )

        # Episode #41: Midnight Bug Hunt (includes a dramatic Plot Twist limits_exceeded!)
        ep41_cast = [
            ("demo41-pm", "demo-task-41-pm-11223344", "scion-persona-pm", "completed", "User reported audio stutter on older phones. Dispatching Architect + Dev!"),
            ("demo41-arch", "demo-task-41-architect-22334455", "scion-persona-architect", "completed", "Found race condition in ring buffer! Handing fix blueprint to Developer."),
            ("demo41-dev", "demo-task-41-developer-33445566", "scion-persona-developer", "limits_exceeded", "Fixed buffer lock, ran 18 tests, then hit Scion's 45-minute safety hourglass!"),
            ("demo41-qa", "demo-task-41-qa-44556677", "scion-persona-qa", "completed", "Verified the saved branch independently—zero stutter, ready to ship!"),
        ]
        for idx, (aid, name, template, activity, msg_text) in enumerate(ep41_cast):
            c_ts = base41 + idx * 240
            u_ts = c_ts + 210
            raw_agents.append(
                {
                    "id": aid,
                    "slug": name,
                    "name": name,
                    "template": template,
                    "harness": "antigravity",
                    "resolvedHarness": "antigravity",
                    "model": "gemini-4-neon",
                    "project": DEMO_PROJECT["name"],
                    "projectId": DEMO_PROJECT["id"],
                    "phase": "stopped",
                    "activity": activity,
                    "containerStatus": "Exited (10)" if activity == "limits_exceeded" else "Exited (0)",
                    "detail": {"message": activity},
                    "created": self._iso(c_ts),
                    "updated": self._iso(u_ts),
                    "lastActivityEvent": self._iso(u_ts),
                }
            )
            raw_messages.append(
                {
                    "id": f"demo41-msg-{idx}",
                    "projectId": DEMO_PROJECT["id"],
                    "sender": f"agent:{name}",
                    "senderId": aid,
                    "recipient": "user:operator",
                    "recipientId": "user:operator",
                    "agentId": aid,
                    "conversationId": f"conv-{aid}",
                    "type": "message",
                    "msg": msg_text,
                    "read": True,
                    "createdAt": self._iso(c_ts + 90),
                }
            )

        raw_messages.extend(self._custom_messages)
        templates = [
            {"id": f"tpl-{idx}", "name": tpl, "slug": tpl}
            for idx, (_, _, tpl, _) in enumerate(DEMO_PERSONAS)
        ]
        return build_office_snapshot(
            mode="demo",
            hub_status={
                "connected": True,
                "status": "simulated",
                "scionVersion": "0.4.0-demo",
                "uptime": "demo",
                "endpoint": "demo://virtual-studio",
                "error": None,
            },
            projects=[DEMO_PROJECT],
            raw_agents=raw_agents,
            raw_messages=raw_messages,
            raw_templates=templates,
            scion_public_url=self.scion_public_url,
            allow_send_message=True,
        )
