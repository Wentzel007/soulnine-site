// A small safe formatter for lesson text. It escapes HTML first, then
// allows headings, bold, lists and links. Raw HTML from the editor is not kept.

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inline(s) {
  let t = escapeHtml(s);
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const ok = /^(https?:\/\/|mailto:|\/)/.test(href);
    if (!ok) return label;
    const safe = href.replace(/"/g, "");
    return `<a href="${safe}"${safe.startsWith("http") ? ' target="_blank" rel="noopener"' : ""}>${label}</a>`;
  });
  t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  return t;
}

export function renderMarkdown(source) {
  const lines = String(source || "").replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let list = null;
  function closeList() {
    if (list) {
      out.push(list.type === "ol" ? "</ol>" : "</ul>");
      list = null;
    }
  }
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      closeList();
      continue;
    }
    const ol = trimmed.match(/^\d+\.\s+(.*)$/);
    const ul = trimmed.match(/^[-*]\s+(.*)$/);
    if (ol || ul) {
      const type = ol ? "ol" : "ul";
      if (!list || list.type !== type) {
        closeList();
        list = { type };
        out.push(type === "ol" ? "<ol>" : "<ul>");
      }
      out.push(`<li>${inline((ol || ul)[1])}</li>`);
      continue;
    }
    closeList();
    if (trimmed.startsWith("### ")) out.push(`<h3>${inline(trimmed.slice(4))}</h3>`);
    else if (trimmed.startsWith("## ")) out.push(`<h2>${inline(trimmed.slice(3))}</h2>`);
    else if (trimmed.startsWith("# ")) out.push(`<h2>${inline(trimmed.slice(2))}</h2>`);
    else out.push(`<p>${inline(trimmed)}</p>`);
  }
  closeList();
  return out.join("\n");
}
