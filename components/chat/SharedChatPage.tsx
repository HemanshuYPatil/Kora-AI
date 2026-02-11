"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ExternalLink, ShieldCheck, Clock4, Copy, Check } from "lucide-react";
import hljs from "highlight.js/lib/core";
import bashLanguage from "highlight.js/lib/languages/bash";
import cssLanguage from "highlight.js/lib/languages/css";
import goLanguage from "highlight.js/lib/languages/go";
import javaLanguage from "highlight.js/lib/languages/java";
import javascriptLanguage from "highlight.js/lib/languages/javascript";
import jsonLanguage from "highlight.js/lib/languages/json";
import markdownLanguage from "highlight.js/lib/languages/markdown";
import plaintextLanguage from "highlight.js/lib/languages/plaintext";
import pythonLanguage from "highlight.js/lib/languages/python";
import rustLanguage from "highlight.js/lib/languages/rust";
import sqlLanguage from "highlight.js/lib/languages/sql";
import typescriptLanguage from "highlight.js/lib/languages/typescript";
import xmlLanguage from "highlight.js/lib/languages/xml";
import yamlLanguage from "highlight.js/lib/languages/yaml";
import { cn } from "@/lib/utils";

type SharedMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt: number;
};

type SharedChatPayload = {
  thread: {
    id: string;
    title: string;
    createdAt: number;
    updatedAt: number;
  };
  share: {
    createdAt: number;
    expiresAt: number | null;
  };
  messages: SharedMessage[];
};

type AssistantContentBlock =
  | { id: string; kind: "paragraph"; text: string }
  | { id: string; kind: "heading"; text: string; level: number }
  | { id: string; kind: "link"; url: string }
  | { id: string; kind: "unordered-list"; items: string[] }
  | { id: string; kind: "ordered-list"; items: string[]; start: number }
  | { id: string; kind: "table"; headers: string[]; rows: string[][] }
  | { id: string; kind: "code"; text: string; language?: string };

type WorkingListBlock =
  | { kind: "unordered-list"; items: string[] }
  | { kind: "ordered-list"; items: string[]; start: number };

type LinkLineSegment = { kind: "paragraph"; text: string } | { kind: "link"; url: string };

