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
    classes: "bg-rose-500/15 text-rose-400 border-rose-500/30",
    Icon: ShieldAlert,
  },
  warning: {
    label: "WARNING",
    classes: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    Icon: AlertTriangle,
  },
  info: {
    label: "INFO",
    classes: "bg-sky-500/15 text-sky-300 border-sky-500/30",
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
      className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/90"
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
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-1 font-mono text-xs text-slate-300">
              <FileCode2 className="h-3.5 w-3.5 text-cyan-400" />
              {report.inputType}
            </span>
          )}

          {report.filename && (
            <span className="font-mono text-xs text-slate-400">
              {report.filename}
            </span>
          )}
        </div>

        <h2 className="mt-3 text-lg font-semibold leading-snug text-slate-100 sm:text-xl">
          {report.summary}
        </h2>
      </div>

      {/* AWS Proof Metadata Strip */}
      <div className="grid grid-cols-1 gap-x-6 gap-y-2 border-t border-slate-800 bg-[#0B1120] px-5 py-3 font-mono text-xs text-slate-400 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <Hash className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
          <span className="shrink-0 text-slate-500">Incident ID:</span>
          <span className="truncate text-slate-200" title={report.incidentId}>
            {report.incidentId}
          </span>
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <Database className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span className="shrink-0 text-slate-500">S3 Archive:</span>
          <span className="truncate text-slate-200" title={report.s3Key}>
            {report.s3Key}
          </span>
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <Cpu className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
          <span className="shrink-0 text-slate-500">Model:</span>
          <span className="truncate text-slate-200" title={report.modelUsed}>
            {report.modelUsed}
          </span>
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <Clock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="shrink-0 text-slate-500">Timestamp:</span>
          <span className="truncate text-slate-200">
            {formatTimestamp(report.timestamp)}
          </span>
        </div>
      </div>
    </section>
  );
}
