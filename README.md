# RepoMind

**Understand a GitHub codebase by asking questions about it.**

RepoMind is a retrieval-augmented generation (RAG) application that clones a GitHub repository, indexes supported source and documentation files, and lets you ask questions about the codebase in natural language.

[Live Demo](https://repomind-lg5r.onrender.com) · [Report a Bug](https://github.com/PratikAxis/RepoMind/issues)

---

## What It Does

1. Enter a GitHub repository URL, branch, and clone directory.
2. RepoMind clones the selected branch.
3. Supported text and source files are filtered, split into chunks, and embedded.
4. The chunks are stored in ChromaDB.
5. Ask a question; RepoMind retrieves relevant chunks and sends the context to a Groq-hosted language model.
6. The answer is displayed in the web interface.

Example questions:
- What is the purpose of this project?
- Where is the API entry point?
- How does authentication work in this codebase?
- Which files implement the database connection?

RepoMind is intended for learning from public repositories, exploring unfamiliar projects, and speeding up initial codebase understanding. Answers depend on the files retrieved, so verify important conclusions against the source code.

## Live Demo

Try the hosted application: **[https://repomind-lg5r.onrender.com](https://repomind-lg5r.onrender.com)**

The hosted service may take time to respond after a period of inactivity.

## Features

- **GitHub repository ingestion** — clone a repository branch using its URL.
- **Natural-language codebase Q&A** — ask questions about indexed files.
- **RAG pipeline** — retrieve relevant code context before generating an answer.
- **Browser-based interface** — responsive HTML, CSS and JavaScript frontend.
- **Chat history** — recent conversations are stored in the browser's local storage.
- **Docker support** — run the application in one container or use the two-service Compose setup.
- **Health endpoint** — check the frontend service and its backend connectivity.

## Architecture

RepoMind has two FastAPI services:

- **Frontend service:** serves the static web interface and proxies browser requests to the backend.
- **Backend service:** clones repositories, filters files, creates embeddings, stores vectors, retrieves context, and generates answers.

```text
Browser
   |
   v
Frontend (FastAPI + HTML/CSS/JavaScript)
   |  /api/ingest and /api/query
   v
Backend (FastAPI)
   |
   +--> Git clone --> File filtering --> Text chunking
   |                                      |
   |                                      v
   |                                FastEmbed embeddings
   |                                      |
   |                                      v
   |                                   ChromaDB
   |                                      |
   +<---------- Retrieved context --------+
   |
   v
Groq LLM API
   |
   v
Answer returned to the browser
```

### RAG implementation details

| Stage | Implementation |
|---|---|
| Repository retrieval | Shallow Git clone of the selected branch |
| File filtering | Allowlisted source and text formats; files larger than 250 KB are skipped |
| Chunking | Recursive character splitting, 1,000-character chunks with 150-character overlap |
| Embeddings | FastEmbed, `minishlab/potion-base-8M` |
| Vector database | ChromaDB |
| Retrieval | Similarity search, top 8 chunks |
| Generation | Groq API through LangChain |

## Tech Stack

| Layer | Technologies |
|---|---|
| Language | Python |
| Frontend | FastAPI, HTML, CSS, JavaScript |
| Backend API | FastAPI, Uvicorn, Pydantic |
| LLM integration | LangChain, Groq |
| Embeddings | FastEmbed |
| Vector database | ChromaDB |
| Repository access | Git |
| Deployment | Docker, Docker Compose |

## Getting Started

### Prerequisites

- Python 3.11+
- Git
- A Groq API key
- Docker and Docker Compose (only if using containers)

### Run locally

Clone the repository:

```bash
git clone https://github.com/PratikAxis/RepoMind.git
cd RepoMind
```

Create and activate a virtual environment:

```bash
python -m venv .venv

# Linux / macOS
source .venv/bin/activate

# Windows PowerShell
# .venv\\Scripts\\Activate.ps1
```

Install the backend and frontend dependencies:

```bash
pip install -r backend/requirements.txt -r frontend/requirements.txt
```

Set the required environment variables:

```bash
# Linux / macOS
export GROQ_API_KEY="your_groq_api_key"
export BACKEND_URL="http://127.0.0.1:8000"

# Windows PowerShell
# $env:GROQ_API_KEY="your_groq_api_key"
# $env:BACKEND_URL="http://127.0.0.1:8000"
```

Open two terminals from the project root. Start the backend in the first:

```bash
uvicorn backend.src.main:app --host 127.0.0.1 --port 8000
```

Start the frontend in the second:

```bash
uvicorn frontend.app:app --host 127.0.0.1 --port 8501
```

Open **http://127.0.0.1:8501** in your browser.

The backend API documentation is available at **http://127.0.0.1:8000/docs**.

### Run with the single-container Docker setup

The root Dockerfile installs both services and starts them using `startup.sh`.

```bash
git clone https://github.com/PratikAxis/RepoMind.git
cd RepoMind

docker build -t repomind .

docker run --rm \
  -p 8501:8501 \
  -e GROQ_API_KEY="your_groq_api_key" \
  repomind
```

Open **http://localhost:8501**.

For hosting platforms that provide a `PORT` environment variable, the startup script uses that value for the frontend service.

### Run with Docker Compose

The repository also includes a two-service Docker Compose configuration:

```bash
export GROQ_API_KEY="your_groq_api_key"
docker compose up --build
```

The configured local ports are:

| Service | URL |
|---|---|
| Frontend | http://localhost:8502 |
| Backend API | http://localhost:8001 |
| Backend API docs | http://localhost:8001/docs |

**Configuration note:** the current `docker-compose.yml` contains a bind mount that references a machine-specific host directory. Before using Compose on another machine, edit or remove that volume mapping and use a valid host path if you need a persistent clone directory. The application can also use its container-local `/tmp/repos` directory.

Stop the services with:

```bash
docker compose down
```

## Configuration

| Variable | Purpose | Default / requirement |
|---|---|---|
| `GROQ_API_KEY` | Authenticates requests to Groq | Required |
| `GROQ_MODEL` | Groq model identifier | `openai/gpt-oss-120b` |
| `BACKEND_URL` | Frontend-to-backend base URL | `http://backend:8000` in the frontend container; set to `http://127.0.0.1:8000` for local development |
| `PORT` | Frontend listening port in the single-container setup | `8501` when not supplied by the host |
| `KEEP_ALIVE_ENABLED` | Enables or disables the optional frontend heartbeat | `true` |
| `KEEP_ALIVE_URL` | Base URL or full health URL to ping | Falls back to `RENDER_EXTERNAL_URL` |
| `KEEP_ALIVE_INTERVAL_SECONDS` | Heartbeat interval | `600` seconds |

The frontend heartbeat runs only when a target URL is available and the feature is enabled. It periodically requests the frontend `/health` endpoint.

## API Endpoints

The backend exposes:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | Backend health response |
| GET / HEAD | `/health` | Backend health check |
| GET | `/debug` | Runtime and dependency diagnostic information |
| POST | `/ingest` | Clone and index a repository |
| POST | `/query` | Ask a question about the currently indexed repository |

The frontend exposes:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | Serve the web interface |
| GET / HEAD | `/health` | Frontend health and backend connectivity status |
| POST | `/api/ingest` | Proxy an ingestion request to the backend |
| POST | `/api/query` | Proxy a question to the backend |

## Current Scope and Limitations

- Repository cloning currently uses Git without an authentication flow; use public repositories.
- Only supported source and text file types are indexed. Binary files, notebooks, generated assets, and files over 250 KB are skipped.
- The backend keeps the active RAG chain in application memory. A backend restart requires the repository to be ingested again.
- A new ingestion replaces the existing vector collections in the configured ChromaDB store. Treat the current backend instance as working with one active repository at a time.
- Chat history is stored in the browser's local storage; it is not a server-side account or synchronized conversation database.
- Generated answers can be incomplete or incorrect. Check the referenced source files before relying on an answer.

## Project Structure

```text
RepoMind/
├── backend/
│   ├── configs/
│   │   ├── services/       # File filtering
│   │   ├── chunking.py     # Text chunking
│   │   ├── data_ingestion.py
│   │   ├── embedding.py
│   │   ├── generator.py    # Retrieval and LLM response chain
│   │   └── vector_store.py # ChromaDB setup
│   ├── src/
│   │   └── main.py         # Backend API
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── static/
│   │   ├── app.js
│   │   ├── index.html
│   │   └── styles.css
│   ├── app.py              # Frontend FastAPI app and API proxy
│   ├── Dockerfile
│   └── requirements.txt
├── Dockerfile              # Single-container image
├── docker-compose.yml      # Two-service setup
├── run.sh                  # Compose startup shortcut
└── startup.sh              # Starts both services in one container
```

## Roadmap

- [ ] Add secure support for private repositories.
- [ ] Improve retrieval quality and answer evaluation.
- [ ] Add persistent, multi-repository workspace support.
- [ ] Generate exportable architecture summaries.
- [ ] Add automated tests for ingestion, retrieval, and API behavior.

## Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Make and test your changes.
4. Open a pull request with a clear description.

## License

No license file is currently included in this repository. Until a license is added, the project should not be assumed to be available for reuse under the MIT License.

## Author

**Pratik Sawant**  
[GitHub: @PratikAxis](https://github.com/PratikAxis)
