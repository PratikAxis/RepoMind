import os

def codebase_file_filter(file_path: str) -> bool:
  
    excluded_dirs = (
        "/node_modules/",
        "/.git/",
        "/__pycache__/",
        "/venv/",
        "/.venv/",
        "/dist/",
        "/build/",
        "/target/",
    )

    excluded_extensions = (
        ".ipynb",
        ".png", ".jpg", ".jpeg", ".gif", ".svg", ".ico", ".webp",
        ".csv",
        ".pkl", ".bin", ".h5", ".pt", ".pth",
        ".zip", ".tar", ".gz",
        ".min.js", ".min.css", ".map",
    )

    excluded_files = {
        "package-lock.json",
        "yarn.lock",
        "pnpm-lock.yaml",
        "poetry.lock",
        "Pipfile.lock",
        "composer.lock",
        "Cargo.lock",
        "bun.lockb",
    }

    allowed_extensions = (
        ".py",
        ".md", ".rst",
        ".txt",
        ".html", ".htm",
        ".json",
        ".yaml", ".yml",
        ".js", ".ts", ".jsx", ".tsx",
        ".css", ".scss",
        ".go", ".java", ".cpp", ".c", ".h", ".rs", ".rb", ".php",
        ".sql", ".graphql", ".proto",
        ".toml", ".cfg", ".ini",
        ".sh", ".bash",
    )

    special_files = (
        "Dockerfile",
        "requirements.txt",
        "Makefile",
        ".env.example",
    )

    filename = os.path.basename(file_path)

    if filename in excluded_files:
        return False

    if any(d in file_path for d in excluded_dirs):
        return False

    if any(file_path.endswith(ext) for ext in excluded_extensions):
        return False

    if filename in special_files:
        return True

    if not any(file_path.endswith(ext) for ext in allowed_extensions):
        return False

    return True