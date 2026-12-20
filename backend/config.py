"""Runtime configuration for Scion Virtual Office bridge."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


def _parse_bool(value: str | None, default: bool) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    scion_hub_url: str
    scion_public_url: str
    scion_hub_token: str | None
    scion_hub_token_file: Path
    scion_cli_path: str
    scion_project_dir: Path | None
    github_repo: str
    github_token: str | None
    github_token_file: Path | None
    poll_interval_seconds: float
    allow_send_message: bool
    default_mode: str
    host: str
    port: int
    static_dir: Path

    @classmethod
    def from_env(cls) -> "Settings":
        repo_root = Path(__file__).resolve().parent.parent
        default_static = repo_root / "frontend" / "dist"
        token_file = Path(
            os.environ.get("SCION_HUB_TOKEN_FILE", "~/.scion/dev-token")
        ).expanduser()
        project_dir_raw = os.environ.get("SCION_PROJECT_DIR", "").strip()
        project_dir = Path(project_dir_raw).expanduser() if project_dir_raw else None
        gh_token_file_raw = os.environ.get("GITHUB_TOKEN_FILE", "").strip()
        gh_token_file = Path(gh_token_file_raw).expanduser() if gh_token_file_raw else None
        poll_raw = os.environ.get("SCION_POLL_INTERVAL_SECONDS", "2.0")
        try:
            poll_interval = max(0.5, float(poll_raw))
        except ValueError:
            poll_interval = 2.0
        default_mode = os.environ.get("SCION_DEFAULT_MODE", "live").strip().lower()
        if default_mode not in {"live", "demo"}:
            default_mode = "live"
        return cls(
            scion_hub_url=os.environ.get(
                "SCION_HUB_URL", "http://127.0.0.1:8080"
            ).rstrip("/"),
            scion_public_url=os.environ.get("SCION_PUBLIC_URL", "").rstrip("/"),
            scion_hub_token=os.environ.get("SCION_HUB_TOKEN") or None,
            scion_hub_token_file=token_file,
            scion_cli_path=os.environ.get("SCION_CLI_PATH", "scion"),
            scion_project_dir=project_dir,
            github_repo=os.environ.get("GITHUB_REPO", "").strip(),
            github_token=os.environ.get("GITHUB_TOKEN") or None,
            github_token_file=gh_token_file,
            poll_interval_seconds=poll_interval,
            allow_send_message=_parse_bool(
                os.environ.get("SCION_ALLOW_SEND_MESSAGE"), True
            ),
            default_mode=default_mode,
            host=os.environ.get("HOST", "127.0.0.1"),
            port=int(os.environ.get("PORT", "8090")),
            static_dir=Path(
                os.environ.get("SCION_STATIC_DIR", str(default_static))
            ).expanduser(),
        )

    def read_token(self) -> str | None:
        if self.scion_hub_token:
            return self.scion_hub_token.strip()
        try:
            if self.scion_hub_token_file.is_file():
                token = self.scion_hub_token_file.read_text(encoding="utf-8").strip()
                return token or None
        except OSError:
            return None
        return None

    def read_github_token(self) -> str | None:
        if self.github_token:
            return self.github_token.strip()
        if self.github_token_file:
            try:
                if self.github_token_file.is_file():
                    tok = self.github_token_file.read_text(encoding="utf-8").strip()
                    return tok or None
            except OSError:
                return None
        return None
