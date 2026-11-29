(() => {
  const STORAGE_KEY = "repomind_history_v1";
  const REPO_STORAGE_KEY = "repomind_repo_v1";

  const appShell = document.getElementById("appShell");
  const sidebarBackdrop = document.getElementById("sidebarBackdrop");
  const toggleSidebarBtn = document.getElementById("toggleSidebarBtn");
  const closeSidebarBtn = document.getElementById("closeSidebarBtn");
  const historyList = document.getElementById("historyList");
  const historyEmpty = document.getElementById("historyEmpty");
  const clearHistoryBtn = document.getElementById("clearHistoryBtn");

  const queryForm = document.getElementById("queryForm");
  const questionInput = document.getElementById("questionInput");
  const repoUrlInput = document.getElementById("repoUrlInput");
  const branchInput = document.getElementById("branchInput");
  const cloneDirInput = document.getElementById("cloneDirInput");
  const submitBtn = document.getElementById("submitBtn");
  const submitLabel = submitBtn.querySelector(".submit-label");

  const statusBanner = document.getElementById("statusBanner");
  const statusText = document.getElementById("statusText");
  const answerCard = document.getElementById("answerCard");
  const answerRepoBadge = document.getElementById("answerRepoBadge");
  const answerQuestion = document.getElementById("answerQuestion");
  const answerBody = document.getElementById("answerBody");
  const copyAnswerBtn = document.getElementById("copyAnswerBtn");

  const navAskBtn = document.getElementById("navAskBtn");
  const navRepoBtn = document.getElementById("navRepoBtn");
  const navTipsBtn = document.getElementById("navTipsBtn");
  const newChatBtn = document.getElementById("newChatBtn");
  const tipsPopover = document.getElementById("tipsPopover");

  let history = loadJson(STORAGE_KEY, []);
  let activeChatId = null;
  let ingestedRepo = null;
  let lastRawAnswer = "";
  let isSubmitting = false;

  restoreLastRepoInputs();
  renderHistory();

  // Auto-grow textarea subtly as user types
  questionInput.addEventListener("input", () => {
    questionInput.style.height = "auto";
    questionInput.style.height = `${Math.min(questionInput.scrollHeight, 240)}px`;
  });

  // Sidebar toggles (desktop collapse vs mobile slide-over)
  function isMobile() {
    return window.matchMedia("(max-width: 900px)").matches;
  }

  function toggleSidebar() {
    if (isMobile()) {
      const open = appShell.classList.toggle("sidebar-open-mobile");
      toggleSidebarBtn.setAttribute("aria-expanded", String(open));
    } else {
      const collapsed = appShell.classList.toggle("sidebar-collapsed");
      toggleSidebarBtn.setAttribute("aria-expanded", String(!collapsed));
    }
  }

  function closeMobileSidebar() {
    appShell.classList.remove("sidebar-open-mobile");
    if (isMobile()) {
      toggleSidebarBtn.setAttribute("aria-expanded", "false");
    }
  }

  toggleSidebarBtn.addEventListener("click", toggleSidebar);
  closeSidebarBtn.addEventListener("click", closeMobileSidebar);
  sidebarBackdrop.addEventListener("click", closeMobileSidebar);

  // Topbar actions
  navAskBtn.addEventListener("click", () => {
    questionInput.focus();
  });

  navRepoBtn.addEventListener("click", () => {
    repoUrlInput.focus();
    repoUrlInput.select();
  });

  navTipsBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    tipsPopover.hidden = !tipsPopover.hidden;
  });

  document.addEventListener("click", (e) => {
    if (!tipsPopover.hidden && !tipsPopover.contains(e.target) && e.target !== navTipsBtn) {
      tipsPopover.hidden = true;
    }
  });

  newChatBtn.addEventListener("click", startNewChat);

  function startNewChat() {
    activeChatId = null;
    questionInput.value = "";
    questionInput.style.height = "auto";
    answerCard.hidden = true;
    hideStatus();
    renderHistory();
    questionInput.focus();
  }

  clearHistoryBtn.addEventListener("click", () => {
    history = [];
    activeChatId = null;
    ingestedRepo = null;
    saveJson(STORAGE_KEY, history);
    answerCard.hidden = true;
    hideStatus();
    renderHistory();
  });

  copyAnswerBtn.addEventListener("click", async () => {
    if (!lastRawAnswer) return;
    try {
      await navigator.clipboard.writeText(lastRawAnswer);
      copyAnswerBtn.textContent = "Copied";
      setTimeout(() => {
        copyAnswerBtn.textContent = "Copy";
      }, 1600);
    } catch {
      copyAnswerBtn.textContent = "Failed";
      setTimeout(() => {
        copyAnswerBtn.textContent = "Copy";
      }, 1600);
    }
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      if (document.activeElement === questionInput || queryForm.contains(document.activeElement)) {
        e.preventDefault();
        queryForm.requestSubmit();
      }
    } else if (e.altKey && e.key.toLowerCase() === "n") {
      e.preventDefault();
      startNewChat();
    } else if (e.altKey && e.key.toLowerCase() === "h") {
      e.preventDefault();
      toggleSidebar();
    } else if (e.key === "Escape") {
      tipsPopover.hidden = true;
      closeMobileSidebar();
    }
  });

  // Form submit logic (matches original backend contract & re-ingest behavior)
  queryForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const url = repoUrlInput.value.trim();
    const cloneDir = cloneDirInput.value.trim();
    const branch = branchInput.value.trim() || "main";
    const question = questionInput.value.trim();

    if (!url) {
      setStatus("Please provide the repository URL.", "warning");
      repoUrlInput.focus();
      return;
    }
    if (!cloneDir) {
      setStatus("Please provide a directory to clone the repository into.", "warning");
      cloneDirInput.focus();
      return;
    }
    if (!question) {
      setStatus("Please enter a question.", "warning");
      questionInput.focus();
      return;
    }

    saveJson(REPO_STORAGE_KEY, { url, cloneDir, branch });
    setLoading(true);

    const ingestPayload = { url, clone_dir: cloneDir, branch };
    const queryPayload = { question };
    const currentRepoKey = `${url}:${branch}`;

    try {
      if (ingestedRepo !== currentRepoKey) {
        const ok = await runIngest(ingestPayload, currentRepoKey);
        if (!ok) return;
      }

      setStatus("Generating answer...", "loading");
      let queryRes = await postJson("/api/query", queryPayload);

      // If backend restarted and lost in-memory RAG state, re-ingest automatically
      if (queryRes.status === 400 && ingestedRepo === currentRepoKey) {
        ingestedRepo = null;
        const ok = await runIngest(ingestPayload, currentRepoKey);
        if (!ok) return;
        setStatus("Generating answer...", "loading");
        queryRes = await postJson("/api/query", queryPayload);
      }

      if (!queryRes.ok) {
        const detail = queryRes.data?.detail || `Query failed (${queryRes.status})`;
        setStatus(`Query failed: ${detail}`, "error");
        return;
      }

      const answer = queryRes.data?.answer || "No answer returned.";
      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        question,
        answer,
        url,
        branch,
        cloneDir,
        createdAt: Date.now(),
      };

      history.unshift(entry);
      if (history.length > 50) history = history.slice(0, 50);
      saveJson(STORAGE_KEY, history);

      activeChatId = entry.id;
      renderHistory();
      displayAnswer(entry);
      hideStatus();
    } catch (err) {
      setStatus(`Could not reach the backend: ${err.message || err}`, "error");
    } finally {
      setLoading(false);
    }
  });

  async function runIngest(ingestPayload, repoKey) {
    setStatus("Cloning and indexing the repository...", "loading");
    const res = await postJson("/api/ingest", ingestPayload);
    if (!res.ok) {
      const detail = res.data?.detail || `Ingestion failed (${res.status})`;
      setStatus(`Ingestion failed: ${detail}`, "error");
      return false;
    }
    ingestedRepo = repoKey;
    const files = res.data?.documents_loaded ?? 0;
    const chunks = res.data?.chunks_created ?? 0;
    setStatus(`Repository ready. Loaded ${files} files, ${chunks} chunks.`, "success");
    return true;
  }

  async function postJson(endpoint, payload) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    return { ok: response.ok, status: response.status, data };
  }

  function setLoading(loading) {
    isSubmitting = loading;
    submitBtn.disabled = loading;
    submitBtn.classList.toggle("is-loading", loading);
    submitLabel.textContent = loading ? "Thinking..." : "Submit Query";
  }

  function setStatus(message, type) {
    statusBanner.className = `status-banner is-${type}`;
    statusText.textContent = message;
    statusBanner.hidden = false;
  }

  function hideStatus() {
    statusBanner.hidden = true;
  }

  function displayAnswer(entry) {
    lastRawAnswer = entry.answer;
    answerRepoBadge.textContent = `${shortRepoName(entry.url)} · ${entry.branch}`;
    answerQuestion.textContent = entry.question;
    answerBody.innerHTML = renderMarkdown(entry.answer);
    answerCard.hidden = false;
    answerCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function renderHistory() {
    clearHistoryBtn.disabled = history.length === 0;
    historyList.querySelectorAll(".history-item").forEach((el) => el.remove());
    historyEmpty.hidden = history.length > 0;

    for (const item of history) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "history-item" + (item.id === activeChatId ? " active" : "");

      const qSpan = document.createElement("span");
      qSpan.className = "history-item-q";
      qSpan.textContent = item.question;

      const metaSpan = document.createElement("span");
      metaSpan.className = "history-item-meta";
      metaSpan.textContent = `${shortRepoName(item.url)} · ${item.branch}`;

      btn.append(qSpan, metaSpan);
      btn.addEventListener("click", () => {
        activeChatId = item.id;
        repoUrlInput.value = item.url;
        branchInput.value = item.branch;
        cloneDirInput.value = item.cloneDir || "/tmp/repos";
        questionInput.value = item.question;
        displayAnswer(item);
        renderHistory();
        if (isMobile()) closeMobileSidebar();
      });

      historyList.appendChild(btn);
    }
  }

  function restoreLastRepoInputs() {
    const saved = loadJson(REPO_STORAGE_KEY, null);
    if (!saved) return;
    if (saved.url) repoUrlInput.value = saved.url;
    if (saved.branch) branchInput.value = saved.branch;
    if (saved.cloneDir) cloneDirInput.value = saved.cloneDir;
  }

  function shortRepoName(url) {
    if (!url) return "repo";
    const cleaned = url.replace(/\.git$/i, "").replace(/\/+$/, "");
    const parts = cleaned.split("/");
    if (parts.length >= 2) {
      return `${parts[parts.length - 2]}/${parts[parts.length - 1]}`;
    }
    return cleaned;
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota errors
    }
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderInline(text) {
    return text
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>");
  }

  function renderMarkdown(raw) {
    const text = String(raw || "").replace(/\r\n/g, "\n");
    const blocks = text.split(/(```[\s\S]*?```)/g);
    let html = "";

    for (const block of blocks) {
      if (block.startsWith("```") && block.endsWith("```")) {
        const inner = block.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, "");
        html += `<pre><code>${escapeHtml(inner.trim())}</code></pre>`;
        continue;
      }

      const lines = block.split("\n");
      let inList = false;
      let listTag = "ul";

      for (const rawLine of lines) {
        const line = escapeHtml(rawLine);
        const trimmed = line.trim();

        if (!trimmed) {
          if (inList) {
            html += `</${listTag}>`;
            inList = false;
          }
          continue;
        }

        const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
        const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);

        if (ulMatch) {
          if (!inList || listTag !== "ul") {
            if (inList) html += `</${listTag}>`;
            listTag = "ul";
            html += "<ul>";
            inList = true;
          }
          html += `<li>${renderInline(ulMatch[1])}</li>`;
          continue;
        }

        if (olMatch) {
          if (!inList || listTag !== "ol") {
            if (inList) html += `</${listTag}>`;
            listTag = "ol";
            html += "<ol>";
            inList = true;
          }
          html += `<li>${renderInline(olMatch[1])}</li>`;
          continue;
        }

        if (inList) {
          html += `</${listTag}>`;
          inList = false;
        }

        const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
        if (headingMatch) {
          html += `<h4>${renderInline(headingMatch[1])}</h4>`;
        } else {
          html += `<p>${renderInline(trimmed)}</p>`;
        }
      }

      if (inList) {
        html += `</${listTag}>`;
      }
    }

    return html || "<p></p>";
  }
})();
