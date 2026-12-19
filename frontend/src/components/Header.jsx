import { History, Terminal } from "lucide-react";

const AWS_PIPELINE_STEPS = ["S3", "Lambda", "Bedrock", "DynamoDB"];

export default function Header({ incidentCount, onOpenHistory }) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/15 shadow-lg shadow-cyan-500/10">
            <Terminal className="h-5 w-5 text-cyan-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-slate-100">
                OpsPatch
              </h1>
              <span className="hidden rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-cyan-300 sm:inline-block">
                AWS Serverless
              </span>
            </div>
            <p className="truncate text-xs text-slate-400">
              Serverless DevOps Triage Agent
            </p>
          </div>
        </div>

        {/* Center AWS Pipeline Pills */}
        <div
          className="hidden items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/90 px-3 py-1.5 lg:flex"
          aria-label="AWS serverless pipeline services"
        >
          {AWS_PIPELINE_STEPS.map((service, idx) => (
            <div key={service} className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span className="font-mono text-xs font-medium text-slate-300">
                {service}
              </span>
              {idx < AWS_PIPELINE_STEPS.length - 1 && (
                <span className="text-slate-600" aria-hidden="true">
                  →
                </span>
              )}
            </div>
          ))}
        </div>

        {/* Past Incidents Trigger */}
        <button
          type="button"
          onClick={onOpenHistory}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:border-cyan-500/50 hover:bg-slate-800 hover:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
        >
          <History className="h-4 w-4 text-cyan-400" />
          <span className="hidden sm:inline">Past Incidents</span>
          <span className="rounded-full border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-xs text-cyan-300">
            {incidentCount}
          </span>
        </button>
      </div>
    </header>
  );
}
