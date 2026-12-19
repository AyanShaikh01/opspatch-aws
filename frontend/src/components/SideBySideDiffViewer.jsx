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
      className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/90"
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <GitCompareArrows className="h-5 w-5 text-cyan-400" />
            <h3 className="text-base font-semibold text-slate-100">
              Side-by-Side Patch Diff
            </h3>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-xs">
            <span className="rounded border border-rose-500/30 bg-rose-500/15 px-2 py-0.5 text-rose-300">
              -{removedCount} removed
            </span>
            <span className="rounded border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
              +{addedCount} added
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCopyPatched}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-cyan-500/50 ${
            copied
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
              : "border-slate-700 bg-slate-950 text-slate-200 hover:border-cyan-500/50 hover:text-white"
          }`}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>Copied!</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-cyan-400" />
              <span>Copy Patched Config</span>
            </>
          )}
        </button>
      </div>

      {/* Synchronized Split Panes */}
      <div className="grid grid-cols-1 divide-y divide-slate-800 bg-[#0B1120] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        {/* Left Pane: Original */}
        <div className="min-w-0">
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/70 px-4 py-2 font-mono text-xs">
            <span className="truncate text-rose-300">
              Original ({filename || "input.txt"})
            </span>
            <span className="text-slate-500">Before</span>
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
                      ? "border-l-2 border-rose-500 bg-rose-500/15 text-rose-200"
                      : isEmpty
                        ? "border-l-2 border-transparent bg-slate-950/40 text-slate-600"
                        : "border-l-2 border-transparent text-slate-300"
                  }`}
                >
                  <span className="w-11 shrink-0 select-none px-2.5 text-right text-xs leading-6 text-slate-500">
                    {row.leftNum ?? ""}
                  </span>
                  <span className="w-5 shrink-0 select-none text-center text-xs leading-6 text-rose-400">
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
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/70 px-4 py-2 font-mono text-xs">
            <span className="truncate text-emerald-300">
              Patched Config (Ready to Deploy)
            </span>
            <span className="text-slate-500">After</span>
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
                      ? "border-l-2 border-emerald-500 bg-emerald-500/15 text-emerald-200"
                      : isEmpty
                        ? "border-l-2 border-transparent bg-slate-950/40 text-slate-600"
                        : "border-l-2 border-transparent text-slate-300"
                  }`}
                >
                  <span className="w-11 shrink-0 select-none px-2.5 text-right text-xs leading-6 text-slate-500">
                    {row.rightNum ?? ""}
                  </span>
                  <span className="w-5 shrink-0 select-none text-center text-xs leading-6 text-emerald-400">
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
