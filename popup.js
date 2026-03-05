// popup.js — Popup logic for Chat Context Exporter.
// Relies on utils/groq.js (summarizeChat) and utils/markdown.js (downloadMarkdown,
// formatRawTranscript, generateFilename) loaded before this script in popup.html.

(function () {
  "use strict";

  const SUPPORTED_HOSTS = [
    "chatgpt.com",
    "chat.openai.com",
    "claude.ai",
    "perplexity.ai",
    "gemini.google.com"
  ];

  const PLATFORM_LABELS = {
    "chatgpt.com": "ChatGPT",
    "chat.openai.com": "ChatGPT",
    "claude.ai": "Claude",
    "perplexity.ai": "Perplexity",
    "gemini.google.com": "Gemini"
  };

  // ── Elements ──────────────────────────────────────
  const providerSelect = document.getElementById("provider");
  const apiKeyInput   = document.getElementById("apiKey");
  const saveBtn       = document.getElementById("saveBtn");
  const exportBtn     = document.getElementById("exportBtn");
  const rawBtn        = document.getElementById("rawBtn");
  const spinner       = document.getElementById("spinner");
  const statusEl      = document.getElementById("status");
  const platformBadge = document.getElementById("platformBadge");

  // Hint elements for different providers
  const hints = {
    groq: document.getElementById("groqHint"),
    openai: document.getElementById("openaiHint"),
    anthropic: document.getElementById("anthropicHint"),
    gemini: document.getElementById("geminiHint")
  };

  // ── Helpers ───────────────────────────────────────
  function detectPlatformFromURL(url) {
    if (!url) return null;
    try {
      const host = new URL(url).hostname;
      for (const h of SUPPORTED_HOSTS) {
        if (host === h || host.endsWith("." + h)) return h;
      }
    } catch (_) { /* ignore */ }
    return null;
  }

  function setStatus(message, type) {
    statusEl.textContent = message;
    statusEl.className = "status " + (type || "info");
    statusEl.hidden = false;
  }

  function clearStatus() {
    statusEl.hidden = true;
    statusEl.textContent = "";
    statusEl.className = "status";
  }

  function setLoading(active) {
    spinner.hidden = !active;
    exportBtn.disabled = active;
    rawBtn.disabled = active;
  }

  function sendScrapeMessage(tabId) {
    return new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tabId, { action: "scrape" }, response => {
        if (chrome.runtime.lastError) {
          reject(new Error(
            "Could not connect to the page. Try refreshing it and reopening the extension."
          ));
          return;
        }
        resolve(response);
      });
    });
  }

  // ── Helper to show/hide hints based on provider ──
  function updateHints(provider) {
    Object.keys(hints).forEach(key => {
      hints[key].style.display = key === provider ? "inline" : "none";
    });
  }

  // ── Init ──────────────────────────────────────────
  async function init() {
    // Restore saved provider and API keys
    const stored = await chrome.storage.local.get(["llmProvider", "apiKeys"]);
    const savedProvider = stored.llmProvider || "groq";
    const savedKeys = stored.apiKeys || {};

    providerSelect.value = savedProvider;
    if (savedKeys[savedProvider]) {
      apiKeyInput.value = savedKeys[savedProvider];
    }
    updateHints(savedProvider);

    // Listen for provider changes
    providerSelect.addEventListener("change", () => {
      const provider = providerSelect.value;
      updateHints(provider);
      // Load API key for this provider if saved
      if (savedKeys[provider]) {
        apiKeyInput.value = savedKeys[provider];
      } else {
        apiKeyInput.value = "";
      }
      chrome.storage.local.set({ llmProvider: provider });
    });

    // Detect active tab platform
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const host = detectPlatformFromURL(tab && tab.url);

    if (host) {
      const label = PLATFORM_LABELS[host] || host;
      platformBadge.textContent = label;
      platformBadge.className = "platform-badge detected";
      exportBtn.disabled = false;
      rawBtn.disabled = false;
    } else {
      platformBadge.textContent = "Unsupported page";
      platformBadge.className = "platform-badge unsupported";
    }

    // Wire up buttons
    saveBtn.addEventListener("click", handleSave);
    exportBtn.addEventListener("click", () => handleExport(tab, true));
    rawBtn.addEventListener("click", () => handleExport(tab, false));
  }

  // ── Save API Key ──────────────────────────────────
  async function handleSave() {
    const key = apiKeyInput.value.trim();
    const provider = providerSelect.value;

    if (!key) {
      setStatus("Please enter an API key before saving.", "error");
      return;
    }

    // Get existing keys and update
    const stored = await chrome.storage.local.get("apiKeys");
    const apiKeys = stored.apiKeys || {};
    apiKeys[provider] = key;

    await chrome.storage.local.set({ apiKeys, llmProvider: provider });
    setStatus(`${provider.toUpperCase()} API key saved.`, "success");
    setTimeout(clearStatus, 2000);
  }

  // ── Export ────────────────────────────────────────
  async function handleExport(tab, withSummary) {
    clearStatus();

    const host = detectPlatformFromURL(tab && tab.url);
    if (!host) {
      setStatus(
        "Please navigate to ChatGPT, Claude, Perplexity, or Gemini first.",
        "error"
      );
      return;
    }

    const provider = providerSelect.value;

    if (withSummary) {
      const stored = await chrome.storage.local.get("apiKeys");
      const apiKeys = stored.apiKeys || {};
      if (!apiKeys[provider]) {
        setStatus(`Please enter and save your ${provider.toUpperCase()} API key first.`, "error");
        return;
      }
    }

    setLoading(true);
    setStatus("Scraping chat…", "info");

    let messages;
    try {
      const resp = await sendScrapeMessage(tab.id);
      messages = (resp && resp.messages) || [];
    } catch (e) {
      setStatus(e.message, "error");
      setLoading(false);
      return;
    }

    if (messages.length === 0) {
      setStatus(
        "Could not find any messages on this page. Make sure a conversation is open.",
        "error"
      );
      setLoading(false);
      return;
    }

    let content;
    const filename = generateFilename();

    if (withSummary) {
      const providerLabel = provider.charAt(0).toUpperCase() + provider.slice(1);
      setStatus(`Summarizing with ${providerLabel}…`, "info");
      try {
        const stored = await chrome.storage.local.get("apiKeys");
        const apiKeys = stored.apiKeys || {};
        content = await summarizeChat(messages, apiKeys[provider], provider);
      } catch (e) {
        setStatus(e.message || `${providerLabel} API error — try again or use Export Raw.`, "error");
        setLoading(false);
        return;
      }
    } else {
      content = formatRawTranscript(messages);
    }

    downloadMarkdown(content, filename);
    setStatus("Downloaded! Check your downloads folder.", "success");
    setLoading(false);
  }

  // ── Boot ──────────────────────────────────────────
  document.addEventListener("DOMContentLoaded", init);
})();