const orderedListLinePattern = /^\s*(\d+)[.)]\s+(.+)$/;
const unorderedListLinePattern = /^\s*(?:[-*\u2022])\s+(.+)$/;
const listContinuationLinePattern = /^\s{2,}(.+)$/;
const markdownHeadingLinePattern = /^\s{0,3}(#{1,6})\s*(\S.*)$/;
const inlineUrlTokenPattern = /https?:\/\/[^\s<>"'`]+/gi;
const markdownTableSeparatorCellPattern = /^:?-{3,}:?$/;
const fencedCodeLinePattern = /^```([\w+-]+)?\s*$/;
const codeLanguageAliases: Record<string, string> = {
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  ts: "typescript",
  tsx: "typescript",
  py: "python",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  yml: "yaml",
  html: "xml",
  svg: "xml",
  md: "markdown",
  txt: "plaintext",
  text: "plaintext",
};

let hasRegisteredHighlightLanguages = false;

function formatDateTime(value: number) {
  return new Date(value).toLocaleString();
}

function splitMarkdownTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function isMarkdownTableSeparatorLine(line: string, expectedColumns: number): boolean {
  const cells = splitMarkdownTableCells(line);
  if (cells.length !== expectedColumns || cells.length < 2) {
    return false;
  }
  return cells.every((cell) => markdownTableSeparatorCellPattern.test(cell));
}

function parseMarkdownTableFromLines(lines: string[]): { headers: string[]; rows: string[][] } | null {
  const normalized = lines.map((line) => line.replace(/\t/g, "    "));
  let start = 0;
  while (start < normalized.length && normalized[start]?.trim().length === 0) {
    start += 1;
  }

  let end = normalized.length - 1;
  while (end >= start && normalized[end]?.trim().length === 0) {
    end -= 1;
  }

  if (end - start < 1) {
    return null;
  }

  const headerLine = normalized[start] ?? "";
  const separatorLine = normalized[start + 1] ?? "";
  const headers = headerLine.includes("|") ? splitMarkdownTableCells(headerLine) : [];
  if (headers.length < 2 || !isMarkdownTableSeparatorLine(separatorLine, headers.length)) {
    return null;
  }

  const rows: string[][] = [];
  for (let i = start + 2; i <= end; i += 1) {
    const rowLine = normalized[i] ?? "";
    if (!rowLine.trim() || !rowLine.includes("|")) {
      break;
    }

    const rowCells = splitMarkdownTableCells(rowLine);
    if (rowCells.length < 2) {
      break;
    }

    rows.push(headers.map((_, columnIndex) => rowCells[columnIndex] ?? ""));
  }

  return { headers, rows };
}

function splitLineIntoLinkSegments(line: string): LinkLineSegment[] {
  const segments: LinkLineSegment[] = [];
  let cursor = 0;
  let punctuationCarry = "";

  for (const match of line.matchAll(inlineUrlTokenPattern)) {
    const matchedText = match[0];
    const startIndex = match.index ?? -1;
    if (!matchedText || startIndex < 0) {
      continue;
    }

    const beforeText = `${punctuationCarry}${line.slice(cursor, startIndex)}`.trim();
    punctuationCarry = "";
    if (beforeText) {
      segments.push({ kind: "paragraph", text: beforeText });
    }

    const cleanedUrl = matchedText.replace(/[),.;!?]+$/g, "");
    if (cleanedUrl) {
      segments.push({ kind: "link", url: cleanedUrl });
      punctuationCarry = matchedText.slice(cleanedUrl.length);
    } else {
      punctuationCarry = matchedText;
    }

    cursor = startIndex + matchedText.length;
  }

  const trailingText = `${punctuationCarry}${line.slice(cursor)}`.trim();
  if (trailingText) {
    segments.push({ kind: "paragraph", text: trailingText });
  }

  return segments;
}

function registerHighlightLanguages() {
  if (hasRegisteredHighlightLanguages) {
    return;
  }

  hljs.registerLanguage("plaintext", plaintextLanguage);
  hljs.registerLanguage("bash", bashLanguage);
  hljs.registerLanguage("css", cssLanguage);
  hljs.registerLanguage("go", goLanguage);
  hljs.registerLanguage("java", javaLanguage);
  hljs.registerLanguage("javascript", javascriptLanguage);
  hljs.registerLanguage("json", jsonLanguage);
  hljs.registerLanguage("markdown", markdownLanguage);
  hljs.registerLanguage("python", pythonLanguage);
  hljs.registerLanguage("rust", rustLanguage);
  hljs.registerLanguage("sql", sqlLanguage);
  hljs.registerLanguage("typescript", typescriptLanguage);
  hljs.registerLanguage("xml", xmlLanguage);
  hljs.registerLanguage("yaml", yamlLanguage);

  hasRegisteredHighlightLanguages = true;
}

function normalizeCodeLanguage(language?: string) {
  if (!language) {
    return undefined;
  }

  const compact = language.trim().toLowerCase();
  if (!compact) {
    return undefined;
  }

  return codeLanguageAliases[compact] ?? compact;
}

function formatCodeLanguageLabel(language?: string) {
  const normalized = normalizeCodeLanguage(language);
  if (!normalized) {
    return "Code";
  }

  const labels: Record<string, string> = {
    javascript: "JavaScript",
    typescript: "TypeScript",
    plaintext: "Plain text",
  };

  return labels[normalized] ?? normalized[0]!.toUpperCase() + normalized.slice(1);
}

function escapeHtml(raw: string) {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function highlightCode(text: string, language?: string) {
  registerHighlightLanguages();

  try {
    const normalizedLanguage = normalizeCodeLanguage(language);
    if (normalizedLanguage && hljs.getLanguage(normalizedLanguage)) {
      return hljs.highlight(text, { language: normalizedLanguage, ignoreIllegals: true }).value;
    }

    const auto = hljs.highlightAuto(text, [
      "typescript",
      "javascript",
      "python",
      "bash",
      "json",
      "sql",
      "xml",
      "css",
      "yaml",
      "markdown",
      "go",
      "rust",
      "java",
    ]);
    return auto.value;
  } catch {
    return escapeHtml(text);
  }
}

function parseAssistantContent(text: string): AssistantContentBlock[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: AssistantContentBlock[] = [];
  let paragraphLines: string[] = [];
  let activeList: WorkingListBlock | null = null;

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    blocks.push({
      id: `block-${blocks.length}`,
      kind: "paragraph",
      text: paragraphLines.join("\n"),
    });
    paragraphLines = [];
  };

  const flushList = () => {
    if (!activeList || activeList.items.length === 0) {
      activeList = null;
      return;
    }

    if (activeList.kind === "ordered-list") {
      blocks.push({
        id: `block-${blocks.length}`,
        kind: "ordered-list",
        items: activeList.items,
        start: activeList.start,
      });
    } else {
      blocks.push({
        id: `block-${blocks.length}`,
        kind: "unordered-list",
        items: activeList.items,
      });
    }

    activeList = null;
  };

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const rawLine = lines[lineIndex] ?? "";
    const line = rawLine.replace(/\t/g, "    ");
    const trimmed = line.trim();

    if (trimmed.length === 0) {
      flushParagraph();
      flushList();
      continue;
    }

    const codeFenceMatch = trimmed.match(fencedCodeLinePattern);
    if (codeFenceMatch) {
      flushParagraph();
      flushList();

      const language = codeFenceMatch[1]?.trim() || undefined;
      const codeLines: string[] = [];
      lineIndex += 1;

      while (lineIndex < lines.length) {
        const currentCodeLine = lines[lineIndex] ?? "";
        if (currentCodeLine.trim().startsWith("```")) {
          break;
        }

        codeLines.push(currentCodeLine.replace(/\t/g, "    "));
        lineIndex += 1;
      }

      const normalizedLanguage = language?.toLowerCase();
      const tableFromCodeFence = parseMarkdownTableFromLines(codeLines);
      if (
        tableFromCodeFence &&
        (!normalizedLanguage || normalizedLanguage === "md" || normalizedLanguage === "markdown")
      ) {
        blocks.push({
          id: `block-${blocks.length}`,
          kind: "table",
          headers: tableFromCodeFence.headers,
          rows: tableFromCodeFence.rows,
        });
        continue;
      }

      blocks.push({
        id: `block-${blocks.length}`,
        kind: "code",
        text: codeLines.join("\n"),
        language,
      });
      continue;
    }

    const headingMatch = trimmed.match(markdownHeadingLinePattern);
    if (headingMatch) {
      const headingMarker = headingMatch[1];
      const headingText = headingMatch[2]?.trim();
      if (headingMarker && headingText) {
        flushParagraph();
        flushList();
        blocks.push({
          id: `block-${blocks.length}`,
          kind: "heading",
          text: headingText,
          level: Math.min(headingMarker.length, 6),
        });
        continue;
      }
    }

    const nextRawLine = lineIndex + 1 < lines.length ? lines[lineIndex + 1] : null;
    const nextLine = nextRawLine ? nextRawLine.replace(/\t/g, "    ") : null;
    const headerCells = line.includes("|") ? splitMarkdownTableCells(line) : [];
    if (
      nextLine &&
      headerCells.length >= 2 &&
      headerCells.some((cell) => cell.length > 0) &&
      isMarkdownTableSeparatorLine(nextLine, headerCells.length)
    ) {
      flushParagraph();
      flushList();

      const rows: string[][] = [];
      lineIndex += 1;

      while (lineIndex + 1 < lines.length) {
        const bodyRawLine = lines[lineIndex + 1] ?? "";
        const bodyLine = bodyRawLine.replace(/\t/g, "    ");
        if (!bodyLine.trim() || !bodyLine.includes("|")) {
          break;
        }

        const rowCells = splitMarkdownTableCells(bodyLine);
        if (rowCells.length < 2) {
          break;
        }

        rows.push(headerCells.map((_, columnIndex) => rowCells[columnIndex] ?? ""));
        lineIndex += 1;
      }

      blocks.push({
        id: `block-${blocks.length}`,
        kind: "table",
        headers: headerCells,
        rows,
      });
      continue;
    }

    const orderedMatch = line.match(orderedListLinePattern);
    if (orderedMatch) {
      const startToken = orderedMatch[1];
      const listText = orderedMatch[2];
      if (!startToken || !listText) continue;

      flushParagraph();
      if (!activeList || activeList.kind !== "ordered-list") {
        flushList();
        activeList = {
          kind: "ordered-list",
          items: [],
          start: Number.parseInt(startToken, 10),
        };
      }
      activeList.items.push(listText.trim());
      continue;
    }

    const unorderedMatch = line.match(unorderedListLinePattern);
    if (unorderedMatch) {
      const listText = unorderedMatch[1];
      if (!listText) continue;

      flushParagraph();
      if (!activeList || activeList.kind !== "unordered-list") {
        flushList();
        activeList = {
          kind: "unordered-list",
          items: [],
        };
      }
      activeList.items.push(listText.trim());
      continue;
    }

    const continuationMatch = line.match(listContinuationLinePattern);
    if (continuationMatch && activeList && activeList.items.length > 0) {
      const continuation = continuationMatch[1]?.trim();
      if (continuation) {
        const lastItemIndex = activeList.items.length - 1;
        activeList.items[lastItemIndex] = `${activeList.items[lastItemIndex]} ${continuation}`;
      }
      continue;
    }

    const linkSegments = splitLineIntoLinkSegments(line);
    if (linkSegments.some((segment) => segment.kind === "link")) {
      flushParagraph();
      flushList();

      for (const segment of linkSegments) {
        if (segment.kind === "link") {
          blocks.push({
            id: `block-${blocks.length}`,
            kind: "link",
            url: segment.url,
          });
        } else {
          blocks.push({
            id: `block-${blocks.length}`,
            kind: "paragraph",
            text: segment.text,
          });
        }
      }
      continue;
    }

    flushList();
    paragraphLines.push(line);
  }

  flushParagraph();
  flushList();
  return blocks;
}

