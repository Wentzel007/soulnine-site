import assert from "node:assert/strict";
import test from "node:test";
import { renderMarkdown } from "./markdown.js";

test("escapes raw HTML", () => {
  const html = renderMarkdown("Hello <script>alert(1)</script>");
  assert.equal(html.includes("<script"), false);
  assert.match(html, /&lt;script&gt;/);
});

test("renders a safe link and emphasis", () => {
  assert.equal(
    renderMarkdown("See [Steam](https://store.steampowered.com/app/4060630)."),
    '<p>See <a href="https://store.steampowered.com/app/4060630">Steam</a>.</p>'
  );
  assert.equal(renderMarkdown("It is **not** a diagnosis."), "<p>It is <strong>not</strong> a diagnosis.</p>");
  assert.equal(renderMarkdown("A *reflective* test."), "<p>A <em>reflective</em> test.</p>");
});

test("keeps emphasis around a link", () => {
  assert.equal(
    renderMarkdown("**[Steam](https://example.com)**"),
    '<p><strong><a href="https://example.com">Steam</a></strong></p>'
  );
});

test("allows mailto and same-site paths", () => {
  assert.match(renderMarkdown("[Email](mailto:support@soulnine.app)"), /href="mailto:support@soulnine.app"/);
  assert.match(renderMarkdown("[Press](/press/)"), /href="\/press\/"/);
});

test("refuses unsafe URLs", () => {
  assert.throws(() => renderMarkdown("[x](javascript:alert(1))"));
  assert.throws(() => renderMarkdown("[x](//evil.example)"));
  assert.throws(() => renderMarkdown("[x](data:text/html,hi)"));
});

test("does not treat stars inside a URL as emphasis", () => {
  const html = renderMarkdown("[go](https://ex.com/a*b*c)");
  assert.equal(html.includes("<em>"), false);
  assert.match(html, /href="https:\/\/ex.com\/a\*b\*c"/);
});

test("quotes in a URL stay inside the attribute", () => {
  const html = renderMarkdown('[go](https://ex.com/?q=")');
  assert.match(html, /href="https:\/\/ex.com\/\?q=&quot;"/);
});

test("paragraphs, line breaks, and lists", () => {
  assert.equal(renderMarkdown("One.\n\nTwo."), "<p>One.</p>\n<p>Two.</p>");
  assert.equal(renderMarkdown("One.  \nTwo."), "<p>One.<br />Two.</p>");
  assert.equal(renderMarkdown("- Mac\n- Windows"), "<ul><li>Mac</li><li>Windows</li></ul>");
  assert.equal(renderMarkdown("1. First\n2. Second"), "<ol><li>First</li><li>Second</li></ol>");
});

test("empty input", () => {
  assert.equal(renderMarkdown(""), "");
  assert.equal(renderMarkdown("   \n"), "");
});
