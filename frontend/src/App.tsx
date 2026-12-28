import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { api } from "./api/client";
import { ImdbImportModal } from "./components/ImdbImportModal";
import { TopBar, type ActiveTab, type ThemeMode } from "./components/TopBar";
import { VectorSpaceBackdrop } from "./components/VectorSpaceBackdrop";
import { EvaluateTab } from "./tabs/EvaluateTab";
import { IndexTab } from "./tabs/IndexTab";
import { SearchTab } from "./tabs/SearchTab";
import type { CorpusSummary, FacetsResponse, ImdbAddResponse, IndexConfig } from "./types/ir";

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("search");
  const [corpora, setCorpora] = useState<CorpusSummary[]>([]);
  const [activeCorpusId, setActiveCorpusId] = useState("cineseek");
  const [config, setConfig] = useState<IndexConfig>({
    use_stopwords: true,
    max_df_ratio: null,
    normalization: "porter",
  });
  const [facets, setFacets] = useState<FacetsResponse>({
    year_min: null,
    year_max: null,
    genres: [],
  });
  const [docCount, setDocCount] = useState(0);
  const [vocabSize, setVocabSize] = useState(0);
  const [buildMs, setBuildMs] = useState(0);
  const [busy, setBusy] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [imdbOpen, setImdbOpen] = useState(false);
  const [pulseKey, setPulseKey] = useState(0);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem("cineseek-theme");
      if (saved === "light" || saved === "dark") return saved;
    } catch {
      // ignore storage errors
    }
    return "dark";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("cineseek-theme", theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const refreshCorpora = async () => {
    setBusy(true);
    try {
      const data = await api.getCorpora();
      setCorpora(data.corpora);
      setActiveCorpusId(data.active_id);
      setConfig(data.config);
      setFacets(data.facets);
      setDocCount(data.doc_count);
      setVocabSize(data.vocab_size);
      setBuildMs(data.build_ms);
      setBannerError(null);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Failed to connect to backend.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void refreshCorpora();
  }, []);

  const handleSelectCorpus = async (corpusId: string) => {
    setBusy(true);
    setBannerError(null);
    try {
      const stats = await api.selectCorpus(corpusId, config);
      setActiveCorpusId(stats.active_id);
      setDocCount(stats.doc_count);
      setVocabSize(stats.vocab_size);
      setBuildMs(stats.build_ms);
      setFacets(stats.facets);
      setPulseKey((k) => k + 1);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Failed to switch corpus.");
    } finally {
      setBusy(false);
    }
  };

  const handleUploadFiles = async (files: FileList) => {
    setBusy(true);
    setBannerError(null);
    try {
      const stats = await api.uploadCorpus(files);
      const list = await api.getCorpora();
      setCorpora(list.corpora);
      setActiveCorpusId(stats.active_id);
      setDocCount(stats.doc_count);
      setVocabSize(stats.vocab_size);
      setBuildMs(stats.build_ms);
      setFacets(stats.facets);
      setPulseKey((k) => k + 1);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfigChange = async (next: IndexConfig) => {
    setBusy(true);
    setBannerError(null);
    try {
      const stats = await api.rebuildIndex(next);
      setConfig(stats.config);
      setDocCount(stats.doc_count);
      setVocabSize(stats.vocab_size);
      setBuildMs(stats.build_ms);
      setPulseKey((k) => k + 1);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Re-indexing failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleImdbAdded = async (res: ImdbAddResponse, title: string) => {
    setImdbOpen(false);
    setActiveCorpusId(res.active_id);
    setDocCount(res.doc_count);
    setVocabSize(res.vocab_size);
    setBuildMs(res.build_ms);
    setFacets(res.facets);
    setPulseKey((k) => k + 1);
    setSuccessBanner(`Added "${title}" (${res.doc_id}) to CineSeek and rebuilt index (${res.doc_count} docs).`);
    try {
      const list = await api.getCorpora();
      setCorpora(list.corpora);
    } catch {
      // keep existing corpora list if refresh fails
    }
  };

  return (
    <div className="relative min-h-screen text-[var(--ink-primary)]">
      <VectorSpaceBackdrop theme={theme} pulseKey={pulseKey} />
      <div className="relative z-10">
        <TopBar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          corpora={corpora}
          activeCorpusId={activeCorpusId}
          config={config}
          docCount={docCount}
          vocabSize={vocabSize}
          buildMs={buildMs}
          busy={busy}
          onSelectCorpus={(id) => void handleSelectCorpus(id)}
          onUploadFiles={(files) => void handleUploadFiles(files)}
          onOpenImdbImport={() => setImdbOpen(true)}
          imdbOpen={imdbOpen}
          onConfigChange={(cfg) => void handleConfigChange(cfg)}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
        />

        <main
          className="mx-auto max-w-7xl px-4 py-6 sm:px-6"
          onSubmitCapture={() => setPulseKey((k) => k + 1)}
        >
          {bannerError && (
            <div className="ux-banner mb-4 rounded-xl border border-[var(--accent-ember-border)] bg-[var(--accent-ember-soft)] px-4 py-3 text-sm text-[var(--accent-ember-ink)]">
              {bannerError}
            </div>
          )}

          {successBanner && (
            <div className="ux-banner mb-4 flex items-center justify-between gap-2 rounded-xl border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] px-4 py-3 text-sm text-[var(--accent-teal-ink)]">
              <div className="flex items-center gap-2.5">
                <span className="ux-pop flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-teal)] text-[var(--ink-on-teal)]">
                  <Check className="h-3 w-3" aria-hidden="true" />
                </span>
                <span>{successBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setSuccessBanner(null)}
                aria-label="Dismiss confirmation"
                className="ux-press rounded p-1.5 hover:bg-[var(--bg-elevated)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {activeTab === "search" && (
            <SearchTab activeCorpusId={activeCorpusId} docCount={docCount} facets={facets} />
          )}
          {activeTab === "index" && (
            <IndexTab
              activeCorpusId={activeCorpusId}
              docCount={docCount}
              config={config}
            />
          )}
          {activeTab === "evaluate" && (
            <EvaluateTab activeCorpusId={activeCorpusId} config={config} />
          )}
        </main>

        <ImdbImportModal
          open={imdbOpen}
          onClose={() => setImdbOpen(false)}
          onAdded={(res, title) => void handleImdbAdded(res, title)}
        />
      </div>
    </div>
  );
}
