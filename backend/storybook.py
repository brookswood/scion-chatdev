"""Storybook Sprint Episode builder and goofy Disney-style plain-English narrator.

Groups historical Scion runs and conversation interactions into playable Sprint Episodes
and translates technical orchestration telemetry into warm, approachable storytelling
so non-technical audiences immediately grasp how an AI software factory works.
"""
from __future__ import annotations

import re
from collections import defaultdict
from datetime import datetime
from typing import Any

# Generic issue/sprint extractors that work across any Scion naming convention.
SPRINT_NUMBER_PATTERNS = [
    re.compile(r"(?:^|[-_])task[-_]?(\d+)(?:[-_]|$)", re.IGNORECASE),
    re.compile(r"(?:^|[-_])issue[-_]?(\d+)(?:[-_]|$)", re.IGNORECASE),
    re.compile(r"(?:^|[-_])sprint[-_]?(\d+)(?:[-_]|$)", re.IGNORECASE),
    re.compile(r"(?:^|[-_])team[-_]?(\d+)(?:[-_]|$)", re.IGNORECASE),
    re.compile(r"(?:^|[-_])pr[-_]?(\d+)(?:[-_]|$)", re.IGNORECASE),
    re.compile(r"#(\d+)\b"),
]

# Goofy, Pixar/Disney-style character personas keyed by canonical roleKey.
CAST_BIOS: dict[str, dict[str, str]] = {
    "orchestrator": {
        "nickname": "The Maestro",
        "emoji": "🪄",
        "tagline": "Waves the baton so every specialist joins at the exact right moment.",
        "scionPower": "Coordinates who wakes up next and keeps the whole studio playing in harmony.",
        "roomTip": "Product & Strategy Suite",
    },
    "product_manager": {
        "nickname": "The Ringmaster",
        "emoji": "🎪",
        "tagline": "Reads the human wish, asks the smart questions, and kicks off the quest!",
        "scionPower": "Turns rough human ideas into clear checklists before anyone writes code.",
        "roomTip": "Product & Strategy Suite",
    },
    "business_analyst": {
        "nickname": "The Treasure Hunter",
        "emoji": "🧭",
        "tagline": "Maps out what users actually need so the team builds the right magic.",
        "scionPower": "Turns goals into measurable acceptance criteria.",
        "roomTip": "Product & Strategy Suite",
    },
    "business_dev": {
        "nickname": "The Town Crier",
        "emoji": "📣",
        "tagline": "Spreads the word and brings back ideas from the kingdom.",
        "scionPower": "Connects product capabilities with real customer stories.",
        "roomTip": "Product & Strategy Suite",
    },
    "operations": {
        "nickname": "The Clockmaker",
        "emoji": "⚙️",
        "tagline": "Keeps the gears greased and every studio schedule ticking on time.",
        "scionPower": "Tracks health, checklists, and recurring factory digests.",
        "roomTip": "Product & Strategy Suite",
    },
    "ux_designer": {
        "nickname": "The Mapmaker",
        "emoji": "🗺️",
        "tagline": "Draws the user journey so real humans never get lost in a maze of buttons.",
        "scionPower": "Designs flows and interactions before a single line of UI code is written.",
        "roomTip": "Design & UX Studio",
    },
    "product_designer": {
        "nickname": "The Paint Wizard",
        "emoji": "🎨",
        "tagline": "Turns blocky sketches into polished, lovable screens with sparkle.",
        "scionPower": "Crafts visual layouts, states, and component specs.",
        "roomTip": "Design & UX Studio",
    },
    "graphic_designer": {
        "nickname": "The Illustrator",
        "emoji": "✨",
        "tagline": "Brings icons, brand colors, and visual charm to life.",
        "scionPower": "Produces on-brand artwork and visual assets.",
        "roomTip": "Design & UX Studio",
    },
    "accessibility": {
        "nickname": "The Lantern Keeper",
        "emoji": "🏮",
        "tagline": "Makes sure every doorway is bright, readable, and welcoming for everyone.",
        "scionPower": "Audits contrast, labels, keyboard flows, and screen-reader support.",
        "roomTip": "Design & UX Studio",
    },
    "architect": {
        "nickname": "The Master Builder",
        "emoji": "🏰",
        "tagline": "Draws the secret castle blueprints before anyone swings a hammer.",
        "scionPower": "Designs system boundaries, APIs, and safe data flows.",
        "roomTip": "Architecture Lab",
    },
    "tech_lead": {
        "nickname": "The Chief Engineer",
        "emoji": "📐",
        "tagline": "Double-checks every blueprint and hands the shiny toolbox to Engineering.",
        "scionPower": "Reviews technical plans and breaks work into clean, testable steps.",
        "roomTip": "Architecture Lab",
    },
    "developer": {
        "nickname": "The Code Tinkerer",
        "emoji": "🛠️",
        "tagline": "Puts on headphones in a private sandbox workshop and builds the feature!",
        "scionPower": "Writes code and automated tests inside an isolated Scion container & git branch.",
        "roomTip": "Engineering Floor",
    },
    "frontend": {
        "nickname": "The Stagehand",
        "emoji": "🎭",
        "tagline": "Builds the interactive buttons, animations, and curtains users touch.",
        "scionPower": "Implements responsive web interfaces in an isolated workspace.",
        "roomTip": "Engineering Floor",
    },
    "mobile_platform": {
        "nickname": "The Pocket Alchemist",
        "emoji": "📱",
        "tagline": "Shrinks the whole castle cleanly into iOS and Android pockets.",
        "scionPower": "Handles native mobile builds, signing, and platform quirks.",
        "roomTip": "Engineering Floor",
    },
    "worker": {
        "nickname": "The All-in-One Inventor",
        "emoji": "🤖",
        "tagline": "Plans, builds, and tests a full quest inside a bubble-wrapped workshop!",
        "scionPower": "Runs an end-to-end Scion container with strict CPU, turn, and safety limits.",
        "roomTip": "Engineering Floor",
    },
    "qa": {
        "nickname": "The Nitpicky Owl",
        "emoji": "🦉",
        "tagline": "Hunts for sneaky bugs with a giant magnifying glass before anything ships!",
        "scionPower": "Independently verifies code without ever being the same agent that wrote it.",
        "roomTip": "QA, Security & Release",
    },
    "security_privacy": {
        "nickname": "The Vault Keeper",
        "emoji": "🛡️",
        "tagline": "Checks every lock, key, and secret door so private data stays private.",
        "scionPower": "Enforces auth boundaries, least privilege, and zero secret leaks.",
        "roomTip": "QA, Security & Release",
    },
    "release_ops": {
        "nickname": "The Launch Captain",
        "emoji": "🚀",
        "tagline": "Counts down 3... 2... 1... and guides verified builds safely onto the launchpad.",
        "scionPower": "Manages guarded deployments and signed release handoffs.",
        "roomTip": "QA, Security & Release",
    },
    "documentation": {
        "nickname": "The Royal Scribe",
        "emoji": "📜",
        "tagline": "Writes down the legend so future teammates know how every spell works.",
        "scionPower": "Updates guides, runbooks, and release notes cleanly.",
        "roomTip": "QA, Security & Release",
    },
}

