#!/usr/bin/env bash
set -euo pipefail

# Deploy Scion Virtual Office to any Linux Scion Hub host over SSH + Tailscale Serve.
#
# Required:
#   SCION_SSH_TARGET   SSH destination, e.g. "user@your-tailnet-host"
#
# Optional:
#   SCION_SSH_OPTS     Extra SSH flags, e.g. "-o HostKeyAlias=..."
#   SCION_PUBLIC_URL   Native Scion Dashboard URL for deep-links (e.g. https://host.ts.net:10443)
#   SCION_HUB_URL      Loopback Scion Hub API URL on remote host (default: http://127.0.0.1:8080)
#   SCION_CLI_PATH     Remote scion binary path (default: $HOME/.local/bin/scion)
#   SCION_PROJECT_DIR  Optional remote project dir for scion CLI context
#   INSTALL_DIR        Remote install path (default: $HOME/scion-chatdev)
#   PORT               Remote loopback listen port (default: 8090)
#   TAILSCALE_PORT     Tailscale Serve HTTPS port (default: 10444; set to "none" to skip)
#   SCION_ALLOW_SEND_MESSAGE  Enable quick-nudge messages (default: true)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

: "${SCION_SSH_TARGET:?Set SCION_SSH_TARGET (e.g. user@your-host) before running deploy.sh}"
SCION_SSH_OPTS="${SCION_SSH_OPTS:-}"
SCION_HUB_URL="${SCION_HUB_URL:-http://127.0.0.1:8080}"
SCION_PUBLIC_URL="${SCION_PUBLIC_URL:-}"
SCION_HUB_TOKEN_FILE="${SCION_HUB_TOKEN_FILE:-~/.scion/dev-token}"
SCION_CLI_PATH="${SCION_CLI_PATH:-scion}"
SCION_PROJECT_DIR="${SCION_PROJECT_DIR:-}"
GITHUB_REPO="${GITHUB_REPO:-}"
GITHUB_TOKEN_FILE="${GITHUB_TOKEN_FILE:-}"
INSTALL_DIR="${INSTALL_DIR:-~/scion-chatdev}"
PORT="${PORT:-8090}"
TAILSCALE_PORT="${TAILSCALE_PORT:-10444}"
SCION_ALLOW_SEND_MESSAGE="${SCION_ALLOW_SEND_MESSAGE:-true}"

echo "==> Building React + TypeScript frontend..."
(cd "$REPO_ROOT/frontend" && npm ci --no-audit --no-fund || npm install --no-audit --no-fund)
(cd "$REPO_ROOT/frontend" && npm run build)

# shellcheck disable=SC2206
SSH_CMD=(ssh -o BatchMode=yes $SCION_SSH_OPTS "$SCION_SSH_TARGET")

REMOTE_HOME="$("${SSH_CMD[@]}" 'printf %s "$HOME"')"
RESOLVED_INSTALL_DIR="${INSTALL_DIR/#\~/$REMOTE_HOME}"
RESOLVED_TOKEN_FILE="${SCION_HUB_TOKEN_FILE/#\~/$REMOTE_HOME}"
RESOLVED_CLI_PATH="${SCION_CLI_PATH/#\~/$REMOTE_HOME}"
RESOLVED_PROJECT_DIR="${SCION_PROJECT_DIR/#\~/$REMOTE_HOME}"
RESOLVED_GITHUB_TOKEN_FILE="${GITHUB_TOKEN_FILE/#\~/$REMOTE_HOME}"

echo "==> Syncing backend and built frontend to $SCION_SSH_TARGET:$RESOLVED_INSTALL_DIR ..."
"${SSH_CMD[@]}" "rm -rf '$RESOLVED_INSTALL_DIR/backend/.venv' && mkdir -p '$RESOLVED_INSTALL_DIR/backend' '$RESOLVED_INSTALL_DIR/frontend/dist'"

COPYFILE_DISABLE=1 tar -C "$REPO_ROOT" \
  --exclude='backend/.venv' \
  --exclude='backend/__pycache__' \
  --exclude='backend/.pytest_cache' \
  --exclude='backend/tests' \
  --exclude='.DS_Store' \
  -czf - backend frontend/dist \
  | "${SSH_CMD[@]}" "tar -C '$RESOLVED_INSTALL_DIR' -xzf -"

