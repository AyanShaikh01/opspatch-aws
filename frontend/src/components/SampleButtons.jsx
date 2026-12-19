import { Box, FileWarning, Layers, PlayCircle } from "lucide-react";
import { BROKEN_SAMPLES } from "../data/brokenSamples";

const SAMPLE_ICON_MAP = {
  dockerfile: Box,
  "kubernetes-yaml": Layers,
  "crash-log": FileWarning,
};

const SAMPLE_BADGE_MAP = {
  dockerfile: "border-sky-500/30 bg-sky-500/15 text-sky-300",
  "kubernetes-yaml": "border-indigo-500/30 bg-indigo-500/15 text-indigo-300",
  "crash-log": "border-rose-500/30 bg-rose-500/15 text-rose-300",
};

export default function SampleButtons({ activeSampleId, onSelectSample }) {
  return (
    <section aria-label="Demo presets" className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
          <PlayCircle className="h-3.5 w-3.5 text-cyan-400" />
          <span>One-Click Broken Demo Presets</span>
        </div>
        <span className="text-xs text-slate-500">
          Click any preset to load directly into the triage editor
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {BROKEN_SAMPLES.map((sample) => {
          const isActive = activeSampleId === sample.id;
          const Icon = SAMPLE_ICON_MAP[sample.inputType] || FileWarning;
          const badgeStyle =
            SAMPLE_BADGE_MAP[sample.inputType] ||
            "border-slate-700 bg-slate-800 text-slate-300";

          return (
            <button
              key={sample.id}
              type="button"
              onClick={() => onSelectSample(sample)}
              className={`group flex h-full flex-col items-start rounded-xl border p-4 text-left transition focus:outline-none focus:ring-2 focus:ring-cyan-500/50 ${
                isActive
                  ? "border-cyan-500/60 bg-cyan-500/10 shadow-lg shadow-cyan-500/5"
                  : "border-slate-800 bg-slate-900/90 hover:border-slate-700 hover:bg-slate-900"
              }`}
            >
              <div className="mb-2.5 flex w-full items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badgeStyle}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {sample.badge}
                </span>
                <span className="font-mono text-[11px] text-slate-500 group-hover:text-slate-400">
                  {sample.filename}
                </span>
              </div>

              <h3 className="text-sm font-semibold text-slate-100 group-hover:text-cyan-200">
                {sample.label}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {sample.description}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
