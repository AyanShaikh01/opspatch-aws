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
      className={`overflow-hidden rounded-xl border bg-slate-900/90 transition ${
        isDragging
          ? "border-cyan-400 ring-2 ring-cyan-500/30"
          : "border-slate-800"
      }`}
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-4 py-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
          <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 focus-within:border-cyan-500/60 focus-within:ring-1 focus-within:ring-cyan-500/40">
            <FileCode2 className="h-4 w-4 shrink-0 text-cyan-400" />
            <input
              type="text"
              value={filename}
              onChange={(e) => onFilenameChange(e.target.value)}
              placeholder="Dockerfile, deployment.yaml, or crash.log"
              aria-label="Filename"
              className="w-full min-w-0 bg-transparent font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          <select
            value={inputType}
            onChange={(e) => onInputTypeChange(e.target.value)}
            aria-label="Input type hint"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 focus:border-cyan-500/60 focus:outline-none focus:ring-1 focus:ring-cyan-500/40"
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-500/50 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5 text-cyan-400" />
            <span>Upload File</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setUploadError("");
              onClear();
            }}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-400 transition hover:border-rose-500/40 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Upload Warning */}
      {uploadError && (
        <div className="border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
          {uploadError}
        </div>
      )}

      {/* Editor Surface */}
      <div className="relative bg-[#0B1120]">
        <textarea
          value={content}
          onChange={(e) => {
            setUploadError("");
            onContentChange(e.target.value);
          }}
          placeholder="Paste a broken Dockerfile, Kubernetes YAML manifest, or CrashLoopBackOff stack trace — or drop a file here..."
          spellCheck={false}
          className="min-h-[260px] w-full resize-y bg-[#0B1120] p-4 font-mono text-sm leading-6 text-slate-100 placeholder:text-slate-600 focus:outline-none"
        />

        {isDragging && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs">
            <div className="rounded-xl border border-dashed border-cyan-400 bg-cyan-500/10 px-6 py-4 text-sm font-medium text-cyan-200">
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
          className="flex flex-wrap items-center gap-2.5 border-t border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-xs font-medium text-cyan-200"
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-cyan-400" />
          <span className="font-mono">
            Archiving to S3 → Analyzing with Amazon Bedrock → Saving to DynamoDB...
          </span>
        </div>
      )}

      {/* Bottom Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-900 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span
            className={`font-mono ${
              isOverLimit ? "font-semibold text-rose-400" : "text-slate-400"
            }`}
          >
            {content.length.toLocaleString()} / {MAX_CHARS.toLocaleString()} chars
          </span>
          {isOverLimit && (
            <span className="text-rose-400">
              Reduce input size to stay under the 50,000 character limit.
            </span>
          )}
          {!isOverLimit && (
            <span className="hidden text-slate-500 sm:inline">
              Raw input is archived privately to Amazon S3 before analysis.
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onAnalyze}
          disabled={!canAnalyze}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:ring-offset-2 focus:ring-offset-slate-900 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400 disabled:shadow-none"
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
