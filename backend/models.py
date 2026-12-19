"""Normalization and spatial role-mapping models for Google Scion."""
from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

# Ordered rules: first matching keyword assigns department, canonical role key, label, and color palette.
ROLE_RULES: list[tuple[str, str, str, str, str]] = [
    # Strategy & PM Suite
    (r"\b(orchestrator|ceo|founder|chief)\b", "strategy", "orchestrator", "Orchestrator", "#f59e0b"),
    (r"\b(pm|product[-_ ]?manager)\b", "strategy", "product_manager", "Product Manager", "#f59e0b"),
    (r"\b(business[-_ ]?analyst|ba)\b", "strategy", "business_analyst", "Business Analyst", "#eab308"),
    (r"\b(business[-_ ]?development|growth|bd)\b", "strategy", "business_dev", "Business Dev", "#f97316"),
    (r"\b(business[-_ ]?admin|operations|ops)\b", "strategy", "operations", "Operations", "#fb923c"),
    # Design & UX Studio
    (r"\b(product[-_ ]?designer)\b", "design", "product_designer", "Product Designer", "#ec4899"),
    (r"\b(graphic[-_ ]?designer|brand|visual)\b", "design", "graphic_designer", "Graphic Designer", "#f43f5e"),
    (r"\b(ux|user[-_ ]?experience|ux[-_ ]?researcher)\b", "design", "ux_designer", "UX Designer", "#d946ef"),
    (r"\b(accessibility|a11y)\b", "design", "accessibility", "Accessibility", "#a855f7"),
    # Architecture & Tech Lead Lab
    (r"\b(architect|principal)\b", "architecture", "architect", "Architect", "#6366f1"),
    (r"\b(tech[-_ ]?lead|cto|staff)\b", "architecture", "tech_lead", "Tech Lead", "#8b5cf6"),
    # Engineering Floor
    (r"\b(frontend|web|ui[-_ ]?eng)\b", "engineering", "frontend", "Frontend Eng", "#06b6d4"),
    (r"\b(mobile[-_ ]?platform|ios|android|flutter)\b", "engineering", "mobile_platform", "Mobile Platform", "#0ea5e9"),
    (r"\b(developer|dev|engineer|programmer|backend|coder)\b", "engineering", "developer", "Developer", "#3b82f6"),
    # QA, Security & Release Lab
    (r"\b(qa|tester|eval|quality)\b", "qa_release", "qa", "QA Engineer", "#10b981"),
    (r"\b(security|privacy|secops|audit)\b", "qa_release", "security_privacy", "Security & Privacy", "#ef4444"),
    (r"\b(credential|secret|release|deploy|devops)\b", "qa_release", "release_ops", "Release & Creds", "#14b8a6"),
    (r"\b(documentation|docs|writer)\b", "qa_release", "documentation", "Documentation", "#84cc16"),
    # Generic worker fallback
    (r"\b(worker|default)\b", "engineering", "worker", "Factory Worker", "#60a5fa"),
]

DEPARTMENT_META: list[dict[str, Any]] = [
    {
        "id": "strategy",
        "label": "Product & Strategy",
        "subtitle": "Intake, Roadmap & Orchestration",
        "accent": "#f59e0b",
    },
    {
        "id": "design",
        "label": "Design & UX Studio",
        "subtitle": "Flows, Visuals & Accessibility",
        "accent": "#ec4899",
    },
    {
        "id": "architecture",
        "label": "Architecture Lab",
        "subtitle": "Systems Design & Tech Lead",
        "accent": "#6366f1",
    },
    {
        "id": "engineering",
        "label": "Engineering Floor",
        "subtitle": "Implementation & Delivery",
        "accent": "#3b82f6",
    },
    {
        "id": "qa_release",
        "label": "QA, Security & Release",
        "subtitle": "Verification, Privacy & Docs",
        "accent": "#10b981",
    },
    {
        "id": "lounge",
        "label": "Break Room & Lounge",
        "subtitle": "Standby & Completed Agents",
        "accent": "#94a3b8",
    },
]

TASK_PREFIX_RE = re.compile(r"^([a-z0-9]+-task-\d+)-", re.IGNORECASE)


