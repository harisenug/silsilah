import React, { useState } from 'react';
import { KeyRound, Send, X } from 'lucide-react';
import { APP_ADMIN_EMAIL, APP_ADMIN_PHONE } from '../firebase';
import { AdminRequestRecord } from '../types/family';

interface FamilyAdminRegisterModalProps {
  isOpen: boolean;
  isBusy: boolean;
  existingRequest: AdminRequestRecord | null;
  onClose: () => void;
  onRedeemCode: (rawCode: string) => Promise<void>;
  onSubmitRequest: (familyTitle: string, note: string) => Promise<void>;
}

export const FamilyAdminRegisterModal: React.FC<FamilyAdminRegisterModalProps> = ({
  isOpen,
  isBusy,
  existingRequest,
  onClose,
  onRedeemCode,
  onSubmitRequest,
}) => {
  const [tab, setTab] = useState<'code' | 'request'>('code');
  const [accessCode, setAccessCode] = useState('');
  const [familyTitle, setFamilyTitle] = useState(existingRequest?.familyTitle || '');
  const [note, setNote] = useState(existingRequest?.note || '');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  if (!isOpen) return null;

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await onRedeemCode(accessCode);
      setSuccessMsg('Selamat! Akun Anda sekarang aktif sebagai Admin Keluarga.');
      setAccessCode('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memverifikasi kode akses.');
    }
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await onSubmitRequest(familyTitle, note);
      setSuccessMsg(
        `Pengajuan terkirim ke Admin Aplikasi (${APP_ADMIN_EMAIL} / Telepon & WA: ${APP_ADMIN_PHONE}). Silakan tunggu persetujuan.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim pengajuan.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/60 flex items-center justify-center p-4">
      <div className="bg-[#fbf9f5] border border-stone-300 rounded-xl max-w-lg w-full p-6 md:p-8 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-stone-500">
              Pendaftaran Admin Keluarga
            </p>
            <h2 className="font-serif text-xl font-semibold text-stone-900 mt-1">
              Aktivasi Pembuat Buku Silsilah
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/60 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-stone-600 leading-relaxed">
          Satu akun Admin Keluarga berhak membuat <strong>1 Buku Silsilah Keluarga</strong> dan
          menambahkan anggota kolaborator. Pilih salah satu jalur aktivasi di bawah ini:
        </p>

        <div className="flex items-center gap-1 p-1 bg-stone-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setTab('code');
              setErrorMsg('');
              setSuccessMsg('');
            }}
            className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'code'
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Password Akses
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('request');
              setErrorMsg('');
              setSuccessMsg('');
            }}
            className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'request'
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Daftar via Admin Aplikasi
          </button>
        </div>

        {tab === 'code' ? (
          <form onSubmit={handleCodeSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                Masukkan Password / Kode Akses
              </label>
              <input
                type="text"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder="Contoh: SILSILAH-2026"
                className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 bg-white font-mono text-sm uppercase tracking-wider focus:outline-none focus:border-amber-900"
                required
              />
              <p className="text-[11px] text-stone-500 mt-1.5">
                Password akses dibuat oleh Admin Aplikasi ({APP_ADMIN_EMAIL} · Telepon/WA:{' '}
                {APP_ADMIN_PHONE}).
              </p>
            </div>
            <button
              type="submit"
              disabled={isBusy}
              className="w-full px-4 py-2.5 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <KeyRound className="w-4 h-4" />
              {isBusy ? 'Memverifikasi...' : 'Aktifkan Sekarang'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRequestSubmit} className="space-y-4">
            {existingRequest?.status === 'pending' && (
              <div className="p-3.5 rounded-lg border border-amber-300 bg-amber-50 text-xs text-amber-950">
                Pengajuan Anda untuk buku <strong>{existingRequest.familyTitle}</strong> sedang
                menunggu persetujuan dari {APP_ADMIN_EMAIL} (Telepon/WA: {APP_ADMIN_PHONE}).
              </div>
            )}
            {existingRequest?.status === 'rejected' && (
              <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-900">
                Pengajuan sebelumnya ditolak. Anda dapat memperbarui detail di bawah ini lalu
                mengirim ulang.
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                Rencana Judul Buku Keluarga *
              </label>
              <input
                type="text"
                value={familyTitle}
                onChange={(e) => setFamilyTitle(e.target.value)}
                placeholder="Contoh: Buku Silsilah Bani H. Ahmad"
                className="w-full px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-amber-900"
                disabled={existingRequest?.status === 'pending'}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                Catatan untuk Admin Aplikasi (opsional)
              </label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Perkenalan singkat atau asal keluarga..."
                className="w-full px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-amber-900"
                disabled={existingRequest?.status === 'pending'}
              />
            </div>
            {existingRequest?.status !== 'pending' && (
              <button
                type="submit"
                disabled={isBusy}
                className="w-full px-4 py-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-stone-50 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                {isBusy ? 'Mengirim...' : 'Kirim Permohonan Persetujuan'}
              </button>
            )}
          </form>
        )}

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
