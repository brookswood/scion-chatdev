# Scion Virtual Office (`scion-chatdev`)

A lightweight, **ChatDev-inspired Animated Virtual Office** built to run directly on top of any **Google Scion** Hub (`GoogleCloudPlatform/scion` v0.4+).

Scion already handles agent lifecycle, containers, terminals, logs, trajectories, templates, skills, secrets, and messaging natively. **Scion Virtual Office** adds the missing spatial developer experience without duplicating Scion:

- **Three Switchable Views (`🏢 Studio` ↔ `⚡ Stark HUD` ↔ `📊 GH Project`)** — Flip instantaneously between a warm ChatDev-style **2D Pixel-Studio Floorplan** (`?view=office`), a **Tony Stark / J.A.R.V.I.S. Holographic HUD** (`?view=stark`; see [docs/STARK_HUD_DESIGN.md](./docs/STARK_HUD_DESIGN.md)) with 3D golden volumetric neural core, Arc Reactor calibration rings, layered interactive SVG telemetry, Tony & J.A.R.V.I.S. banter, and a British **J.A.R.V.I.S.** voice narrator, plus a **Multi-Dimensional GitHub Project Dashboard** (`?view=project`).
- **Multi-Dimensional GitHub Project & Factory Analytics (`📊 GH Project` / `?view=project`)** — Connects to any configured GitHub repository (`GITHUB_REPO` + `GITHUB_TOKEN_FILE`) to display holistic KPIs, interactive cross-filtering across Category, Impact, Intake Source, Factory Delivery Funnel, Daily Velocity Timeline, and Scion Specialist Activity—with single-issue drill-down linking PRs, Scion runs, and one-click **`▶ Replay Sprint`**.
- **Animated 2D Pixel-Studio Floorplan (`?view=office`)** — Automatically maps any Scion agent template (`*-persona-*`, `startup-orchestrator`, `worker`, or custom templates) into 5 functional departments (**Product & Strategy**, **Design & UX Studio**, **Architecture Lab**, **Engineering Floor**, **QA, Security & Release**) plus a **Break Room & Lounge** for standby/completed agents.
- **Live Movement, Status & Speech Bubbles** — Agents walk between the Lounge and their Department Desks as they wake up or finish work, type at glowing dual monitors while `working`, raise amber `!` badges when waiting for human input, surface live speech bubbles from Scion's `/api/v1/messages`, and render glowing handoff arcs across roles.
- **Smart Team Grouping** — Collapses dozens of historical runs into 1 live representative per role by default (with toggles for `Team`, `Active`, or `All`, plus `Dynamic Seating` vs. `At Desks`).
- **Storybook Sprint Replay & Disney-Style Explainer (`🎬 Story Replay` + `🎭 Meet the Cast`)** — Automatically groups all historical Scion runs and conversation interactions into playable **Sprint Episodes** (`Multi-Agent Relays`, `Solo Quests`, `PM Chats`, and `Full Studio Reel`), complete with plain-English Disney-style chapter narration, a **Director Cam spotlight**, flying golden handoff scrolls, confetti bursts, cartoon plot-twist animations, optional browser Read-Aloud voice narration, and a one-click **`Story Mode ↔ Raw Dev`** toggle.
- **Built-In Demo Sprint** — Switch to **Demo Sprint** anytime to demo live multi-agent cycles or play two multi-act Demo Episodes (including a Plot Twist recovery story).
- **Deep-Links to Native Scion Dashboard** — Clicking any avatar opens a slim inspector drawer with Scion runtime metadata, recent messages, an optional quick-nudge composer, and a direct **`Open Terminal & Logs in Scion ↗`** link.

---

## Architecture

```text
Browser (Tailnet / localhost)
   │  HTTPS (Tailscale Serve) or HTTP (localhost)
   ▼
Python FastAPI Bridge (127.0.0.1:8090)
   ├── Serves pre-built React + TypeScript + Vite static UI
   ├── Polls Scion Hub loopback REST (/api/v1/{projects,agents,messages,templates})
   ├── Fans out live Server-Sent Events (/api/stream)
   └── Keeps Scion bearer token strictly server-side (never sent to browser)
   ▼
Google Scion Hub (127.0.0.1:8080)
```

---

## Quick Start (Local Development & Demo Mode)

### 1. Run Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Preview immediately in Demo Sprint mode (no Scion Hub required):
SCION_DEFAULT_MODE=demo uvicorn app:app --host 127.0.0.1 --port 8090 --reload
```

### 2. Run Frontend (Dev Server)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Toggle between **Live Scion** and **Demo Sprint** in the top bar.

---

## Deploy Directly on a Scion Hub Host (Tailnet-Only)

`deploy/deploy.sh` builds the React bundle locally, syncs the Python bridge + static assets to your Scion Hub VM, installs a `systemd --user` unit bound strictly to **`127.0.0.1:8090`**, and configures a tailnet-only Tailscale Serve route (default port `:10444`), leaving your existing Scion Hub (`:10443`) untouched.

```bash
chmod +x deploy/deploy.sh

SCION_SSH_TARGET="user@your-scion-host" \
SCION_PUBLIC_URL="https://your-scion-host.ts.net:10443" \
SCION_CLI_PATH="~/.local/bin/scion" \
GITHUB_REPO="owner/repo" \
GITHUB_TOKEN_FILE="~/path/to/github-token" \
TAILSCALE_PORT="10444" \
./deploy/deploy.sh
```

Or run via Docker Compose alongside any Scion Hub:

```bash
SCION_PUBLIC_URL="https://your-scion-host.ts.net:10443" \
docker compose up -d --build
```

---

## Configuration

See [`.env.example`](./.env.example) for all environment variables:

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `SCION_HUB_URL` | `http://127.0.0.1:8080` | Scion Hub API base URL |
| `SCION_PUBLIC_URL` | `""` | Native Scion Dashboard URL for agent deep-links |
| `SCION_HUB_TOKEN_FILE` | `~/.scion/dev-token` | Server-side bearer token file (never exposed to clients) |
| `SCION_HUB_TOKEN` | `""` | Optional inline bearer token override |
| `SCION_CLI_PATH` | `scion` | Path to `scion` CLI for quick-nudge message delivery |
| `SCION_PROJECT_DIR` | `""` | Optional project checkout path for `scion message` context |
| `GITHUB_REPO` | `""` | Optional `owner/repo` for the `📊 GH Project` multi-dimensional dashboard |
| `GITHUB_TOKEN_FILE` | `""` | Server-side path to a GitHub token file (never exposed to clients) |
| `GITHUB_TOKEN` | `""` | Optional inline GitHub token override |
| `SCION_ALLOW_SEND_MESSAGE` | `true` | Enable/disable quick-nudge messages (`false` = strictly read-only) |
| `SCION_DEFAULT_MODE` | `live` | `live` or `demo` |
| `PORT` | `8090` | Loopback bind port |

---

## Running Tests

```bash
# Backend tests
cd backend && .venv/bin/pytest -v

# Frontend typecheck & production build
cd frontend && npm run build
```

## License

MIT
