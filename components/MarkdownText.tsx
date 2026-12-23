'use client';

import React from 'react';

function renderInline(text: string): React.ReactNode[] {
  // Handle **bold**, `code`, markdown links [label](url), and bare https:// URLs
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)]+\)|https?:\/\/[^\s)<>]+)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={match.index} className="font-semibold text-[#111827]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={match.index}
          className="rounded bg-[#F1F3F8] px-1.5 py-0.5 text-[0.85em] font-mono text-[#1638FB]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
      if (linkMatch) {
        parts.push(
          <a
            key={match.index}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#1638FB] underline decoration-[#1638FB]/40 underline-offset-2 hover:text-[#0726D9]"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        parts.push(token);
      }
    } else if (token.startsWith('http://') || token.startsWith('https://')) {
      const cleanUrl = token.replace(/[.,?!:;]+$/, '');
      const trailing = token.slice(cleanUrl.length);
      const label = cleanUrl.includes('book-a-growth-call')
        ? 'Book a Growth Call'
        : cleanUrl.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
      parts.push(
        <React.Fragment key={match.index}>
          <a
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#1638FB] underline decoration-[#1638FB]/40 underline-offset-2 hover:text-[#0726D9]"
          >
            {label}
          </a>
          {trailing}
        </React.Fragment>
      );
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }
  return parts;
}

export function MarkdownText({ content }: { content: string }) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: number) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`list-${keyPrefix}`} className="my-2 space-y-1.5 pl-4">
        {listItems.map((item, idx) => (
          <li key={idx} className="relative pl-2 text-[14.5px] leading-relaxed text-[#2A2E37]">
            <span className="absolute -left-3 top-[9px] h-1.5 w-1.5 rounded-full bg-[#1638FB]" />
            {renderInline(item)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }

    if (/^[-*•]\s+/.test(line)) {
      listItems.push(line.replace(/^[-*•]\s+/, ''));
      return;
    }

    flushList(idx);

    if (/^#{1,3}\s+/.test(line)) {
      const headingText = line.replace(/^#{1,3}\s+/, '');
      blocks.push(
        <h4 key={`h-${idx}`} className="mt-3 mb-1 text-[14px] font-bold tracking-tight text-[#111827]">
          {renderInline(headingText)}
        </h4>
      );
      return;
    }

    blocks.push(
      <p key={`p-${idx}`} className="text-[14.5px] leading-relaxed text-[#2A2E37] not-first:mt-2">
        {renderInline(line)}
      </p>
    );
  });

  flushList(lines.length);
  return <div>{blocks}</div>;
}

