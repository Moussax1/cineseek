import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Loader2, Moon, Plus, SlidersHorizontal, Sun, Upload } from "lucide-react";
import type { CorpusSummary, IndexConfig, NormalizationMode } from "../types/ir";

export type ActiveTab = "search" | "index" | "evaluate";
export type ThemeMode = "dark" | "light";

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
  theme: ThemeMode;
  onToggleTheme: () => void;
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
  theme,
  onToggleTheme,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [popoverOpen, setPopoverOpen] = useState(false);

  const tabs: { id: ActiveTab; label: string }[] = [
    { id: "search", label: "Search" },
    { id: "index", label: "Index Lab" },
    { id: "evaluate", label: "Evaluate" },
  ];

  const norms: { id: NormalizationMode; label: string }[] = [
    { id: "none", label: "None" },
    { id: "porter", label: "Porter" },
    { id: "lemmatize", label: "Lemma" },
  ];

  const visibleCorpora = corpora.filter((c) => c.id === "cineseek" || c.id === "custom");
  const activeCorpus = visibleCorpora.find((c) => c.id === activeCorpusId) ?? corpora.find((c) => c.id === activeCorpusId);
  const activeCorpusName = activeCorpus ? activeCorpus.name : activeCorpusId;
  const activeNormLabel =
    norms.find((n) => n.id === config.normalization)?.label ?? config.normalization;

  useEffect(() => {
    if (!popoverOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setPopoverOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPopoverOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [popoverOpen]);

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-[var(--border-hairline)] bg-[var(--bg-glass)] backdrop-blur-xl">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-2 px-4 sm:px-6">
        {/* Left: Cinema aperture mark + serif CineSeek wordmark */}
        <div className="flex shrink-0 items-center gap-2.5">
          <img
            src="/cineseek-mark.png"
            alt="CineSeek"
            className="h-7 w-7 shrink-0 object-contain"
          />
          <span className="font-editorial text-xl leading-none font-semibold tracking-tight text-[var(--ink-primary)]">
            CineSeek
          </span>
        </div>

        {/* Center: Floating segmented nav */}
        <nav
          aria-label="Workbench sections"
          className="hidden items-center gap-0.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5 md:flex"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => onTabChange(tab.id)}
                className={`ux-press whitespace-nowrap rounded-full px-3.5 py-1 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ember)] ${
                  active
                    ? "bg-[var(--accent-ember)] text-[var(--ink-on-ember)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Pipeline & Corpus popover trigger + IMDb + Theme toggle */}
        <div className="flex shrink-0 items-center gap-2">
          <div ref={popoverRef} className="relative">
            <button
              type="button"
              onClick={() => setPopoverOpen((open) => !open)}
              aria-expanded={popoverOpen}
              aria-haspopup="dialog"
              aria-controls="pipeline-corpus-popover"
              className="ux-press inline-flex h-8 min-w-0 max-w-[260px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-left text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ember)] sm:max-w-[380px]"
            >
              {busy ? (
                <Loader2
                  className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent-teal)]"
                  aria-hidden="true"
                />
              ) : (
                <SlidersHorizontal
                  className="h-3.5 w-3.5 shrink-0 text-[var(--accent-teal)]"
                  aria-hidden="true"
                />
              )}
              <span className="min-w-0 flex-1 truncate text-left font-mono text-[11px] tabular-nums">
                {busy
                  ? "Indexing..."
                  : `${activeCorpusName} (${docCount.toLocaleString()}) · ${activeNormLabel} · ${Math.round(buildMs)}ms`}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)] transition-transform duration-150 ${
                  popoverOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {popoverOpen && (
              <div
                id="pipeline-corpus-popover"
                role="dialog"
                aria-label="Pipeline and Corpus controls"
                className="ux-enter fixed inset-x-4 top-[60px] z-40 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-popover)] p-4 shadow-[var(--shadow-popover)] backdrop-blur-xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-80"
              >
                {/* Corpus section */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold tracking-wider text-[var(--ink-secondary)] uppercase">
                      Corpus
                    </span>
                    <span className="font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                      |C| <strong className="text-[var(--ink-primary)]">{docCount.toLocaleString()}</strong>
                      {" · "}
                      |V| <strong className="text-[var(--ink-primary)]">{vocabSize.toLocaleString()}</strong>
                    </span>
                  </div>

                  <label htmlFor="corpus-select" className="sr-only">
                    Active corpus
                  </label>
                  <select
                    id="corpus-select"
                    disabled={busy}
                    value={activeCorpusId}
                    onChange={(e) => onSelectCorpus(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-ember)] focus:outline-none disabled:opacity-60"
                  >
                    {visibleCorpora.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.doc_count.toLocaleString()})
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
                    className="ux-press inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ember)] disabled:opacity-60"
                  >
                    <Upload className="h-3.5 w-3.5 text-[var(--ink-secondary)]" aria-hidden="true" />
                    + Upload .txt
                  </button>
                </div>

                <div className="my-3.5 border-t border-[var(--border-hairline)]" />

                {/* Ch. 2 Pipeline controls */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold tracking-wider text-[var(--ink-secondary)] uppercase">
                      Ch. 2 Pipeline
                    </span>
                    <span className="font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                      {buildMs.toFixed(1)} ms
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
                      <input
                        type="checkbox"
                        disabled={busy}
                        checked={config.use_stopwords}
                        onChange={(e) =>
                          onConfigChange({ ...config, use_stopwords: e.target.checked })
                        }
                        className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent-teal)]"
                      />
                      Stopwords
                    </label>

                    <div className="flex items-center gap-1.5 text-xs">
                      <label htmlFor="max-df-select" className="font-medium text-[var(--ink-secondary)]">
                        Max DF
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
                        className="h-7 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-xs text-[var(--ink-primary)] tabular-nums focus:border-[var(--accent-teal)] focus:outline-none"
                      >
                        <option value="">Off</option>
                        <option value="0.8">80%</option>
                        <option value="0.5">50%</option>
                        <option value="0.3">30%</option>
                      </select>
                    </div>
                  </div>

                  <div
                    className="grid grid-cols-3 gap-0.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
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
                          className={`ux-press h-7 rounded-md text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent-teal)] ${
                            active
                              ? "bg-[var(--accent-teal)] text-[var(--ink-on-teal)]"
                              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          }`}
                        >
                          {n.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Mobile section switcher inside popover */}
                <div className="mt-3.5 border-t border-[var(--border-hairline)] pt-3 md:hidden">
                  <div className="grid grid-cols-3 gap-1">
                    {tabs.map((tab) => {
                      const active = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            onTabChange(tab.id);
                            setPopoverOpen(false);
                          }}
                          className={`ux-press rounded-md py-1.5 text-xs font-semibold ${
                            active
                              ? "bg-[var(--accent-ember)] text-[var(--ink-on-ember)]"
                              : "bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onOpenImdbImport}
            aria-haspopup="dialog"
            aria-expanded={imdbOpen}
            title="Import a film from an IMDb link or ID"
            className="ux-press inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--accent-amber)] px-2.5 text-xs font-bold text-[var(--ink-on-amber)] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-amber)] disabled:opacity-55"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="font-mono text-[11px] tracking-tight">IMDb</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="ux-press inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ember)]"
          >
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