def classify_role(template: str | None, name: str | None) -> dict[str, str]:
    """Classify any Scion agent template/name into an office department and persona."""
    haystack = " ".join(
        part for part in [template or "", name or ""] if part
    ).lower().replace("_", "-")
    for pattern, dept, role_key, label, color in ROLE_RULES:
        if re.search(pattern, haystack):
            return {
                "department": dept,
                "roleKey": role_key,
                "roleLabel": label,
                "accentColor": color,
            }
    raw = (template or name or "agent").strip()
    cleaned = re.sub(r"^[a-z0-9]+-persona-", "", raw, flags=re.IGNORECASE)
    cleaned = re.sub(r"-[a-f0-9]{6,}$", "", cleaned)
    slug = re.sub(r"[^a-z0-9]+", "_", cleaned.lower()).strip("_") or "worker"
    label = " ".join(word.capitalize() for word in slug.split("_")[:3]) or "Agent"
    return {
        "department": "engineering",
        "roleKey": slug,
        "roleLabel": label,
        "accentColor": "#38bdf8",
    }


def extract_task_group(name: str | None) -> str | None:
    """Extract a shared task key (e.g., acme-task-215) when present in agent names."""
    if not name:
        return None
    match = TASK_PREFIX_RE.match(name)
    if match:
        return match.group(1).lower()
    return None


def normalize_office_status(
    phase: str | None,
    activity: str | None,
    detail: dict[str, Any] | None = None,
) -> str:
    """Map Scion phase/activity into one of: working, waiting, error, completed, idle."""
    p = (phase or "").strip().lower()
    a = (activity or "").strip().lower()
    msg = str((detail or {}).get("message") or "").lower()

    if any(k in a for k in ("limit", "error", "fail", "crash", "timeout")) or any(
        k in p for k in ("error", "failed")
    ):
        return "error"
    if any(k in a for k in ("waiting", "input", "attention", "decision", "blocked", "approval")):
        return "waiting"
    if p in {"running", "starting", "creating", "provisioning", "resuming", "active"}:
        if "waiting" in msg or "approval" in msg:
            return "waiting"
        return "working"
    if a in {"completed", "done", "succeeded"}:
        return "completed"
    if "error" in msg or "exceeded" in msg:
        return "error"
    return "idle"


def parse_iso_ts(value: str | None) -> float:
    if not value or value.startswith("0001-01-01"):
        return 0.0
    try:
        cleaned = value.replace("Z", "+00:00")
        # Truncate sub-microsecond nanoseconds for Python <3.11 compatibility if needed.
        cleaned = re.sub(r"\.(\d{6})\d+([+-])", r".\1\2", cleaned)
        return datetime.fromisoformat(cleaned).timestamp()
    except ValueError:
        return 0.0


def clean_speech_text(raw: str | None, max_len: int = 160) -> str:
    """Strip box-drawing noise and collapse whitespace for crisp speech bubbles."""
    if not raw:
        return ""
    text = re.sub(r"[─━│┌┐└┘├┤┬┴┼═║╔╗╚╝]+", " ", raw)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > max_len:
        return text[: max_len - 1].rstrip() + "…"
    return text