DEFAULT_BIO = {
    "nickname": "The Studio Specialist",
    "emoji": "⭐",
    "tagline": "Brings specialized know-how right when the team needs a hand!",
    "scionPower": "Runs on demand inside an isolated Scion container.",
    "roomTip": "Engineering Floor",
}

SCION_FUN_FACTS = [
    "Private Kitchens! Google Scion gives every AI its own isolated container and git worktree—like separate kitchens so two chefs never spill soup on each other's dish.",
    "No Always-On Chaos! Specialists nap in the Break Room using zero compute until a task calls their exact role to a desk.",
    "Safety Hourglasses! Every Scion worker has strict turn, memory, and time limits so a runaway robot pauses safely instead of breaking things.",
    "Independent Owls! In a Scion factory, the QA & Security reviewers are separate agents from the coder—nobody grades their own homework!",
    "Human-in-the-Loop! Big decisions and production releases pause for a real human thumbs-up before moving forward.",
    "Paper Trail of Magic! Every handoff saves verified receipts and git commits so the next specialist picks up right where the last one left off.",
]


def get_cast_bio(role_key: str) -> dict[str, str]:
    return CAST_BIOS.get(role_key, DEFAULT_BIO)


def extract_sprint_number(text: str | None) -> str | None:
    if not text:
        return None
    for pattern in SPRINT_NUMBER_PATTERNS:
        m = pattern.search(text)
        if m:
            return m.group(1)
    return None


