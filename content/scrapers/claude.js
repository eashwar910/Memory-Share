// content/scrapers/claude.js
// Scrapes chat messages from Claude (claude.ai).
// Exposed as a global function loaded before content.js.

function scrapeClaude() {
  try {
    const messages = [];

    // Strategy 1: Use data-testid attributes (most reliable for Claude)
    const humanTurns = document.querySelectorAll('[data-testid="human-turn"]');
    const aiTurns = document.querySelectorAll('[data-testid="ai-turn"]');

    if (humanTurns.length > 0 || aiTurns.length > 0) {
      // Merge and sort by DOM order
      const all = [];
      humanTurns.forEach(el => all.push({ el, role: "user" }));
      aiTurns.forEach(el => all.push({ el, role: "assistant" }));

      all.sort((a, b) => {
        const pos = a.el.compareDocumentPosition(b.el);
        return pos & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
      });

      all.forEach(({ el, role }) => {
        // Look for the actual content within the turn
        const contentEl = el.querySelector('[class*="font-user-message"]') ||
                         el.querySelector('[class*="font-claude-message"]') ||
                         el.querySelector('.whitespace-pre-wrap') ||
                         el.querySelector('p') ||
                         el;

        const content = (contentEl || el).innerText.trim();
        if (content && content.length > 0) {
          messages.push({ role, content });
        }
      });

      if (messages.length > 0) {
        console.log(`Chat Context Exporter: Claude — found ${messages.length} messages`);
        return messages;
      }
    }

    // Strategy 2: Look for message containers by class patterns
    const messageContainers = document.querySelectorAll('div[class*="contents"]');
    let currentRole = null;

    messageContainers.forEach(container => {
      // Check for user message indicators
      const isUserMessage = container.querySelector('[class*="font-user-message"]') ||
                           container.closest('[data-testid="human-turn"]');

      // Check for assistant message indicators
      const isAssistantMessage = container.querySelector('[class*="font-claude-message"]') ||
                                container.closest('[data-testid="ai-turn"]');

      if (isUserMessage) {
        const content = container.innerText.trim();
        if (content && content.length > 0) {
          messages.push({ role: "user", content });
          currentRole = "user";
        }
      } else if (isAssistantMessage) {
        const content = container.innerText.trim();
        if (content && content.length > 0) {
          messages.push({ role: "assistant", content });
          currentRole = "assistant";
        }
      }
    });

    if (messages.length > 0) {
      console.log(`Chat Context Exporter: Claude — found ${messages.length} messages (strategy 2)`);
      return messages;
    }

    // Strategy 3: Generic prose-based scraping with alternating roles
    const proseElements = document.querySelectorAll('.prose, [class*="prose"], [class*="whitespace-pre-wrap"]');

    if (proseElements.length > 0) {
      let alternateRole = "user"; // Start assuming user message first

      proseElements.forEach(el => {
        const content = el.innerText.trim();

        if (content && content.length > 10) { // Ignore very short snippets
          messages.push({ role: alternateRole, content });
          alternateRole = alternateRole === "user" ? "assistant" : "user";
        }
      });

      if (messages.length > 0) {
        console.log(`Chat Context Exporter: Claude — found ${messages.length} messages (generic fallback)`);
        return messages;
      }
    }

    console.warn("Chat Context Exporter: Claude — no messages found");
    return messages;
  } catch (e) {
    console.error("Chat Context Exporter: Claude scraper error", e);
    return [];
  }
}
