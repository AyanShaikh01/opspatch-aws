import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, AlertTriangle, RefreshCw, ShieldCheck } from "lucide-react";
import {
  analyzeConfig,
  fetchIncidents,
  getApiBaseUrl,
} from "./api/opspatchApi";
import Header from "./components/Header";
import SampleButtons from "./components/SampleButtons";
import ConfigInputPanel from "./components/ConfigInputPanel";
import TriageReportHeader from "./components/TriageReportHeader";
import BugBreakdownList from "./components/BugBreakdownList";
import SideBySideDiffViewer from "./components/SideBySideDiffViewer";
import VerificationCommandBox from "./components/VerificationCommandBox";
import PastIncidentsDrawer from "./components/PastIncidentsDrawer";

export default function App() {
  const apiBaseUrl = getApiBaseUrl();
  const isApiConfigured = Boolean(apiBaseUrl);

  const [filename, setFilename] = useState("Dockerfile");
  const [inputType, setInputType] = useState("auto");
  const [content, setContent] = useState("");
  const [activeSampleId, setActiveSampleId] = useState(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState("");
  const [activeReport, setActiveReport] = useState(null);

  const [incidents, setIncidents] = useState([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState("");

  const editorRef = useRef(null);
  const reportRef = useRef(null);

  const loadIncidents = useCallback(async () => {
    if (!isApiConfigured) {
      setHistoryError("");
      return;
    }
    setIsLoadingHistory(true);
    setHistoryError("");
    try {
      const list = await fetchIncidents(25);
      setIncidents(list);
    } catch (err) {
      setHistoryError(err.message || "Failed to load past incidents.");
    } finally {
      setIsLoadingHistory(false);
    }
  }, [isApiConfigured]);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  function handleSelectSample(sample) {
    setActiveSampleId(sample.id);
    setFilename(sample.filename);
    setInputType(sample.inputType);
    setContent(sample.content);
    setAnalyzeError("");
    editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleClearEditor() {
    setActiveSampleId(null);
    setFilename("");
    setInputType("auto");
    setContent("");
    setAnalyzeError("");
    setActiveReport(null);
  }

  async function handleAnalyze() {
    if (!content.trim() || isAnalyzing) return;
    setIsAnalyzing(true);
    setAnalyzeError("");
    try {
      const result = await analyzeConfig({
        filename: filename.trim() || "input.txt",
        inputType,
        content,
      });
      setActiveReport(result);
      setIncidents((prev) => {
        const filtered = prev.filter(
          (item) => item.incidentId !== result.incidentId
        );
        return [result, ...filtered];
      });
      setTimeout(() => {
        reportRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 100);
    } catch (err) {
      setAnalyzeError(
        err.message || "Analysis failed. Please check your API and try again."
      );
    } finally {
      setIsAnalyzing(false);
    }
  }

  function handleSelectIncident(incident) {
    setActiveReport(incident);
    setFilename(incident.filename || "input.txt");
    setInputType(incident.inputType || "auto");
    setContent(incident.original_config || "");
    setActiveSampleId(null);
    setAnalyzeError("");
    setIsHistoryOpen(false);
    setTimeout(() => {
      reportRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 100);
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <Header
        incidentCount={incidents.length}
        onOpenHistory={() => {
          setIsHistoryOpen(true);
          if (isApiConfigured && incidents.length === 0) {
            loadIncidents();
          }
        }}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Missing API URL Banner */}
        {!isApiConfigured && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div className="space-y-1">
              <p className="font-semibold text-amber-100">
                API endpoint not configured
              </p>
              <p className="text-xs leading-relaxed text-amber-200/90">
                Set <code className="rounded bg-slate-950/70 px-1.5 py-0.5 text-amber-300">VITE_API_URL</code>{" "}
                in <code className="rounded bg-slate-950/70 px-1.5 py-0.5 text-amber-300">frontend/.env</code>{" "}
                (or AWS Amplify environment variables) to your deployed API
                Gateway HTTP API invoke URL, then restart the dev server.
              </p>
            </div>
          </div>
        )}

        {/* Intro Hero Line */}
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Diagnose broken configs &amp; crash logs in seconds
          </h2>
          <p className="max-w-3xl text-sm text-slate-400">
            Archives raw artifacts to Amazon S3, triages root causes with Amazon
            Bedrock (Nova Lite with automatic Claude Haiku 4.5 fallback),
            persists incident history in DynamoDB, and generates ready-to-deploy
            patches.
          </p>
        </div>

        {/* 3 Built-in Broken Demo Presets */}
        <SampleButtons
          activeSampleId={activeSampleId}
          onSelectSample={handleSelectSample}
        />

        {/* Input Editor */}
        <ConfigInputPanel
          filename={filename}
          onFilenameChange={setFilename}
          inputType={inputType}
          onInputTypeChange={setInputType}
          content={content}
          onContentChange={(val) => {
            setContent(val);
            if (activeSampleId) setActiveSampleId(null);
          }}
          onAnalyze={handleAnalyze}
          onClear={handleClearEditor}
          isLoading={isAnalyzing}
          editorRef={editorRef}
        />

        {/* Analysis Error Banner */}
        {analyzeError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <p>{analyzeError}</p>
            </div>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={isAnalyzing || !content.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/30 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        {/* Triage Results Section */}
        {activeReport && (
          <div ref={reportRef} className="space-y-5 pt-2">
            <TriageReportHeader report={activeReport} />
            <BugBreakdownList bugs={activeReport.bugs} />
            <SideBySideDiffViewer
              filename={activeReport.filename}
              originalConfig={activeReport.original_config}
              patchedConfig={activeReport.patched_config}
            />
            <VerificationCommandBox
              command={activeReport.cli_verification_command}
            />
          </div>
        )}

        {/* Subtle Empty State Hint before first run */}
        {!activeReport && !isAnalyzing && (
          <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-800 bg-slate-900/40 px-5 py-4 text-sm text-slate-400">
            <ShieldCheck className="h-5 w-5 shrink-0 text-cyan-400/80" />
            <p>
              Select one of the three broken presets above or paste your own
              config, then click{" "}
              <span className="font-semibold text-slate-200">
                Run AWS Triage
              </span>{" "}
              to generate a structured diagnosis, patch diff, and CLI check.
            </p>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-900 bg-slate-950 py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:px-6 lg:px-8">
          <span>
            OpsPatch · Built on AWS Amplify, API Gateway, Lambda, S3, Amazon
            Bedrock, DynamoDB &amp; CloudWatch Logs
          </span>
          <span className="font-mono">
            WeMakeDevs × AWS Builder Center Winter Hacks
          </span>
        </div>
      </footer>

      <PastIncidentsDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        incidents={incidents}
        activeIncidentId={activeReport?.incidentId}
        isLoading={isLoadingHistory}
        error={historyError}
        onRefresh={loadIncidents}
        onSelectIncident={handleSelectIncident}
      />
    </div>
  );
}
