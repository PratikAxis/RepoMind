import os
import shutil
import subprocess
from pathlib import Path
from langchain_core.documents import Document
from backend.configs.services.file_filters import codebase_file_filter

MAX_FILE_BYTES = 250_000


def load_remote_repo(url: str, clone_dir: str, branch: str = "main") -> list[Document]:
    clean_url = url.strip()
    repo_name = clean_url.rstrip("/").split("/")[-1].removesuffix(".git")
    target_path = Path(clone_dir).expanduser().resolve() / repo_name
    target_path.parent.mkdir(parents=True, exist_ok=True)

    git_env = {**os.environ, "GIT_TERMINAL_PROMPT": "0"}

    if target_path.exists():
        shutil.rmtree(target_path, ignore_errors=True)

    try:
        subprocess.run(
            [
                "git",
                "clone",
                "--depth",
                "1",
                "--single-branch",
                "--branch",
                branch,
                clean_url,
                str(target_path),
            ],
            check=True,
            capture_output=True,
            text=True,
            timeout=60,
            env=git_env,
        )
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError("Git clone timed out after 60 seconds.") from exc
    except subprocess.CalledProcessError as exc:
        err = (exc.stderr or exc.stdout or str(exc)).strip()
        raise RuntimeError(f"Git clone failed: {err}") from exc

    docs = []
    for file_path in target_path.rglob("*"):
        if not file_path.is_file():
            continue
        if not codebase_file_filter(str(file_path)):
            continue
        try:
            if file_path.stat().st_size > MAX_FILE_BYTES:
                continue
            content = file_path.read_text(encoding="utf-8")
        except Exception:
            continue
        relative_path = file_path.relative_to(target_path)
        docs.append(Document(page_content=content, metadata={"source": str(relative_path)}))

    return docs