def _format_duration(start_ts: float, end_ts: float) -> str:
    if start_ts <= 0 or end_ts <= start_ts:
        return "Quick beat"
    secs = int(end_ts - start_ts)
    if secs < 60:
        return f"{secs}s"
    mins = secs // 60
    if mins < 60:
        return f"{mins}m"
    hours = mins // 60
    rem_mins = mins % 60
    if hours < 24:
        return f"{hours}h {rem_mins}m" if rem_mins else f"{hours}h"
    days = hours // 24
    return f"{days}d {hours % 24}h"


def _human_speech_from_message(raw_text: str, role_label: str, nickname: str) -> tuple[str, str, str, str]:
    """Convert raw Scion message text into (actLabel, mood, headline, narration, bubble)."""
    lower = raw_text.lower()
    if "harness_error" in lower or "did not start" in lower or "error" in lower:
        return (
            "PLOT TWIST!",
            "plot_twist",
            f"{nickname} hit a bumpy gear!",
            f"Whoops! {role_label} ({nickname}) bumped into a hiccup while starting up. "
            "Scion caught the stumble right away and logged it so a retry or human helper can unstick it cleanly.",
        )
    if "limits_exceeded" in lower or "limit" in lower:
        return (
            "SAFETY STOP!",
            "plot_twist",
            f"{nickname}'s hourglass ran out of sand!",
            f"Ding! {role_label} ({nickname}) reached Scion's built-in safety time/turn limit. "
            "Instead of spinning forever, Scion gently paused their workshop and preserved every clue on the desk!",
        )
    if "completed" in lower or "ready for merge" in lower or "green" in lower:
        return (
            "TA-DA! WRAPPED!",
            "celebrate",
            f"{nickname} finished their chapter!",
            f"Hooray! {role_label} ({nickname}) wrapped up their part of the quest and left neat notes for the rest of the studio.",
        )
    if "waiting" in lower or "preference" in lower or "?" in raw_text:
        return (
            "HUMAN DECISION!",
            "question",
            f"{nickname} raised a hand for a human!",
            f"Hold the presses! {role_label} ({nickname}) paused to check with a real human before guessing. "
            "Good AI factories ask instead of making things up!",
        )
    if "triage" in lower or "intake" in lower or "issue #" in lower:
        return (
            "ACT I · THE WISH ARRIVES",
            "sparkle",
            f"{nickname} opened a brand-new quest!",
            f"Once upon a ticket! {role_label} ({nickname}) read the incoming request and sorted out who in the studio should jump in.",
        )
    return (
        "STUDIO CHATTER",
        "sparkle",
        f"{nickname} shared an update!",
        f"{role_label} ({nickname}) called across the studio: “{raw_text[:150]}”",
    )


