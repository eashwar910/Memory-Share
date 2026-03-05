// content/scrapers/chatgpt.js
// Scrapes chat messages from ChatGPT (chatgpt.com / chat.openai.com).
// Exposed as a global function loaded before content.js.

function scrapeChatGPT() {
  try {
    const messages = [];

    // Strategy 1: Use data-message-author-role attribute (most reliable)
    const messageElements = document.querySelectorAll("[data-message-author-role]");

    if (messageElements.length > 0) {
      messageElements.forEach(el => {
        const role = el.getAttribute("data-message-author-role");
        if (role !== "user" && role !== "assistant") return;

        // Try multiple selectors for content
        const contentEl =
          el.querySelector(".markdown") ||
          el.querySelector("[class*='prose']") ||
          el.querySelector(".text-base") ||
          el.querySelector("div[class*='whitespace-pre-wrap']") ||
          el.querySelector("div[data-message-author-role] > div") ||
          el;

        let content = (contentEl || el).innerText.trim();

        // Remove common UI elements that might be included
        content = content.replace(/^(Copy code|Copied!)\n*/gm, '');

        if (content && content.length > 0) {
          messages.push({ role, content });
        }
      });

      if (messages.length > 0) {
        console.log(`Chat Context Exporter: ChatGPT — found ${messages.length} messages`);
        return messages;
      }
    }

    // Strategy 2: Look for conversation articles
    const articles = document.querySelectorAll('article[data-testid^="conversation-turn"]');
    if (articles.length > 0) {
      articles.forEach(article => {
        const userMsg = article.querySelector('[data-message-author-role="user"]');
        const assistantMsg = article.querySelector('[data-message-author-role="assistant"]');

        if (userMsg) {
          const content = userMsg.innerText.trim();
          if (content) messages.push({ role: "user", content });
        }
        if (assistantMsg) {
          const content = assistantMsg.innerText.trim();
          if (content) messages.push({ role: "assistant", content });
        }
      });

      if (messages.length > 0) {
        console.log(`Chat Context Exporter: ChatGPT — found ${messages.length} messages (fallback)`);
        return messages;
      }
    }

    // Strategy 3: Generic article search
    const allArticles = document.querySelectorAll('article');
    let foundUserPattern = false;
    let foundAssistantPattern = false;

    allArticles.forEach(article => {
      const text = article.innerText.trim();
      if (!text) return;

      // Try to detect if this looks like a user or assistant message
      const hasUserIndicator = article.querySelector('[aria-label*="user"]') ||
                               article.className.includes('user');
      const hasAssistantIndicator = article.querySelector('[aria-label*="assistant"]') ||
                                    article.className.includes('assistant') ||
                                    article.querySelector('svg'); // Assistant messages often have icons

      if (hasUserIndicator) {
        messages.push({ role: "user", content: text });
        foundUserPattern = true;
      } else if (hasAssistantIndicator || (!foundUserPattern && messages.length === 0)) {
        messages.push({ role: "assistant", content: text });
        foundAssistantPattern = true;
      } else if (foundUserPattern || foundAssistantPattern) {
        // Alternate between user and assistant
        const lastRole = messages.length > 0 ? messages[messages.length - 1].role : "assistant";
        const role = lastRole === "user" ? "assistant" : "user";
        messages.push({ role, content: text });
      }
    });

    if (messages.length === 0) {
      console.warn("Chat Context Exporter: ChatGPT — no messages found");
    } else {
      console.log(`Chat Context Exporter: ChatGPT — found ${messages.length} messages (generic fallback)`);
    }

    return messages;
  } catch (e) {
    console.error("Chat Context Exporter: ChatGPT scraper error", e);
    return [];
  }
}
