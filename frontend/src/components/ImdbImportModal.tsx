import React, { useEffect, useState } from "react";
import { Film, X } from "lucide-react";
import { api } from "../api/client";
import type { ImdbAddResponse, ImdbFilmPreview } from "../types/ir";

interface ImdbImportModalProps {
  open: boolean;
  onClose: () => void;
  onAdded: (result: ImdbAddResponse, title: string) => void;
}

const SOURCE_LABEL: Record<ImdbFilmPreview["source"], string> = {
  imdb: "IMDb",
  wikipedia: "Wikipedia Plot",
  "imdb+wikipedia": "IMDb + Wikipedia Plot",
};

export const ImdbImportModal: React.FC<ImdbImportModalProps> = ({
  open,
  onClose,
  onAdded,
}) => {
  const [urlInput, setUrlInput] = useState("");
  const [fetching, setFetching] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImdbFilmPreview | null>(null);
  const [plotText, setPlotText] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const handleFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) {
      setError("Paste an IMDb URL (e.g., https://www.imdb.com/title/tt0816692/) or IMDb ID.");
      return;
    }
    setFetching(true);
    setError(null);
    try {
      const data = await api.previewImdb(urlInput.trim());
      setPreview(data);
      setPlotText(data.text);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch film.");
      setPreview(null);
    } finally {
      setFetching(false);
    }
  };

  const handleAdd = async () => {
    if (!preview) return;
    const trimmed = plotText.trim();
    if (!trimmed) {
      setError("English plot text cannot be empty.");
      return;
    }
    setAdding(true);
    setError(null);
    try {
      const res = await api.addImdbFilm({
        imdb_id: preview.imdb_id,
        title: preview.title,
        year: preview.year,
        genres: preview.genres,
        text: trimmed,
      });
      setUrlInput("");
      setPreview(null);
      setPlotText("");
      onAdded(res, preview.title);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add film to CineSeek.");
    } finally {
      setAdding(false);
    }
  };

  const currentWordCount = plotText.trim()
    ? plotText.trim().split(/\s+/).length
    : 0;

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-[visibility] ${
        open
          ? "visible pointer-events-auto duration-240"
          : "invisible pointer-events-none duration-120"
      }`}
    >
      <div
        className={`fixed inset-0 bg-black/55 backdrop-blur-[2px] transition-opacity ${
          open
            ? "opacity-100 duration-220 ease-[cubic-bezier(0.16,1,0.3,1)]"
            : "opacity-0 duration-115 ease-[cubic-bezier(0.7,0,0.84,0)]"
        }`}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import Film from IMDb Link"
        className={`relative z-10 flex max-h-[90vh] w-full max-w-2xl origin-top-right flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-popover)] shadow-[var(--shadow-popover)] backdrop-blur-xl transition-[opacity,transform] will-change-transform ${
          open
            ? "scale-100 translate-y-0 opacity-100 duration-240 ease-[cubic-bezier(0.16,1,0.3,1)]"
            : "scale-95 -translate-y-2 opacity-0 duration-115 ease-[cubic-bezier(0.7,0,0.84,0)]"
        }`}
      >
        <div className="flex items-start justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--accent-ember)]">
              <Film className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[var(--ink-primary)]">
                Import Film from IMDb Link
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                Fetches IMDb metadata and English Wikipedia plot, then indexes into CineSeek
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close IMDb import dialog"
            className="ux-press flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] hover:border-[var(--border-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ember)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-auto p-5">
          <form onSubmit={(e) => void handleFetch(e)} className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://www.imdb.com/title/tt0816692/ or tt0816692"
              aria-label="IMDb URL or ID"
              className="min-h-[42px] flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-mono text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/70 focus:border-[var(--accent-ember)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={fetching}
              className="ux-press min-h-[42px] rounded-xl bg-[var(--accent-ember)] px-4 text-xs font-semibold text-[var(--ink-on-ember)] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ember)] disabled:opacity-60"
            >
              {fetching ? "Fetching..." : "Fetch Film"}
            </button>
          </form>

          {error && (
            <div className="rounded-xl border border-[var(--accent-ember-border)] bg-[var(--accent-ember-soft)] p-3 text-xs text-[var(--accent-ember-ink)]">
              {error}
            </div>
          )}

          {!preview && !fetching && !error && (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 text-xs text-[var(--ink-secondary)]">
              Paste any IMDb film URL or ID (e.g.,{" "}
              <span className="font-mono text-[var(--ink-primary)]">tt0816692</span> for
              Interstellar or{" "}
              <span className="font-mono text-[var(--ink-primary)]">tt1375666</span> for
              Inception) to preview its English plot before indexing.
            </div>
          )}

          {preview && (
            <div className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-md bg-[var(--ink-primary)] px-1.5 py-0.5 font-mono font-semibold text-[var(--bg-canvas)]">
                      {preview.imdb_id}
                    </span>
                    {preview.year && (
                      <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[var(--ink-secondary)] tabular-nums">
                        {preview.year}
                      </span>
                    )}
                    <span className="rounded-full border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-teal-ink)]">
                      {SOURCE_LABEL[preview.source]}
                    </span>
                  </div>
                  <h3 className="font-editorial mt-2 text-xl font-semibold text-[var(--ink-primary)]">
                    {preview.title}
                  </h3>
                </div>
                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 font-mono text-xs text-[var(--ink-primary)] tabular-nums">
                  {currentWordCount} words
                </span>
              </div>

              {preview.genres.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {preview.genres.map((g) => (
                    <span
                      key={g}
                      className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5 text-xs font-medium text-[var(--ink-secondary)]"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              )}

              <div>
                <label
                  htmlFor="imdb-plot-textarea"
                  className="mb-1.5 block text-xs font-semibold text-[var(--ink-secondary)]"
                >
                  English Plot (editable before indexing):
                </label>
                <textarea
                  id="imdb-plot-textarea"
                  rows={6}
                  value={plotText}
                  onChange={(e) => setPlotText(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 text-xs leading-relaxed text-[var(--ink-primary)] focus:border-[var(--accent-teal)] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="ux-press min-h-[38px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={adding}
                  onClick={() => void handleAdd()}
                  className="ux-press min-h-[38px] rounded-xl bg-[var(--accent-teal)] px-4 text-xs font-semibold text-[var(--ink-on-teal)] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-teal)] disabled:opacity-60"
                >
                  {adding ? "Indexing..." : "Add & Re-Index"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
