import { safeHttpUrl } from "@/lib/files";

/**
 * Small, dependency-free Markdown renderer that never emits raw HTML.
 * Every text segment is escaped, link/image URLs pass `safeHttpUrl`, and only
 * a fixed allow-list of tags is produced (`p`, `h1`–`h6`, `ul`, `ol`, `li`,
 * `blockquote`, `pre`, `code`, `strong`, `em`, `a`, `img`, `hr`, `br`).
 */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const INLINE_PATTERN =
  /!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*|_([^_]+)_/g;

function renderInline(raw: string): string {
  let output = "";
  let lastIndex = 0;
  INLINE_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = INLINE_PATTERN.exec(raw)) !== null) {
    output += escapeHtml(raw.slice(lastIndex, match.index));
    lastIndex = match.index + match[0].length;

    const [whole, imageAlt, imageUrl, linkText, linkUrl, code, bold, italicStar, italicUnderscore] = match;
    if (imageUrl !== undefined) {
      const safeUrl = safeHttpUrl(imageUrl);
      output += safeUrl
        ? `<img src="${escapeHtml(safeUrl)}" alt="${escapeHtml(imageAlt ?? "")}" loading="lazy" decoding="async" />`
        : escapeHtml(whole);
    } else if (linkUrl !== undefined) {
      const safeUrl = safeHttpUrl(linkUrl);
      output += safeUrl
        ? `<a href="${escapeHtml(safeUrl)}" rel="noopener noreferrer nofollow" target="_blank">${escapeHtml(linkText ?? "")}</a>`
        : escapeHtml(linkText ?? "");
    } else if (code !== undefined) {
      output += `<code>${escapeHtml(code)}</code>`;
    } else if (bold !== undefined) {
      output += `<strong>${escapeHtml(bold)}</strong>`;
    } else {
      output += `<em>${escapeHtml(italicStar ?? italicUnderscore ?? "")}</em>`;
    }
  }
  output += escapeHtml(raw.slice(lastIndex));
  return output;
}

const HEADING_PATTERN = /^(#{1,6})\s+(.*)$/;
const UNORDERED_PATTERN = /^\s*[-*+]\s+(.*)$/;
const ORDERED_PATTERN = /^\s*\d+[.)]\s+(.*)$/;
const HR_PATTERN = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const FENCE_PATTERN = /^\s*```/;

function isBlockStart(line: string): boolean {
  return (
    HEADING_PATTERN.test(line) ||
    UNORDERED_PATTERN.test(line) ||
    ORDERED_PATTERN.test(line) ||
    HR_PATTERN.test(line) ||
    FENCE_PATTERN.test(line) ||
    /^\s*>\s?/.test(line)
  );
}

export function renderMarkdown(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks: string[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (line.trim() === "") {
      index += 1;
      continue;
    }

    if (FENCE_PATTERN.test(line)) {
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !FENCE_PATTERN.test(lines[index])) {
        codeLines.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1; // skip closing fence
      blocks.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
      continue;
    }

    const heading = HEADING_PATTERN.exec(line);
    if (heading) {
      const level = heading[1].length;
      blocks.push(`<h${level}>${renderInline(heading[2].trim())}</h${level}>`);
      index += 1;
      continue;
    }

    if (HR_PATTERN.test(line)) {
      blocks.push("<hr />");
      index += 1;
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
        quoteLines.push(lines[index].replace(/^\s*>\s?/, ""));
        index += 1;
      }
      blocks.push(`<blockquote><p>${renderInline(quoteLines.join("\n")).replace(/\n/g, "<br />")}</p></blockquote>`);
      continue;
    }

    if (UNORDERED_PATTERN.test(line)) {
      const items: string[] = [];
      while (index < lines.length) {
        const item = UNORDERED_PATTERN.exec(lines[index]);
        if (!item) break;
        items.push(`<li>${renderInline(item[1].trim())}</li>`);
        index += 1;
      }
      blocks.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    if (ORDERED_PATTERN.test(line)) {
      const items: string[] = [];
      while (index < lines.length) {
        const item = ORDERED_PATTERN.exec(lines[index]);
        if (!item) break;
        items.push(`<li>${renderInline(item[1].trim())}</li>`);
        index += 1;
      }
      blocks.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    const paragraphLines: string[] = [line];
    index += 1;
    while (index < lines.length && lines[index].trim() !== "" && !isBlockStart(lines[index])) {
      paragraphLines.push(lines[index]);
      index += 1;
    }
    const rendered = paragraphLines
      .map((paragraphLine) => renderInline(paragraphLine.trim()))
      .join(" ");
    blocks.push(`<p>${rendered}</p>`);
  }

  return blocks.join("\n");
}