function renderAssistantInlineText(text: string, keyPrefix: string): ReactNode[] {
  const inlinePattern = /\*\*(.+?)\*\*|''(.+?)''|""(.+?)""|`([^`\n]+?)`|(https?:\/\/[^\s<>"'`]+)/g;
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let tokenIndex = 0;

  for (const match of text.matchAll(inlinePattern)) {
    const fullMatch = match[0];
    const start = match.index ?? -1;
    if (!fullMatch || start < 0) {
      continue;
    }

    if (start > cursor) {
      nodes.push(text.slice(cursor, start));
    }

    const strongText = match[1]?.trim();
    if (strongText) {
      nodes.push(
        <strong key={`${keyPrefix}-strong-${tokenIndex}`} className="assistant-inline-strong">
          {strongText}
        </strong>
      );
      cursor = start + fullMatch.length;
      tokenIndex += 1;
      continue;
    }

    const quoteText = match[2]?.trim();
    if (quoteText) {
      nodes.push(
        <em key={`${keyPrefix}-quote-${tokenIndex}`} className="assistant-inline-quote">
          {quoteText}
        </em>
      );
      cursor = start + fullMatch.length;
      tokenIndex += 1;
      continue;
    }

    const doubleQuoteText = match[3]?.trim();
    if (doubleQuoteText) {
      nodes.push(
        <em key={`${keyPrefix}-dquote-${tokenIndex}`} className="assistant-inline-quote">
          {doubleQuoteText}
        </em>
      );
      cursor = start + fullMatch.length;
      tokenIndex += 1;
      continue;
    }

    const inlineCodeText = match[4]?.trim();
    if (inlineCodeText) {
      nodes.push(
        <code key={`${keyPrefix}-code-${tokenIndex}`} className="assistant-inline-code">
          {inlineCodeText}
        </code>
      );
      cursor = start + fullMatch.length;
      tokenIndex += 1;
      continue;
    }

    const rawUrlText = match[5]?.trim();
    if (rawUrlText) {
      const cleanedUrl = rawUrlText.replace(/[),.;!?]+$/g, "");
      const trailingPunctuation = rawUrlText.slice(cleanedUrl.length);

      if (cleanedUrl) {
        nodes.push(
          <span key={`${keyPrefix}-url-${tokenIndex}`} className="assistant-inline-link-chip">
            <a
              href={cleanedUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="assistant-inline-link"
            >
              {cleanedUrl}
            </a>
            <button
              type="button"
              className="assistant-inline-link-copy"
              aria-label={`Copy URL ${cleanedUrl}`}
              title="Copy URL"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
                  return;
                }
                void navigator.clipboard.writeText(cleanedUrl).catch(() => {});
              }}
            >
              <Copy className="h-3 w-3" />
            </button>
          </span>
        );

        if (trailingPunctuation) {
          nodes.push(trailingPunctuation);
        }

        cursor = start + fullMatch.length;
        tokenIndex += 1;
        continue;
      }
    }
  }

  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }

  return nodes.length > 0 ? nodes : [text];
}

