"use client";

interface CodeMathPanelProps {
  title: string;
  content: string;
  caption?: string;
}

export function CodeMathPanel({ title, content, caption }: CodeMathPanelProps) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--inset)] overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-1.5">
        <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
          {title}
        </span>
        {caption ? (
          <span className="font-mono text-[11px] text-[var(--ink-muted)]">{caption}</span>
        ) : null}
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-[var(--ink)] whitespace-pre-wrap break-words">
        {content}
      </pre>
    </div>
  );
}
