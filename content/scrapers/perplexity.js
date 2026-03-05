// content/scrapers/perplexity.js
// Scrapes chat messages from Perplexity (perplexity.ai).
// Exposed as a global function loaded before content.js.

function scrapePerplexity() {
  try {
    const messages = [];

    // Strategy 1: Look for thread items or conversation turns
    const threadItems = document.querySelectorAll('[class*="ThreadItem"], [class*="thread-item"], [class*="ConversationTurn"]');

    if (threadItems.length > 0) {
      threadItems.forEach(item => {
        // Check if this is a user query
        const queryElement = item.querySelector('[class*="Query"], [class*="query"], h3, h2');
        if (queryElement) {
          const content = queryElement.innerText.trim();
          if (content && content.length > 0) {
            messages.push({ role: "user", content });
          }
        }

        // Check if this has an answer/response
        const answerElement = item.querySelector('.prose, [class*="prose"], [class*="Answer"], [class*="answer"]');
        if (answerElement) {
          const content = answerElement.innerText.trim();
          if (content && content.length > 0) {
            messages.push({ role: "assistant", content });
          }
        }
      });

      if (messages.length > 0) {
        console.log(`Chat Context Exporter: Perplexity — found ${messages.length} messages`);
        return messages;
      }
    }

    // Strategy 2: Structured query/answer blocks
    const queryEls = document.querySelectorAll(
      "[class*='UserQuery'], [class*='user-query'], [data-testid*='user'], [class*='query-text'], h3, h2"
    );
    const answerEls = document.querySelectorAll(
      ".prose, [class*='prose'], [class*='AnswerBody'], [class*='answer-body'], [class*='Answer']"
    );

    if (queryEls.length > 0 || answerEls.length > 0) {
      const all = [];
      queryEls.forEach(el => {
        // Only include if it looks like a user query (not too long, not nested in answer)
        const text = el.innerText.trim();
        if (text && text.length > 5 && text.length < 500) {
          all.push({ el, role: "user" });
        }
      });
      answerEls.forEach(el => all.push({ el, role: "assistant" }));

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
        console.log(`Chat Context Exporter: Perplexity — found ${messages.length} messages (query/answer)`);
        return messages;
      }
    }

    // Strategy 3: Fallback - all .prose blocks as assistant with inferred user queries
    const proseFallback = document.querySelectorAll(".prose");
    if (proseFallback.length > 0) {
      proseFallback.forEach((proseEl, index) => {
        // Try to find a heading before this prose block
        let currentEl = proseEl.previousElementSibling;
        let foundQuery = false;

        while (currentEl && !foundQuery) {
          if (currentEl.tagName && (currentEl.tagName === 'H2' || currentEl.tagName === 'H3' || currentEl.tagName === 'H4')) {
            const queryText = currentEl.innerText.trim();
            if (queryText && queryText.length > 0 && queryText.length < 500) {
              messages.push({ role: "user", content: queryText });
              foundQuery = true;
            }
          }
          currentEl = currentEl.previousElementSibling;
        }

        const content = proseEl.innerText.trim();
        if (content && content.length > 0) {
          messages.push({ role: "assistant", content });
        }
      });

      if (messages.length > 0) {
        console.log(`Chat Context Exporter: Perplexity — found ${messages.length} messages (prose fallback)`);
        return messages;
      }
    }

    console.warn("Chat Context Exporter: Perplexity — no messages found");
    return [];
  } catch (e) {
    console.error("Chat Context Exporter: Perplexity scraper error", e);
    return [];
  }
}
