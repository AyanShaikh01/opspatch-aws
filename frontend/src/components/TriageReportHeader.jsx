import {
  AlertTriangle,
  Clock,
  Cpu,
  Database,
  FileCode2,
  Hash,
  Info,
  ShieldAlert,
} from "lucide-react";

const SEVERITY_CONFIG = {
  critical: {
    label: "CRITICAL",
    classes: "bg-sev-critical text-sev-critical-ink border-sev-critical-edge",
    Icon: ShieldAlert,
  },
  warning: {
    label: "WARNING",
    classes: "bg-sev-warning text-sev-warning-ink border-sev-warning-edge",
    Icon: AlertTriangle,
  },
  info: {
    label: "INFO",
    classes: "bg-sev-info text-sev-info-ink border-sev-info-edge",
    Icon: Info,
  },
};

function formatTimestamp(isoString) {
  if (!isoString) return "Unknown";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  });
}

export default function TriageReportHeader({ report }) {
  const severityKey = String(report.severity || "warning").toLowerCase();
  const severity = SEVERITY_CONFIG[severityKey] || SEVERITY_CONFIG.warning;
  const SeverityIcon = severity.Icon;

  return (
    <section
      aria-label="Triage report summary"
      className="overflow-hidden rounded-xl border border-edge bg-surface"
    >
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold tracking-wider ${severity.classes}`}
          >
            <SeverityIcon className="h-3.5 w-3.5" />
            {severity.label}
          </span>

          {report.inputType && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-edge bg-elevated px-2.5 py-1 font-mono text-xs text-ink">
              <FileCode2 className="h-3.5 w-3.5 text-ink" />
              {report.inputType}
            </span>
          )}

          {report.modelUsed && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-model-edge bg-model-bg px-2.5 py-1 font-mono text-xs font-medium text-model-ink"
              title={report.modelUsed}
            >
              <Cpu className="h-3.5 w-3.5 shrink-0" />
              <span className="max-w-[260px] truncate">{report.modelUsed}</span>
            </span>
          )}

          {report.filename && (
            <span className="font-mono text-xs text-muted">
              {report.filename}
            </span>
          )}
        </div>

        <h2 className="mt-3 text-lg font-semibold leading-snug text-ink sm:text-xl">
          {report.summary}
        </h2>
      </div>

      {/* AWS Proof Metadata Strip */}
      <div className="grid grid-cols-1 gap-x-6 gap-y-2 border-t border-edge-subtle bg-code px-5 py-3 font-mono text-xs text-muted sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <Hash className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="shrink-0 text-muted">Incident ID:</span>
          <span className="truncate text-ink" title={report.incidentId}>
            {report.incidentId}
          </span>
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <Database className="h-3.5 w-3.5 shrink-0 text-diff-add-ink" />
          <span className="shrink-0 text-muted">S3 Archive:</span>
          <span className="truncate text-ink" title={report.s3Key}>
            {report.s3Key}
          </span>
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <Cpu className="h-3.5 w-3.5 shrink-0 text-accent-strong" />
          <span className="shrink-0 text-muted">Model:</span>
          <span className="truncate text-ink" title={report.modelUsed}>
            {report.modelUsed}
          </span>
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <Clock className="h-3.5 w-3.5 shrink-0 text-sev-warning-ink" />
          <span className="shrink-0 text-muted">Timestamp:</span>
          <span className="truncate text-ink">
            {formatTimestamp(report.timestamp)}
          </span>
        </div>
      </div>
    </section>
  );
}
