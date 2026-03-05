// utils/markdown.js — Markdown file generation and download helpers
// Loaded by popup.html.

function generateFilename() {
  const now = new Date();
  const pad = n => String(n).padStart(2, "0");
  return (
    `chat-summary-` +
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` +
    `-${pad(now.getHours())}-${pad(now.getMinutes())}.md`
  );
}

function downloadMarkdown(content, filename) {
  const blob = new Blob([content], { type: "text/markdown" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatRawTranscript(messages) {
  const timestamp = new Date().toLocaleString();
  let md = `# Chat Transcript\n\n*Exported on ${timestamp}*\n\n---\n\n`;
  messages.forEach(msg => {
    const label = msg.role === "user" ? "**You**" : "**Assistant**";
    md += `### ${label}\n\n${msg.content}\n\n---\n\n`;
  });
  return md;
}
