import React, { useRef, useState } from 'react';
import { BookPlus, Upload, X } from 'lucide-react';
import { FamilyBookData, Gender } from '../types/family';

interface CreateBookModalProps {
  isOpen: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onCreateBook: (bookData: FamilyBookData) => Promise<void>;
}

export const CreateBookModal: React.FC<CreateBookModalProps> = ({
  isOpen,
  isSubmitting,
  onClose,
  onCreateBook,
}) => {
  const [mode, setMode] = useState<'form' | 'import'>('form');
  const [bookTitle, setBookTitle] = useState('');
  const [husbandName, setHusbandName] = useState('');
  const [husbandNickname, setHusbandNickname] = useState('');
  const [husbandGender, setHusbandGender] = useState<Gender>('M');
  const [husbandBirthYear, setHusbandBirthYear] = useState('');
  const [husbandDeathYear, setHusbandDeathYear] = useState('');
  const [wifeName, setWifeName] = useState('');
  const [wifeNickname, setWifeNickname] = useState('');
  const [wifeGender, setWifeGender] = useState<Gender>('F');
  const [wifeBirthYear, setWifeBirthYear] = useState('');
  const [wifeDeathYear, setWifeDeathYear] = useState('');
  const [marriageYear, setMarriageYear] = useState('');
  const [residence, setResidence] = useState('');
  const [notes, setNotes] = useState('');
  const [importedBook, setImportedBook] = useState<FamilyBookData | null>(null);
  const [importedFileName, setImportedFileName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FamilyBookData;
      if (
        !parsed ||
        !parsed.people ||
        !parsed.families ||
        Object.keys(parsed.families).length === 0
      ) {
        throw new Error('Struktur JSON tidak sesuai format Buku Silsilah.');
      }
      setImportedBook(parsed);
      setImportedFileName(file.name);
      if (!bookTitle && parsed.bookTitle) {
        setBookTitle(parsed.bookTitle);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca file JSON.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    try {
      if (mode === 'import') {
        if (!importedBook) {
          setErrorMsg('Pilih file JSON cadangan terlebih dahulu.');
          return;
        }
        await onCreateBook({
          ...importedBook,
          bookTitle: bookTitle.trim() || importedBook.bookTitle || 'Buku Silsilah Keluarga',
          updatedAt: new Date().toISOString(),
        });
        return;
      }

      if (!bookTitle.trim()) {
        setErrorMsg('Judul Buku Silsilah wajib diisi.');
        return;
      }
      if (!husbandName.trim() && !wifeName.trim()) {
        setErrorMsg('Isi minimal nama Suami/Ayah atau Istri/Ibu generasi pertama.');
        return;
      }

      const people: FamilyBookData['people'] = {};
      let husbandId: string | null = null;
      let wifeId: string | null = null;

      if (husbandName.trim()) {
        husbandId = 'p-1';
        people[husbandId] = {
          id: husbandId,
          name: husbandName.trim(),
          nickname: husbandNickname.trim() || undefined,
          gender: husbandGender,
          birthYear: husbandBirthYear.trim() || undefined,
          deathYear: husbandDeathYear.trim() || undefined,
          parentFamilyId: null,
          ownFamilyIds: ['fam-1'],
        };
      }

      if (wifeName.trim()) {
        wifeId = 'p-2';
        people[wifeId] = {
          id: wifeId,
          name: wifeName.trim(),
          nickname: wifeNickname.trim() || undefined,
          gender: wifeGender,
          birthYear: wifeBirthYear.trim() || undefined,
          deathYear: wifeDeathYear.trim() || undefined,
          parentFamilyId: null,
          ownFamilyIds: ['fam-1'],
        };
      }

      const initialBook: FamilyBookData = {
        bookTitle: bookTitle.trim(),
        rootFamilyId: 'fam-1',
        updatedAt: new Date().toISOString(),
        people,
        families: {
          'fam-1': {
            id: 'fam-1',
            husbandId,
            wifeId,
            marriageYear: marriageYear.trim() || undefined,
            residence: residence.trim() || undefined,
            notes: notes.trim() || undefined,
            childrenIds: [],
          },
        },
      };

      await onCreateBook(initialBook);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat buku baru.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/60 flex items-center justify-center p-4">
      <div className="bg-[#fbf9f5] border border-stone-300 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 md:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-stone-500">
              Kuota Admin Keluarga · 1 Buku Permanen
            </p>
            <h2 className="font-serif text-2xl font-semibold text-stone-900 mt-1">
              Buat Buku Silsilah Sesungguhnya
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

        <div className="flex items-center gap-1 p-1 bg-stone-200/70 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setMode('form')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'form'
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Mulai dari Data Awal
          </button>
          <button
            type="button"
            onClick={() => setMode('import')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'import'
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Impor dari JSON Lokal
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              Judul Buku Silsilah *
            </label>
            <input
              type="text"
              value={bookTitle}
              onChange={(e) => setBookTitle(e.target.value)}
              placeholder="Contoh: Buku Silsilah Keluarga Besar Kartowijoyo"
              className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-amber-900"
              required
            />
          </div>

          {mode === 'form' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="space-y-2.5 p-4 rounded-lg border border-stone-200 bg-white">
                  <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Generasi 1 · Suami / Ayah
                  </p>
                  <input
                    type="text"
                    value={husbandName}
                    onChange={(e) => setHusbandName(e.target.value)}
                    placeholder="Nama lengkap"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:border-amber-900"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={husbandNickname}
                      onChange={(e) => setHusbandNickname(e.target.value)}
                      placeholder="Panggilan (opsional)"
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs focus:outline-none focus:border-amber-900"
                    />
                    <select
                      value={husbandGender}
                      onChange={(e) => setHusbandGender(e.target.value as Gender)}
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs bg-white focus:outline-none focus:border-amber-900"
                    >
                      <option value="M">Laki-laki</option>
                      <option value="F">Perempuan</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={husbandBirthYear}
                      onChange={(e) => setHusbandBirthYear(e.target.value)}
                      placeholder="Tahun lahir (opsional)"
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs focus:outline-none focus:border-amber-900"
                    />
                    <input
                      type="text"
                      value={husbandDeathYear}
                      onChange={(e) => setHusbandDeathYear(e.target.value)}
                      placeholder="Tahun meninggal"
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs focus:outline-none focus:border-amber-900"
                    />
                  </div>
                </div>

                <div className="space-y-2.5 p-4 rounded-lg border border-stone-200 bg-white">
                  <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Generasi 1 · Istri / Ibu
                  </p>
                  <input
                    type="text"
                    value={wifeName}
                    onChange={(e) => setWifeName(e.target.value)}
                    placeholder="Nama lengkap"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:border-amber-900"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={wifeNickname}
                      onChange={(e) => setWifeNickname(e.target.value)}
                      placeholder="Panggilan (opsional)"
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs focus:outline-none focus:border-amber-900"
                    />
                    <select
                      value={wifeGender}
                      onChange={(e) => setWifeGender(e.target.value as Gender)}
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs bg-white focus:outline-none focus:border-amber-900"
                    >
                      <option value="F">Perempuan</option>
                      <option value="M">Laki-laki</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={wifeBirthYear}
                      onChange={(e) => setWifeBirthYear(e.target.value)}
                      placeholder="Tahun lahir (opsional)"
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs focus:outline-none focus:border-amber-900"
                    />
                    <input
                      type="text"
                      value={wifeDeathYear}
                      onChange={(e) => setWifeDeathYear(e.target.value)}
                      placeholder="Tahun meninggal"
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs focus:outline-none focus:border-amber-900"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Tahun Menikah (opsional)
                  </label>
                  <input
                    type="text"
                    value={marriageYear}
                    onChange={(e) => setMarriageYear(e.target.value)}
                    placeholder="Contoh: 1968"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-amber-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Domisili Asal (opsional)
                  </label>
                  <input
                    type="text"
                    value={residence}
                    onChange={(e) => setResidence(e.target.value)}
                    placeholder="Contoh: Yogyakarta"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-amber-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Catatan Pembuka Keluarga (opsional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ringkasan sejarah keluarga generasi pertama..."
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-amber-900"
                />
              </div>
            </>
          ) : (
            <div className="p-5 rounded-lg border border-dashed border-stone-300 bg-white space-y-3">
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="hidden"
              />
              <p className="text-sm text-stone-600">
                Pilih file cadangan <span className="font-mono text-xs">.json</span> yang pernah
                Anda ekspor sebelumnya untuk langsung dijadikan buku resmi Anda.
              </p>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="px-4 py-2 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-xs font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-4 h-4" /> Pilih File JSON
              </button>
              {importedFileName && (
                <p className="text-xs text-emerald-800 font-medium">
                  File siap diimpor: {importedFileName} (
                  {Object.keys(importedBook?.people || {}).length} anggota)
                </p>
              )}
            </div>
          )}

          {errorMsg && (
            <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-stone-300 text-stone-700 hover:bg-stone-100 text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <BookPlus className="w-4 h-4" />
              {isSubmitting ? 'Membuat Buku...' : 'Buat Buku Sekarang'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
