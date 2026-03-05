// background.js — Service worker
// Handles LLM API fetch calls on behalf of the popup to avoid CORS issues.

const API_CONFIGS = {
  groq: {
    url: "https://api.groq.com/openai/v1/chat/completions",
    model: "llama-3.3-70b-versatile", // Updated to a working model
    headers: (apiKey) => ({
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    })
  },
  openai: {
    url: "https://api.openai.com/v1/chat/completions",
    model: "gpt-4o-mini",
    headers: (apiKey) => ({
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    })
  },
  anthropic: {
    url: "https://api.anthropic.com/v1/messages",
    model: "claude-3-5-haiku-20241022",
    headers: (apiKey) => ({
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    }),
    formatRequest: (messages) => {
      // Anthropic has different request format
      const systemMessage = messages.find(m => m.role === "system");
      const otherMessages = messages.filter(m => m.role !== "system");
      return {
        system: systemMessage?.content || "",
        messages: otherMessages,
        max_tokens: 2048
      };
    },
    extractContent: (data) => data?.content?.[0]?.text
  },
  gemini: {
    url: (apiKey) => `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash-latest:generateContent?key=${apiKey}`,
    headers: () => ({
      "Content-Type": "application/json"
    }),
    formatRequest: (messages) => {
      // Gemini has different request format
      const systemMessage = messages.find(m => m.role === "system");
      const otherMessages = messages.filter(m => m.role !== "system");

      const contents = otherMessages.map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }]
      }));

      return {
        system_instruction: systemMessage ? { parts: [{ text: systemMessage.content }] } : undefined,
        contents: contents
      };
    },
    extractContent: (data) => data?.candidates?.[0]?.content?.parts?.[0]?.text
  }
};

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "fetchLLM") {
    const { messages, apiKey, provider } = request;
    const config = API_CONFIGS[provider];

    if (!config) {
      sendResponse({ success: false, error: `Unsupported provider: ${provider}` });
      return true;
    }

    const url = typeof config.url === "function" ? config.url(apiKey) : config.url;
    const headers = config.headers(apiKey);

    let requestBody;
    if (config.formatRequest) {
      requestBody = config.formatRequest(messages);
      if (config.model) requestBody.model = config.model;
    } else {
      requestBody = {
        model: config.model,
        messages: messages,
        temperature: 0.3,
        max_tokens: 2048
      };
    }

    fetch(url, {
      method: "POST",
      headers: headers,
      body: JSON.stringify(requestBody)
    })
      .then(response => {
        if (!response.ok) {
          return response.json().then(err => {
            throw { status: response.status, body: err };
          }).catch(() => {
            throw { status: response.status, body: { error: "Unknown error" } };
          });
        }
        return response.json();
      })
      .then(data => {
        let content;
        if (config.extractContent) {
          content = config.extractContent(data);
        } else {
          content = data?.choices?.[0]?.message?.content;
        }

        if (!content) {
          sendResponse({ success: false, error: `${provider} returned an empty response — try again` });
        } else {
          sendResponse({ success: true, content });
        }
      })
      .catch(err => {
        let message = "Network error — check your connection";
        if (err && err.status === 401) {
          message = `Invalid API key — please check your ${provider.toUpperCase()} key`;
        } else if (err && err.status === 429) {
          message = "Rate limit hit — try again in a moment or export raw";
        } else if (err && err.status >= 500) {
          message = `${provider.toUpperCase()} server error — try again later`;
        } else if (err && err.body) {
          // Try to extract error message from response
          const errorMsg = err.body.error?.message || err.body.error || JSON.stringify(err.body);
          message = `API Error: ${errorMsg}`;
        }
        sendResponse({ success: false, error: message });
      });

    return true; // Keep message channel open for async response
  }
});
