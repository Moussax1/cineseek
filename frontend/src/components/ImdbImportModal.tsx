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
        className={`fixed inset-0 bg-[#181715]/40 backdrop-blur-[2px] transition-opacity ${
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
        className={`relative z-10 flex max-h-[90vh] w-full max-w-2xl origin-top-right flex-col rounded-2xl border border-[#E6E1D6] bg-white shadow-2xl transition-[opacity,transform] will-change-transform ${
          open
            ? "scale-100 translate-y-0 opacity-100 duration-240 ease-[cubic-bezier(0.16,1,0.3,1)]"
            : "scale-95 -translate-y-2 opacity-0 duration-115 ease-[cubic-bezier(0.7,0,0.84,0)]"
        }`}
      >
        <div className="flex items-start justify-between border-b border-[#E6E1D6] bg-[#FAF8F4] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6E1D6] bg-white text-[#C84B31]">
              <Film className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#181715]">
                Import Film from IMDb Link
              </h2>
              <p className="text-xs text-[#625D55]">
                Fetches IMDb metadata and English Wikipedia plot, then indexes into CineSeek
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close IMDb import dialog"
            className="ux-press flex h-10 w-10 items-center justify-center rounded-lg border border-[#E6E1D6] bg-white text-[#181715] hover:bg-[#F6F4EF]"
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
              className="min-h-[42px] flex-1 rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] px-3 font-mono text-xs text-[#181715] placeholder:text-[#7A746B] focus:border-[#C84B31] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={fetching}
              className="ux-press min-h-[42px] rounded-lg bg-[#C84B31] px-4 text-xs font-semibold text-white hover:bg-[#AD3D25] disabled:opacity-60"
            >
              {fetching ? "Fetching..." : "Fetch Film"}
            </button>
          </form>

          {error && (
            <div className="rounded-lg border border-[#C84B31]/35 bg-[#FDF0ED] p-3 text-xs text-[#8F2E1A]">
              {error}
            </div>
          )}

          {!preview && !fetching && !error && (
            <div className="rounded-xl border border-dashed border-[#D8D1C3] bg-[#FAF8F4] p-5 text-xs text-[#625D55]">
              Paste any IMDb film URL or ID (e.g., <span className="font-mono text-[#181715]">tt0816692</span> for Interstellar or <span className="font-mono text-[#181715]">tt1375666</span> for Inception) to preview its English plot before indexing.
            </div>
          )}

          {preview && (
            <div className="space-y-4 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded bg-[#181715] px-1.5 py-0.5 font-mono text-white">
                      {preview.imdb_id}
                    </span>
                    {preview.year && (
                      <span className="rounded border border-[#E6E1D6] bg-white px-2 py-0.5 font-mono text-[#625D55]">
                        {preview.year}
                      </span>
                    )}
                    <span className="rounded border border-[#1F6E6C]/30 bg-[#EFF7F6] px-2 py-0.5 text-[11px] font-semibold text-[#144D4B]">
                      {SOURCE_LABEL[preview.source]}
                    </span>
                  </div>
                  <h3 className="font-editorial mt-2 text-xl font-semibold text-[#181715]">
                    {preview.title}
                  </h3>
                </div>
                <span className="rounded border border-[#E6E1D6] bg-white px-2.5 py-1 font-mono text-xs text-[#181715] tabular-nums">
                  {currentWordCount} words
                </span>
              </div>

              {preview.genres.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {preview.genres.map((g) => (
                    <span
                      key={g}
                      className="rounded border border-[#E6E1D6] bg-white px-2 py-0.5 text-xs font-medium text-[#625D55]"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              )}

              <div>
                <label
                  htmlFor="imdb-plot-textarea"
                  className="mb-1.5 block text-xs font-semibold text-[#625D55]"
                >
                  English Plot (editable before indexing):
                </label>
                <textarea
                  id="imdb-plot-textarea"
                  rows={6}
                  value={plotText}
                  onChange={(e) => setPlotText(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E1D6] bg-white p-3 text-xs leading-relaxed text-[#181715] focus:border-[#1F6E6C] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="ux-press min-h-[38px] rounded-lg border border-[#E6E1D6] bg-white px-4 text-xs font-semibold text-[#181715] hover:bg-[#F6F4EF]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={adding}
                  onClick={() => void handleAdd()}
                  className="ux-press min-h-[38px] rounded-lg bg-[#1F6E6C] px-4 text-xs font-semibold text-white hover:bg-[#175553] disabled:opacity-60"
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
