import React, { useState } from 'react';
import { Check, Copy, KeyRound, Plus, Power, RefreshCw, ShieldCheck, Trash2, X } from 'lucide-react';
import {
  AdminCodeRecord,
  AdminRequestRecord,
  CloudBookRecord,
  FamilyAdminRecord,
} from '../types/family';

interface AppAdminPanelProps {
  requests: AdminRequestRecord[];
  familyAdmins: FamilyAdminRecord[];
  codes: AdminCodeRecord[];
  books: CloudBookRecord[];
  isBusy: boolean;
  onRefresh: () => Promise<void>;
  onApproveRequest: (req: AdminRequestRecord) => Promise<void>;
  onRejectRequest: (req: AdminRequestRecord) => Promise<void>;
  onCreateCode: (rawCode: string, label: string, maxUses: number) => Promise<void>;
  onToggleCode: (code: AdminCodeRecord, nextActive: boolean) => Promise<void>;
  onDeleteCode: (codeHash: string) => Promise<void>;
  onOpenBook: (bookId: string) => Promise<void>;
}

const generateRandomCbtToken = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SILSILAH-${suffix}`;
};

export const AppAdminPanel: React.FC<AppAdminPanelProps> = ({
  requests,
  familyAdmins,
  codes,
  books,
  isBusy,
  onRefresh,
  onApproveRequest,
  onRejectRequest,
  onCreateCode,
  onToggleCode,
  onDeleteCode,
  onOpenBook,
}) => {
  const [rawCode, setRawCode] = useState(() => generateRandomCbtToken());
  const [label, setLabel] = useState('');
  const [maxUses, setMaxUses] = useState('1');
  const [copiedHash, setCopiedHash] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const pendingRequests = requests.filter((r) => r.status === 'pending');

  const handleCreateCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await onCreateCode(rawCode, label, Number(maxUses || 0));
      setRawCode(generateRandomCbtToken());
      setLabel('');
      setMaxUses('1');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat kode akses.');
    }
  };

  const handleCopy = (text: string, hash: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedHash(hash);
    setTimeout(() => setCopiedHash(null), 1500);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-300 pb-5">
        <div>
          <p className="text-xs uppercase tracking-widest text-stone-500">
            Konsol Admin Aplikasi
          </p>
          <h2 className="font-serif text-3xl font-semibold text-stone-900 mt-1">
            Manajemen Akses & Kode CBT Admin Keluarga
          </h2>
        </div>
        <button
          type="button"
          onClick={() => void onRefresh()}
          disabled={isBusy}
          className="px-4 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Muat Ulang Data
        </button>
      </div>

      {/* Ringkasan Angka */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-[#fbf9f5] border border-stone-200">
          <p className="text-xs text-stone-500">Permohonan Menunggu</p>
          <p className="font-serif text-2xl font-semibold text-stone-900 tabular-nums mt-1">
            {pendingRequests.length}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-[#fbf9f5] border border-stone-200">
          <p className="text-xs text-stone-500">Admin Keluarga Aktif</p>
          <p className="font-serif text-2xl font-semibold text-stone-900 tabular-nums mt-1">
            {familyAdmins.length}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-[#fbf9f5] border border-stone-200">
          <p className="text-xs text-stone-500">Token Akses CBT</p>
          <p className="font-serif text-2xl font-semibold text-stone-900 tabular-nums mt-1">
            {codes.filter((c) => c.active).length} aktif
          </p>
        </div>
        <div className="p-4 rounded-xl bg-[#fbf9f5] border border-stone-200">
          <p className="text-xs text-stone-500">Total Buku Terbit</p>
          <p className="font-serif text-2xl font-semibold text-stone-900 tabular-nums mt-1">
            {books.length}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Bagian 1: Pembuat Password / Kode Akses ala CBT Sekolah */}
        <section className="p-6 rounded-xl bg-[#fbf9f5] border border-stone-200 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-xl font-semibold text-stone-900 flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#78350f]" /> Token / Password CBT
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Bagikan token ini agar calon Admin Keluarga bisa mendaftar mandiri.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleCreateCodeSubmit}
            className="p-4 rounded-lg bg-white border border-stone-200 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Password / Token
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={rawCode}
                    onChange={(e) => setRawCode(e.target.value)}
                    placeholder="SILSILAH-2026"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 font-mono text-xs uppercase focus:outline-none focus:border-amber-900"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setRawCode(generateRandomCbtToken())}
                    className="px-2.5 py-2 rounded-lg border border-stone-300 hover:bg-stone-100 text-xs cursor-pointer"
                    title="Acak Token Baru"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Batas Pemakai (0 = tak terbatas)
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={maxUses}
                  onChange={(e) => setMaxUses(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs tabular-nums focus:outline-none focus:border-amber-900"
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                Keterangan / Nama Penerima
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Contoh: Undangan Keluarga Besar Pak Budi"
                className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs focus:outline-none focus:border-amber-900"
                required
              />
            </div>
            <button
              type="submit"
              disabled={isBusy}
              className="px-4 py-2 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> Buat Token Akses
            </button>
            {errorMsg && <p className="text-xs text-red-700">{errorMsg}</p>}
          </form>

          {codes.length === 0 ? (
            <p className="text-xs text-stone-500 text-center py-4 border border-dashed border-stone-300 rounded-lg">
              Belum ada token akses dibuat.
            </p>
          ) : (
            <ul className="divide-y divide-stone-200 border border-stone-200 rounded-lg bg-white">
              {codes.map((c) => (
                <li
                  key={c.codeHash}
                  className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-stone-900">
                        {c.rawCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(c.rawCode, c.codeHash)}
                        className="text-stone-400 hover:text-stone-800 cursor-pointer"
                        title="Salin kode"
                      >
                        {copiedHash === c.codeHash ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    <p className="text-stone-500 mt-0.5">
                      {c.label} · Terpakai{' '}
                      <span className="tabular-nums font-medium text-stone-700">
                        {c.usedCount ?? 0}/{c.maxUses === 0 ? '∞' : c.maxUses}
                      </span>{' '}
                      · {c.active ? 'Aktif' : 'Nonaktif'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void onToggleCode(c, !c.active)}
                      className="px-2.5 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-100 text-stone-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Power className="w-3.5 h-3.5" /> {c.active ? 'Matikan' : 'Aktifkan'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void onDeleteCode(c.codeHash)}
                      className="p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                      title="Hapus token"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Bagian 2: Persetujuan Pendaftaran Admin Keluarga */}
        <section className="p-6 rounded-xl bg-[#fbf9f5] border border-stone-200 space-y-5">
          <div>
            <h3 className="font-serif text-xl font-semibold text-stone-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#14532d]" /> Permohonan Admin Keluarga
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Setujui atau tolak user yang mendaftar tanpa token CBT.
            </p>
          </div>

          {requests.length === 0 ? (
            <p className="text-xs text-stone-500 text-center py-8 border border-dashed border-stone-300 rounded-lg">
              Belum ada permohonan pendaftaran masuk.
            </p>
          ) : (
            <ul className="divide-y divide-stone-200 border border-stone-200 rounded-lg bg-white">
              {requests.map((r) => (
                <li key={r.uid} className="p-4 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-900">{r.displayName}</p>
                      <p className="text-stone-500">
                        {r.email} · Rencana Buku: <strong className="text-stone-800">{r.familyTitle}</strong>
                      </p>
                      {r.note && <p className="text-stone-600 mt-1 italic">"{r.note}"</p>}
                    </div>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        r.status === 'approved'
                          ? 'text-emerald-800'
                          : r.status === 'rejected'
                            ? 'text-red-700'
                            : 'text-amber-800'
                      }`}
                    >
                      {r.status === 'approved'
                        ? 'Disetujui'
                        : r.status === 'rejected'
                          ? 'Ditolak'
                          : 'Menunggu'}
                    </span>
                  </div>
                  {r.status === 'pending' && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onApproveRequest(r)}
                        className="px-3 py-1.5 rounded-lg bg-[#14532d] hover:bg-emerald-900 text-white font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" /> Setujui
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onRejectRequest(r)}
                        className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <X className="w-3.5 h-3.5" /> Tolak
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="pt-2 space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Daftar Buku Terbit ({books.length})
            </h4>
            {books.length === 0 ? (
              <p className="text-xs text-stone-500">Belum ada buku dibuat.</p>
            ) : (
              <ul className="divide-y divide-stone-200 border border-stone-200 rounded-lg bg-white">
                {books.map((b) => (
                  <li key={b.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-900 truncate">{b.bookTitle}</p>
                      <p className="text-stone-500 truncate">
                        Admin: {b.ownerName} ({b.ownerEmail}) ·{' '}
                        <span className="tabular-nums">{Object.keys(b.people).length}</span> anggota
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onOpenBook(b.id)}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-100 font-medium cursor-pointer whitespace-nowrap"
                    >
                      Buka
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