echo "==> Setting up Python virtual environment on remote host..."
"${SSH_CMD[@]}" "
  set -euo pipefail
  VENV_DIR='$RESOLVED_INSTALL_DIR/.venv'
  REQ_FILE='$RESOLVED_INSTALL_DIR/backend/requirements.txt'
  if [ ! -x \"\$VENV_DIR/bin/uvicorn\" ]; then
    rm -rf \"\$VENV_DIR\"
    if python3 -m venv \"\$VENV_DIR\" >/dev/null 2>&1 && [ -x \"\$VENV_DIR/bin/pip\" ]; then
      \"\$VENV_DIR/bin/pip\" install --quiet --upgrade pip
      \"\$VENV_DIR/bin/pip\" install --quiet -r \"\$REQ_FILE\"
    else
      rm -rf \"\$VENV_DIR\"
      UV_BIN=\"\$(command -v uv || true)\"
      if [ -z \"\$UV_BIN\" ] && [ -x \"\$HOME/.local/bin/uv\" ]; then
        UV_BIN=\"\$HOME/.local/bin/uv\"
      fi
      if [ -z \"\$UV_BIN\" ]; then
        curl -LsSf https://astral.sh/uv/install.sh | sh
        UV_BIN=\"\$HOME/.local/bin/uv\"
      fi
      \"\$UV_BIN\" venv --python 3.12 \"\$VENV_DIR\"
      \"\$UV_BIN\" pip install --python \"\$VENV_DIR/bin/python\" --quiet -r \"\$REQ_FILE\"
    fi
  else
    if [ -x \"\$VENV_DIR/bin/pip\" ]; then
      \"\$VENV_DIR/bin/pip\" install --quiet -r \"\$REQ_FILE\"
    elif [ -x \"\$HOME/.local/bin/uv\" ]; then
      \"\$HOME/.local/bin/uv\" pip install --python \"\$VENV_DIR/bin/python\" --quiet -r \"\$REQ_FILE\"
    fi
  fi
"

echo "==> Installing systemd user service (loopback 127.0.0.1:$PORT)..."
SERVICE_CONTENT="$(
  sed \
    -e "s|__INSTALL_DIR__|$RESOLVED_INSTALL_DIR|g" \
    -e "s|__SCION_HUB_URL__|$SCION_HUB_URL|g" \
    -e "s|__SCION_PUBLIC_URL__|$SCION_PUBLIC_URL|g" \
    -e "s|__SCION_HUB_TOKEN_FILE__|$RESOLVED_TOKEN_FILE|g" \
    -e "s|__SCION_CLI_PATH__|$RESOLVED_CLI_PATH|g" \
    -e "s|__SCION_PROJECT_DIR__|$RESOLVED_PROJECT_DIR|g" \
    -e "s|__GITHUB_REPO__|$GITHUB_REPO|g" \
    -e "s|__GITHUB_TOKEN_FILE__|$RESOLVED_GITHUB_TOKEN_FILE|g" \
    -e "s|__SCION_ALLOW_SEND_MESSAGE__|$SCION_ALLOW_SEND_MESSAGE|g" \
    -e "s|__PORT__|$PORT|g" \
    "$REPO_ROOT/deploy/scion-chatdev.service.template"
)"

printf '%s\n' "$SERVICE_CONTENT" | "${SSH_CMD[@]}" "
  set -euo pipefail
  mkdir -p ~/.config/systemd/user
  cat > ~/.config/systemd/user/scion-chatdev.service
  systemctl --user daemon-reload
  systemctl --user enable --now scion-chatdev.service
  systemctl --user restart scion-chatdev.service
"

if [ "$TAILSCALE_PORT" != "none" ]; then
  echo "==> Exposing tailnet-only HTTPS route on port $TAILSCALE_PORT -> http://127.0.0.1:$PORT ..."
  "${SSH_CMD[@]}" "tailscale serve --bg --https=$TAILSCALE_PORT http://127.0.0.1:$PORT"
fi

echo "==> Verifying loopback health..."
"${SSH_CMD[@]}" "
  for i in 1 2 3 4 5; do
    if curl -fsS http://127.0.0.1:$PORT/api/health; then
      echo ''
      exit 0
    fi
    sleep 1
  done
  journalctl --user -u scion-chatdev.service -n 25 --no-pager
  exit 1
"
echo "==> Done!"
