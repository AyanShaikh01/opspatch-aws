import { History, Moon, Sun, Terminal } from "lucide-react";

const AWS_PIPELINE_STEPS = ["S3", "Lambda", "Bedrock", "DynamoDB"];

export default function Header({
  incidentCount,
  onOpenHistory,
  theme = "dark",
  onToggleTheme,
}) {
  const isDark = theme === "dark";

  return (
    <header className="sticky top-0 z-40 border-b border-edge bg-header-bg backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent-edge bg-accent-soft">
            <Terminal className="h-5 w-5 text-accent" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-ink">
                OpsPatch
              </h1>
              <span className="hidden rounded-full border border-accent-edge bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-ink sm:inline-block">
                AWS Serverless
              </span>
            </div>
            <p className="truncate text-xs text-muted">
              Serverless DevOps Triage Agent
            </p>
          </div>
        </div>

        {/* Center AWS Pipeline Pills */}
        <div
          className="hidden items-center gap-1.5 rounded-full border border-edge bg-surface px-3 py-1.5 lg:flex"
          aria-label="AWS serverless pipeline services"
        >
          {AWS_PIPELINE_STEPS.map((service, idx) => (
            <div key={service} className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-diff-add-edge" />
              <span className="font-mono text-xs font-medium text-ink">
                {service}
              </span>
              {idx < AWS_PIPELINE_STEPS.length - 1 && (
                <span className="text-muted" aria-hidden="true">
                  →
                </span>
              )}
            </div>
          ))}
        </div>

        {/* Right Controls: Theme Toggle + Past Incidents */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={(e) => onToggleTheme?.(e)}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-edge bg-surface px-2.5 text-xs font-medium text-ink transition-[background-color,color,border-color,transform] duration-150 hover:border-accent-strong hover:bg-elevated focus:outline-none focus:ring-2 focus:ring-accent-strong/40 active:scale-95 sm:px-3"
          >
            <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
              <Sun
                aria-hidden="true"
                className={`absolute h-4 w-4 text-accent transition-[transform,opacity] duration-300 ease-out ${
                  isDark
                    ? "rotate-0 scale-100 opacity-100"
                    : "rotate-90 scale-0 opacity-0"
                }`}
              />
              <Moon
                aria-hidden="true"
                className={`absolute h-4 w-4 text-accent-strong transition-[transform,opacity] duration-300 ease-out ${
                  isDark
                    ? "-rotate-90 scale-0 opacity-0"
                    : "rotate-0 scale-100 opacity-100"
                }`}
              />
            </span>
            <span className="hidden sm:inline">{isDark ? "Light" : "Dark"}</span>
          </button>

          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-edge bg-surface px-3 text-sm font-medium text-ink hover:border-accent-strong hover:bg-elevated focus:outline-none focus:ring-2 focus:ring-accent-strong/40 sm:px-3.5"
          >
            <History className="h-4 w-4 text-accent-strong" />
            <span className="hidden sm:inline">Past Incidents</span>
            <span className="rounded-full bg-accent-strong px-2 py-0.5 font-mono text-xs font-semibold text-accent-strong-ink">
              {incidentCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
