import React, { useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Link2,
  Plus,
  Power,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AdminCodeRecord,
  AdminRequestRecord,
  CloudBookRecord,
  FamilyAdminInviteRecord,
  FamilyAdminRecord,
  ShortLinkRecord,
} from '../types/family';

interface AppAdminPanelProps {
  requests: AdminRequestRecord[];
  familyAdmins: FamilyAdminRecord[];
  invites: FamilyAdminInviteRecord[];
  codes: AdminCodeRecord[];
  books: CloudBookRecord[];
  shortLinks: ShortLinkRecord[];
  isBusy: boolean;
  onRefresh: () => Promise<void>;
  onApproveRequest: (req: AdminRequestRecord) => Promise<void>;
  onRejectRequest: (req: AdminRequestRecord) => Promise<void>;
  onAddFamilyAdmin: (email: string, name: string) => Promise<void>;
  onRemoveFamilyAdmin: (admin: FamilyAdminRecord) => Promise<void>;
  onRemoveFamilyAdminInvite: (email: string) => Promise<void>;
  onCreateCode: (rawCode: string, label: string, maxUses: number) => Promise<void>;
  onToggleCode: (code: AdminCodeRecord, nextActive: boolean) => Promise<void>;
  onDeleteCode: (codeHash: string) => Promise<void>;
  onOpenBook: (bookId: string) => Promise<void>;
  onManageShortLink: (book: CloudBookRecord, currentSlug: string | null) => void;
}

