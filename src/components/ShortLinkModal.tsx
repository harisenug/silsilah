import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Link2, Trash2, X } from 'lucide-react';
import { normalizeShortSlug, validateShortSlug } from '../services/familyCloudService';
import { CloudBookRecord } from '../types/family';

interface ShortLinkModalProps {
  isOpen: boolean;
  book: CloudBookRecord | null;
  currentSlug: string | null;
  isBusy: boolean;
  onClose: () => void;
  onSaveSlug: (book: CloudBookRecord, nextSlug: string, currentSlug: string | null) => Promise<void>;
  onDeleteSlug: (book: CloudBookRecord, currentSlug: string) => Promise<void>;
}

export const ShortLinkModal: React.FC<ShortLinkModalProps> = ({
  isOpen,
  book,
  currentSlug,
  isBusy,
  onClose,
  onSaveSlug,
  onDeleteSlug,
}) => {
  const [slugInput, setSlugInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (!isOpen || !book) return;
    setSlugInput(currentSlug || normalizeShortSlug(book.bookTitle));
    setErrorMsg('');
    setSuccessMsg('');
    setConfirmDelete(false);
    setCopied(false);
  }, [isOpen, book, currentSlug]);

  if (!isOpen || !book) return null;

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://buku-silsilah-keluarga.vercel.app';
  const normalizedPreview = normalizeShortSlug(slugInput);
  const activeFullUrl = currentSlug ? `${origin}/${currentSlug}` : null;
  const previewFullUrl = `${origin}/${normalizedPreview || 'nama-keluarga'}`;
  const slugValidationError = normalizedPreview ? validateShortSlug(normalizedPreview) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const clean = normalizeShortSlug(slugInput);
    const err = validateShortSlug(clean);
    if (err) {
      setErrorMsg(err);
      return;
    }
    try {
      await onSaveSlug(book, clean, currentSlug);
      setSlugInput(clean);
      setSuccessMsg(
        currentSlug && currentSlug !== clean
          ? `Link pendek diperbarui menjadi /${clean}. Link lama otomatis nonaktif.`
          : `Link pendek /${clean} aktif dan siap dibagikan (mode baca saja).`
      );
    } catch (errObj) {
      setErrorMsg(errObj instanceof Error ? errObj.message : 'Gagal menyimpan link pendek.');
    }
  };

  const handleDelete = async () => {
    if (!currentSlug) return;
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await onDeleteSlug(book, currentSlug);
      setConfirmDelete(false);
      setSlugInput(normalizeShortSlug(book.bookTitle));
      setSuccessMsg('Link pendek dihapus. Akses publik untuk buku ini telah ditutup.');
    } catch (errObj) {
      setErrorMsg(errObj instanceof Error ? errObj.message : 'Gagal menghapus link pendek.');
    }
  };

  const handleCopy = (url: string) => {
    void navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/60 flex items-center justify-center p-4">
      <div className="bg-[#fbf9f5] border border-stone-300 rounded-xl max-w-lg w-full p-6 md:p-8 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-4">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-widest text-stone-500">
              Pemendek URL Publik (Baca Saja)
            </p>
            <h2 className="font-serif text-xl font-semibold text-stone-900 mt-1 truncate">
              {book.bookTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/60 cursor-pointer shrink-0"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-stone-600 leading-relaxed">
          Buat link pendek yang mudah diingat agar siapa saja yang memiliki tautan ini dapat
          melihat <strong>struktur silsilah keluarga secara utuh</strong> tanpa bisa mengedit
          data.
        </p>

        {activeFullUrl && (
          <div className="p-4 rounded-lg bg-white border border-stone-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-wider text-stone-500 font-semibold">
              <span>Link Aktif Saat Ini</span>
              <span className="text-emerald-800">Aktif · Baca Saja</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <code className="text-xs font-mono text-stone-900 truncate">{activeFullUrl}</code>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy(activeFullUrl)}
                  className="px-2.5 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-100 text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" /> Disalin
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Salin
                    </>
                  )}
                </button>
                <a
                  href={`/${currentSlug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="p-1.5 rounded-lg border border-stone-300 hover:bg-stone-100 text-stone-700"
                  title="Buka pratinjau di tab baru"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              {currentSlug ? 'Ganti dengan Link Pendek Baru' : 'Buat Nama Link Pendek Custom'}
            </label>
            <div className="flex items-center rounded-lg border border-stone-300 bg-white overflow-hidden focus-within:border-amber-900">
              <span className="px-3 py-2.5 bg-stone-100 border-r border-stone-200 text-xs font-mono text-stone-500 shrink-0">
                /
              </span>
              <input
                type="text"
                value={slugInput}
                onChange={(e) => {
                  setSlugInput(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="bani-ahmad"
                className="w-full px-3 py-2.5 text-sm font-mono text-stone-900 focus:outline-none"
                required
              />
            </div>
            <p className="text-[11px] text-stone-500 mt-1.5 break-all">
              Alamat tujuan: <span className="font-mono text-stone-800">{previewFullUrl}</span>
            </p>
            {slugInput.trim() && slugValidationError && (
              <p className="text-[11px] text-amber-800 mt-1">{slugValidationError}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="submit"
              disabled={isBusy || Boolean(slugValidationError) || !normalizedPreview}
              className="px-4 py-2.5 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Link2 className="w-4 h-4" />
              {isBusy
                ? 'Menyimpan...'
                : currentSlug
                  ? 'Simpan / Ganti Link'
                  : 'Aktifkan Link Pendek'}
            </button>

            {currentSlug && (
              <div className="flex items-center gap-2">
                {confirmDelete ? (
                  <>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDelete()}
                      className="px-3 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      Ya, Hapus Link
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDelete(false)}
                      className="px-3 py-2 rounded-lg border border-stone-300 text-xs text-stone-700 hover:bg-stone-100 cursor-pointer whitespace-nowrap"
                    >
                      Batal
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setConfirmDelete(true)}
                    className="px-3.5 py-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Hapus Link
                  </button>
                )}
              </div>
            )}
          </div>
        </form>

        {errorMsg && (
          <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
            {errorMsg}
          </p>
        )}
        {successMsg && (
          <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5">
            {successMsg}
          </p>
        )}
      </div>
    </div>
  );
};