def build_office_snapshot(
    *,
    mode: str,
    hub_status: dict[str, Any],
    projects: list[dict[str, Any]],
    raw_agents: list[dict[str, Any]],
    raw_messages: list[dict[str, Any]],
    raw_templates: list[dict[str, Any]],
    scion_public_url: str,
    allow_send_message: bool,
    selected_project_id: str | None = None,
) -> dict[str, Any]:
    """Build the unified Virtual Office snapshot consumed by the React canvas."""
    project_map = {
        p.get("id", ""): {
            "id": p.get("id", ""),
            "name": p.get("name") or p.get("slug") or "default",
            "slug": p.get("slug") or p.get("name") or "default",
            "gitRemote": p.get("gitRemote") or "",
        }
        for p in projects
        if p.get("id")
    }

    # Index latest messages by agentId and sender/recipient names.
    messages_by_agent: dict[str, list[dict[str, Any]]] = {}
    normalized_messages: list[dict[str, Any]] = []
    for item in raw_messages:
        project_id = item.get("projectId") or ""
        if selected_project_id and project_id and project_id != selected_project_id:
            continue
        ts = parse_iso_ts(item.get("createdAt"))
        entry = {
            "id": item.get("id") or "",
            "projectId": project_id,
            "sender": item.get("sender") or "",
            "senderId": item.get("senderId") or "",
            "recipient": item.get("recipient") or "",
            "recipientId": item.get("recipientId") or "",
            "agentId": item.get("agentId") or "",
            "conversationId": item.get("conversationId") or "",
            "type": item.get("type") or "message",
            "text": clean_speech_text(item.get("msg"), max_len=280),
            "snippet": clean_speech_text(item.get("msg"), max_len=96),
            "read": bool(item.get("read", False)),
            "createdAt": item.get("createdAt") or "",
            "ts": ts,
        }
        normalized_messages.append(entry)
        for key in {entry["agentId"], entry["senderId"], entry["recipientId"]}:
            if key:
                messages_by_agent.setdefault(key, []).append(entry)

    normalized_messages.sort(key=lambda m: m["ts"], reverse=True)
    for msgs in messages_by_agent.values():
        msgs.sort(key=lambda m: m["ts"], reverse=True)

    # Normalize agents.
    agents: list[dict[str, Any]] = []
    for raw in raw_agents:
        project_id = raw.get("projectId") or ""
        if selected_project_id and project_id and project_id != selected_project_id:
            continue
        agent_id = raw.get("id") or raw.get("slug") or raw.get("name") or ""
        name = raw.get("name") or raw.get("slug") or agent_id
        template = raw.get("template") or ""
        role = classify_role(template, name)
        office_status = normalize_office_status(
            raw.get("phase"), raw.get("activity"), raw.get("detail")
        )
        updated_at = (
            raw.get("lastActivityEvent")
            or raw.get("updated")
            or raw.get("lastSeen")
            or raw.get("created")
            or ""
        )
        created_at = raw.get("created") or updated_at
        agent_msgs = messages_by_agent.get(agent_id, [])
        latest_msg = agent_msgs[0] if agent_msgs else None
        task_group = extract_task_group(name)
        is_active = office_status in {"working", "waiting"}
        agents.append(
            {
                "id": agent_id,
                "name": name,
                "slug": raw.get("slug") or name,
                "template": template,
                "projectId": project_id,
                "projectName": raw.get("project")
                or project_map.get(project_id, {}).get("name")
                or "default",
                "department": role["department"],
                "roleKey": role["roleKey"],
                "roleLabel": role["roleLabel"],
                "accentColor": role["accentColor"],
                "phase": raw.get("phase") or "unknown",
                "activity": raw.get("activity") or "",
                "officeStatus": office_status,
                "isActive": is_active,
                "harness": raw.get("resolvedHarness")
                or raw.get("harness")
                or raw.get("harnessConfig")
                or "",
                "model": raw.get("model") or "",
                "containerStatus": raw.get("containerStatus") or "",
                "detailMessage": str((raw.get("detail") or {}).get("message") or ""),
                "taskGroup": task_group,
                "createdAt": created_at,
                "updatedAt": updated_at,
                "createdTs": parse_iso_ts(created_at),
                "updatedTs": parse_iso_ts(updated_at),
                "latestSpeech": latest_msg["snippet"] if latest_msg else "",
                "latestSpeechAt": latest_msg["createdAt"] if latest_msg else "",
                "latestSpeechTs": latest_msg["ts"] if latest_msg else 0.0,
                "recentMessages": agent_msgs[:8],
                "runCount": 1,
                "isRoleRepresentative": False,
                "scionUrl": f"{scion_public_url}/agents/{agent_id}"
                if scion_public_url and agent_id
                else scion_public_url,
            }
        )

    # Sort newest/active first and mark 1 representative per (projectId, roleKey) for clean floor view.
    status_rank = {"working": 5, "waiting": 4, "error": 3, "completed": 2, "idle": 1}
    agents.sort(
        key=lambda a: (
            status_rank.get(a["officeStatus"], 0),
            a["updatedTs"],
            a["createdTs"],
        ),
        reverse=True,
    )

    role_groups: dict[tuple[str, str], list[dict[str, Any]]] = {}
    for agent in agents:
        role_groups.setdefault((agent["projectId"], agent["roleKey"]), []).append(agent)

    for group in role_groups.values():
        rep = group[0]
        rep["isRoleRepresentative"] = True
        rep["runCount"] = len(group)
        rep["historyIds"] = [item["id"] for item in group[:6]]

    # Build handoff edges:
    # 1. Direct agent-to-agent messages
    # 2. Chronological role progression within the same taskGroup (e.g. acme-task-215)
    handoffs: list[dict[str, Any]] = []
    seen_handoffs: set[tuple[str, str, str]] = set()
    agent_by_id = {a["id"]: a for a in agents}
    for msg in normalized_messages[:40]:
        src = msg["senderId"]
        dst = msg["recipientId"]
        if src in agent_by_id and dst in agent_by_id and src != dst:
            key = (src, dst, msg["id"])
            if key not in seen_handoffs:
                seen_handoffs.add(key)
                handoffs.append(
                    {
                        "id": f"msg-{msg['id']}",
                        "fromAgentId": src,
                        "toAgentId": dst,
                        "fromRole": agent_by_id[src]["roleLabel"],
                        "toRole": agent_by_id[dst]["roleLabel"],
                        "label": msg["snippet"] or "Message handoff",
                        "ts": msg["ts"],
                        "kind": "message",
                    }
                )

    task_buckets: dict[str, list[dict[str, Any]]] = {}
    for agent in agents:
        if agent["taskGroup"]:
            task_buckets.setdefault(agent["taskGroup"], []).append(agent)

    for task_key, members in task_buckets.items():
        ordered = sorted(members, key=lambda a: a["createdTs"])
        for prev_agent, next_agent in zip(ordered, ordered[1:]):
            if prev_agent["roleKey"] == next_agent["roleKey"]:
                continue
            key = (prev_agent["id"], next_agent["id"], task_key)
            if key in seen_handoffs:
                continue
            seen_handoffs.add(key)
            handoffs.append(
                {
                    "id": f"task-{task_key}-{prev_agent['id'][:6]}-{next_agent['id'][:6]}",
                    "fromAgentId": prev_agent["id"],
                    "toAgentId": next_agent["id"],
                    "fromRole": prev_agent["roleLabel"],
                    "toRole": next_agent["roleLabel"],
                    "label": f"{task_key}: {prev_agent['roleLabel']} → {next_agent['roleLabel']}",
                    "ts": next_agent["createdTs"],
                    "kind": "task_handoff",
                }
            )

    handoffs.sort(key=lambda h: h["ts"], reverse=True)

    # Summarize templates (so empty desks/roles in a project can optionally be known).
    templates_summary = []
    for tpl in raw_templates:
        tpl_name = tpl.get("name") or tpl.get("slug") or ""
        if not tpl_name or tpl_name == "default":
            continue
        role = classify_role(tpl_name, tpl_name)
        templates_summary.append(
            {
                "id": tpl.get("id") or tpl_name,
                "name": tpl_name,
                "department": role["department"],
                "roleKey": role["roleKey"],
                "roleLabel": role["roleLabel"],
                "accentColor": role["accentColor"],
            }
        )

    counts = {
        "total": len(agents),
        "roles": len(role_groups),
        "working": sum(1 for a in agents if a["officeStatus"] == "working"),
        "waiting": sum(1 for a in agents if a["officeStatus"] == "waiting"),
        "error": sum(1 for a in agents if a["officeStatus"] == "error"),
        "completed": sum(1 for a in agents if a["officeStatus"] == "completed"),
        "idle": sum(1 for a in agents if a["officeStatus"] == "idle"),
    }

    return {
        "mode": mode,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "serverTime": datetime.now(timezone.utc).timestamp(),
        "hub": hub_status,
        "scionPublicUrl": scion_public_url,
        "allowSendMessage": allow_send_message,
        "departments": DEPARTMENT_META,
        "projects": list(project_map.values()),
        "counts": counts,
        "agents": agents,
        "messages": normalized_messages[:60],
        "handoffs": handoffs[:24],
        "templates": templates_summary,
    }


