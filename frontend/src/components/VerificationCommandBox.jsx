import { useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";

export default function VerificationCommandBox({ command }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(command || "");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const el = document.createElement("textarea");
      el.value = command || "";
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <section
      aria-label="CLI verification command"
      className="rounded-xl border border-diff-add-edge/40 bg-surface p-4 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-diff-add-ink" />
          <h3 className="text-sm font-semibold text-ink">
            CLI Verification Command
          </h3>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-accent-strong/40 ${
            copied
              ? "border-diff-add-edge/50 bg-diff-add text-diff-add-ink"
              : "border-edge bg-elevated text-ink hover:border-accent-strong"
          }`}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>Copied!</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-diff-add-ink" />
              <span>Copy Command</span>
            </>
          )}
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-edge-subtle bg-code px-4 py-3">
        <code className="block whitespace-pre font-mono text-sm text-diff-add-ink">
          <span className="select-none text-muted">$ </span>
          {command}
        </code>
      </div>
    </section>
  );
}
