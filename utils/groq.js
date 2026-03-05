// utils/groq.js — LLM API integration (renamed from groq.js but kept for compatibility)
// Loaded by popup.html. Uses chrome.runtime.sendMessage to relay through background.js.

const LLM_SYSTEM_PROMPT = `You are a conversation summarizer. Your job is to compress an AI chat conversation into a dense, structured markdown summary that can be pasted into a new chat to fully restore context.

Output format:
# Chat Context Summary

## Goal
[What the user was trying to accomplish]

## Key Decisions Made
[Bullet points of important decisions or conclusions]

## Current State
[Where the conversation left off, what was last being worked on]

## Important Details
[Any specific facts, preferences, code snippets, or context the AI needs to know]

## Suggested Next Message
[A ready-to-paste message the user can send to resume the conversation]`;

function formatTranscriptForLLM(messages) {
  return messages
    .map(m => `${m.role.toUpperCase()}: ${m.content}`)
    .join("\n\n---\n\n");
}

async function summarizeChat(messages, apiKey, provider = "groq") {
  // Truncate to last 50 messages if conversation is very long
  const MAX_MESSAGES = 50;
  const truncated = messages.length > MAX_MESSAGES;
  const messagesToUse = truncated ? messages.slice(-MAX_MESSAGES) : messages;

  const transcript = formatTranscriptForLLM(messagesToUse);
  const truncationNote = truncated
    ? `\n\n---\n\n*Note: This conversation was long. Summary is based on the last ${MAX_MESSAGES} messages.*`
    : "";

  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      {
        action: "fetchLLM",
        apiKey,
        provider,
        messages: [
          { role: "system", content: LLM_SYSTEM_PROMPT },
          {
            role: "user",
            content: `Please summarize the following conversation:\n\n${transcript}`
          }
        ]
      },
      response => {
        if (chrome.runtime.lastError) {
          reject(new Error("Network error — check your connection"));
          return;
        }
        if (response && response.success) {
          resolve(response.content + truncationNote);
        } else {
          reject(new Error((response && response.error) || `Unknown error from ${provider}`));
        }
      }
    );
  });
}
