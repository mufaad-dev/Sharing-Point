"use client";

import { Check, Copy } from "lucide-react";
import { memo, useEffect, useState } from "react";
import { copyText } from "@/lib/copy";
import { languageLabel } from "@/lib/languages";

export const CodeBlock = memo(function CodeBlock({ code, language }: { code: string; language: string | null }) {
  const [html, setHtml] = useState<{ value: string; language?: string }>();
  const [copied, setCopied] = useState(false);

  // The highlighter is only fetched once someone shares code. Until then the code shows plain.
  useEffect(() => {
    let cancelled = false;
    if (language === "plaintext") return;
    import("highlight.js/lib/common").then(({ default: hljs }) => {
      if (cancelled) return;
      const known = language && hljs.getLanguage(language) ? language : null;
      // Its output is escaped, so it's safe to insert. Guessing is slow on very long code, so skip it there.
      if (known) setHtml(hljs.highlight(code, { language: known }));
      else if (code.length < 20_000) setHtml(hljs.highlightAuto(code));
    });
    return () => {
      cancelled = true;
    };
  }, [code, language]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2_000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <figure className="w-full overflow-hidden rounded-xl border border-line bg-code">
      <figcaption className="flex items-center justify-between border-b border-line py-1 pr-1 pl-4 text-sm text-muted">
        <span className="translate-y-px">{languageLabel(language ?? html?.language)}</span>
        <button
          type="button"
          className="flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-semibold hover:bg-raised hover:text-text"
          onClick={async () => setCopied(await copyText(code))}
        >
          {copied ? <Check className="size-4 text-ok" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          <span className="translate-y-px">{copied ? "Copied" : "Copy"}</span>
        </button>
      </figcaption>
      <pre className="max-h-[28rem] overflow-auto px-4 py-3 font-mono text-[0.875rem] leading-relaxed" tabIndex={0}>
        {html ? <code dangerouslySetInnerHTML={{ __html: html.value }} /> : <code>{code}</code>}
      </pre>
    </figure>
  );
});
