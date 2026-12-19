import { useMemo, useState } from "react";
import { Check, Copy, GitCompareArrows } from "lucide-react";
import { computeSideBySideDiff } from "../utils/lineDiff";

export default function SideBySideDiffViewer({
  filename,
  originalConfig,
  patchedConfig,
}) {
  const [copied, setCopied] = useState(false);

  const { rows, removedCount, addedCount } = useMemo(() => {
    const diffRows = computeSideBySideDiff(originalConfig, patchedConfig);
    let removed = 0;
    let added = 0;
    for (const row of diffRows) {
      if (row.type === "removed") removed++;
      if (row.type === "added") added++;
    }
    return { rows: diffRows, removedCount: removed, addedCount: added };
  }, [originalConfig, patchedConfig]);

  async function handleCopyPatched() {
    try {
      await navigator.clipboard.writeText(patchedConfig || "");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for restricted clipboard contexts
      const el = document.createElement("textarea");
      el.value = patchedConfig || "";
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
      aria-label="Side-by-side patch diff"
      className="overflow-hidden rounded-xl border border-edge bg-surface"
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge-subtle bg-surface px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <GitCompareArrows className="h-5 w-5 text-accent" />
            <h3 className="text-base font-semibold text-ink">
              Side-by-Side Patch Diff
            </h3>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-xs">
            <span className="rounded border border-sev-critical-edge bg-diff-del px-2 py-0.5 text-diff-del-ink">
              -{removedCount} removed
            </span>
            <span className="rounded border border-diff-add-edge/40 bg-diff-add px-2 py-0.5 text-diff-add-ink">
              +{addedCount} added
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCopyPatched}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-accent-strong/40 ${
            copied
              ? "border-diff-add-edge/50 bg-diff-add text-diff-add-ink"
              : "border-transparent bg-accent-strong text-accent-strong-ink hover:opacity-90"
          }`}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>Copied!</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy Patched Config</span>
            </>
          )}
        </button>
      </div>

      {/* Synchronized Split Panes */}
      <div className="grid grid-cols-1 divide-y divide-edge-subtle bg-code lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        {/* Left Pane: Original */}
        <div className="min-w-0">
          <div className="flex items-center justify-between border-b border-edge-subtle bg-surface/60 px-4 py-2 font-mono text-xs">
            <span className="truncate font-medium text-diff-del-ink">
              Original ({filename || "input.txt"})
            </span>
            <span className="text-muted">Before</span>
          </div>
          <div className="overflow-x-auto font-mono text-sm leading-6">
            {rows.map((row, idx) => {
              const isRemoved = row.type === "removed";
              const isEmpty = row.leftNum === null;
              return (
                <div
                  key={`left-${idx}`}
                  className={`flex min-w-max ${
                    isRemoved
                      ? "border-l-2 border-diff-del-edge bg-diff-del text-diff-del-ink"
                      : isEmpty
                        ? "border-l-2 border-transparent bg-diff-empty text-muted"
                        : "border-l-2 border-transparent text-ink"
                  }`}
                >
                  <span
                    className={`w-11 shrink-0 select-none px-2.5 text-right text-xs leading-6 ${
                      isRemoved ? "text-diff-del-ink/85" : "text-muted"
                    }`}
                  >
                    {row.leftNum ?? ""}
                  </span>
                  <span className="w-5 shrink-0 select-none text-center text-xs leading-6 text-diff-del-ink">
                    {isRemoved ? "-" : ""}
                  </span>
                  <pre className="pr-4 whitespace-pre">{row.leftText || " "}</pre>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Pane: Patched */}
        <div className="min-w-0">
          <div className="flex items-center justify-between border-b border-edge-subtle bg-surface/60 px-4 py-2 font-mono text-xs">
            <span className="truncate font-medium text-diff-add-ink">
              Patched Config (Ready to Deploy)
            </span>
            <span className="text-muted">After</span>
          </div>
          <div className="overflow-x-auto font-mono text-sm leading-6">
            {rows.map((row, idx) => {
              const isAdded = row.type === "added";
              const isEmpty = row.rightNum === null;
              return (
                <div
                  key={`right-${idx}`}
                  className={`flex min-w-max ${
                    isAdded
                      ? "border-l-2 border-diff-add-edge bg-diff-add text-diff-add-ink"
                      : isEmpty
                        ? "border-l-2 border-transparent bg-diff-empty text-muted"
                        : "border-l-2 border-transparent text-ink"
                  }`}
                >
                  <span
                    className={`w-11 shrink-0 select-none px-2.5 text-right text-xs leading-6 ${
                      isAdded ? "text-diff-add-ink/85" : "text-muted"
                    }`}
                  >
                    {row.rightNum ?? ""}
                  </span>
                  <span className="w-5 shrink-0 select-none text-center text-xs leading-6 text-diff-add-ink">
                    {isAdded ? "+" : ""}
                  </span>
                  <pre className="pr-4 whitespace-pre">{row.rightText || " "}</pre>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
