import { useEffect } from "react";
import {
  AlertCircle,
  Clock,
  Database,
  History,
  RefreshCw,
  X,
} from "lucide-react";

const SEVERITY_BADGE = {
  critical: "bg-sev-critical text-sev-critical-ink border-sev-critical-edge",
  warning: "bg-sev-warning text-sev-warning-ink border-sev-warning-edge",
  info: "bg-sev-info text-sev-info-ink border-sev-info-edge",
};

function formatRelativeTime(isoString) {
  if (!isoString) return "Unknown time";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec >= 0 && diffSec < 60) return "Just now";
  if (diffSec >= 60 && diffSec < 3600) {
    return `${Math.floor(diffSec / 60)}m ago`;
  }
  if (diffSec >= 3600 && diffSec < 86400) {
    return `${Math.floor(diffSec / 3600)}h ago`;
  }
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function PastIncidentsDrawer({
  isOpen,
  onClose,
  incidents,
  activeIncidentId,
  isLoading,
  error,
  onRefresh,
  onSelectIncident,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Past Incidents from DynamoDB"
    >
      {/* Clickable Backdrop */}
      <div
        className="fixed inset-0 bg-backdrop backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-edge bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-edge-subtle bg-surface px-5 py-4">
          <div className="flex items-center gap-2.5">
            <History className="h-5 w-5 text-accent" />
            <div>
              <h2 className="text-sm font-semibold text-ink">
                Past Incidents (DynamoDB)
              </h2>
              <p className="text-xs text-muted">
                {incidents.length} stored report
                {incidents.length === 1 ? "" : "s"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              title="Refresh incidents from DynamoDB"
              aria-label="Refresh incidents from DynamoDB"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-edge bg-elevated text-ink hover:border-accent-strong focus:outline-none focus:ring-2 focus:ring-accent-strong/40 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${isLoading ? "animate-spin text-accent" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close drawer"
              aria-label="Close drawer"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-edge bg-elevated text-ink hover:border-accent-strong focus:outline-none focus:ring-2 focus:ring-accent-strong/40"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {error && (
            <div className="mb-3 flex items-start gap-2.5 rounded-lg border border-sev-critical-edge bg-sev-critical p-3 text-xs text-sev-critical-ink">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <p>{error}</p>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="font-semibold underline hover:opacity-80"
                >
                  Retry fetch
                </button>
              </div>
            </div>
          )}

          {isLoading && incidents.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-center text-sm text-muted">
              <RefreshCw className="h-6 w-6 animate-spin text-accent" />
              <p>Loading incidents from DynamoDB...</p>
            </div>
          ) : incidents.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-edge bg-code px-6 py-14 text-center">
              <Database className="mb-3 h-8 w-8 text-muted" />
              <p className="text-sm leading-relaxed text-muted">
                No incidents recorded yet. Click a sample preset and run your
                first AWS triage.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {incidents.map((incident) => {
                const severityKey = String(
                  incident.severity || "warning"
                ).toLowerCase();
                const badgeClass =
                  SEVERITY_BADGE[severityKey] || SEVERITY_BADGE.warning;
                const isSelected = incident.incidentId === activeIncidentId;

                return (
                  <button
                    key={incident.incidentId}
                    type="button"
                    onClick={() => onSelectIncident(incident)}
                    className={`group w-full rounded-xl border p-3.5 text-left focus:outline-none focus:ring-2 focus:ring-accent-strong/40 ${
                      isSelected
                        ? "border-accent bg-accent-soft ring-1 ring-accent"
                        : "border-edge-subtle bg-code hover:border-accent-strong hover:bg-elevated"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${badgeClass}`}
                      >
                        {severityKey}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted group-hover:text-ink">
                        <Clock className="h-3 w-3" />
                        {formatRelativeTime(incident.timestamp)}
                      </span>
                    </div>

                    <p className="mt-2 truncate font-mono text-sm font-semibold text-ink">
                      {incident.filename || "input.txt"}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted group-hover:text-ink">
                      {incident.summary}
                    </p>

                    {incident.s3Key && (
                      <p className="mt-2 truncate font-mono text-[11px] text-muted group-hover:text-ink">
                        {incident.s3Key}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
