import { Bug, CheckCircle2 } from "lucide-react";

export default function BugBreakdownList({ bugs = [] }) {
  const safeBugs = Array.isArray(bugs) ? bugs : [];

  return (
    <section
      aria-label="Root-cause breakdown"
      className="rounded-xl border border-edge bg-surface p-5 sm:p-6"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Bug className="h-5 w-5 text-sev-critical-ink" />
          <h3 className="text-base font-semibold text-ink">
            Root-Cause Breakdown
          </h3>
          <span className="rounded-full bg-accent-strong px-2.5 py-0.5 font-mono text-xs font-semibold text-accent-strong-ink">
            {safeBugs.length}
          </span>
        </div>
      </div>

      <div className="space-y-3">
        {safeBugs.map((bug, idx) => (
          <article
            key={`${bug.line}-${idx}`}
            className="rounded-lg border border-edge-subtle bg-code p-4"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <span className="inline-flex w-fit shrink-0 items-center rounded-md border border-accent-edge bg-accent-soft px-2.5 py-1 font-mono text-xs font-semibold text-ink">
                Line {bug.line ?? "N/A"}
              </span>

              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-sm font-medium leading-relaxed text-ink">
                  {bug.issue}
                </p>
                <div className="flex items-start gap-2 rounded-lg border border-diff-add-edge/40 bg-diff-add px-3 py-2 text-sm leading-relaxed text-diff-add-ink">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-diff-add-ink" />
                  <p>
                    <span className="font-semibold">Fix: </span>
                    {bug.fix}
                  </p>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