const generateRandomAccessCode = () => {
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
  invites,
  codes,
  books,
  shortLinks,
  isBusy,
  onRefresh,
  onApproveRequest,
  onRejectRequest,
  onAddFamilyAdmin,
  onRemoveFamilyAdmin,
  onRemoveFamilyAdminInvite,
  onCreateCode,
  onToggleCode,
  onDeleteCode,
  onOpenBook,
  onManageShortLink,
}) => {
  const [rawCode, setRawCode] = useState(() => generateRandomAccessCode());
  const [label, setLabel] = useState('');
  const [maxUses, setMaxUses] = useState('1');
  const [copiedHash, setCopiedHash] = useState<string | null>(null);
  const [codeErrorMsg, setCodeErrorMsg] = useState('');

  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [adminErrorMsg, setAdminErrorMsg] = useState('');
  const [adminSuccessMsg, setAdminSuccessMsg] = useState('');
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);

  const pendingRequests = requests.filter((r) => r.status === 'pending');

  const handleCreateCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeErrorMsg('');
    try {
      await onCreateCode(rawCode, label, Number(maxUses || 0));
      setRawCode(generateRandomAccessCode());
      setLabel('');
      setMaxUses('1');
    } catch (err) {
      setCodeErrorMsg(err instanceof Error ? err.message : 'Gagal membuat password akses.');
    }
  };

  const handleAddFamilyAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminErrorMsg('');
    setAdminSuccessMsg('');
    try {
      await onAddFamilyAdmin(newAdminEmail, newAdminName);
      setAdminSuccessMsg(
        `Akses Admin Keluarga untuk ${newAdminEmail.trim().toLowerCase()} berhasil diproses.`
      );
      setNewAdminName('');
      setNewAdminEmail('');
    } catch (err) {
      setAdminErrorMsg(err instanceof Error ? err.message : 'Gagal menambahkan Admin Keluarga.');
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
            Manajemen Akses & Password Admin Keluarga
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
          <p className="text-xs text-stone-500">Kode / Password Akses</p>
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

      {/* Bagian Utama: Tambah & Kurangi User Admin Keluarga */}
      <section className="p-6 rounded-xl bg-[#fbf9f5] border border-stone-200 space-y-5">
        <div>
          <h3 className="font-serif text-xl font-semibold text-stone-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-[#78350f]" /> Kelola Akun Admin Keluarga
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Tambah atau hapus user Admin Keluarga secara langsung menggunakan alamat email Google mereka.
          </p>
        </div>

        <form
          onSubmit={handleAddFamilyAdminSubmit}
          className="p-4 rounded-lg bg-white border border-stone-200 space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                Nama Admin Keluarga
              </label>
              <input
                type="text"
                value={newAdminName}
                onChange={(e) => setNewAdminName(e.target.value)}
                placeholder="Contoh: Bpk. Hendro Wijaya"
                className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs focus:outline-none focus:border-amber-900"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                Email Akun Google
              </label>
              <input
                type="email"
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                placeholder="contoh@gmail.com"
                className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs focus:outline-none focus:border-amber-900"
                required
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={isBusy}
                className="w-full md:w-auto px-4 py-2 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4" /> Tambah Admin Keluarga
              </button>
            </div>
          </div>
          <p className="text-[11px] text-stone-500">
            Jika pemilik email sudah pernah login, akses langsung aktif. Jika belum pernah login, akun otomatis aktif saat login Google pertama kali.
          </p>
          {adminErrorMsg && <p className="text-xs text-red-700 font-medium">{adminErrorMsg}</p>}
          {adminSuccessMsg && (
            <p className="text-xs text-emerald-800 font-medium">{adminSuccessMsg}</p>
          )}
        </form>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Daftar Admin Keluarga Aktif */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Admin Keluarga Terdaftar ({familyAdmins.length})
            </h4>
            {familyAdmins.length === 0 ? (
              <p className="text-xs text-stone-500 text-center py-6 border border-dashed border-stone-300 rounded-lg bg-white">
                Belum ada Admin Keluarga terdaftar.
              </p>
            ) : (
              <ul className="divide-y divide-stone-200 border border-stone-200 rounded-lg bg-white">
                {familyAdmins.map((admin) => (
                  <li
                    key={admin.uid}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-900 truncate">{admin.displayName}</p>
                      <p className="text-stone-500 truncate">
                        {admin.email} ·{' '}
                        {admin.approvedBy === 'code' ? 'Password Akses' : 'Ditambahkan Admin'} ·{' '}
                        <span className={admin.bookId ? 'text-emerald-800 font-medium' : 'text-stone-600'}>
                          {admin.bookId ? 'Sudah punya 1 buku' : 'Belum buat buku'}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {confirmRemoveUid === admin.uid ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setConfirmRemoveUid(null);
                              await onRemoveFamilyAdmin(admin);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmRemoveUid(null)}
                            className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-stone-700 hover:bg-stone-100 cursor-pointer whitespace-nowrap"
                          >
                            Batal
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmRemoveUid(admin.uid)}
                          className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Hapus Admin
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Undangan Menunggu Login Pertama */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Undangan Menunggu Login Pertama ({invites.length})
            </h4>
            {invites.length === 0 ? (
              <p className="text-xs text-stone-500 text-center py-6 border border-dashed border-stone-300 rounded-lg bg-white">
                Tidak ada undangan Admin Keluarga yang menunggu login.
              </p>
            ) : (
              <ul className="divide-y divide-stone-200 border border-stone-200 rounded-lg bg-white">
                {invites.map((invite) => (
                  <li
                    key={invite.email}
                    className="p-3.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-900 truncate">{invite.displayName}</p>
                      <p className="text-stone-500 truncate">
                        {invite.email} · Menunggu login Google pertama
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void onRemoveFamilyAdminInvite(invite.email)}
                      className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      Batalkan
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Bagian 1: Pembuat Password / Kode Akses */}
        <section className="p-6 rounded-xl bg-[#fbf9f5] border border-stone-200 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-xl font-semibold text-stone-900 flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#78350f]" /> Kode / Password Akses
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Bagikan kode atau password ini agar calon Admin Keluarga bisa mendaftar mandiri.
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
                  Password / Kode Akses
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
                    onClick={() => setRawCode(generateRandomAccessCode())}
                    className="px-2.5 py-2 rounded-lg border border-stone-300 hover:bg-stone-100 text-xs cursor-pointer"
                    title="Acak Kode Baru"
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
              <Plus className="w-4 h-4" /> Buat Password Akses
            </button>
            {codeErrorMsg && <p className="text-xs text-red-700">{codeErrorMsg}</p>}
          </form>

          {codes.length === 0 ? (
            <p className="text-xs text-stone-500 text-center py-4 border border-dashed border-stone-300 rounded-lg">
              Belum ada password akses dibuat.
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
                      title="Hapus password akses"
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
              Setujui atau tolak user yang mendaftar tanpa password akses.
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
                {books.map((b) => {
                  const link = shortLinks.find((l) => l.bookId === b.id) || null;
                  return (
                    <li
                      key={b.id}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-stone-900 truncate">{b.bookTitle}</p>
                        <p className="text-stone-500 truncate">
                          Admin: {b.ownerName} ({b.ownerEmail}) ·{' '}
                          <span className="tabular-nums">{Object.keys(b.people).length}</span>{' '}
                          anggota
                          {link ? ` · /${link.slug}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onManageShortLink(b, link?.slug || null)}
                          className="px-3 py-1.5 rounded-lg border border-[#78350f]/40 text-[#78350f] hover:bg-stone-100 font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Link2 className="w-3.5 h-3.5" />{' '}
                          {link ? 'Atur Link' : 'Buat Link'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onOpenBook(b.id)}
                          className="px-3 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-100 font-medium cursor-pointer whitespace-nowrap"
                        >
                          Buka
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