def build_replay_events(snapshot: dict[str, Any]) -> list[dict[str, Any]]:
    """Create a chronological event stream for the office time-lapse replay scrubber."""
    events: list[dict[str, Any]] = []
    for agent in snapshot.get("agents", []):
        if agent["createdTs"] > 0:
            events.append(
                {
                    "id": f"start-{agent['id']}",
                    "ts": agent["createdTs"],
                    "timestamp": agent["createdAt"],
                    "kind": "agent_spawn",
                    "agentId": agent["id"],
                    "agentName": agent["name"],
                    "roleLabel": agent["roleLabel"],
                    "department": agent["department"],
                    "status": "working",
                    "text": f"{agent['roleLabel']} stepped up to their desk ({agent['name']})",
                }
            )
        if agent["updatedTs"] > agent["createdTs"] + 1:
            events.append(
                {
                    "id": f"state-{agent['id']}",
                    "ts": agent["updatedTs"],
                    "timestamp": agent["updatedAt"],
                    "kind": "agent_state",
                    "agentId": agent["id"],
                    "agentName": agent["name"],
                    "roleLabel": agent["roleLabel"],
                    "department": agent["department"],
                    "status": agent["officeStatus"],
                    "text": f"{agent['roleLabel']} → {agent['officeStatus']}"
                    + (f" ({agent['activity']})" if agent["activity"] else ""),
                }
            )
    for msg in snapshot.get("messages", []):
        if msg["ts"] > 0:
            events.append(
                {
                    "id": f"msg-{msg['id']}",
                    "ts": msg["ts"],
                    "timestamp": msg["createdAt"],
                    "kind": "message",
                    "agentId": msg["agentId"] or msg["senderId"],
                    "agentName": msg["sender"],
                    "roleLabel": msg["sender"].replace("agent:", ""),
                    "department": "strategy",
                    "status": "working",
                    "text": msg["snippet"],
                }
            )
    events.sort(key=lambda e: e["ts"])
    return events[-120:]
