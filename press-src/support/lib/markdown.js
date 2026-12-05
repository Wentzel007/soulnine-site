// A small Markdown subset for Pages CMS rich text on the support page.
// FAQ answers are owner-edited Markdown. Everything else is escaped.

const TOKEN = "\uE000";

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// https, http, mailto, and same-site paths. Refuses javascript:, data:, and //.
export function safeUrl(url) {
  const trimmed = String(url ?? "").trim();
  if (/^https?:\/\//i.test(trimmed)) return escapeHtml(trimmed);
  if (/^mailto:/i.test(trimmed)) return escapeHtml(trimmed);
  if (/^\/(?!\/)/.test(trimmed)) return escapeHtml(trimmed);
  return null;
}

function renderEmphasis(escaped) {
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

function renderInline(raw) {
  const codes = [];
  const withoutCode = raw.replace(/`([^`]+)`/g, (_, code) => {
    codes.push(escapeHtml(code));
    return `${TOKEN}C${codes.length - 1}${TOKEN}`;
  });

  const links = [];
  const withoutLinks = withoutCode.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, url) => {
    const href = safeUrl(url);
    if (!href) {
      throw new Error(
        `Support page refused a link to ${url}. Use https:, mailto:, or a path starting with /.`
      );
    }
    links.push(`<a href="${href}">${renderEmphasis(escapeHtml(text))}</a>`);
    return `${TOKEN}L${links.length - 1}${TOKEN}`;
  });

  let html = renderEmphasis(escapeHtml(withoutLinks));
  html = html.replace(new RegExp(`${TOKEN}L(\\d+)${TOKEN}`, "g"), (_, i) => links[Number(i)]);
  html = html.replace(new RegExp(`${TOKEN}C(\\d+)${TOKEN}`, "g"), (_, i) => `<code>${codes[Number(i)]}</code>`);
  return html;
}

function renderParagraph(block) {
  const lines = block.split("\n");
  let html = "";
  lines.forEach((line, index) => {
    const hard = / {2}$/.test(line);
    html += renderInline(line.replace(/ {2}$/, ""));
    if (index < lines.length - 1) html += hard ? "<br />" : " ";
  });
  return `<p>${html}</p>`;
}

function listItems(lines, marker) {
  const items = [];
  for (const line of lines) {
    if (line.trim() === "") continue;
    if (marker.test(line)) {
      items.push(line.replace(marker, ""));
      continue;
    }
    if (!items.length) return null;
    items[items.length - 1] += ` ${line.trim()}`;
  }
  return items.length ? items : null;
}

function renderBlock(block) {
  const lines = block.split("\n");
  const bullets = listItems(lines, /^\s*[-*]\s+/);
  if (bullets) return `<ul>${bullets.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ul>`;
  const numbers = listItems(lines, /^\s*\d+[.)]\s+/);
  if (numbers) return `<ol>${numbers.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ol>`;
  if (/^#{1,6}\s+\S/.test(block) && !block.includes("\n")) {
    return `<p><strong>${renderInline(block.replace(/^#{1,6}\s+/, ""))}</strong></p>`;
  }
  return renderParagraph(block);
}

export function renderMarkdown(markdown) {
  const text = String(markdown ?? "").replace(/\r\n/g, "\n").trim();
  if (!text) return "";
  return text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map(renderBlock)
    .join("\n");
}
