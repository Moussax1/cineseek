import React, { useRef } from "react";
import { Plus, Upload } from "lucide-react";
import type { CorpusSummary, IndexConfig, NormalizationMode } from "../types/ir";

export type ActiveTab = "search" | "index" | "evaluate";

interface TopBarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  corpora: CorpusSummary[];
  activeCorpusId: string;
  config: IndexConfig;
  docCount: number;
  vocabSize: number;
  buildMs: number;
  busy: boolean;
  onSelectCorpus: (corpusId: string) => void;
  onUploadFiles: (files: FileList) => void;
  onOpenImdbImport: () => void;
  imdbOpen?: boolean;
  onConfigChange: (next: IndexConfig) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onTabChange,
  corpora,
  activeCorpusId,
  config,
  docCount,
  vocabSize,
  buildMs,
  busy,
  onSelectCorpus,
  onUploadFiles,
  onOpenImdbImport,
  imdbOpen = false,
  onConfigChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const tabs: { id: ActiveTab; label: string }[] = [
    { id: "search", label: "Search & Models" },
    { id: "index", label: "Indexing Lab" },
    { id: "evaluate", label: "Evaluation Lab" },
  ];

  const norms: { id: NormalizationMode; label: string }[] = [
    { id: "none", label: "None" },
    { id: "porter", label: "Porter" },
    { id: "lemmatize", label: "Lemma" },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#E6E1D6] bg-white">
      {/* Tier 1: Main Bar */}
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] text-[#C84B31]">
            {/* Minimal archival film-frame SVG mark */}
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              aria-hidden="true"
            >
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <line x1="7" y1="4" x2="7" y2="20" />
              <line x1="17" y1="4" x2="17" y2="20" />
              <line x1="3" y1="9" x2="7" y2="9" />
              <line x1="3" y1="15" x2="7" y2="15" />
              <line x1="17" y1="9" x2="21" y2="9" />
              <line x1="17" y1="15" x2="21" y2="15" />
              <circle cx="12" cy="12" r="2.2" />
            </svg>
          </div>
          <div>
            <h1 className="font-editorial text-xl leading-none font-semibold tracking-tight text-[#181715]">
              CineSeek
            </h1>
            <p className="mt-1 text-[11px] font-medium text-[#625D55]">
              Film Archive & IR Workbench
            </p>
          </div>
        </div>

        <nav
          aria-label="Workbench sections"
          className="order-3 flex w-full items-center justify-center gap-1 rounded-lg border border-[#E6E1D6] bg-[#F6F4EF] p-1 md:order-2 md:w-auto"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`ux-press min-h-[38px] flex-1 rounded-md px-3.5 py-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C84B31] md:flex-initial sm:text-sm ${
                  active
                    ? "bg-[#C84B31] text-white shadow-2xs"
                    : "text-[#625D55] hover:bg-white/70 hover:text-[#181715]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="order-2 flex flex-wrap items-center gap-2 md:order-3">
          <label htmlFor="corpus-select" className="sr-only">
            Active corpus
          </label>
          <select
            id="corpus-select"
            disabled={busy}
            value={activeCorpusId}
            onChange={(e) => onSelectCorpus(e.target.value)}
            className="min-h-[38px] rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#181715] focus:border-[#C84B31] focus:outline-none disabled:opacity-60"
          >
            {corpora.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.doc_count})
              </option>
            ))}
          </select>

          <input
            ref={fileInputRef}
            type="file"
            accept=".txt"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onUploadFiles(e.target.files);
                e.target.value = "";
              }
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="ux-press inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E6E1D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#181715] hover:bg-[#FAF8F4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C84B31] disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5 text-[#625D55]" aria-hidden="true" />
            + Upload .txt
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onOpenImdbImport}
            aria-haspopup="dialog"
            aria-expanded={imdbOpen}
            title="Import a film from an IMDb link or ID"
            className="ux-press group inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#181715] bg-[#181715] px-3 py-1.5 text-xs font-semibold text-[#FAF8F4] shadow-2xs hover:border-[#2C2A26] hover:bg-[#2C2A26] hover:shadow-sm active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C84B31] disabled:opacity-55 disabled:shadow-none sm:min-h-[38px]"
          >
            <Plus
              className="h-3.5 w-3.5 shrink-0 text-[#F5C518] transition-transform duration-150 ease-[var(--ease-out-expo)] group-hover:rotate-90 group-disabled:rotate-0"
              aria-hidden="true"
            />
            <span className="sr-only">Add </span>
            <span className="rounded-[4px] bg-[#F5C518] px-1.5 py-[1px] font-mono text-[10px] leading-tight font-bold tracking-tight text-[#181715]">
              IMDb
            </span>
            <span>Film</span>
          </button>
        </div>
      </div>

      {/* Tier 2: Compact Ch. 2 Pipeline Ribbon */}
      <div className="border-t border-[#E6E1D6] bg-[#FAF8F4]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-[11px] font-semibold tracking-wider text-[#625D55] uppercase">
              Ch. 2 Pipeline
            </span>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#181715]">
              <input
                type="checkbox"
                disabled={busy}
                checked={config.use_stopwords}
                onChange={(e) =>
                  onConfigChange({ ...config, use_stopwords: e.target.checked })
                }
                className="h-4 w-4 rounded border-[#D6CFC2] accent-[#1F6E6C]"
              />
              Stopwords
            </label>

            <div className="flex items-center gap-1.5 text-xs">
              <label htmlFor="max-df-select" className="font-medium text-[#625D55]">
                Max DF:
              </label>
              <select
                id="max-df-select"
                disabled={busy}
                value={config.max_df_ratio === null ? "" : String(config.max_df_ratio)}
                onChange={(e) =>
                  onConfigChange({
                    ...config,
                    max_df_ratio: e.target.value === "" ? null : Number(e.target.value),
                  })
                }
                className="min-h-[30px] rounded-md border border-[#E6E1D6] bg-white py-0.5 pl-2 pr-7 font-mono text-xs text-[#181715] focus:border-[#1F6E6C] focus:outline-none"
              >
                <option value="">Off</option>
                <option value="0.8">80%</option>
                <option value="0.5">50%</option>
                <option value="0.3">30%</option>
              </select>
            </div>

            <div
              className="flex items-center gap-0.5 rounded-md border border-[#E6E1D6] bg-white p-0.5"
              role="group"
              aria-label="Normalization mode"
            >
              {norms.map((n) => {
                const active = config.normalization === n.id;
                return (
                  <button
                    key={n.id}
                    type="button"
                    disabled={busy}
                    onClick={() => onConfigChange({ ...config, normalization: n.id })}
                    className={`ux-press min-h-[26px] rounded px-2.5 py-0.5 text-xs font-medium ${
                      active
                        ? "bg-[#1F6E6C] text-white"
                        : "text-[#625D55] hover:text-[#181715]"
                    }`}
                  >
                    {n.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px] text-[#625D55] tabular-nums">
            <span className="rounded border border-[#E6E1D6] bg-white px-2 py-0.5">
              |C| <strong className="text-[#181715]">{docCount.toLocaleString()}</strong>
            </span>
            <span className="rounded border border-[#E6E1D6] bg-white px-2 py-0.5">
              |V| <strong className="text-[#181715]">{vocabSize.toLocaleString()}</strong>
            </span>
            <span className="rounded border border-[#E6E1D6] bg-white px-2 py-0.5">
              <strong className="text-[#181715]">{buildMs.toFixed(1)}</strong> ms
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};
