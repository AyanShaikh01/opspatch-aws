import { Box, FileWarning, Layers, PlayCircle } from "lucide-react";
import { BROKEN_SAMPLES } from "../data/brokenSamples";

const SAMPLE_ICON_MAP = {
  dockerfile: Box,
  "kubernetes-yaml": Layers,
  "crash-log": FileWarning,
};

const SAMPLE_BADGE_MAP = {
  dockerfile: "border-sev-info-edge bg-sev-info text-sev-info-ink",
  "kubernetes-yaml": "border-sev-warning-edge bg-sev-warning text-sev-warning-ink",
  "crash-log": "border-sev-critical-edge bg-sev-critical text-sev-critical-ink",
};

export default function SampleButtons({ activeSampleId, onSelectSample }) {
  return (
    <section aria-label="Demo presets" className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <PlayCircle className="h-3.5 w-3.5 text-accent" />
          <span>One-Click Broken Demo Presets</span>
        </div>
        <span className="text-xs text-muted">
          Click any preset to load directly into the triage editor
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {BROKEN_SAMPLES.map((sample) => {
          const isActive = activeSampleId === sample.id;
          const Icon = SAMPLE_ICON_MAP[sample.inputType] || FileWarning;
          const badgeStyle =
            SAMPLE_BADGE_MAP[sample.inputType] ||
            "border-edge bg-elevated text-ink";

          return (
            <button
              key={sample.id}
              type="button"
              onClick={() => onSelectSample(sample)}
              className={`group flex h-full flex-col items-start rounded-xl border p-4 text-left focus:outline-none focus:ring-2 focus:ring-accent-strong/40 ${
                isActive
                  ? "border-accent bg-accent-soft ring-1 ring-accent"
                  : "border-edge bg-surface hover:border-accent-strong hover:bg-elevated"
              }`}
            >
              <div className="mb-2.5 flex w-full items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badgeStyle}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {sample.badge}
                </span>
                <span className="font-mono text-[11px] text-muted group-hover:text-ink">
                  {sample.filename}
                </span>
              </div>

              <h3 className="text-sm font-semibold text-ink">
                {sample.label}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-muted group-hover:text-ink">
                {sample.description}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
