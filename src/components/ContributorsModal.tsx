import React, { useState } from 'react';
import { Trash2, UserPlus, X } from 'lucide-react';
import { BookMemberRecord } from '../types/family';

interface ContributorsModalProps {
  isOpen: boolean;
  bookTitle: string;
  members: BookMemberRecord[];
  isBusy: boolean;
  onClose: () => void;
  onAddMember: (email: string, name: string) => Promise<void>;
  onRemoveMember: (email: string) => Promise<void>;
}

export const ContributorsModal: React.FC<ContributorsModalProps> = ({
  isOpen,
  bookTitle,
  members,
  isBusy,
  onClose,
  onAddMember,
  onRemoveMember,
}) => {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await onAddMember(email, name);
      setEmail('');
      setName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambahkan anggota.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/60 flex items-center justify-center p-4">
      <div className="bg-[#fbf9f5] border border-stone-300 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 md:p-8 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-stone-500">
              Anggota Kolaborator (Non-Admin)
            </p>
            <h2 className="font-serif text-xl font-semibold text-stone-900 mt-1">
              Kelola Pengisi Buku: {bookTitle}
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
          Anggota yang didaftarkan dapat membantu menambah dan memperbarui anggota keluarga pada
          buku ini menggunakan akun Google mereka, namun tidak dapat membuat buku baru sendiri
          kecuali mereka mendaftar terpisah sebagai Admin Keluarga.
        </p>

        <form onSubmit={handleSubmit} className="space-y-3 p-4 rounded-lg border border-stone-200 bg-white">
          <p className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
            <UserPlus className="w-4 h-4 text-[#78350f]" /> Tambah Anggota Pembantu
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama anggota"
              className="px-3 py-2 rounded-lg border border-stone-300 text-xs focus:outline-none focus:border-amber-900"
              required
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Google anggota"
              className="px-3 py-2 rounded-lg border border-stone-300 text-xs focus:outline-none focus:border-amber-900"
              required
            />
          </div>
          <button
            type="submit"
            disabled={isBusy}
            className="px-4 py-2 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {isBusy ? 'Menyimpan...' : 'Tambahkan Anggota'}
          </button>
          {errorMsg && <p className="text-xs text-red-700">{errorMsg}</p>}
        </form>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
            Daftar Anggota Terdaftar ({members.length})
          </h3>
          {members.length === 0 ? (
            <p className="text-xs text-stone-500 py-4 text-center border border-dashed border-stone-300 rounded-lg">
              Belum ada anggota pembantu pada buku ini.
            </p>
          ) : (
            <ul className="divide-y divide-stone-200 border border-stone-200 rounded-lg bg-white">
              {members.map((m) => (
                <li
                  key={m.email}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-stone-900 truncate">{m.name}</p>
                    <p className="text-stone-500 truncate">{m.email}</p>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRemoveMember(m.email)}
                    className="px-2.5 py-1.5 rounded-lg text-red-700 hover:bg-red-50 border border-red-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Hapus
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
