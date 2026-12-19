import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AlertCircle, AlertTriangle, Github, RefreshCw, ShieldCheck } from "lucide-react";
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

const THEME_STORAGE_KEY = "opspatch-theme";

function getInitialTheme() {
  if (typeof document !== "undefined") {
    const domTheme = document.documentElement.dataset.theme;
    if (domTheme === "light" || domTheme === "dark") {
      return domTheme;
    }
  }
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return "dark";
}

export default function App() {
  const apiBaseUrl = getApiBaseUrl();
  const isApiConfigured = Boolean(apiBaseUrl);

  const [theme, setTheme] = useState(getInitialTheme);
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
  const transitionIdRef = useRef(0);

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
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors
    }
  }, [theme]);

  const handleToggleTheme = useCallback(
    (event) => {
      const nextTheme = theme === "dark" ? "light" : "dark";
      const root = document.documentElement;

      const applyTheme = () => {
        root.dataset.theme = nextTheme;
        try {
          localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
        } catch {
          // Ignore storage access errors
        }
        flushSync(() => {
          setTheme(nextTheme);
        });
      };

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (
        typeof document.startViewTransition !== "function" ||
        prefersReducedMotion
      ) {
        applyTheme();
        return;
      }

      const rect = event?.currentTarget?.getBoundingClientRect();
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const y = rect ? rect.top + rect.height / 2 : 0;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      root.style.setProperty("--theme-x", `${x}px`);
      root.style.setProperty("--theme-y", `${y}px`);
      root.style.setProperty("--theme-radius", `${endRadius}px`);

      const currentTransitionId = ++transitionIdRef.current;
      root.dataset.themeTransitioning = "true";

      const transition = document.startViewTransition(() => {
        applyTheme();
      });

      transition.ready
        .then(() => {
          root.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 480,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              pseudoElement: "::view-transition-new(root)",
            }
          );
        })
        .catch(() => {
          // Transition skipped or aborted (e.g. rapid toggle)
        });

      transition.finished.finally(() => {
        if (transitionIdRef.current === currentTransitionId) {
          delete root.dataset.themeTransitioning;
        }
      });
    },
    [theme]
  );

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
    <div className="flex min-h-screen flex-col bg-page text-ink">
      <Header
        incidentCount={incidents.length}
        theme={theme}
        onToggleTheme={handleToggleTheme}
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
            className="flex items-start gap-3 rounded-xl border border-sev-warning-edge bg-sev-warning p-4 text-sm text-sev-warning-ink"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-sev-warning-ink" />
            <div className="space-y-1">
              <p className="font-semibold">
                API endpoint not configured
              </p>
              <p className="text-xs leading-relaxed opacity-90">
                Set <code className="rounded border border-sev-warning-edge bg-code px-1.5 py-0.5 text-ink">VITE_API_URL</code>{" "}
                in <code className="rounded border border-sev-warning-edge bg-code px-1.5 py-0.5 text-ink">frontend/.env</code>{" "}
                (or AWS Amplify environment variables) to your deployed API
                Gateway HTTP API invoke URL, then restart the dev server.
              </p>
            </div>
          </div>
        )}

        {/* Intro Hero Line */}
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Diagnose broken configs &amp; crash logs in seconds
          </h2>
          <p className="max-w-3xl text-sm text-muted">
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
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sev-critical-edge bg-sev-critical p-4 text-sm text-sev-critical-ink"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-sev-critical-ink" />
              <p>{analyzeError}</p>
            </div>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={isAnalyzing || !content.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sev-critical-edge bg-surface px-3 py-1.5 text-xs font-semibold text-sev-critical-ink transition hover:bg-elevated disabled:opacity-50"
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
          <div className="flex items-center gap-3 rounded-xl border border-dashed border-edge bg-surface px-5 py-4 text-sm text-muted">
            <ShieldCheck className="h-5 w-5 shrink-0 text-accent" />
            <p>
              Select one of the three broken presets above or paste your own
              config, then click{" "}
              <span className="font-semibold text-ink">
                Run AWS Triage
              </span>{" "}
              to generate a structured diagnosis, patch diff, and CLI check.
            </p>
          </div>
        )}
      </main>

      <footer className="border-t border-edge bg-page py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-muted sm:px-6 lg:px-8">
          <span>
            OpsPatch · Built on AWS Amplify, API Gateway, Lambda, S3, Amazon
            Bedrock, DynamoDB &amp; CloudWatch Logs
          </span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono">
            <span>
              Built by{" "}
              <a
                href="https://github.com/AyanShaikh01"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-ink underline-offset-2 transition-colors duration-150 hover:text-accent hover:underline"
              >
                Ayan Shaikh
              </a>{" "}
              &amp;{" "}
              <a
                href="https://github.com/Shaikh-Kashif21"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-ink underline-offset-2 transition-colors duration-150 hover:text-accent hover:underline"
              >
                Kashif Shiakh
              </a>
            </span>
            <span className="text-edge" aria-hidden="true">
              |
            </span>
            <a
              href="https://github.com/AyanShaikh01/opspatch-aws"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-muted transition-colors duration-150 hover:text-accent"
            >
              <Github className="h-3.5 w-3.5" aria-hidden="true" />
              <span>View Source</span>
            </a>
          </div>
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
