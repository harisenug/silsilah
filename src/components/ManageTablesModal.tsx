import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ArrowUpCircle, Check, Home, Layers, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { FamilyBookData, Person } from '../types/family';

export type ManageTablesTab = 'list' | 'ancestor' | 'new' | 'replace';

export interface AddAncestorTablePayload {
  targetPersonId: string;
  fatherName: string;
  motherName: string;
  marriageYear?: string;
  residence?: string;
  siblingsRaw?: string;
  setAsRoot: boolean;
}

export interface AddStandaloneTablePayload {
  husbandName: string;
  wifeName: string;
  marriageYear?: string;
  residence?: string;
  notes?: string;
  setAsRoot: boolean;
}

export interface ReplaceTablePayload {
  familyId: string;
  husbandName: string;
  wifeName: string;
  marriageYear?: string;
  residence?: string;
  notes?: string;
}

interface ManageTablesModalProps {
  isOpen: boolean;
  book: FamilyBookData;
  currentFamilyId: string;
  familyGeneration: Record<string, number>;
  initialTab?: ManageTablesTab;
  initialTargetPersonId?: string | null;
  onClose: () => void;
  onSelectFamily: (familyId: string) => void;
  onSetRootFamily: (familyId: string) => void;
  onAddAncestorTable: (payload: AddAncestorTablePayload) => void;
  onAddStandaloneTable: (payload: AddStandaloneTablePayload) => void;
  onReplaceTable: (payload: ReplaceTablePayload) => void;
  onDeleteTable: (familyId: string) => void;
}

