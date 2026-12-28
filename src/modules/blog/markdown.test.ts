import { describe, expect, it } from "vitest";
import { escapeHtml, renderMarkdown } from "./markdown";

describe("escapeHtml", () => {
  it("escapes markup and quotes", () => {
    expect(escapeHtml(`<script>"x" & 'y'</script>`)).toBe(
      "&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;",
    );
  });
});

describe("renderMarkdown sanitization", () => {
  it("never emits raw HTML or script tags", () => {
    const html = renderMarkdown(
      '<script>alert("xss")</script>\n\n<img src=x onerror="alert(1)">\n\n<iframe src="https://evil.test"></iframe>',
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<iframe");
    expect(html).not.toContain("onerror=\"");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });

  it("rejects javascript: and data: URLs in links and images", () => {
    const html = renderMarkdown("[click](javascript:alert(1)) and ![pic](data:image/png;base64,AAAA)");
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("<img ");
    expect(html).toContain("click");
    expect(html).toContain("![pic](data:image/png;base64,AAAA)");
  });

  it("renders safe http(s) links with noopener/noreferrer/nofollow", () => {
    const html = renderMarkdown("[site](https://example.com/path?q=1&x=2)");
    expect(html).toBe(
      '<p><a href="https://example.com/path?q=1&amp;x=2" rel="noopener noreferrer nofollow" target="_blank">site</a></p>',
    );
  });

  it("renders safe images with escaped alt text", () => {
    const html = renderMarkdown('![alt "quoted"](https://example.com/a.png)');
    expect(html).toBe(
      '<p><img src="https://example.com/a.png" alt="alt &quot;quoted&quot;" loading="lazy" decoding="async" /></p>',
    );
  });

  it("keeps quotes in URLs inside the href attribute", () => {
    const html = renderMarkdown('[x](https://example.com/"onmouseover="alert(1))');
    expect(html).not.toContain('onmouseover="');
    expect(html).toContain('href="https://example.com/%22onmouseover=%22alert(1"');
    expect(html).toContain(">x</a>");
  });

  it("escapes inline formatting content", () => {
    const html = renderMarkdown("**<b>bold</b>** and *<i>it</i>* and `<code>` and _under_");
    expect(html).toBe(
      "<p><strong>&lt;b&gt;bold&lt;/b&gt;</strong> and <em>&lt;i&gt;it&lt;/i&gt;</em> and <code>&lt;code&gt;</code> and <em>under</em></p>",
    );
    expect(html).not.toContain("<b>");
    expect(html).not.toContain("<i>");
  });

  it("escapes fenced code blocks", () => {
    const html = renderMarkdown("```\n<script>alert(1)</script>\n```");
    expect(html).toBe("<pre><code>&lt;script&gt;alert(1)&lt;/script&gt;</code></pre>");
  });
});

describe("renderMarkdown blocks", () => {
  it("renders headings, paragraphs, rules and blockquotes", () => {
    const html = renderMarkdown("# Title\n\nFirst line\nsecond line\n\n---\n\n> quoted\n> line two");
    expect(html).toBe(
      "<h1>Title</h1>\n<p>First line second line</p>\n<hr />\n<blockquote><p>quoted<br />line two</p></blockquote>",
    );
  });

  it("renders unordered and ordered lists", () => {
    const html = renderMarkdown("- one\n- two\n\n1. first\n2. second");
    expect(html).toBe("<ul><li>one</li><li>two</li></ul>\n<ol><li>first</li><li>second</li></ol>");
  });

  it("returns an empty string for blank input", () => {
    expect(renderMarkdown("")).toBe("");
    expect(renderMarkdown("  \n\n  ")).toBe("");
  });
});