def _build_beats_for_episode(
    episode_id: str,
    title: str,
    agents: list[dict[str, Any]],
    messages: list[dict[str, Any]],
    handoffs: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Build a Disney-storybook chronological sequence of beats for one episode."""
    agent_by_id = {a["id"]: a for a in agents}
    ordered_agents = sorted(agents, key=lambda a: (a["createdTs"], a["name"]))
    beats: list[dict[str, Any]] = []
    fact_idx = 0

    def next_fact() -> str:
        nonlocal fact_idx
        fact = SCION_FUN_FACTS[fact_idx % len(SCION_FUN_FACTS)]
        fact_idx += 1
        return fact

    # Collect raw timeline items so spawns, handoffs, messages, and outcomes interleave chronologically.
    timeline: list[tuple[float, int, dict[str, Any]]] = []

    for idx, agent in enumerate(ordered_agents):
        bio = get_cast_bio(agent["roleKey"])
        start_ts = agent["createdTs"] or agent["updatedTs"]
        prev_agent = ordered_agents[idx - 1] if idx > 0 else None

        # If a different role just worked before this one, insert an exciting Handoff beat!
        if prev_agent and prev_agent["roleKey"] != agent["roleKey"]:
            prev_bio = get_cast_bio(prev_agent["roleKey"])
            timeline.append(
                (
                    max(prev_agent["updatedTs"], start_ts - 0.5),
                    0,
                    {
                        "kind": "handoff",
                        "actLabel": "PASSING THE BATON!",
                        "mood": "handoff",
                        "agentId": agent["id"],
                        "agentName": agent["name"],
                        "roleKey": agent["roleKey"],
                        "roleLabel": agent["roleLabel"],
                        "nickname": bio["nickname"],
                        "emoji": bio["emoji"],
                        "department": agent["department"],
                        "status": "working",
                        "handoffFromId": prev_agent["id"],
                        "handoffToId": agent["id"],
                        "headline": f"{prev_bio['nickname']} tosses the scroll to {bio['nickname']}!",
                        "narration": (
                            f"Whoosh! {prev_agent['roleLabel']} ({prev_bio['nickname']}) packed up their verified work "
                            f"and tossed the glowing baton to {agent['roleLabel']} ({bio['nickname']}). "
                            f"Now {bio['nickname']} takes the spotlight!"
                        ),
                        "speechBubble": f"Catching the baton from {prev_agent['roleLabel']}! On it!",
                        "funFact": next_fact(),
                        "rawText": f"Handoff {prev_agent['name']} -> {agent['name']}",
                        "timestamp": agent["createdAt"],
                        "ts": start_ts - 0.25,
                    },
                )
            )

        # Spawn / Step-up-to-desk beat
        act_label = (
            "ACT I · CURTAIN UP!"
            if idx == 0
            else (
                "CODING MONTAGE!"
                if agent["department"] == "engineering"
                else (
                    "BLUEPRINTS & SKETCHES!"
                    if agent["department"] in {"architecture", "design"}
                    else (
                        "QUALITY INSPECTION!"
                        if agent["department"] == "qa_release"
                        else "COMMAND DESK!"
                    )
                )
            )
        )
        timeline.append(
            (
                start_ts,
                1,
                {
                    "kind": "agent_spawn",
                    "actLabel": act_label,
                    "mood": "typing" if agent["department"] == "engineering" else "sparkle",
                    "agentId": agent["id"],
                    "agentName": agent["name"],
                    "roleKey": agent["roleKey"],
                    "roleLabel": agent["roleLabel"],
                    "nickname": bio["nickname"],
                    "emoji": bio["emoji"],
                    "department": agent["department"],
                    "status": "working",
                    "headline": f"{bio['emoji']} {bio['nickname']} wakes up at the {agent['roleLabel']} desk!",
                    "narration": (
                        f"{agent['roleLabel']}—aka {bio['nickname']}—walks out of the Break Room into an isolated Scion workshop. "
                        f"{bio['tagline']}"
                    ),
                    "speechBubble": f"Coffee down, headphones on! Time for {agent['roleLabel']} duty!",
                    "funFact": bio["scionPower"],
                    "rawText": f"Spawned {agent['name']} (template={agent['template']}, model={agent['model'] or 'default'})",
                    "timestamp": agent["createdAt"],
                    "ts": start_ts,
                },
            )
        )

        # Outcome beat (completed / plot_twist / waiting / idle)
        end_ts = agent["updatedTs"]
        if end_ts > start_ts + 0.5 or agent["officeStatus"] in {"completed", "error", "waiting"}:
            status = agent["officeStatus"]
            if status == "error":
                reason = agent["activity"] or agent["detailMessage"] or "error"
                timeline.append(
                    (
                        end_ts,
                        3,
                        {
                            "kind": "plot_twist",
                            "actLabel": "UH-OH · PLOT TWIST!",
                            "mood": "plot_twist",
                            "agentId": agent["id"],
                            "agentName": agent["name"],
                            "roleKey": agent["roleKey"],
                            "roleLabel": agent["roleLabel"],
                            "nickname": bio["nickname"],
                            "emoji": "⚡",
                            "department": agent["department"],
                            "status": "error",
                            "headline": f"Plot Twist! {bio['nickname']} hit a safety pause ({reason})",
                            "narration": (
                                f"Whoa—dramatic music! {agent['roleLabel']} ({bio['nickname']}) hit Scion's safety guardrail "
                                f"({reason}). Nothing broke and nothing got lost—Scion froze the desk cleanly so a human can inspect or resume!"
                            ),
                            "speechBubble": f"Phew! Hit the {reason} guardrail—everything is safely saved!",
                            "funFact": SCION_FUN_FACTS[2],
                            "rawText": f"{agent['name']} -> {agent['phase']}/{agent['activity']} ({agent['containerStatus']})",
                            "timestamp": agent["updatedAt"],
                            "ts": end_ts,
                        },
                    )
                )
            elif status == "waiting":
                timeline.append(
                    (
                        end_ts,
                        3,
                        {
                            "kind": "waiting",
                            "actLabel": "CLIFFHANGER · HUMAN NEEDED!",
                            "mood": "question",
                            "agentId": agent["id"],
                            "agentName": agent["name"],
                            "roleKey": agent["roleKey"],
                            "roleLabel": agent["roleLabel"],
                            "nickname": bio["nickname"],
                            "emoji": "✋",
                            "department": agent["department"],
                            "status": "waiting",
                            "headline": f"{bio['nickname']} paused for a human decision!",
                            "narration": (
                                f"Hold on! {agent['roleLabel']} ({bio['nickname']}) hit a fork in the road and asked a human to pick the path "
                                "instead of guessing."
                            ),
                            "speechBubble": "Quick question for the founder before I keep building!",
                            "funFact": SCION_FUN_FACTS[4],
                            "rawText": f"{agent['name']} waiting_for_input",
                            "timestamp": agent["updatedAt"],
                            "ts": end_ts,
                        },
                    )
                )
            elif status == "completed":
                timeline.append(
                    (
                        end_ts,
                        3,
                        {
                            "kind": "complete",
                            "actLabel": "TA-DA! SCENE COMPLETE!",
                            "mood": "celebrate",
                            "agentId": agent["id"],
                            "agentName": agent["name"],
                            "roleKey": agent["roleKey"],
                            "roleLabel": agent["roleLabel"],
                            "nickname": bio["nickname"],
                            "emoji": "🎉",
                            "department": agent["department"],
                            "status": "completed",
                            "headline": f"Confetti! {bio['nickname']} nailed their part!",
                            "narration": (
                                f"Cue the sparkles! {agent['roleLabel']} ({bio['nickname']}) finished their checklist cleanly, "
                                "saved their evidence, and strolled back to the Break Room for an espresso."
                            ),
                            "speechBubble": "All checks green! Heading to the Break Room for espresso!",
                            "funFact": next_fact(),
                            "rawText": f"{agent['name']} completed ({agent['containerStatus']})",
                            "timestamp": agent["updatedAt"],
                            "ts": end_ts,
                        },
                    )
                )

    # Interleave real messages belonging to this episode!
    for msg in sorted(messages, key=lambda m: m["ts"]):
        aid = msg["agentId"] or msg["senderId"]
        agent = agent_by_id.get(aid)
        if not agent:
            continue
        bio = get_cast_bio(agent["roleKey"])
        is_human = str(msg.get("sender", "")).startswith("user:")
        if is_human:
            act_label = "HUMAN CO-STAR!"
            mood = "question"
            headline = f"A real human jumped in to guide {bio['nickname']}!"
            narration = (
                f"Plot power-up! The human operator sent instructions straight into {agent['roleLabel']}'s desk: "
                f"“{msg['text'][:160]}”"
            )
            bubble = f"Human says: “{msg['snippet']}”"
        else:
            act_label, mood, headline, narration = _human_speech_from_message(
                msg["text"], agent["roleLabel"], bio["nickname"]
            )
            bubble = msg["snippet"] or msg["text"][:90]

        handoff_to = (
            msg["recipientId"]
            if msg["recipientId"] in agent_by_id and msg["recipientId"] != aid
            else None
        )
        timeline.append(
            (
                msg["ts"],
                2,
                {
                    "kind": "handoff" if handoff_to else "message",
                    "actLabel": "DIRECT MESSAGE HANDOFF!" if handoff_to else act_label,
                    "mood": "handoff" if handoff_to else mood,
                    "agentId": aid,
                    "agentName": agent["name"],
                    "roleKey": agent["roleKey"],
                    "roleLabel": agent["roleLabel"],
                    "nickname": bio["nickname"],
                    "emoji": "💬" if not handoff_to else "💌",
                    "department": agent["department"],
                    "status": "working" if mood not in {"plot_twist", "celebrate"} else (
                        "error" if mood == "plot_twist" else "completed"
                    ),
                    "handoffFromId": aid if handoff_to else None,
                    "handoffToId": handoff_to,
                    "headline": headline,
                    "narration": narration,
                    "speechBubble": bubble,
                    "funFact": next_fact() if handoff_to else "",
                    "rawText": f"{msg['sender']} → {msg['recipient']}: {msg['text']}",
                    "timestamp": msg["createdAt"],
                    "ts": msg["ts"],
                },
            )
        )

    timeline.sort(key=lambda item: (item[0], item[1]))

    for idx, (_, _, beat) in enumerate(timeline):
        beat["id"] = f"{episode_id}-beat-{idx}"
        beat["stepNumber"] = idx + 1
        beats.append(beat)

    # Add a joyful Curtain Call finale beat if we have at least 2 beats
    if len(beats) >= 2:
        last_beat = beats[-1]
        has_error = any(a["officeStatus"] == "error" for a in agents)
        unique_roles = len({a["roleKey"] for a in agents})
        beats.append(
            {
                "id": f"{episode_id}-finale",
                "stepNumber": len(beats) + 1,
                "kind": "finale",
                "actLabel": "CURTAIN CALL · THAT'S A WRAP!" if not has_error else "TO BE CONTINUED...",
                "mood": "celebrate" if not has_error else "chill",
                "agentId": last_beat["agentId"],
                "agentName": last_beat["agentName"],
                "roleKey": last_beat["roleKey"],
                "roleLabel": last_beat["roleLabel"],
                "nickname": last_beat["nickname"],
                "emoji": "🎬",
                "department": last_beat["department"],
                "status": "error" if has_error else "completed",
                "handoffFromId": None,
                "handoffToId": None,
                "headline": (
                    f"{title} wrapped with {unique_roles} specialist(s)!"
                    if not has_error
                    else f"{title} paused safely for human review!"
                ),
                "narration": (
                    f"And scene! Across {len(ordered_agents)} run(s) and {len(messages)} message(s), "
                    "Google Scion spun up each specialist only when needed, kept their workspaces isolated, "
                    "and tucked everyone back into the Break Room when done."
                    if not has_error
                    else f"Cliffhanger ending! {len(ordered_agents)} run(s) moved this quest forward before hitting a safety guardrail. "
                    "All progress stays preserved in Scion so the next chapter can pick right up!"
                ),
                "speechBubble": "Roll credits! Pick another episode to watch more!",
                "funFact": "That's the whole trick behind Google Scion: specialized AI teammates, isolated workspaces, and safe human checkpoints.",
                "rawText": f"Episode summary: {len(ordered_agents)} agents, {len(messages)} messages, {len(handoffs)} handoffs",
                "timestamp": last_beat["timestamp"],
                "ts": last_beat["ts"] + 1,
            }
        )

    return beats


def build_sprint_episodes(snapshot: dict[str, Any]) -> dict[str, Any]:
    """Group all historical Scion agents & messages into playable Storybook Episodes."""
    agents: list[dict[str, Any]] = snapshot.get("agents", [])
    messages: list[dict[str, Any]] = snapshot.get("messages", [])
    handoffs: list[dict[str, Any]] = snapshot.get("handoffs", [])

    buckets: dict[str, list[dict[str, Any]]] = defaultdict(list)
    bucket_meta: dict[str, dict[str, str]] = {}

    for agent in agents:
        num = extract_sprint_number(agent.get("name"))
        if num:
            key = f"sprint-{num}"
            buckets[key].append(agent)
            bucket_meta[key] = {"kind": "sprint", "number": num}
        elif agent.get("roleKey") in {"product_manager", "orchestrator"}:
            key = "pm-lounge"
            buckets[key].append(agent)
            bucket_meta[key] = {"kind": "pm", "number": ""}
        else:
            key = "studio-ops"
            buckets[key].append(agent)
            bucket_meta[key] = {"kind": "ops", "number": ""}

    episodes: list[dict[str, Any]] = []

    for key, ep_agents in buckets.items():
        ep_ids = {a["id"] for a in ep_agents}
        ep_msgs = [
            m
            for m in messages
            if m.get("agentId") in ep_ids
            or m.get("senderId") in ep_ids
            or m.get("recipientId") in ep_ids
        ]
        ep_handoffs = [
            h
            for h in handoffs
            if h.get("fromAgentId") in ep_ids or h.get("toAgentId") in ep_ids
        ]
        unique_roles = []
        seen_roles: set[str] = set()
        for a in sorted(ep_agents, key=lambda x: x["createdTs"]):
            if a["roleKey"] not in seen_roles:
                seen_roles.add(a["roleKey"])
                bio = get_cast_bio(a["roleKey"])
                unique_roles.append(
                    {
                        "roleKey": a["roleKey"],
                        "roleLabel": a["roleLabel"],
                        "nickname": bio["nickname"],
                        "emoji": bio["emoji"],
                        "accentColor": a["accentColor"],
                        "agentId": a["id"],
                    }
                )

        meta = bucket_meta[key]
        if meta["kind"] == "sprint":
            num = meta["number"]
            if len(unique_roles) >= 2:
                title = f"Episode #{num}: The {len(unique_roles)}-Specialist Relay"
                badge = "Multi-Agent Relay"
            else:
                sole_bio = unique_roles[0]["nickname"] if unique_roles else "Inventor"
                title = f"Episode #{num}: {sole_bio}'s Solo Quest"
                badge = "Solo Quest"
        elif meta["kind"] == "pm":
            title = "PM Desk: Triage & Founder Chats"
            badge = "Intake & Chat"
        else:
            title = "Studio Setup & Health Checks"
            badge = "Studio Ops"

        timestamps = [
            t
            for t in (
                [a["createdTs"] for a in ep_agents]
                + [a["updatedTs"] for a in ep_agents]
                + [m["ts"] for m in ep_msgs]
            )
            if t > 0
        ]
        start_ts = min(timestamps) if timestamps else 0.0
        end_ts = max(timestamps) if timestamps else 0.0
        has_error = any(a["officeStatus"] == "error" for a in ep_agents)
        has_completed = any(a["officeStatus"] == "completed" for a in ep_agents)
        outcome = (
            "plot_twist"
            if has_error
            else ("shipped" if has_completed else "recorded")
        )

        beats = _build_beats_for_episode(key, title, ep_agents, ep_msgs, ep_handoffs)
        if not beats:
            continue

        episodes.append(
            {
                "id": key,
                "title": title,
                "subtitle": " → ".join(r["roleLabel"] for r in unique_roles[:5])
                + (f" +{len(unique_roles) - 5}" if len(unique_roles) > 5 else ""),
                "badge": badge,
                "outcome": outcome,
                "startedAt": datetime.fromtimestamp(start_ts).isoformat() if start_ts else "",
                "endedAt": datetime.fromtimestamp(end_ts).isoformat() if end_ts else "",
                "startTs": start_ts,
                "endTs": end_ts,
                "durationLabel": _format_duration(start_ts, end_ts),
                "agentIds": [a["id"] for a in ep_agents],
                "cast": unique_roles,
                "runCount": len(ep_agents),
                "messageCount": len(ep_msgs),
                "handoffCount": sum(1 for b in beats if b["kind"] == "handoff"),
                "beats": beats,
            }
        )

    # Sort richest multi-agent relays and newest episodes to the top!
    episodes.sort(
        key=lambda ep: (
            1 if ep["badge"] == "Multi-Agent Relay" else 0,
            ep["endTs"],
            ep["runCount"],
        ),
        reverse=True,
    )

    # Add a "Full Studio Reel" combining everything chronologically if there are multiple episodes.
    if len(episodes) > 1:
        all_beats = _build_beats_for_episode(
            "full-studio-reel",
            "Full Studio Reel: Every Sprint & Chat",
            agents,
            messages,
            handoffs,
        )
        all_cast = []
        seen_all: set[str] = set()
        for a in sorted(agents, key=lambda x: x["createdTs"]):
            if a["roleKey"] not in seen_all:
                seen_all.add(a["roleKey"])
                bio = get_cast_bio(a["roleKey"])
                all_cast.append(
                    {
                        "roleKey": a["roleKey"],
                        "roleLabel": a["roleLabel"],
                        "nickname": bio["nickname"],
                        "emoji": bio["emoji"],
                        "accentColor": a["accentColor"],
                        "agentId": a["id"],
                    }
                )
        all_ts = [b["ts"] for b in all_beats if b["ts"] > 0]
        episodes.append(
            {
                "id": "full-studio-reel",
                "title": "Full Studio Reel: All Sprints & Chats",
                "subtitle": f"Every historical run across {len(episodes)} episodes",
                "badge": "All History",
                "outcome": "recorded",
                "startedAt": "",
                "endedAt": "",
                "startTs": min(all_ts) if all_ts else 0.0,
                "endTs": max(all_ts) if all_ts else 0.0,
                "durationLabel": _format_duration(
                    min(all_ts) if all_ts else 0.0,
                    max(all_ts) if all_ts else 0.0,
                ),
                "agentIds": [a["id"] for a in agents],
                "cast": all_cast,
                "runCount": len(agents),
                "messageCount": len(messages),
                "handoffCount": sum(1 for b in all_beats if b["kind"] == "handoff"),
                "beats": all_beats[-160:],
            }
        )

    # Build a clean "Meet the Cast" guide covering roles present in this hub (or core studio cast).
    present_roles = {a["roleKey"] for a in agents}
    ordered_guide_keys = [
        "product_manager",
        "architect",
        "ux_designer",
        "product_designer",
        "tech_lead",
        "developer",
        "worker",
        "qa",
        "security_privacy",
        "documentation",
    ]
    for rk in sorted(present_roles):
        if rk not in ordered_guide_keys:
            ordered_guide_keys.append(rk)

    label_overrides = {
        "ux_designer": "UX Designer",
        "qa": "QA Engineer",
        "security_privacy": "Security & Privacy",
        "release_ops": "Release & Ops",
        "product_manager": "Product Manager",
        "product_designer": "Product Designer",
        "tech_lead": "Tech Lead",
        "worker": "Factory Worker",
    }
    cast_guide = []
    for rk in ordered_guide_keys:
        bio = get_cast_bio(rk)
        cast_guide.append(
            {
                "roleKey": rk,
                "roleLabel": label_overrides.get(rk, rk.replace("_", " ").title()),
                "nickname": bio["nickname"],
                "emoji": bio["emoji"],
                "tagline": bio["tagline"],
                "scionPower": bio["scionPower"],
                "roomTip": bio["roomTip"],
                "seenInHub": rk in present_roles,
            }
        )

    return {
        "mode": snapshot.get("mode", "live"),
        "sprints": episodes,
        "castGuide": cast_guide,
        "funFacts": SCION_FUN_FACTS,
    }
