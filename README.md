<div align="center">

# RepoMind

**Understand any codebase by pasting its GitHub URL.**

An AI-powered assistant that helps developers and students make sense of unfamiliar repositories, without reading every file by hand.

[Live Demo](https://repomind-lg5r.onrender.com) · [Report a Bug](https://github.com/PratikAxis/RepoMind/issues)

</div>

---

## Overview

Joining a new project, reviewing open-source code, or studying how a real-world application is built all start the same way: you open a repository and have no idea where to begin.

RepoMind removes that friction. You provide the URL of a GitHub repository, and RepoMind loads the codebase and lets you ask questions about it in plain language: what it does, how it is organized, and where to look first.

**Who it is for**
- **Developers** onboarding to a new or legacy codebase
- **Students** learning from real open-source projects
- **Reviewers and recruiters** who want a quick understanding of a project

## Live Demo

RepoMind is live on Render: **[https://repomind-lg5r.onrender.com](https://repomind-lg5r.onrender.com)**

## Features

- **URL-based analysis:** paste a GitHub repository URL, no manual upload needed
- **Natural-language Q&A** about the codebase, powered by LLMs served through Groq
- **Two-service architecture:** a FastAPI backend and a Streamlit UI, decoupled over HTTP
- **One-command deployment** with Docker Compose
- **Single-container mode** for platforms like Render, with the port configured automatically
- **Health check endpoint** for container monitoring

<!-- Add or adjust features here to match what the app actually does, for example: architecture summary, file-level explanations, dependency overview. -->

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Streamlit |
| Backend | FastAPI, Uvicorn |
| LLM inference | Groq API |
| Vector store | ChromaDB |
| Containerization | Docker, Docker Compose |
| Language | Python 3.11 |

## Architecture

```
┌────────────────────┐        HTTP         ┌─────────────────────┐
│  Streamlit UI      │ ──────────────────► │  FastAPI Backend    │
│  frontend/app.py   │   BACKEND_URL       │  backend/src/main   │
└────────────────────┘                     └──────────┬──────────┘
                                                      │
                                   ┌──────────────────┼──────────────────┐
                                   ▼                  ▼                  ▼
                            Clone repo (git)    Vector store        Groq LLM API
                                                 (ChromaDB)
```

1. The user enters a repository URL in the Streamlit interface.
2. The frontend sends the request to the FastAPI backend.
3. The backend fetches the repository, indexes its contents, and queries the LLM through Groq.
4. The answer is returned and displayed in the UI.

## Getting Started

### Prerequisites

- [Docker](https://docs.docker.com/get-docker/) and Docker Compose, **or** Python 3.11+
- A [Groq API key](https://console.groq.com/keys)

### Option 1: Docker Compose (recommended)

```bash
# 1. Clone the repository
git clone https://github.com/PratikAxis/RepoMind.git
cd RepoMind

# 2. Set your Groq API key
export GROQ_API_KEY=your_groq_api_key

# 3. Build and start both services
./run.sh
# equivalent to: docker compose up -d --build
```

| Service | URL |
|---|---|
| Frontend (Streamlit) | http://localhost:8502 |
| Backend (FastAPI) | http://localhost:8001 |
| API docs (Swagger) | http://localhost:8001/docs |

To stop the services:

```bash
docker compose down
```

### Option 2: Run locally without Docker

```bash
git clone https://github.com/PratikAxis/RepoMind.git
cd RepoMind

python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate

pip install -r backend/requirements.txt -r frontend/requirements.txt

export GROQ_API_KEY=your_groq_api_key
export BACKEND_URL=http://127.0.0.1:8000
export PYTHONPATH=.:backend
```

Start the backend:

```bash
uvicorn backend.src.main:app --host 127.0.0.1 --port 8000
```

In a second terminal, start the frontend:

```bash
streamlit run frontend/app.py
```

Open http://localhost:8501.

### Option 3: Single container (Render and similar platforms)

The root `Dockerfile` runs the backend and the frontend together through `startup.sh`. Only the Streamlit port is exposed, and it honors the platform's `PORT` variable.

```bash
docker build -t repomind .
docker run -p 8501:8501 -e GROQ_API_KEY=your_groq_api_key repomind
```

## Configuration

| Variable | Description | Default |
|---|---|---|
| `GROQ_API_KEY` | API key used for LLM inference | none (required) |
| `BACKEND_URL` | URL the frontend uses to reach the backend | `http://127.0.0.1:8000` |
| `PORT` | Frontend port, set automatically by hosting platforms | `8501` |
| `KEEP_ALIVE_URL` | Public `/health` or base URL pinged by the in-app heartbeat | `RENDER_EXTERNAL_URL` (if set) |
| `KEEP_ALIVE_INTERVAL_SECONDS` | Interval in seconds between in-app heartbeat pings | `600` |
| `KEEP_ALIVE_ENABLED` | Set to `false` to disable the in-app heartbeat loop | `true` |

## Keep-Alive (Preventing Render Cold Starts)

Free-tier services on Render spin down after 15 minutes of inactivity. RepoMind exposes a public `GET /health` (and `HEAD /health`) endpoint on the frontend service along with two keep-alive options:

1. **In-App Heartbeat (`frontend/app.py`):** When `KEEP_ALIVE_URL` or Render's `RENDER_EXTERNAL_URL` is set (and `KEEP_ALIVE_ENABLED` is not `false`), the frontend FastAPI lifespan runs a background heartbeat to `/health` every 10 minutes (`KEEP_ALIVE_INTERVAL_SECONDS=600`).
2. **External Monitor (Recommended backup):** Point any free uptime monitor (such as UptimeRobot or cron-job.org) at `https://repomind-lg5r.onrender.com/health` every 10 minutes so the service stays warm and automatically wakes up even after restarts.

## Usage

1. Open the app in your browser.
2. Paste the URL of a public GitHub repository.
3. Wait for the repository to be processed.
4. Ask questions such as:
   - *"What does this project do?"*
   - *"Explain the folder structure."*
   - *"Where is authentication handled?"*

## Project Structure

```
RepoMind/
├── backend/             # FastAPI service (entry point: backend/src/main.py)
├── frontend/            # Streamlit UI (entry point: frontend/app.py)
├── Dockerfile           # Single-container image (backend + frontend)
├── docker-compose.yml   # Two-service setup (backend + frontend)
├── startup.sh           # Starts both processes inside the single container
├── run.sh               # Shortcut for: docker compose up -d --build
└── .gitignore
```

## Roadmap

- [ ] Support for private repositories
- [ ] Conversation history
- [ ] Multi-repository comparison
- [ ] Exportable architecture summaries

## Contributing

Contributions are welcome.

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Commit your changes: `git commit -m "Add your feature"`
4. Push the branch: `git push origin feature/your-feature`
5. Open a Pull Request

## License

This project is licensed under the [MIT License](LICENSE). *(Add a `LICENSE` file, or change this line to match your choice.)*

## Author

**Pratik Sawant**
GitHub: [@PratikAxis](https://github.com/PratikAxis)