function AssistantUrlBlock({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      return;
    }

    void navigator.clipboard
      .writeText(url)
      .then(() => setCopied(true))
      .catch(() => {});
  }, [url]);

  useEffect(() => {
    if (!copied) {
      return;
    }

    const timerId = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timerId);
  }, [copied]);

  return (
    <div className="assistant-url-block">
      <a href={url} target="_blank" rel="noreferrer noopener" className="assistant-url-block-link">
        {url}
      </a>
      <button
        type="button"
        onClick={handleCopy}
        className="assistant-url-block-copy"
        aria-label={copied ? "URL copied" : `Copy URL ${url}`}
        title={copied ? "Copied" : "Copy URL"}
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      </button>
    </div>
  );
}

function AssistantCodeBlock({
  text,
  language,
}: {
  text: string;
  language?: string;
}) {
  const [copied, setCopied] = useState(false);
  const codeHtml = useMemo(() => highlightCode(text, language), [language, text]);
  const languageLabel = useMemo(() => formatCodeLanguageLabel(language), [language]);

  const handleCopy = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      return;
    }

    void navigator.clipboard
      .writeText(text)
      .then(() => setCopied(true))
      .catch(() => {});
  }, [text]);

  useEffect(() => {
    if (!copied) {
      return;
    }

    const timerId = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timerId);
  }, [copied]);

  return (
    <div className="kora-code-block w-full overflow-hidden rounded-xl border border-white/10 bg-[#111214]">
      <div className="flex items-center justify-between border-b border-white/10 bg-[#0d0f12] px-3 py-2">
        <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-white/58">{languageLabel}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="buttery-bounce inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] font-medium text-white/72 transition-colors hover:bg-white/[0.08] hover:text-white"
          aria-label={copied ? "Code copied" : "Copy code"}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="px-3 py-3 text-[13px] leading-[1.6]">
        <code
          className="hljs block w-full whitespace-pre-wrap break-words font-[ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,Liberation_Mono,Courier_New,monospace]"
          dangerouslySetInnerHTML={{
            __html: codeHtml,
          }}
        />
      </pre>
    </div>
  );
}

