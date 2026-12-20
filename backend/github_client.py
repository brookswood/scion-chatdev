"""Multi-dimensional GitHub Project analytics + Scion factory cross-join."""
from __future__ import annotations

import asyncio
import re
import time
from collections import Counter, defaultdict
from datetime import datetime, timezone
from statistics import median
from typing import Any

import httpx

from config import Settings
from models import parse_iso_ts
from storybook import extract_sprint_number

PR_ISSUE_REF_RE = re.compile(
    r"(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?|issue|task)?\s*#(\d+)\b",
    re.IGNORECASE,
)


def _extract_dimension(labels: list[str], prefix: str, default: str) -> str:
    low_prefix = prefix.lower()
    for lbl in labels:
        if lbl.lower().startswith(low_prefix):
            val = lbl[len(prefix) :].strip()
            if val:
                return val.lower()
    return default


def _infer_category(labels: list[str]) -> str:
    explicit = _extract_dimension(labels, "category:", "")
    if explicit:
        return explicit
    lower_set = {l.lower() for l in labels}
    if "bug" in lower_set:
        return "bug"
    if "enhancement" in lower_set or "feature" in lower_set:
        return "feature"
    if "documentation" in lower_set or "docs" in lower_set:
        return "docs"
    return "general"


def _infer_impact(labels: list[str]) -> str:
    explicit = _extract_dimension(labels, "impact:", "")
    if explicit:
        return explicit
    explicit_prio = _extract_dimension(labels, "priority:", "")
    if explicit_prio:
        return explicit_prio
    lower_set = {l.lower() for l in labels}
    for key in ("blocked", "critical", "p0", "degraded", "high", "cosmetic", "idea", "low"):
        if key in lower_set:
            return key
    return "unclassified"


def _infer_source(labels: list[str]) -> str:
    explicit = _extract_dimension(labels, "source:", "")
    if explicit:
        return explicit
    lower_set = {l.lower() for l in labels}
    if "user-report" in lower_set:
        return "user-report"
    if "factory" in lower_set:
        return "factory"
    return "direct"


def _day_bucket(iso_str: str | None) -> str:
    if not iso_str or len(iso_str) < 10:
        return ""
    return iso_str[:10]


def _format_hours(hours: float | None) -> str:
    if hours is None:
        return "—"
    if hours < 1:
        return f"{max(1, int(round(hours * 60)))}m"
    if hours < 48:
        return f"{hours:.1f}h"
    return f"{hours / 24:.1f}d"


