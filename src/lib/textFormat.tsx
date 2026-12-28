import React from 'react';

const URL_MATCH_REGEX = /(https?:\/\/[^\s<>"')*]+|www\.[^\s<>"')*]+)/gi;

function toSafeHttpUrl(raw: string): string | null {
  const candidate = raw.startsWith('www.') ? `https://${raw}` : raw;
  try {
    const u = new URL(candidate);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.href;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Strips WhatsApp/Markdown formatting markers (*, **, _, __, ~, ~~, `, ```, # headings)
 * so chat list previews, pinned banners, and reply quotes never display raw symbols.
 */
export function stripFormattingMarkers(input: string): string {
  if (!input) return '';
  let out = input;
  // Fenced code blocks -> inner content
  out = out.replace(/```(?:\w*\n)?([\s\S]*?)```/g, (_m, code: string) => code.trim());
  // Markdown links [label](url) -> label
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1');
  // Heading prefixes at start of lines
  out = out.replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '');
  // Bullet prefixes "* item" at start of lines (skip if it's actually "* bold *" inline text)
  out = out.replace(/^[ \t]*\*[ \t]+([^\n]+)$/gm, (full, rest: string) =>
    rest.includes('*') ? full : `• ${rest}`
  );

  // Iteratively unwrap nested inline markers without mangling snake_case or math (2 * 3)
  for (let pass = 0; pass < 3; pass++) {
    const prev = out;
    out = out
      .replace(/`([^`\n]+)`/g, '$1')
      .replace(/\*\*([^\n*](?:[^\n]*?[^\n*])?)\*\*/g, '$1')
      .replace(/~~([^\n~](?:[^\n]*?[^\n~])?)~~/g, '$1')
      .replace(/__([^\n_](?:[^\n]*?[^\n_])?)__/g, '$1')
      .replace(/(^|[\s([{"'.,!?;:\-])\*\s*([^\n*]+?)\s*\*(?=$|[\s)\]}"'.,!?;:\-])/g, '$1$2')
      .replace(/(^|[\s([{"'.,!?;:\-])_\s*([^\n_]+?)\s*_(?=$|[\s)\]}"'.,!?;:\-])/g, '$1$2')
      .replace(/(^|[\s([{"'.,!?;:\-])~\s*([^\n~]+?)\s*~(?=$|[\s)\]}"'.,!?;:\-])/g, '$1$2');
    if (out === prev) break;
  }
  return out;
}

/**
 * Returns true if the string contains formatting syntax that will be hidden/styled on send.
 */
export function hasFormattingSyntax(input: string): boolean {
  if (!input) return false;
  return stripFormattingMarkers(input) !== input;
}

// Inline token matcher ordered by precedence:
// 1) markdown link  2) raw URL  3) inline code
// 4) **bold**  5) ~~strike~~  6) __underline__
// 7) *bold*  8) _italic_  9) ~strike~
const INLINE_TOKEN_RE =
  /(\[[^\]\n]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s<>"')]+|www\.[^\s<>"')]+|`[^`\n]+`|\*\*(?!\s)(?:(?!\*\*).)+?(?<!\s)\*\*|~~(?!\s)(?:(?!~~).)+?(?<!\s)~~|__(?!\s)(?:(?!__).)+?(?<!\s)__|(?<![a-zA-Z0-9])\*(?!\*)[^\n*]*?[^\s*](?:\s*)\*(?!\*)(?![a-zA-Z0-9])|(?<![a-zA-Z0-9])_(?!_)[^\n_]*?[^\s_](?:\s*)_(?!_)(?![a-zA-Z0-9])|(?<![a-zA-Z0-9])~(?!~)[^\n~]*?[^\s~](?:\s*)~(?!~)(?![a-zA-Z0-9]))/g;

function renderInlineNodes(
  text: string,
  keyPrefix: string,
  depth = 0,
  blockLinks = false
): React.ReactNode[] {
  if (!text) return [];
  if (depth > 4) return [text];

  const nodes: React.ReactNode[] = [];
  const re = new RegExp(INLINE_TOKEN_RE.source, 'g');
  let lastIdx = 0;
  let k = 0;
  let match: RegExpExecArray | null;

  while ((match = re.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    const tokenKey = `${keyPrefix}_${k++}`;

    // 1) Markdown link [label](url)
    const mdLink = token.match(/^\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (mdLink) {
      const safeHref = toSafeHttpUrl(mdLink[2]);
      if (blockLinks && safeHref) {
        nodes.push(
          <span
            key={tokenKey}
            className="inline-block px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-semibold"
          >
            [Blocked Link — Parental Control]
          </span>
        );
      } else if (safeHref) {
        nodes.push(
          <a
            key={tokenKey}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="text-[#027EB5] dark:text-[#53BDEB] underline underline-offset-2 break-all hover:opacity-80"
          >
            {renderInlineNodes(mdLink[1], `${tokenKey}_ml`, depth + 1, blockLinks)}
          </a>
        );
      } else {
        nodes.push(mdLink[1]);
      }
      lastIdx = match.index + token.length;
      continue;
    }

    // 2) Raw URL
    if (/^(https?:\/\/|www\.)/i.test(token)) {
      // Strip wrapping formatting chars accidentally glued to URL end
      const stripped = token.replace(/[.,;:!?*_~]+$/, '');
      const trailing = token.slice(stripped.length);
      const safeHref = toSafeHttpUrl(stripped);
      if (blockLinks && safeHref) {
        nodes.push(
          <span
            key={tokenKey}
            className="inline-block px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-semibold"
          >
            [Blocked External Link — Parental Control]
          </span>
        );
        if (trailing) nodes.push(trailing);
      } else if (safeHref) {
        nodes.push(
          <a
            key={tokenKey}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="text-[#027EB5] dark:text-[#53BDEB] underline underline-offset-2 break-all hover:opacity-80"
          >
            {stripped}
          </a>
        );
        if (trailing) nodes.push(trailing);
      } else {
        nodes.push(token);
      }
      lastIdx = match.index + token.length;
      continue;
    }

    // 3) Inline code `...`
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 3) {
      nodes.push(
        <code
          key={tokenKey}
          className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono text-[0.9em]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    // 4) **bold**
    else if (token.startsWith('**') && token.endsWith('**') && token.length >= 5) {
      nodes.push(
        <strong key={tokenKey} className="font-bold">
          {renderInlineNodes(token.slice(2, -2).trim(), `${tokenKey}_bb`, depth + 1, blockLinks)}
        </strong>
      );
    }
    // 5) ~~strikethrough~~
    else if (token.startsWith('~~') && token.endsWith('~~') && token.length >= 5) {
      nodes.push(
        <span key={tokenKey} className="line-through opacity-80">
          {renderInlineNodes(token.slice(2, -2).trim(), `${tokenKey}_ss`, depth + 1, blockLinks)}
        </span>
      );
    }
    // 6) __underline__
    else if (token.startsWith('__') && token.endsWith('__') && token.length >= 5) {
      nodes.push(
        <span key={tokenKey} className="underline underline-offset-2">
          {renderInlineNodes(token.slice(2, -2).trim(), `${tokenKey}_uu`, depth + 1, blockLinks)}
        </span>
      );
    }
    // 7) *bold*
    else if (token.startsWith('*') && token.endsWith('*') && token.length >= 3) {
      nodes.push(
        <strong key={tokenKey} className="font-bold">
          {renderInlineNodes(token.slice(1, -1).trim(), `${tokenKey}_b`, depth + 1, blockLinks)}
        </strong>
      );
    }
    // 8) _italic_
    else if (token.startsWith('_') && token.endsWith('_') && token.length >= 3) {
      nodes.push(
        <em key={tokenKey} className="italic">
          {renderInlineNodes(token.slice(1, -1).trim(), `${tokenKey}_i`, depth + 1, blockLinks)}
        </em>
      );
    }
    // 9) ~strikethrough~
    else if (token.startsWith('~') && token.endsWith('~') && token.length >= 3) {
      nodes.push(
        <span key={tokenKey} className="line-through opacity-80">
          {renderInlineNodes(token.slice(1, -1).trim(), `${tokenKey}_s`, depth + 1, blockLinks)}
        </span>
      );
    } else {
      nodes.push(token);
    }

    lastIdx = match.index + token.length;
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }
  return nodes;
}

/**
 * Renders chat & AI message text cleanly with bold, italic, underline, strikethrough,
 * inline/fenced code, headings, bullets, and clickable links — hiding raw symbols.
 */
export function renderFormattedMessage(
  text: string,
  options?: { blockLinks?: boolean }
): React.ReactNode {
  if (!text) return text;
  const blockLinks = Boolean(options?.blockLinks);

  const blocks = text.split(/(```(?:\w*\n)?[\s\S]*?```)/g);
  const out: React.ReactNode[] = [];

  blocks.forEach((block, blockIdx) => {
    if (!block) return;
    if (block.startsWith('```') && block.endsWith('```') && block.length >= 6) {
      const inner = block.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '');
      out.push(
        <pre
          key={`pre_${blockIdx}`}
          className="my-1 p-2.5 rounded-lg bg-black/10 dark:bg-black/30 font-mono text-[0.85em] overflow-x-auto whitespace-pre-wrap"
        >
          <code>{inner.trim()}</code>
        </pre>
      );
      return;
    }

    const lines = block.split('\n');
    lines.forEach((line, lineIdx) => {
      if (lineIdx > 0) {
        out.push('\n');
      }
      const keyBase = `b${blockIdx}_l${lineIdx}`;
      const headingMatch = line.match(/^[ \t]{0,3}(#{1,6})[ \t]+(.*)$/);
      if (headingMatch) {
        out.push(
          <strong key={keyBase} className="font-bold">
            {renderInlineNodes(headingMatch[2], keyBase, 0, blockLinks)}
          </strong>
        );
        return;
      }
      const bulletMatch = line.match(/^([ \t]*)\*[ \t]+(.*)$/);
      if (bulletMatch && !bulletMatch[2].includes('*')) {
        out.push(`${bulletMatch[1]}• `);
        out.push(...renderInlineNodes(bulletMatch[2], keyBase, 0, blockLinks));
        return;
      }
      out.push(...renderInlineNodes(line, keyBase, 0, blockLinks));
    });
  });

  // Fallback safeguard for empty output
  return out.length > 0 ? out : text;
}

export function extractSafeUrls(text: string): string[] {
  const matches = text.match(URL_MATCH_REGEX) || [];
  const urls: string[] = [];
  for (const m of matches) {
    const cleaned = m.replace(/[.,;:!?*_~]+$/, '');
    const href = toSafeHttpUrl(cleaned);
    if (href && !urls.includes(href)) urls.push(href);
  }
  return urls;
}
