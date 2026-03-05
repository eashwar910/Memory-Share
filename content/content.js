// content/content.js — Main content script injected into all supported AI chat pages.
// The scraper files (chatgpt.js, claude.js, perplexity.js, gemini.js) are loaded
// before this file via manifest.json, so their functions are available as globals.

(function () {
  "use strict";

  function detectPlatform() {
    const host = window.location.hostname;
    if (host.includes("chatgpt.com") || host.includes("chat.openai.com")) {
      return "chatgpt";
    }
    if (host.includes("claude.ai")) return "claude";
    if (host.includes("perplexity.ai")) return "perplexity";
    if (host.includes("gemini.google.com")) return "gemini";
    return null;
  }

  function scrapeCurrentPlatform() {
    const platform = detectPlatform();
    if (!platform) {
      console.warn("Chat Context Exporter: unsupported platform");
      return [];
    }

    switch (platform) {
      case "chatgpt":
        return typeof scrapeChatGPT === "function" ? scrapeChatGPT() : [];
      case "claude":
        return typeof scrapeClaude === "function" ? scrapeClaude() : [];
      case "perplexity":
        return typeof scrapePerplexity === "function"
          ? scrapePerplexity()
          : [];
      case "gemini":
        return typeof scrapeGemini === "function" ? scrapeGemini() : [];
      default:
        return [];
    }
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "scrape") {
      try {
        const messages = scrapeCurrentPlatform();
        sendResponse({ messages });
      } catch (e) {
        console.warn("Chat Context Exporter: scrape failed", e);
        sendResponse({ messages: [] });
      }
      return true; // Keep channel open for async
    }

    if (request.action === "ping") {
      sendResponse({ alive: true, platform: detectPlatform() });
      return true;
    }
  });
})();