export const ManageTablesModal: React.FC<ManageTablesModalProps> = ({
  isOpen,
  book,
  currentFamilyId,
  familyGeneration,
  initialTab = 'list',
  initialTargetPersonId = null,
  onClose,
  onSelectFamily,
  onSetRootFamily,
  onAddAncestorTable,
  onAddStandaloneTable,
  onReplaceTable,
  onDeleteTable,
}) => {
  const [activeTab, setActiveTab] = useState<ManageTablesTab>(initialTab);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Kandidat tokoh yang belum memiliki keluarga asal (bisa ditelusuri leluhurnya)
  const parentlessPeople: Person[] = useMemo(() => {
    return Object.values(book.people).filter((p) => !p.parentFamilyId);
  }, [book.people]);

  // State Tab Leluhur
  const [targetPersonId, setTargetPersonId] = useState<string>('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [ancestorMarriageYear, setAncestorMarriageYear] = useState('');
  const [ancestorResidence, setAncestorResidence] = useState('');
  const [siblingsRaw, setSiblingsRaw] = useState('');
  const [ancestorSetAsRoot, setAncestorSetAsRoot] = useState(true);

  // State Tab Tambah Tabel Baru
  const [newHusbandName, setNewHusbandName] = useState('');
  const [newWifeName, setNewWifeName] = useState('');
  const [newMarriageYear, setNewMarriageYear] = useState('');
  const [newResidence, setNewResidence] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newSetAsRoot, setNewSetAsRoot] = useState(false);

  // State Tab Ganti Isi Tabel
  const [replaceFamilyId, setReplaceFamilyId] = useState(currentFamilyId);
  const [replaceHusbandName, setReplaceHusbandName] = useState('');
  const [replaceWifeName, setReplaceWifeName] = useState('');
  const [replaceMarriageYear, setReplaceMarriageYear] = useState('');
  const [replaceResidence, setReplaceResidence] = useState('');
  const [replaceNotes, setReplaceNotes] = useState('');

  const syncReplaceFields = (famId: string) => {
    const fam = book.families[famId];
    if (!fam) return;
    setReplaceFamilyId(famId);
    setReplaceHusbandName(fam.husbandId ? book.people[fam.husbandId]?.name || '' : '');
    setReplaceWifeName(fam.wifeId ? book.people[fam.wifeId]?.name || '' : '');
    setReplaceMarriageYear(fam.marriageYear || '');
    setReplaceResidence(fam.residence || '');
    setReplaceNotes(fam.notes || '');
  };

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setConfirmDeleteId(null);
    setErrorMsg(null);

    const curFam = book.families[currentFamilyId];
    const defaultTarget =
      (initialTargetPersonId && book.people[initialTargetPersonId] && !book.people[initialTargetPersonId].parentFamilyId
        ? initialTargetPersonId
        : null) ||
      (curFam?.husbandId && !book.people[curFam.husbandId]?.parentFamilyId ? curFam.husbandId : null) ||
      (curFam?.wifeId && !book.people[curFam.wifeId]?.parentFamilyId ? curFam.wifeId : null) ||
      parentlessPeople[0]?.id ||
      '';

    setTargetPersonId(defaultTarget);
    const rootFam = book.families[book.rootFamilyId];
    const isTargetInRoot = Boolean(
      defaultTarget &&
        rootFam &&
        (rootFam.husbandId === defaultTarget || rootFam.wifeId === defaultTarget)
    );
    setAncestorSetAsRoot(isTargetInRoot);

    setFatherName('');
    setMotherName('');
    setAncestorMarriageYear('');
    setAncestorResidence('');
    setSiblingsRaw('');

    setNewHusbandName('');
    setNewWifeName('');
    setNewMarriageYear('');
    setNewResidence('');
    setNewNotes('');
    setNewSetAsRoot(false);

    syncReplaceFields(currentFamilyId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTab, initialTargetPersonId, currentFamilyId]);

  if (!isOpen) return null;

  const familiesList = Object.values(book.families);
  const canDeleteAny = familiesList.length > 1;

  const handleTargetChange = (personId: string) => {
    setTargetPersonId(personId);
    const rootFam = book.families[book.rootFamilyId];
    const isTargetInRoot = Boolean(
      rootFam && (rootFam.husbandId === personId || rootFam.wifeId === personId)
    );
    setAncestorSetAsRoot(isTargetInRoot);
  };

  const handleSubmitAncestor = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!targetPersonId) {
      setErrorMsg('Pilih tokoh keturunan yang akan ditambahkan tabel leluhurnya.');
      return;
    }
    if (!fatherName.trim() && !motherName.trim()) {
      setErrorMsg('Isi minimal salah satu nama Ayah atau Ibu (Mbah Buyut).');
      return;
    }
    onAddAncestorTable({
      targetPersonId,
      fatherName: fatherName.trim(),
      motherName: motherName.trim(),
      marriageYear: ancestorMarriageYear.trim() || undefined,
      residence: ancestorResidence.trim() || undefined,
      siblingsRaw: siblingsRaw.trim() || undefined,
      setAsRoot: ancestorSetAsRoot,
    });
    onClose();
  };

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!newHusbandName.trim() && !newWifeName.trim()) {
      setErrorMsg('Isi minimal nama Suami/Ayah atau Istri/Ibu untuk tabel baru.');
      return;
    }
    onAddStandaloneTable({
      husbandName: newHusbandName.trim(),
      wifeName: newWifeName.trim(),
      marriageYear: newMarriageYear.trim() || undefined,
      residence: newResidence.trim() || undefined,
      notes: newNotes.trim() || undefined,
      setAsRoot: newSetAsRoot,
    });
    onClose();
  };

  const handleSubmitReplace = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!replaceFamilyId || !book.families[replaceFamilyId]) {
      setErrorMsg('Tabel tujuan tidak ditemukan.');
      return;
    }
    if (!replaceHusbandName.trim() && !replaceWifeName.trim()) {
      setErrorMsg('Isi minimal satu nama Suami/Ayah atau Istri/Ibu.');
      return;
    }
    onReplaceTable({
      familyId: replaceFamilyId,
      husbandName: replaceHusbandName.trim(),
      wifeName: replaceWifeName.trim(),
      marriageYear: replaceMarriageYear.trim() || undefined,
      residence: replaceResidence.trim() || undefined,
      notes: replaceNotes.trim() || undefined,
    });
    onClose();
  };

  const formatPersonRoleHint = (p: Person): string => {
    const fam = p.ownFamilyIds[0] ? book.families[p.ownFamilyIds[0]] : undefined;
    if (!fam) return p.name;
    const isRoot = fam.id === book.rootFamilyId;
    const gen = familyGeneration[fam.id];
    const pos = fam.husbandId === p.id ? 'Suami/Ayah' : 'Istri/Ibu';
    const ctx = isRoot ? 'Pusat Trah · Gen. 1' : gen ? `Generasi ${gen}` : 'Cabang';
    return `${p.name} (${pos} · ${ctx})`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/60 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#fbf9f5] border border-stone-300 rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-[#f7f4ee]">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-stone-500 font-semibold">
              Administrasi Tabel Silsilah
            </p>
            <h2 className="font-serif text-xl font-semibold text-stone-900">
              Kelola Tabel Keluarga &amp; Jejak Leluhur
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-3 border-b border-stone-200 bg-[#f7f4ee] flex items-center gap-5 overflow-x-auto text-xs font-medium">
          <button
            type="button"
            onClick={() => {
              setActiveTab('list');
              setErrorMsg(null);
            }}
            className={`pb-2.5 border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'list'
                ? 'border-[#78350f] text-stone-900 font-semibold'
                : 'border-transparent text-stone-600 hover:text-stone-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> Daftar Tabel ({familiesList.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('ancestor');
              setErrorMsg(null);
            }}
            className={`pb-2.5 border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'ancestor'
                ? 'border-[#78350f] text-stone-900 font-semibold'
                : 'border-transparent text-stone-600 hover:text-stone-900'
            }`}
          >
            <ArrowUpCircle className="w-3.5 h-3.5" /> + Tabel Leluhur (Generasi Atas)
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('new');
              setErrorMsg(null);
            }}
            className={`pb-2.5 border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'new'
                ? 'border-[#78350f] text-stone-900 font-semibold'
                : 'border-transparent text-stone-600 hover:text-stone-900'
            }`}
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Tabel Baru
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('replace');
              setErrorMsg(null);
            }}
            className={`pb-2.5 border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'replace'
                ? 'border-[#78350f] text-stone-900 font-semibold'
                : 'border-transparent text-stone-600 hover:text-stone-900'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" /> Ganti Isi Tabel
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {errorMsg}
            </div>
          )}

          {/* TAB 1: DAFTAR TABEL */}
          {activeTab === 'list' && (
            <div className="space-y-3">
              <p className="text-xs text-stone-600 leading-relaxed">
                Setiap tabel mewakili satu keluarga inti (satu halaman buku). Anda dapat membuka,
                mengubah <strong>Pusat Trah (Generasi 1)</strong>, mengganti pasangan pada tabel,
                atau menghapus tabel yang tidak diperlukan.
              </p>

              <ul className="divide-y divide-stone-200 border border-stone-200 rounded-xl bg-white overflow-hidden">
                {familiesList.map((fam, idx) => {
                  const hName = fam.husbandId ? book.people[fam.husbandId]?.name : '—';
                  const wName = fam.wifeId ? book.people[fam.wifeId]?.name : '—';
                  const isRoot = fam.id === book.rootFamilyId;
                  const gen = familyGeneration[fam.id];
                  const isActive = fam.id === currentFamilyId;

                  return (
                    <li
                      key={fam.id}
                      className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isActive ? 'bg-amber-50/50' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-sm font-serif font-semibold text-stone-900">
                          <span>
                            Hal {idx + 1}: {hName} &amp; {wName}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          {isRoot
                            ? 'Pusat Trah · Generasi 1'
                            : gen
                              ? `Generasi ${gen}`
                              : 'Cabang Terpisah / Leluhur'}
                          {' · '}
                          {fam.childrenIds.length} anak
                          {fam.residence ? ` · ${fam.residence}` : ''}
                          {isActive ? ' · Sedang dibuka' : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectFamily(fam.id);
                            onClose();
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-medium text-stone-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          Buka <ArrowRight className="w-3 h-3" />
                        </button>

                        {!isRoot && (
                          <button
                            type="button"
                            onClick={() => onSetRootFamily(fam.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#78350f]/40 bg-white hover:bg-amber-50 text-xs font-medium text-[#78350f] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            title="Jadikan tabel ini sebagai Generasi 1 / awal bagan"
                          >
                            <Home className="w-3 h-3" /> Pusat Trah
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            syncReplaceFields(fam.id);
                            setActiveTab('replace');
                            setErrorMsg(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-medium text-stone-700 cursor-pointer whitespace-nowrap"
                        >
                          Ganti
                        </button>

                        {confirmDeleteId === fam.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteTable(fam.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Check className="w-3 h-3" /> Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 rounded-lg border border-stone-300 bg-white text-xs text-stone-700 cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!canDeleteAny}
                            onClick={() => setConfirmDeleteId(fam.id)}
                            title={
                              canDeleteAny
                                ? 'Hapus tabel ini'
                                : 'Minimal harus tersisa 1 tabel dalam buku'
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-xs font-medium text-red-700 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                          >
                            <Trash2 className="w-3 h-3" /> Hapus
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* TAB 2: TAMBAH TABEL LELUHUR */}
          {activeTab === 'ancestor' && (
            <form onSubmit={handleSubmitAncestor} className="space-y-4">
              <div className="p-3.5 rounded-lg bg-[#f2ede3] border border-stone-200 text-xs text-stone-700 leading-relaxed">
                Gunakan fitur ini saat menemukan <strong>generasi leluhur di atasnya</strong> (misal
                menemukan data <em>Mbah Buyut</em> dan <em>saudara-saudara Simbah</em>). Sistem akan
                membuat tabel orang tua di atas tokoh yang dipilih sekaligus mencatat saudara
                sekandungnya.
              </div>

              {parentlessPeople.length === 0 ? (
                <div className="p-4 rounded-lg border border-stone-200 bg-white text-xs text-stone-600">
                  Semua tokoh dalam buku saat ini sudah memiliki tabel keluarga asal. Anda dapat
                  membuka tabel generasi paling atas terlebih dahulu atau menambahkan tabel baru.
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-stone-800 mb-1">
                      Tokoh yang Akan Ditelusuri Orang Tua / Leluhurnya
                    </label>
                    <select
                      value={targetPersonId}
                      onChange={(e) => handleTargetChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                    >
                      {parentlessPeople.map((p) => (
                        <option key={p.id} value={p.id}>
                          {formatPersonRoleHint(p)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-stone-800 mb-1">
                        Nama Ayah (Mbah Buyut Putra)
                      </label>
                      <input
                        type="text"
                        value={fatherName}
                        onChange={(e) => setFatherName(e.target.value)}
                        placeholder="Contoh: Mbah Buyut Singo"
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-800 mb-1">
                        Nama Ibu (Mbah Buyut Putri)
                      </label>
                      <input
                        type="text"
                        value={motherName}
                        onChange={(e) => setMotherName(e.target.value)}
                        placeholder="Contoh: Nyai Buyut Sari"
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-stone-800 mb-1">
                        Tahun Menikah (opsional)
                      </label>
                      <input
                        type="text"
                        value={ancestorMarriageYear}
                        onChange={(e) => setAncestorMarriageYear(e.target.value)}
                        placeholder="Contoh: 1920"
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-800 mb-1">
                        Domisili / Asal Daerah (opsional)
                      </label>
                      <input
                        type="text"
                        value={ancestorResidence}
                        onChange={(e) => setAncestorResidence(e.target.value)}
                        placeholder="Contoh: Klaten, Jawa Tengah"
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-800 mb-1">
                      Saudara Sekandung Lainnya / Anak Mbah Buyut (opsional, pisahkan koma)
                    </label>
                    <input
                      type="text"
                      value={siblingsRaw}
                      onChange={(e) => setSiblingsRaw(e.target.value)}
                      placeholder="Contoh: Mbah Karto, Mbah Sastro, Mbah Yatmi"
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                    />
                    <p className="text-[11px] text-stone-500 mt-1">
                      Setelah tabel leluhur dibuat, Anda dapat melengkapi detail saudara atau membuat
                      halaman keluarga masing-masing di kolom Anak Kandung.
                    </p>
                  </div>

                  <label className="flex items-start gap-2.5 p-3 rounded-lg border border-stone-200 bg-white text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ancestorSetAsRoot}
                      onChange={(e) => setAncestorSetAsRoot(e.target.checked)}
                      className="mt-0.5 accent-[#78350f]"
                    />
                    <span>
                      <strong className="text-stone-900">
                        Jadikan tabel leluhur ini sebagai Pusat Trah (Generasi 1)
                      </strong>
                      <span className="block text-stone-500 mt-0.5">
                        Aktifkan jika tabel ini adalah leluhur utama di atas Perintis sekarang, agar
                        Bagan Struktur otomatis dimulai dari generasi Mbah Buyut.
                      </span>
                    </span>
                  </label>

                  <div className="pt-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-medium cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <ArrowUpCircle className="w-3.5 h-3.5" /> Buat Tabel Leluhur
                    </button>
                  </div>
                </>
              )}
            </form>
          )}

          {/* TAB 3: TAMBAH TABEL BARU */}
          {activeTab === 'new' && (
            <form onSubmit={handleSubmitNew} className="space-y-4">
              <p className="text-xs text-stone-600 leading-relaxed">
                Buat tabel keluarga baru secara terpisah (misalnya cabang saudara jauh atau keluarga
                baru yang ingin dicatat terlebih dahulu sebelum dihubungkan).
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-800 mb-1">
                    Nama Suami / Ayah
                  </label>
                  <input
                    type="text"
                    value={newHusbandName}
                    onChange={(e) => setNewHusbandName(e.target.value)}
                    placeholder="Contoh: Mbah Karto"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-800 mb-1">
                    Nama Istri / Ibu
                  </label>
                  <input
                    type="text"
                    value={newWifeName}
                    onChange={(e) => setNewWifeName(e.target.value)}
                    placeholder="Contoh: Mbah Karti"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-800 mb-1">
                    Tahun Menikah (opsional)
                  </label>
                  <input
                    type="text"
                    value={newMarriageYear}
                    onChange={(e) => setNewMarriageYear(e.target.value)}
                    placeholder="Contoh: 1955"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-800 mb-1">
                    Domisili (opsional)
                  </label>
                  <input
                    type="text"
                    value={newResidence}
                    onChange={(e) => setNewResidence(e.target.value)}
                    placeholder="Contoh: Solo, Jawa Tengah"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-800 mb-1">
                  Catatan Keluarga (opsional)
                </label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Riwayat singkat keluarga ini..."
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newSetAsRoot}
                  onChange={(e) => setNewSetAsRoot(e.target.checked)}
                  className="accent-[#78350f]"
                />
                <span>Jadikan Pusat Trah (Generasi 1 / Awal Bagan)</span>
              </label>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-medium cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Tabel Keluarga
                </button>
              </div>
            </form>
          )}

          {/* TAB 4: GANTI ISI TABEL */}
          {activeTab === 'replace' && (
            <form onSubmit={handleSubmitReplace} className="space-y-4">
              <p className="text-xs text-stone-600 leading-relaxed">
                Ganti atau perbaiki pasangan inti dan keterangan pada tabel terpilih tanpa memutus
                hubungan anak-anak yang sudah tercatat di dalamnya.
              </p>

              <div>
                <label className="block text-xs font-semibold text-stone-800 mb-1">
                  Pilih Tabel yang Akan Diganti
                </label>
                <select
                  value={replaceFamilyId}
                  onChange={(e) => syncReplaceFields(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                >
                  {familiesList.map((fam, idx) => {
                    const hName = fam.husbandId ? book.people[fam.husbandId]?.name : '—';
                    const wName = fam.wifeId ? book.people[fam.wifeId]?.name : '—';
                    return (
                      <option key={fam.id} value={fam.id}>
                        Hal {idx + 1}: {hName} &amp; {wName}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-800 mb-1">
                    Nama Suami / Ayah
                  </label>
                  <input
                    type="text"
                    value={replaceHusbandName}
                    onChange={(e) => setReplaceHusbandName(e.target.value)}
                    placeholder="Kosongkan jika tidak diisi"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-800 mb-1">
                    Nama Istri / Ibu
                  </label>
                  <input
                    type="text"
                    value={replaceWifeName}
                    onChange={(e) => setReplaceWifeName(e.target.value)}
                    placeholder="Kosongkan jika tidak diisi"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-800 mb-1">
                    Tahun Menikah
                  </label>
                  <input
                    type="text"
                    value={replaceMarriageYear}
                    onChange={(e) => setReplaceMarriageYear(e.target.value)}
                    placeholder="Opsional"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-800 mb-1">
                    Domisili
                  </label>
                  <input
                    type="text"
                    value={replaceResidence}
                    onChange={(e) => setReplaceResidence(e.target.value)}
                    placeholder="Opsional"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-800 mb-1">
                  Catatan Keluarga
                </label>
                <textarea
                  rows={2}
                  value={replaceNotes}
                  onChange={(e) => setReplaceNotes(e.target.value)}
                  placeholder="Catatan tambahan..."
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:outline-none focus:border-amber-900"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-medium cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Simpan Penggantian Tabel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