def build_github_dashboard(
    *,
    repo: str,
    raw_issues: list[dict[str, Any]],
    raw_prs: list[dict[str, Any]],
    scion_agents: list[dict[str, Any]],
    mode: str = "live",
    error: str | None = None,
) -> dict[str, Any]:
    """Normalize issues, PRs, multi-dimensional facets, timelines, and Scion run joins."""
    # Map Scion agents by extracted issue/sprint number
    agents_by_issue: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for agent in scion_agents:
        num_str = extract_sprint_number(agent.get("name"))
        if num_str and num_str.isdigit():
            agents_by_issue[int(num_str)].append(agent)

    # Normalize Pull Requests and index them by referenced issue number
    prs: list[dict[str, Any]] = []
    prs_by_issue: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for raw in raw_prs:
        number = int(raw.get("number", 0))
        title = str(raw.get("title") or "")
        body = str(raw.get("body") or "")
        merged_at = raw.get("merged_at") or raw.get("mergedAt") or ""
        state = "merged" if merged_at else str(raw.get("state") or "open").lower()
        created_at = raw.get("created_at") or raw.get("createdAt") or ""
        created_ts = parse_iso_ts(created_at)
        merged_ts = parse_iso_ts(merged_at) if merged_at else 0.0
        cycle_hours = (
            round((merged_ts - created_ts) / 3600.0, 2)
            if merged_ts > created_ts > 0
            else None
        )
        pr_obj = {
            "number": number,
            "title": title,
            "state": state,
            "url": raw.get("html_url") or raw.get("url") or "",
            "createdAt": created_at,
            "mergedAt": merged_at,
            "cycleHours": cycle_hours,
            "draft": bool(raw.get("draft", False)),
            "headRef": (raw.get("head") or {}).get("ref") or "",
        }
        prs.append(pr_obj)

        # Link PR to any referenced issue numbers in title, head branch, or body
        refs = {
            int(m.group(1))
            for m in PR_ISSUE_REF_RE.finditer(f"{title}\n{body[:1200]}")
        }
        branch_num = extract_sprint_number(pr_obj["headRef"])
        if branch_num and branch_num.isdigit():
            refs.add(int(branch_num))
        refs.discard(number)
        for ref in refs:
            prs_by_issue[ref].append(pr_obj)

    # Filter out PRs returned by GitHub's /issues endpoint
    pure_issues = [i for i in raw_issues if "pull_request" not in i]

    issues: list[dict[str, Any]] = []
    cat_counts: dict[str, dict[str, int]] = defaultdict(lambda: {"open": 0, "closed": 0, "total": 0})
    impact_counts: dict[str, dict[str, int]] = defaultdict(lambda: {"open": 0, "closed": 0, "total": 0})
    source_counts: dict[str, dict[str, int]] = defaultdict(lambda: {"open": 0, "closed": 0, "total": 0})
    label_counter: Counter[str] = Counter()
    milestone_counts: dict[str, dict[str, int]] = defaultdict(lambda: {"open": 0, "closed": 0, "total": 0})
    daily_opened: Counter[str] = Counter()
    daily_closed: Counter[str] = Counter()
    daily_merged: Counter[str] = Counter()
    specialist_counter: Counter[str] = Counter()
    cycle_times: list[float] = []

    for pr in prs:
        if pr["mergedAt"]:
            d = _day_bucket(pr["mergedAt"])
            if d:
                daily_merged[d] += 1

    for raw in pure_issues:
        number = int(raw.get("number", 0))
        state = str(raw.get("state") or "open").lower()
        labels = [
            lbl["name"] if isinstance(lbl, dict) else str(lbl)
            for lbl in (raw.get("labels") or [])
        ]
        for lbl in labels:
            label_counter[lbl] += 1

        category = _infer_category(labels)
        impact = _infer_impact(labels)
        source = _infer_source(labels)
        is_factory = any(l.lower() == "factory" for l in labels)
        milestone_title = (raw.get("milestone") or {}).get("title") or "Backlog / Unassigned"

        created_at = raw.get("created_at") or raw.get("createdAt") or ""
        closed_at = raw.get("closed_at") or raw.get("closedAt") or ""
        updated_at = raw.get("updated_at") or raw.get("updatedAt") or created_at
        created_ts = parse_iso_ts(created_at)
        closed_ts = parse_iso_ts(closed_at) if closed_at else 0.0
        cycle_hours = (
            round((closed_ts - created_ts) / 3600.0, 2)
            if closed_ts > created_ts > 0
            else None
        )
        if cycle_hours is not None:
            cycle_times.append(cycle_hours)

        d_open = _day_bucket(created_at)
        if d_open:
            daily_opened[d_open] += 1
        if closed_at:
            d_close = _day_bucket(closed_at)
            if d_close:
                daily_closed[d_close] += 1

        linked_runs = agents_by_issue.get(number, [])
        linked_prs = prs_by_issue.get(number, [])
        for r in linked_runs:
            specialist_counter[r.get("roleLabel") or "Worker"] += 1

        # Compute high-level pipeline stage for this issue
        has_active_run = any(
            r.get("officeStatus") in {"working", "waiting"} for r in linked_runs
        )
        has_error_run = any(r.get("officeStatus") == "error" for r in linked_runs)
        has_merged_pr = any(p["state"] == "merged" for p in linked_prs)
        if state == "closed":
            stage = "shipped" if (has_merged_pr or linked_runs) else "closed"
        elif has_active_run:
            stage = "in_factory"
        elif has_error_run:
            stage = "guardrail_paused"
        elif is_factory:
            stage = "queued_factory"
        else:
            stage = "triage"

        bucket_state = "open" if state == "open" else "closed"
        for map_obj, key in (
            (cat_counts, category),
            (impact_counts, impact),
            (source_counts, source),
            (milestone_counts, milestone_title),
        ):
            map_obj[key][bucket_state] += 1
            map_obj[key]["total"] += 1

        body_preview = str(raw.get("body") or "").strip()
        if len(body_preview) > 900:
            body_preview = body_preview[:899].rstrip() + "…"

        issues.append(
            {
                "number": number,
                "title": str(raw.get("title") or ""),
                "state": state,
                "stage": stage,
                "url": raw.get("html_url") or raw.get("url") or "",
                "labels": labels,
                "category": category,
                "impact": impact,
                "source": source,
                "isFactory": is_factory,
                "milestone": milestone_title,
                "createdAt": created_at,
                "closedAt": closed_at,
                "updatedAt": updated_at,
                "createdTs": created_ts,
                "cycleHours": cycle_hours,
                "cycleLabel": _format_hours(cycle_hours),
                "comments": int(raw.get("comments", 0)),
                "bodyPreview": body_preview,
                "linkedPrs": linked_prs,
                "scionRuns": [
                    {
                        "id": r.get("id"),
                        "name": r.get("name"),
                        "roleLabel": r.get("roleLabel"),
                        "department": r.get("department"),
                        "officeStatus": r.get("officeStatus"),
                        "activity": r.get("activity"),
                        "model": r.get("model"),
                        "createdAt": r.get("createdAt"),
                        "updatedAt": r.get("updatedAt"),
                        "scionUrl": r.get("scionUrl"),
                    }
                    for r in sorted(linked_runs, key=lambda x: x.get("createdTs", 0))
                ],
                "sprintId": f"sprint-{number}" if linked_runs else None,
            }
        )

    issues.sort(key=lambda i: i["number"], reverse=True)

    # Build chronological daily timeline (last 21 active days)
    all_days = sorted(set(daily_opened.keys()) | set(daily_closed.keys()) | set(daily_merged.keys()))
    timeline = [
        {
            "date": d,
            "opened": daily_opened[d],
            "closed": daily_closed[d],
            "mergedPrs": daily_merged[d],
        }
        for d in all_days[-21:]
    ]

    total_issues = len(issues)
    open_issues = sum(1 for i in issues if i["state"] == "open")
    closed_issues = total_issues - open_issues
    factory_issues = sum(1 for i in issues if i["isFactory"] or len(i["scionRuns"]) > 0)
    scion_linked_issues = sum(1 for i in issues if len(i["scionRuns"]) > 0)
    merged_prs = sum(1 for p in prs if p["state"] == "merged")
    open_prs = sum(1 for p in prs if p["state"] == "open")
    high_impact_open = sum(
        1
        for i in issues
        if i["state"] == "open" and i["impact"] in {"blocked", "critical", "p0", "degraded", "high"}
    )
    med_cycle = round(median(cycle_times), 2) if cycle_times else None

    def _to_sorted_rows(m: dict[str, dict[str, int]]) -> list[dict[str, Any]]:
        rows = [{"key": k, **v} for k, v in m.items()]
        rows.sort(key=lambda r: r["total"], reverse=True)
        return rows

    # Funnel from intake to shipped
    funnel = [
        {"stage": "Total Tracked", "count": total_issues, "pct": 100 if total_issues else 0},
        {
            "stage": "Factory Opted / Executed",
            "count": factory_issues,
            "pct": round((factory_issues / total_issues) * 100) if total_issues else 0,
        },
        {
            "stage": "Scion Runs Captured",
            "count": scion_linked_issues,
            "pct": round((scion_linked_issues / total_issues) * 100) if total_issues else 0,
        },
        {
            "stage": "PRs Merged",
            "count": merged_prs,
            "pct": round((merged_prs / max(1, total_issues)) * 100) if total_issues else 0,
        },
        {
            "stage": "Issues Resolved",
            "count": closed_issues,
            "pct": round((closed_issues / total_issues) * 100) if total_issues else 0,
        },
    ]

    return {
        "mode": mode,
        "configured": bool(repo) or mode == "demo",
        "repo": repo or ("example/scion-demo" if mode == "demo" else ""),
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "error": error,
        "kpis": {
            "totalIssues": total_issues,
            "openIssues": open_issues,
            "closedIssues": closed_issues,
            "closureRatePct": round((closed_issues / total_issues) * 100, 1)
            if total_issues
            else 0.0,
            "factoryIssues": factory_issues,
            "scionLinkedIssues": scion_linked_issues,
            "mergedPrs": merged_prs,
            "openPrs": open_prs,
            "highImpactOpen": high_impact_open,
            "medianCycleHours": med_cycle,
            "medianCycleLabel": _format_hours(med_cycle),
        },
        "funnel": funnel,
        "dimensions": {
            "categories": _to_sorted_rows(cat_counts),
            "impacts": _to_sorted_rows(impact_counts),
            "sources": _to_sorted_rows(source_counts),
            "milestones": _to_sorted_rows(milestone_counts),
            "topLabels": [
                {"key": k, "count": c} for k, c in label_counter.most_common(16)
            ],
            "specialists": [
                {"key": k, "count": c} for k, c in specialist_counter.most_common(12)
            ],
        },
        "timeline": timeline,
        "issues": issues,
        "prs": prs[:60],
    }


