"use client";

import { Copy, Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/Button";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function copyText() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <Button type="button" variant="secondary" onClick={copyText}>
      <Copy size={17} aria-hidden="true" />
      {copied ? "コピーしました" : label}
    </Button>
  );
}

export function MarkdownDownloadButton({ markdown, fileName }: { markdown: string; fileName: string }) {
  function downloadMarkdown() {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Button type="button" variant="secondary" onClick={downloadMarkdown}>
      <Download size={17} aria-hidden="true" />
      Markdown保存
    </Button>
  );
}