function SharedMessageItem({ message }: { message: SharedMessage }) {
  const isUser = message.role === "user";
  const assistantBlocks = useMemo(
    () => (isUser ? [] : parseAssistantContent(message.content)),
    [isUser, message.content]
  );

  return (
    <article className={cn("flex w-full", isUser ? "justify-end" : "justify-start")}>
      <div className={cn("group flex w-full max-w-[760px] flex-col", isUser ? "items-end" : "items-start")}>
        {isUser ? (
          <div className="max-w-[430px] rounded-2xl border border-white/10 bg-[#282A2C] px-4 py-2.5 text-[15px] font-medium leading-[1.45] text-white">
            <p className="whitespace-pre-wrap break-words">{message.content}</p>
          </div>
        ) : (
          <div className="w-full max-w-[760px]">
            <div className="w-full space-y-2.5 text-[16px] leading-[1.65] text-white/90">
              {assistantBlocks.map((block) => {
                if (block.kind === "paragraph") {
                  return (
                    <p key={block.id} className="whitespace-pre-wrap break-words">
                      {renderAssistantInlineText(block.text, `${block.id}-paragraph`)}
                    </p>
                  );
                }

                if (block.kind === "heading") {
                  return (
                    <h3
                      key={block.id}
                      className={cn(
                        "assistant-heading",
                        block.level <= 2 && "assistant-heading--lg",
                        block.level === 3 && "assistant-heading--md",
                        block.level >= 4 && "assistant-heading--sm"
                      )}
                    >
                      {renderAssistantInlineText(block.text, `${block.id}-heading`)}
                    </h3>
                  );
                }

                if (block.kind === "link") {
                  return <AssistantUrlBlock key={block.id} url={block.url} />;
                }

                if (block.kind === "ordered-list") {
                  return (
                    <ol
                      key={block.id}
                      start={block.start}
                      className="ml-5 list-decimal space-y-1.5 marker:font-medium marker:text-white/55"
                    >
                      {block.items.map((item, index) => (
                        <li key={`${block.id}-item-${index}`} className="pl-1">
                          {renderAssistantInlineText(item, `${block.id}-ordered-item-${index}`)}
                        </li>
                      ))}
                    </ol>
                  );
                }

                if (block.kind === "table") {
                  const minTableWidth = Math.max(520, block.headers.length * 148);
                  const isDenseTable = block.headers.length >= 6 || block.rows.length >= 14;
                  return (
                    <div
                      key={block.id}
                      className="w-full overflow-hidden rounded-2xl border border-white/12 bg-[linear-gradient(180deg,rgba(255,255,255,0.035),rgba(255,255,255,0.015))]"
                    >
                      <div className="no-scrollbar max-h-[23rem] overflow-auto">
                        <table
                          className={cn(
                            "w-full border-separate border-spacing-0 text-white/88",
                            isDenseTable ? "text-[12.5px] leading-[1.45]" : "text-[13.5px] leading-[1.5]"
                          )}
                          style={{ minWidth: `${minTableWidth}px` }}
                        >
                          <thead>
                            <tr>
                              {block.headers.map((header, index) => (
                                <th
                                  key={`${block.id}-header-${index}`}
                                  className="sticky top-0 z-10 border-b border-white/12 bg-[linear-gradient(180deg,rgba(20,20,20,0.98),rgba(16,16,16,0.93))] px-3 py-2.5 text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-white/72 backdrop-blur supports-[backdrop-filter]:bg-[#141414]/82"
                                >
                                  {renderAssistantInlineText(header, `${block.id}-header-${index}`)}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {block.rows.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={block.headers.length}
                                  className="border-b border-white/[0.06] px-3 py-3 text-center text-[12.5px] text-white/58"
                                >
                                  No data rows
                                </td>
                              </tr>
                            ) : (
                              block.rows.map((row, rowIndex) => (
                                <tr
                                  key={`${block.id}-row-${rowIndex}`}
                                  className={cn(
                                    "transition-colors hover:bg-white/[0.04]",
                                    rowIndex % 2 === 0 ? "bg-black/[0.08]" : "bg-white/[0.02]"
                                  )}
                                >
                                  {row.map((cell, cellIndex) => (
                                    <td
                                      key={`${block.id}-row-${rowIndex}-cell-${cellIndex}`}
                                      className={cn(
                                        "border-b border-white/[0.06] px-3 py-2.5 align-top whitespace-pre-wrap break-words text-white/86",
                                        cellIndex === 0 && "font-medium text-white/92",
                                        isDenseTable ? "max-w-[13rem]" : "max-w-[17rem]"
                                      )}
                                    >
                                      {renderAssistantInlineText(
                                        cell,
                                        `${block.id}-row-${rowIndex}-cell-${cellIndex}`
                                      )}
                                    </td>
                                  ))}
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                }

                if (block.kind === "code") {
                  return <AssistantCodeBlock key={block.id} text={block.text} language={block.language} />;
                }

                return (
                  <ul key={block.id} className="ml-5 list-disc space-y-1.5 marker:text-white/55">
                    {block.items.map((item, index) => (
                      <li key={`${block.id}-item-${index}`} className="pl-1">
                        {renderAssistantInlineText(item, `${block.id}-unordered-item-${index}`)}
                      </li>
                    ))}
                  </ul>
                );
              })}
            </div>
          </div>
        )}
        <p className="mt-1.5 px-1 text-[11px] text-white/45">{formatDateTime(message.createdAt)}</p>
      </div>
    </article>
  );
}

export default function SharedChatPage({ shareToken }: { shareToken: string }) {
  const [isLoading, setIsLoading] = useState(true);
  const [isCopied, setIsCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<SharedChatPayload | null>(null);

  const expiresLabel = useMemo(() => {
    if (!payload) {
      return "";
    }
    if (payload.share.expiresAt === null) {
      return "Never";
    }
    return formatDateTime(payload.share.expiresAt);
  }, [payload]);

  useEffect(() => {
    let isMounted = true;

    fetch(`/api/chat/shared/${encodeURIComponent(shareToken)}`, { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as
          | (SharedChatPayload & { error?: string })
          | null;
        if (!response.ok) {
          throw new Error(data?.error ?? "Unable to load this shared chat.");
        }
        if (!isMounted) {
          return;
        }
        setPayload(data as SharedChatPayload);
      })
      .catch((fetchError: unknown) => {
        if (!isMounted) {
          return;
        }
        setError(fetchError instanceof Error ? fetchError.message : "Unable to load this shared chat.");
      })
      .finally(() => {
        if (!isMounted) {
          return;
        }
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [shareToken]);

  const handleCopyCurrentLink = async () => {
    if (!navigator.clipboard?.writeText) {
      return;
    }
    await navigator.clipboard.writeText(window.location.href);
    setIsCopied(true);
    window.setTimeout(() => setIsCopied(false), 1800);
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#090909] text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_0%_0%,rgba(255,255,255,0.08),transparent_40%),radial-gradient(circle_at_95%_5%,rgba(245,177,137,0.18),transparent_45%),radial-gradient(circle_at_50%_120%,rgba(255,255,255,0.04),transparent_40%)]" />
      <div className="relative mx-auto flex min-h-screen w-full max-w-[960px] flex-col px-4 py-8 sm:px-6 sm:py-10">
        <header className="mb-6 rounded-2xl border border-white/10 bg-[#121214]/85 p-4 backdrop-blur-xl sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1.5">
              <p className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/70">
                <ShieldCheck className="h-3.5 w-3.5 text-[#f1b08a]" />
                Read Only Share
              </p>
              <h1 className="text-[21px] font-semibold tracking-[-0.01em] text-white sm:text-[24px]">
                {payload?.thread.title ?? "Shared Kora Chat"}
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyCurrentLink()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-[12px] font-medium text-white/85 transition-colors hover:bg-white/[0.08]"
              >
                {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {isCopied ? "Copied" : "Copy Link"}
              </button>
              <Link
                href="/chat"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-[12px] font-medium text-white/85 transition-colors hover:bg-white/[0.08]"
              >
                Open Kora
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
          {payload && (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-[12px] text-white/60">
              <span>Shared: {formatDateTime(payload.share.createdAt)}</span>
              <span className="inline-flex items-center gap-1.5">
                <Clock4 className="h-3.5 w-3.5 text-white/60" />
                Expires: {expiresLabel}
              </span>
            </div>
          )}
        </header>

        <section className="flex-1 rounded-2xl border border-white/10 bg-[#121214]/70 p-4 backdrop-blur-xl sm:p-5">
          {isLoading && (
            <div className="flex h-full min-h-[280px] items-center justify-center text-sm text-white/62">
              Loading shared chat...
            </div>
          )}

          {!isLoading && error && (
            <div className="flex h-full min-h-[280px] flex-col items-center justify-center gap-3 text-center">
              <p className="max-w-[420px] text-sm text-red-200/90">{error}</p>
              <Link
                href="/chat"
                className="inline-flex cursor-pointer items-center rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-[12px] font-medium text-white/85 transition-colors hover:bg-white/[0.08]"
              >
                Go to Kora
              </Link>
            </div>
          )}

          {!isLoading && !error && payload && (
            <div className="mx-auto w-full max-w-[760px] space-y-3">
              {payload.messages.length === 0 && (
                <p className="rounded-xl border border-white/10 bg-[#0f0f10] px-3.5 py-3 text-sm text-white/60">
                  This shared chat does not have visible messages yet.
                </p>
              )}

              {payload.messages.map((message) => {
                return <SharedMessageItem key={message.id} message={message} />;
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