class GitHubDashboardClient:
    """Fetches GitHub issues & PRs with a short in-memory cache to stay rate-limit friendly."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._client = httpx.AsyncClient(
            base_url="https://api.github.com",
            timeout=httpx.Timeout(12.0, connect=4.0),
        )
        self._cache_ts: float = 0.0
        self._cache_issues: list[dict[str, Any]] = []
        self._cache_prs: list[dict[str, Any]] = []
        self._cache_repo: str = ""
        self._ttl_seconds = 60.0

    async def close(self) -> None:
        await self._client.aclose()

    def _headers(self) -> dict[str, str]:
        headers = {
            "Accept": "application/vnd.github+json",
            "User-Agent": "scion-chatdev-dashboard",
        }
        token = self.settings.read_github_token()
        if token:
            headers["Authorization"] = f"Bearer {token}"
        return headers

    async def _paginate(
        self, path: str, params: dict[str, Any], max_pages: int = 3
    ) -> list[dict[str, Any]]:
        results: list[dict[str, Any]] = []
        for page in range(1, max_pages + 1):
            resp = await self._client.get(
                path,
                headers=self._headers(),
                params={**params, "per_page": 100, "page": page},
            )
            resp.raise_for_status()
            batch = resp.json()
            if not isinstance(batch, list) or not batch:
                break
            results.extend(item for item in batch if isinstance(item, dict))
            if len(batch) < 100:
                break
        return results

    async def fetch_dashboard(
        self,
        *,
        scion_agents: list[dict[str, Any]],
        force_refresh: bool = False,
        repo_override: str | None = None,
    ) -> dict[str, Any]:
        repo = (repo_override or self.settings.github_repo).strip()
        if not repo:
            return build_github_dashboard(
                repo="",
                raw_issues=[],
                raw_prs=[],
                scion_agents=scion_agents,
                mode="live",
                error="Set GITHUB_REPO (e.g. owner/repo) and GITHUB_TOKEN_FILE to enable live GitHub Project analytics.",
            )

        now = time.time()
        if (
            not force_refresh
            and self._cache_repo == repo
            and (now - self._cache_ts) < self._ttl_seconds
            and self._cache_issues
        ):
            return build_github_dashboard(
                repo=repo,
                raw_issues=self._cache_issues,
                raw_prs=self._cache_prs,
                scion_agents=scion_agents,
                mode="live",
            )

        try:
            issues_raw, prs_raw = await asyncio.gather(
                self._paginate(
                    f"/repos/{repo}/issues",
                    {"state": "all", "sort": "created", "direction": "desc"},
                    max_pages=3,
                ),
                self._paginate(
                    f"/repos/{repo}/pulls",
                    {"state": "all", "sort": "created", "direction": "desc"},
                    max_pages=2,
                ),
            )
            self._cache_repo = repo
            self._cache_issues = issues_raw
            self._cache_prs = prs_raw
            self._cache_ts = now
            return build_github_dashboard(
                repo=repo,
                raw_issues=issues_raw,
                raw_prs=prs_raw,
                scion_agents=scion_agents,
                mode="live",
            )
        except Exception as exc:
            return build_github_dashboard(
                repo=repo,
                raw_issues=self._cache_issues,
                raw_prs=self._cache_prs,
                scion_agents=scion_agents,
                mode="live",
                error=f"GitHub sync failed: {exc}",
            )


def build_demo_github_dashboard(scion_agents: list[dict[str, Any]]) -> dict[str, Any]:
    """Rich synthetic multi-dimensional GitHub Project dataset for Demo Mode."""
    demo_issues = [
        {
            "number": 42,
            "title": "[feature] Realtime Notification Digest & Spatial Activity Pulse",
            "state": "closed",
            "html_url": "https://github.com/example/scion-demo/issues/42",
            "labels": [
                {"name": "factory"},
                {"name": "category:feature"},
                {"name": "impact:degraded"},
                {"name": "source:demo-app"},
            ],
            "milestone": {"title": "v1.2 Launch"},
            "created_at": "2026-12-18T14:00:00Z",
            "closed_at": "2026-12-18T19:30:00Z",
            "updated_at": "2026-12-18T19:30:00Z",
            "comments": 6,
            "body": "Add real-time SSE digest notifications across all departments with quiet hours preference.",
        },
        {
            "number": 41,
            "title": "[bug] Audio ring-buffer stutter under low-memory mobile constraints",
            "state": "closed",
            "html_url": "https://github.com/example/scion-demo/issues/41",
            "labels": [
                {"name": "factory"},
                {"name": "category:bug"},
                {"name": "impact:blocked"},
                {"name": "user-report"},
                {"name": "source:demo-app"},
            ],
            "milestone": {"title": "v1.2 Launch"},
            "created_at": "2026-12-17T20:10:00Z",
            "closed_at": "2026-12-18T02:45:00Z",
            "updated_at": "2026-12-18T02:45:00Z",
            "comments": 4,
            "body": "Fix race condition in audio ring buffer; verify independently with QA specialist.",
        },
        {
            "number": 43,
            "title": "[feature] Multi-hub workspace switcher & token usage breakdown",
            "state": "open",
            "html_url": "https://github.com/example/scion-demo/issues/43",
            "labels": [
                {"name": "factory"},
                {"name": "category:feature"},
                {"name": "impact:idea"},
                {"name": "source:direct"},
            ],
            "milestone": {"title": "v1.3 Observability"},
            "created_at": "2026-12-19T16:20:00Z",
            "closed_at": "",
            "updated_at": "2026-12-20T09:15:00Z",
            "comments": 2,
            "body": "Allow operators to switch across multiple Scion Hubs and compare cycle velocity.",
        },
        {
            "number": 40,
            "title": "[bug] High-contrast keyboard focus ring clipped in narrow drawer",
            "state": "open",
            "html_url": "https://github.com/example/scion-demo/issues/40",
            "labels": [
                {"name": "category:bug"},
                {"name": "impact:cosmetic"},
                {"name": "user-report"},
                {"name": "source:demo-app"},
            ],
            "milestone": {"title": "v1.2 Launch"},
            "created_at": "2026-12-16T11:00:00Z",
            "closed_at": "",
            "updated_at": "2026-12-19T12:00:00Z",
            "comments": 1,
            "body": "Ensure focus outline stays visible on mobile viewport drawers.",
        },
        {
            "number": 39,
            "title": "[bug] Token refresh loop stalls after sleep/wake cycle",
            "state": "closed",
            "html_url": "https://github.com/example/scion-demo/issues/39",
            "labels": [
                {"name": "factory"},
                {"name": "category:bug"},
                {"name": "impact:blocked"},
                {"name": "user-report"},
                {"name": "source:demo-app"},
            ],
            "milestone": {"title": "v1.1 Stability"},
            "created_at": "2026-12-14T15:00:00Z",
            "closed_at": "2026-12-15T01:20:00Z",
            "updated_at": "2026-12-15T01:20:00Z",
            "comments": 5,
            "body": "Add bounded backoff and idempotent reconnect on wake.",
        },
        {
            "number": 38,
            "title": "[feature] Export sprint telemetry summary as shareable report",
            "state": "closed",
            "html_url": "https://github.com/example/scion-demo/issues/38",
            "labels": [
                {"name": "factory"},
                {"name": "category:feature"},
                {"name": "impact:idea"},
                {"name": "source:demo-app"},
            ],
            "milestone": {"title": "v1.1 Stability"},
            "created_at": "2026-12-13T09:00:00Z",
            "closed_at": "2026-12-13T18:10:00Z",
            "updated_at": "2026-12-13T18:10:00Z",
            "comments": 3,
            "body": "Provide structured weekly digest for founders.",
        },
    ]
    demo_prs = [
        {
            "number": 102,
            "title": "feat: realtime notification digest (Closes #42)",
            "state": "closed",
            "html_url": "https://github.com/example/scion-demo/pull/102",
            "created_at": "2026-12-18T17:00:00Z",
            "merged_at": "2026-12-18T19:20:00Z",
            "head": {"ref": "demo-task-42-developer"},
        },
        {
            "number": 101,
            "title": "fix: resolve ring buffer race condition (Fixes #41)",
            "state": "closed",
            "html_url": "https://github.com/example/scion-demo/pull/101",
            "created_at": "2026-12-18T00:30:00Z",
            "merged_at": "2026-12-18T02:40:00Z",
            "head": {"ref": "demo-task-41-developer"},
        },
        {
            "number": 99,
            "title": "fix: bounded reconnect on wake (Closes #39)",
            "state": "closed",
            "html_url": "https://github.com/example/scion-demo/pull/99",
            "created_at": "2026-12-14T22:00:00Z",
            "merged_at": "2026-12-15T01:15:00Z",
            "head": {"ref": "factory-issue-39"},
        },
        {
            "number": 98,
            "title": "feat: founder telemetry export (Closes #38)",
            "state": "closed",
            "html_url": "https://github.com/example/scion-demo/pull/98",
            "created_at": "2026-12-13T15:00:00Z",
            "merged_at": "2026-12-13T18:05:00Z",
            "head": {"ref": "factory-issue-38"},
        },
    ]
    return build_github_dashboard(
        repo="example/scion-demo",
        raw_issues=demo_issues,
        raw_prs=demo_prs,
        scion_agents=scion_agents,
        mode="demo",
    )
