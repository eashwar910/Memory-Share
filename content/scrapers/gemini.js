// content/scrapers/gemini.js
// Scrapes chat messages from Gemini (gemini.google.com).
// Exposed as a global function loaded before content.js.

function scrapeGemini() {
  try {
    const messages = [];

    // Strategy 1: Look for message containers with data-test-id
    const messageContainers = document.querySelectorAll('[data-test-id*="conversation"], [data-test-id*="message"]');

    if (messageContainers.length > 0) {
      messageContainers.forEach(container => {
        const isUser = container.querySelector('[data-test-id*="user"]') ||
                      container.getAttribute('data-test-id')?.includes('user');
        const isModel = container.querySelector('[data-test-id*="model"]') ||
                       container.getAttribute('data-test-id')?.includes('model');

        const role = isUser ? "user" : (isModel ? "assistant" : null);
        if (role) {
          const content = container.innerText.trim();
          if (content && content.length > 0) {
            messages.push({ role, content });
          }
        }
      });

      if (messages.length > 0) {
        console.log(`Chat Context Exporter: Gemini — found ${messages.length} messages`);
        return messages;
      }
    }

    // Strategy 2: Custom elements approach
    const userEls = document.querySelectorAll(
      "user-query, [class*='user-query'], [data-turn-role='user'], [class*='UserQuery']"
    );
    const assistantEls = document.querySelectorAll(
      "model-response, message-content, [class*='model-response'], [data-turn-role='model'], [class*='ModelResponse']"
    );

    if (userEls.length > 0 || assistantEls.length > 0) {
      const all = [];
      userEls.forEach(el => all.push({ el, role: "user" }));
      assistantEls.forEach(el => all.push({ el, role: "assistant" }));

      all.sort((a, b) => {
        const pos = a.el.compareDocumentPosition(b.el);
        return pos & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
      });

      all.forEach(({ el, role }) => {
        const content = el.innerText.trim();
        if (content && content.length > 0) {
          messages.push({ role, content });
        }
      });

      if (messages.length > 0) {
        console.log(`Chat Context Exporter: Gemini — found ${messages.length} messages (custom elements)`);
        return messages;
      }
    }

    // Strategy 3: Look for alternating message blocks
    const allMessageBlocks = document.querySelectorAll('message-content, [class*="message"], [class*="response"]');

    if (allMessageBlocks.length > 0) {
      let currentRole = "user"; // Typically starts with user

      allMessageBlocks.forEach(block => {
        const content = block.innerText.trim();
        if (content && content.length > 10) {
          messages.push({ role: currentRole, content });
          currentRole = currentRole === "user" ? "assistant" : "user";
        }
      });

      if (messages.length > 0) {
        console.log(`Chat Context Exporter: Gemini — found ${messages.length} messages (alternating blocks)`);
        return messages;
      }
    }

    console.warn("Chat Context Exporter: Gemini — no messages found");
    return [];
  } catch (e) {
    console.error("Chat Context Exporter: Gemini scraper error", e);
    return [];
  }
}
