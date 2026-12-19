import { useRef, useState } from "react";
import {
  FileCode2,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";

const MAX_CHARS = 50_000;

export default function ConfigInputPanel({
  filename,
  onFilenameChange,
  inputType,
  onInputTypeChange,
  content,
  onContentChange,
  onAnalyze,
  onClear,
  isLoading,
  editorRef,
}) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const isOverLimit = content.length > MAX_CHARS;
  const canAnalyze = !isLoading && Boolean(content.trim()) && !isOverLimit;

  function inferInputTypeFromFilename(name) {
    const lower = String(name || "").toLowerCase();
    if (lower.includes("dockerfile")) return "dockerfile";
    if (lower.endsWith(".yaml") || lower.endsWith(".yml")) {
      return "kubernetes-yaml";
    }
    if (lower.endsWith(".log")) return "crash-log";
    return "auto";
  }

  function handleFileRead(file) {
    if (!file) return;
    setUploadError("");
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = typeof e.target?.result === "string" ? e.target.result : "";
      if (text.length > MAX_CHARS) {
        setUploadError(
          `File "${file.name}" exceeds the ${MAX_CHARS.toLocaleString()} character limit.`
        );
      }
      onFilenameChange(file.name);
      onInputTypeChange(inferInputTypeFromFilename(file.name));
      onContentChange(text);
    };
    reader.onerror = () => {
      setUploadError("Could not read the selected file. Please try again.");
    };
    reader.readAsText(file);
  }

  function handleFileInputChange(e) {
    const file = e.target.files?.[0];
    handleFileRead(file);
    e.target.value = "";
  }

  function handleDrop(e) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    handleFileRead(file);
  }

  return (
    <section
      ref={editorRef}
      aria-label="Configuration and log editor"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`overflow-hidden rounded-xl border bg-surface ${
        isDragging ? "border-accent ring-2 ring-accent/40" : "border-edge"
      }`}
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge-subtle bg-surface px-4 py-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
          <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-edge bg-code px-3 py-1.5 focus-within:border-accent-strong focus-within:ring-2 focus-within:ring-accent-strong/30">
            <FileCode2 className="h-4 w-4 shrink-0 text-accent" />
            <input
              type="text"
              value={filename}
              onChange={(e) => onFilenameChange(e.target.value)}
              placeholder="Dockerfile, deployment.yaml, or crash.log"
              aria-label="Filename"
              className="w-full min-w-0 bg-transparent font-mono text-sm text-ink placeholder:text-muted focus:outline-none"
            />
          </div>

          <select
            value={inputType}
            onChange={(e) => onInputTypeChange(e.target.value)}
            aria-label="Input type hint"
            className="rounded-lg border border-edge bg-code px-3 py-1.5 text-xs font-medium text-ink focus:border-accent-strong focus:outline-none focus:ring-2 focus:ring-accent-strong/30"
          >
            <option value="auto">Auto-detect</option>
            <option value="dockerfile">Dockerfile</option>
            <option value="kubernetes-yaml">Kubernetes YAML</option>
            <option value="crash-log">Crash Log</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".yaml,.yml,.log,.txt,.json,.env,.conf,Dockerfile"
            onChange={handleFileInputChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-edge bg-elevated px-3 py-1.5 text-xs font-medium text-ink hover:border-accent-strong focus:outline-none focus:ring-2 focus:ring-accent-strong/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5 text-ink" />
            <span>Upload File</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setUploadError("");
              onClear();
            }}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-edge bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:border-sev-critical-edge hover:bg-sev-critical hover:text-sev-critical-ink focus:outline-none focus:ring-2 focus:ring-accent-strong/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Upload Warning */}
      {uploadError && (
        <div className="border-b border-sev-critical-edge bg-sev-critical px-4 py-2 text-xs text-sev-critical-ink">
          {uploadError}
        </div>
      )}

      {/* Editor Surface */}
      <div className="relative bg-code">
        <textarea
          value={content}
          onChange={(e) => {
            setUploadError("");
            onContentChange(e.target.value);
          }}
          placeholder="Paste a broken Dockerfile, Kubernetes YAML manifest, or CrashLoopBackOff stack trace — or drop a file here..."
          spellCheck={false}
          className="min-h-[260px] w-full resize-y bg-code p-4 font-mono text-sm leading-6 text-ink placeholder:text-muted/75 focus:outline-none"
        />

        {isDragging && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-page/80 backdrop-blur-xs">
            <div className="rounded-xl border border-dashed border-accent bg-accent-soft px-6 py-4 text-sm font-medium text-ink">
              Drop file to load into OpsPatch
            </div>
          </div>
        )}
      </div>

      {/* Pipeline Loading Stepper Banner */}
      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center gap-2.5 border-t border-accent-edge bg-accent-soft px-4 py-3 text-xs font-medium text-ink"
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" />
          <span className="font-mono">
            Archiving to S3 → Analyzing with AI inference API → Saving to DynamoDB...
          </span>
        </div>
      )}

      {/* Bottom Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-edge-subtle bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span
            className={`font-mono ${
              isOverLimit ? "font-semibold text-sev-critical-ink" : "text-muted"
            }`}
          >
            {content.length.toLocaleString()} / {MAX_CHARS.toLocaleString()} chars
          </span>
          {isOverLimit && (
            <span className="text-sev-critical-ink">
              Reduce input size to stay under the 50,000 character limit.
            </span>
          )}
          {!isOverLimit && (
            <span className="hidden text-muted sm:inline">
              Raw input is archived privately to Amazon S3 before analysis.
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onAnalyze}
          disabled={!canAnalyze}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-transparent bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink shadow-sm hover:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-accent-strong focus:ring-offset-2 focus:ring-offset-surface disabled:cursor-not-allowed disabled:border-edge disabled:bg-elevated disabled:text-ink/50 disabled:shadow-none"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Running Triage...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>Run AWS Triage</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
