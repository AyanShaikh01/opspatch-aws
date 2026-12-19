import { Bug, CheckCircle2 } from "lucide-react";

export default function BugBreakdownList({ bugs = [] }) {
  const safeBugs = Array.isArray(bugs) ? bugs : [];

  return (
    <section
      aria-label="Root-cause breakdown"
      className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 sm:p-6"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Bug className="h-5 w-5 text-rose-400" />
          <h3 className="text-base font-semibold text-slate-100">
            Root-Cause Breakdown
          </h3>
          <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 font-mono text-xs text-cyan-300">
            {safeBugs.length}
          </span>
        </div>
      </div>

      <div className="space-y-3">
        {safeBugs.map((bug, idx) => (
          <article
            key={`${bug.line}-${idx}`}
            className="rounded-lg border border-slate-800 bg-[#0B1120] p-4"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <span className="inline-flex w-fit shrink-0 items-center rounded-md border border-cyan-500/30 bg-cyan-500/15 px-2.5 py-1 font-mono text-xs font-medium text-cyan-300">
                Line {bug.line ?? "N/A"}
              </span>

              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-sm font-medium leading-relaxed text-slate-100">
                  {bug.issue}
                </p>
                <div className="flex items-start gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-sm leading-relaxed text-slate-300">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <p>
                    <span className="font-semibold text-emerald-400">Fix: </span>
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
