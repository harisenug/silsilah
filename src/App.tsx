import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import {
  ArrowUpCircle,
  BookOpen,
  BookPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Download,
  Edit3,
  Eye,
  GitBranch,
  Heart,
  HeartHandshake,
  Home,
  ImagePlus,
  KeyRound,
  Layers,
  Link2,
  LogIn,
  LogOut,
  Pencil,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AppAdminPanel } from './components/AppAdminPanel';
import { ContributorsModal } from './components/ContributorsModal';
import { CreateBookModal } from './components/CreateBookModal';
import { FamilyAdminRegisterModal } from './components/FamilyAdminRegisterModal';
import { FamilyTreeDiagram } from './components/FamilyTreeDiagram';
import {
  AddAncestorTablePayload,
  AddStandaloneTablePayload,
  ManageTablesModal,
  ManageTablesTab,
  ReplaceTablePayload,
} from './components/ManageTablesModal';
import { ShortLinkModal } from './components/ShortLinkModal';
import { createInitialBookData } from './data/sampleBook';
import { analyzeFamilyTree, getExpectedSpouseInLawLabel } from './utils/familyKinship';
import {
  APP_ADMIN_EMAIL,
  APP_ADMIN_PHONE,
  auth,
  DEFAULT_GOOGLE_CLIENT_ID,
  googleProvider,
} from './firebase';
import {
  activateAppAdminAsFamilyAdmin,
  addContributorToBook,
  addFamilyAdminByAppAdmin,
  approveAdminRequestByAppAdmin,
  createCbtAccessCodeByAppAdmin,
  createSingleFamilyBook,
  deleteBookShortLink,
  deleteCbtAccessCodeByAppAdmin,
  fetchWorkspaceSnapshot,
  isAppAdminUser,
  loadBookById,
  loadPublicBookBySlug,
  normalizeEmail,
  normalizeShortSlug,
  redeemAccessCodeAsFamilyAdmin,
  rejectAdminRequestByAppAdmin,
  removeContributorFromBook,
  removeFamilyAdminByAppAdmin,
  removeFamilyAdminInviteByAppAdmin,
  saveBookToCloud,
  submitAdminRegistrationRequest,
  syncUserProfile,
  toggleCbtAccessCodeByAppAdmin,
  upsertBookShortLink,
  validateShortSlug,
  WorkspaceSnapshot,
} from './services/familyCloudService';
import {
  fetchDriveImageAsObjectUrl,
  findOrCreateBookInDrive,
  requestGoogleDriveToken,
  saveBookToDrive,
  uploadPhotoToDrive,
} from './services/googleDriveService';
import {
  AdminCodeRecord,
  AdminRequestRecord,
  CloudBookRecord,
  FamilyAdminRecord,
  FamilyBookData,
  Gender,
  NuclearFamily,
  Person,
  PublicBookRecord,
} from './types/family';

type AppView = 'book' | 'diagram' | 'books' | 'admin';

function extractSharedSlugFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const querySlug = params.get('s');
  if (querySlug) {
    const normalized = normalizeShortSlug(querySlug);
    return normalized && !validateShortSlug(normalized) ? normalized : null;
  }
  const pathname = window.location.pathname.replace(/^\/+|\/+$/g, '');
  if (!pathname) return null;
  const parts = pathname.split('/');
  let rawCandidate = '';
  if (parts.length === 2 && parts[0] === 's') {
    rawCandidate = parts[1];
  } else if (parts.length === 1 && !parts[0].includes('.')) {
    rawCandidate = parts[0];
  }
  if (!rawCandidate) return null;
  const normalized = normalizeShortSlug(rawCandidate);
  if (!normalized || validateShortSlug(normalized)) return null;
  return normalized;
}

export default function App() {
  // Public Short-Link Shared Read-Only State
  const [sharedSlug, setSharedSlug] = useState<string | null>(() => extractSharedSlugFromLocation());
  const [sharedBook, setSharedBook] = useState<PublicBookRecord | null>(null);
  const [sharedLoadState, setSharedLoadState] = useState<'idle' | 'loading' | 'ready' | 'not_found'>(
    () => (extractSharedSlugFromLocation() ? 'loading' : 'idle')
  );

  // Firebase Auth & RBAC Workspace State
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot | null>(null);
  const [activeView, setActiveView] = useState<AppView>(() =>
    extractSharedSlugFromLocation() ? 'diagram' : 'book'
  );
  const [diagramFocusPersonId, setDiagramFocusPersonId] = useState<string | null>(null);
  const [activeCloudBook, setActiveCloudBook] = useState<CloudBookRecord | null>(null);
  const [hasUnsavedCloudChanges, setHasUnsavedCloudChanges] = useState(false);
  const [isWorkspaceBusy, setIsWorkspaceBusy] = useState(false);

  // Modals
  const [isRegisterAdminOpen, setIsRegisterAdminOpen] = useState(false);
  const [isCreateBookOpen, setIsCreateBookOpen] = useState(false);
  const [isContributorsOpen, setIsContributorsOpen] = useState(false);
  const [shortLinkModalTarget, setShortLinkModalTarget] = useState<{
    book: CloudBookRecord;
    currentSlug: string | null;
  } | null>(null);

  // Book Viewer & Editor State
  const [book, setBook] = useState<FamilyBookData>(() => createInitialBookData());
  const [currentFamilyId, setCurrentFamilyId] = useState<string>('fam-1');
  const [historyStack, setHistoryStack] = useState<string[]>([]);
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [editingCoupleSide, setEditingCoupleSide] = useState<'husband' | 'wife' | 'family' | null>(
    null
  );
  const [editingChildId, setEditingChildId] = useState<string | null>(null);

  // Pencarian nama anggota keluarga
  const [searchQuery, setSearchQuery] = useState<string>('');

  // State Google Drive (untuk sync backup & foto)
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(null);
  const [driveFileId, setDriveFileId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('Mode Contoh Lokal');
  const [isDriveSyncing, setIsDriveSyncing] = useState<boolean>(false);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});

  // Form tambah anak
  const [newChildName, setNewChildName] = useState('');
  const [newChildNickname, setNewChildNickname] = useState('');
  const [newChildGender, setNewChildGender] = useState<Gender>('M');
  const [newChildBirthYear, setNewChildBirthYear] = useState('');
  const [newChildDeathYear, setNewChildDeathYear] = useState('');

  // Form edit detail pasangan / keluarga inti
  const [draftName, setDraftName] = useState('');
  const [draftNickname, setDraftNickname] = useState('');
  const [draftGender, setDraftGender] = useState<Gender>('M');
  const [draftBirthYear, setDraftBirthYear] = useState('');
  const [draftDeathYear, setDraftDeathYear] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftMarriageYear, setDraftMarriageYear] = useState('');
  const [draftResidence, setDraftResidence] = useState('');

  // Hidden file inputs
  const importJsonInputRef = useRef<HTMLInputElement | null>(null);
  const bgPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const profilePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [activePhotoPersonId, setActivePhotoPersonId] = useState<string | null>(null);
  const [manageTablesModalState, setManageTablesModalState] = useState<{
    isOpen: boolean;
    tab: ManageTablesTab;
    targetPersonId?: string | null;
  }>({ isOpen: false, tab: 'list', targetPersonId: null });
  const [authErrorMessage, setAuthErrorMessage] = useState<string | null>(null);
  const [hasPendingBackupReminder, setHasPendingBackupReminder] = useState<boolean>(false);
  const [isBackupReminderDismissed, setIsBackupReminderDismissed] = useState<boolean>(false);

  const isSharedView = Boolean(sharedSlug);
  const isAppAdmin = isAppAdminUser(currentUser);
  const isUnverifiedAppAdmin = Boolean(
    currentUser?.email &&
      normalizeEmail(currentUser.email) === APP_ADMIN_EMAIL &&
      !currentUser.emailVerified
  );
  const familyAdmin = workspace?.familyAdmin ?? null;
  const isFamilyAdmin = Boolean(familyAdmin);
  const isBookOwner = Boolean(
    currentUser && activeCloudBook && activeCloudBook.ownerUid === currentUser.uid
  );
  const isBookContributor = Boolean(
    currentUser &&
      activeCloudBook &&
      !isBookOwner &&
      workspace?.memberships.some((m) => m.bookId === activeCloudBook.id)
  );
  const canEditCurrentBook =
    !isSharedView && (!activeCloudBook || isBookOwner || isBookContributor || isAppAdmin);
  const canManageTables =
    !isSharedView && canEditCurrentBook && (!activeCloudBook || isBookOwner || isAppAdmin);

  const applyBookToStage = useCallback((nextBook: FamilyBookData, cloudRecord: CloudBookRecord | null) => {
    setBook(nextBook);
    setActiveCloudBook(cloudRecord);
    setHasUnsavedCloudChanges(false);
    setHistoryStack([]);
    setEditingCoupleSide(null);
    setEditingChildId(null);
    setDiagramFocusPersonId(null);
    setHasPendingBackupReminder(false);
    setIsBackupReminderDismissed(false);
    const firstId =
      nextBook.rootFamilyId && nextBook.families[nextBook.rootFamilyId]
        ? nextBook.rootFamilyId
        : Object.keys(nextBook.families)[0] || 'fam-1';
    setCurrentFamilyId(firstId);
  }, []);

  const refreshWorkspace = useCallback(
    async (user: User, autoSelectBook = false) => {
      setIsWorkspaceBusy(true);
      try {
        await syncUserProfile(user);
        const snap = await fetchWorkspaceSnapshot(user);
        setWorkspace(snap);

        if (autoSelectBook) {
          if (snap.ownBook) {
            applyBookToStage(snap.ownBook, snap.ownBook);
            setStatusMessage(`Buku Anda: ${snap.ownBook.bookTitle}`);
          } else if (snap.memberships.length > 0) {
            const firstCollab = await loadBookById(snap.memberships[0].bookId);
            if (firstCollab) {
              applyBookToStage(firstCollab, firstCollab);
              setStatusMessage(`Kolaborasi Anggota: ${firstCollab.bookTitle}`);
            }
          } else if (snap.familyAdmin && !snap.familyAdmin.bookId) {
            setStatusMessage('Admin Keluarga Aktif · Belum membuat buku');
          } else {
            setStatusMessage('Terhubung · Mode Contoh Lokal');
          }
        }
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message : 'Gagal memuat profil akun.');
      } finally {
        setIsWorkspaceBusy(false);
      }
    },
    [applyBookToStage]
  );

  useEffect(() => {
    if (!sharedSlug) return;
    let cancelled = false;
    setSharedLoadState('loading');
    setIsEditMode(false);
    loadPublicBookBySlug(sharedSlug)
      .then((pub) => {
        if (cancelled) return;
        if (pub) {
          setSharedBook(pub);
          setSharedLoadState('ready');
          applyBookToStage(pub, null);
          setActiveView('diagram');
          setStatusMessage(`Mode Baca Saja · /${pub.activeSlug}`);
        } else {
          setSharedBook(null);
          setSharedLoadState('not_found');
          setStatusMessage('Tautan silsilah tidak ditemukan');
        }
      })
      .catch(() => {
        if (cancelled) return;
        setSharedBook(null);
        setSharedLoadState('not_found');
        setStatusMessage('Tautan silsilah tidak dapat diakses');
      });
    return () => {
      cancelled = true;
    };
  }, [sharedSlug, applyBookToStage]);

  useEffect(() => {
    getRedirectResult(auth).catch((err) => {
      const msg = err instanceof Error ? err.message : 'Login Google gagal diselesaikan.';
      setAuthErrorMessage(msg);
      setStatusMessage(msg);
    });

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
      if (user) {
        setAuthErrorMessage(null);
        void refreshWorkspace(user, !sharedSlug);
      } else {
        setWorkspace(null);
        if (!sharedSlug) {
          setActiveView('book');
          applyBookToStage(createInitialBookData(), null);
          setStatusMessage('Mode Contoh Lokal');
        }
      }
    });
    return unsubscribe;
  }, [applyBookToStage, refreshWorkspace, sharedSlug]);

  const handleExitSharedMode = () => {
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/');
    }
    setSharedSlug(null);
    setSharedBook(null);
    setSharedLoadState('idle');
    setActiveView('book');
    if (currentUser && workspace?.ownBook) {
      applyBookToStage(workspace.ownBook, workspace.ownBook);
      setStatusMessage(`Buku Anda: ${workspace.ownBook.bookTitle}`);
    } else if (currentUser && workspace?.memberships.length) {
      void loadBookById(workspace.memberships[0].bookId).then((b) => {
        if (b) {
          applyBookToStage(b, b);
          setStatusMessage(`Kolaborasi Anggota: ${b.bookTitle}`);
        }
      });
    } else {
      applyBookToStage(createInitialBookData(), null);
      setStatusMessage(currentUser ? 'Terhubung · Mode Contoh Lokal' : 'Mode Contoh Lokal');
    }
  };

  const currentFamily: NuclearFamily | undefined = book.families[currentFamilyId];
  const husband: Person | undefined = currentFamily?.husbandId
    ? book.people[currentFamily.husbandId]
    : undefined;
  const wife: Person | undefined = currentFamily?.wifeId
    ? book.people[currentFamily.wifeId]
    : undefined;

  const children: Person[] = useMemo(() => {
    if (!currentFamily) return [];
    return currentFamily.childrenIds
      .map((id) => book.people[id])
      .filter((p): p is Person => Boolean(p));
  }, [currentFamily, book.people]);

  const treeAnalysis = useMemo(() => analyzeFamilyTree(book), [book]);
  const currentFamilyGen = treeAnalysis.familyGeneration[currentFamilyId] || 1;
  const familyKeys = Object.keys(book.families);
  const currentPageIndex = Math.max(0, familyKeys.indexOf(currentFamilyId));

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    return Object.values(book.people)
      .filter(
        (person) =>
          person.name.toLowerCase().includes(q) ||
          Boolean(person.nickname && person.nickname.toLowerCase().includes(q))
      )
      .slice(0, 8)
      .map((person) => {
        const targetFamilyId =
          person.ownFamilyIds[0] ||
          person.parentFamilyId ||
          Object.values(book.families).find(
            (f) =>
              f.husbandId === person.id ||
              f.wifeId === person.id ||
              f.childrenIds.includes(person.id)
          )?.id ||
          null;

        return { person, targetFamilyId };
      });
  }, [searchQuery, book.people, book.families]);

  useEffect(() => {
    if (!driveAccessToken) return;

    const neededIds = new Set<string>();
    if (currentFamily?.backgroundPhotoId) neededIds.add(currentFamily.backgroundPhotoId);
    if (husband?.photoId) neededIds.add(husband.photoId);
    if (wife?.photoId) neededIds.add(wife.photoId);
    children.forEach((c) => {
      if (c.photoId) neededIds.add(c.photoId);
    });

    neededIds.forEach((fileId) => {
      if (photoUrls[fileId]) return;
      fetchDriveImageAsObjectUrl(driveAccessToken, fileId)
        .then((objUrl) => {
          setPhotoUrls((prev) => ({ ...prev, [fileId]: objUrl }));
        })
        .catch(() => {
          // Abaikan jika satu foto gagal dimuat
        });
    });
  }, [driveAccessToken, currentFamily, husband, wife, children, photoUrls]);

  const mutateBook = (updater: (prev: FamilyBookData) => FamilyBookData) => {
    setBook((prev) => updater(prev));
    setHasPendingBackupReminder(true);
    setIsBackupReminderDismissed(false);
    if (activeCloudBook) {
      setHasUnsavedCloudChanges(true);
    }
  };

  const formatAuthError = (err: unknown): { code: string; message: string } => {
    const code =
      typeof err === 'object' && err && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const host = typeof window !== 'undefined' ? window.location.hostname : '';

    if (code === 'auth/unauthorized-domain') {
      return {
        code,
        message: `Domain "${host}" belum didaftarkan di Firebase Console (Authentication → Settings → Authorized domains). Tambahkan "${host}" agar login Google bisa digunakan.`,
      };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        code,
        message:
          'Metode Login Google belum diaktifkan di Firebase Console (Authentication → Sign-in method → Google).',
      };
    }
    if (code === 'auth/popup-blocked') {
      return {
        code,
        message:
          'Pop-up login diblokir browser. Izinkan pop-up atau gunakan tombol "Login Mode Redirect".',
      };
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return {
        code,
        message: `Jendela pop-up login Google tertutup sebelum selesai. Jika pop-up langsung menutup sekejap, pastikan "${host}" sudah terdaftar di Authorized domains Firebase Authentication atau coba "Login Mode Redirect".`,
      };
    }
    return {
      code,
      message: err instanceof Error ? err.message : 'Login Google dibatalkan.',
    };
  };

  const handleGoogleSignIn = async (preferRedirect = false) => {
    const inIframe = typeof window !== 'undefined' && window.self !== window.top;
    setAuthErrorMessage(null);
    try {
      setIsWorkspaceBusy(true);
      if (preferRedirect && !inIframe) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const formatted = formatAuthError(err);
      if (
        !preferRedirect &&
        !inIframe &&
        (formatted.code === 'auth/popup-blocked' ||
          formatted.code === 'auth/operation-not-supported-in-this-environment')
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          const rf = formatAuthError(redirectErr);
          setAuthErrorMessage(rf.message);
          setStatusMessage(rf.message);
          return;
        }
      }
      setAuthErrorMessage(formatted.message);
      setStatusMessage(formatted.message);
    } finally {
      setIsWorkspaceBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await signOut(auth);
    setIsEditMode(false);
    setDriveAccessToken(null);
    setDriveFileId(null);
    setPhotoUrls({});
  };

  const handleOpenCloudBook = async (bookId: string) => {
    try {
      setIsWorkspaceBusy(true);
      const loaded = await loadBookById(bookId);
      if (!loaded) {
        setStatusMessage('Buku tidak ditemukan atau akses Anda telah dicabut.');
        return;
      }
      applyBookToStage(loaded, loaded);
      setActiveView('book');
      setStatusMessage(`Membuka buku: ${loaded.bookTitle}`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal membuka buku.');
    } finally {
      setIsWorkspaceBusy(false);
    }
  };

  const handleSaveCloudBook = async () => {
    if (!currentUser || !activeCloudBook) return;
    try {
      setIsWorkspaceBusy(true);
      setStatusMessage('Menyimpan perubahan ke Cloud...');
      await saveBookToCloud(currentUser, activeCloudBook.id, book, isBookOwner || isAppAdmin);
      setHasUnsavedCloudChanges(false);
      setHasPendingBackupReminder(true);
      setIsBackupReminderDismissed(false);
      setStatusMessage(
        'Perubahan tersimpan di Cloud. Jangan lupa buat Backup Data (HP/PC) atau Backup Drive.'
      );
      await refreshWorkspace(currentUser, false);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal menyimpan ke Cloud.');
    } finally {
      setIsWorkspaceBusy(false);
    }
  };

  const handleCreateRealBook = async (bookData: FamilyBookData) => {
    if (!currentUser) return;
    setIsWorkspaceBusy(true);
    try {
      const bookId = await createSingleFamilyBook(currentUser, bookData);
      const created = await loadBookById(bookId);
      await refreshWorkspace(currentUser, false);
      if (created) {
        applyBookToStage(created, created);
      } else {
        applyBookToStage(bookData, null);
      }
      setIsCreateBookOpen(false);
      setActiveView('book');
      setIsEditMode(true);
      setStatusMessage(`Buku resmi "${bookData.bookTitle}" berhasil dibuat.`);
    } finally {
      setIsWorkspaceBusy(false);
    }
  };

  const handleRedeemCbtCode = async (rawCode: string) => {
    if (!currentUser) return;
    setIsWorkspaceBusy(true);
    try {
      await redeemAccessCodeAsFamilyAdmin(currentUser, rawCode);
      await refreshWorkspace(currentUser, false);
      setIsRegisterAdminOpen(false);
      setStatusMessage('Akun Admin Keluarga aktif! Silakan klik Buat Buku Silsilah Baru.');
    } finally {
      setIsWorkspaceBusy(false);
    }
  };

  const handleSubmitAdminRequest = async (familyTitle: string, note: string) => {
    if (!currentUser) return;
    setIsWorkspaceBusy(true);
    try {
      await submitAdminRegistrationRequest(currentUser, familyTitle, note);
      await refreshWorkspace(currentUser, false);
    } finally {
      setIsWorkspaceBusy(false);
    }
  };

  const handleAddContributor = async (email: string, name: string) => {
    if (!currentUser || !activeCloudBook) return;
    setIsWorkspaceBusy(true);
    try {
      await addContributorToBook(currentUser, activeCloudBook, email, name);
      await refreshWorkspace(currentUser, false);
      setStatusMessage(`Anggota ${name} berhasil ditambahkan.`);
    } finally {
      setIsWorkspaceBusy(false);
    }
  };

  const handleRemoveContributor = async (email: string) => {
    if (!currentUser || !activeCloudBook) return;
    setIsWorkspaceBusy(true);
    try {
      await removeContributorFromBook(activeCloudBook.id, email);
      await refreshWorkspace(currentUser, false);
      setStatusMessage(`Akses ${email} telah dihapus.`);
    } finally {
      setIsWorkspaceBusy(false);
    }
  };

  const goToFamily = (targetFamilyId: string) => {
    if (!book.families[targetFamilyId] || targetFamilyId === currentFamilyId) return;
    setHistoryStack((prev) => [...prev, currentFamilyId]);
    setCurrentFamilyId(targetFamilyId);
    setEditingCoupleSide(null);
    setEditingChildId(null);
    setSearchQuery('');
  };

  const handleBackPage = () => {
    if (historyStack.length > 0) {
      const prevId = historyStack[historyStack.length - 1];
      setHistoryStack((prev) => prev.slice(0, -1));
      setCurrentFamilyId(prevId);
      setEditingCoupleSide(null);
      setEditingChildId(null);
      return;
    }
    if (currentPageIndex > 0) {
      setCurrentFamilyId(familyKeys[currentPageIndex - 1]);
    }
  };

  const handleNextPage = () => {
    if (currentPageIndex < familyKeys.length - 1) {
      goToFamily(familyKeys[currentPageIndex + 1]);
    }
  };

  // --- Google Drive Backup & Photo Sync ---
  const connectGoogleDrive = async (forceAccountSelect = false) => {
    if (!DEFAULT_GOOGLE_CLIENT_ID) {
      setStatusMessage('VITE_GOOGLE_CLIENT_ID belum diatur.');
      return;
    }
    try {
      setIsDriveSyncing(true);
      setStatusMessage(
        forceAccountSelect
          ? 'Membuka pilihan akun Google Drive...'
          : 'Menghubungkan ke Google Drive...'
      );
      const token = await requestGoogleDriveToken(DEFAULT_GOOGLE_CLIENT_ID, forceAccountSelect);
      const driveFile = await findOrCreateBookInDrive(token, book);
      setDriveAccessToken(token);
      setDriveFileId(driveFile.fileId);

      // Jika sedang di mode lokal, langsung tampilkan isi Drive. Jika di buku Cloud, hanya tautkan Drive untuk backup/foto agar tidak menimpa data Cloud tanpa sengaja.
      if (!activeCloudBook) {
        applyBookToStage(driveFile.data, null);
      }
      setStatusMessage(`Drive terhubung: ${driveFile.name}`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal terhubung ke Drive');
    } finally {
      setIsDriveSyncing(false);
    }
  };

  const handleSwitchDriveAccount = async () => {
    setDriveAccessToken(null);
    setDriveFileId(null);
    setPhotoUrls({});
    await connectGoogleDrive(true);
  };

  const handleSaveDrive = async () => {
    if (!driveAccessToken || !driveFileId) {
      setStatusMessage('Hubungkan Google Drive dulu untuk menyimpan backup.');
      return;
    }
    try {
      setIsDriveSyncing(true);
      setStatusMessage('Menyimpan ke Google Drive...');
      await saveBookToDrive(driveAccessToken, driveFileId, book);
      setHasPendingBackupReminder(false);
      setStatusMessage('Backup tersimpan ke Google Drive.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal menyimpan ke Drive');
    } finally {
      setIsDriveSyncing(false);
    }
  };

  const handleBackupData = () => {
    const safeFileName =
      (book.bookTitle || 'Silsilah Keluarga')
        .replace(/[\\/:*?"<>|]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 100) || 'Silsilah Keluarga';
    const blob = new Blob([JSON.stringify(book, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeFileName}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setHasPendingBackupReminder(false);
    setStatusMessage(`Backup data "${safeFileName}.json" berhasil diunduh ke perangkat Anda.`);
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FamilyBookData;

      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !parsed.people ||
        !parsed.families ||
        Object.keys(parsed.families).length === 0
      ) {
        throw new Error('Format file backup tidak sesuai struktur buku silsilah.');
      }

      const nextFamilyId =
        parsed.rootFamilyId && parsed.families[parsed.rootFamilyId]
          ? parsed.rootFamilyId
          : Object.keys(parsed.families)[0];

      setBook(parsed);
      setCurrentFamilyId(nextFamilyId);
      setHistoryStack([]);
      if (activeCloudBook) {
        setHasUnsavedCloudChanges(true);
        setStatusMessage(`Data diimpor dari ${file.name}. Klik "Simpan Cloud" untuk menyimpan.`);
      } else {
        setStatusMessage(`Backup data lokal diimpor dari ${file.name}.`);
      }
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal mengimpor file backup data.');
    }
  };

  const handleUploadBackgroundPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !currentFamily) return;

    if (!driveAccessToken) {
      setStatusMessage('Hubungkan Google Drive terlebih dahulu untuk mengunggah foto.');
      return;
    }

    try {
      setIsDriveSyncing(true);
      setStatusMessage('Mengunggah foto background ke Google Drive...');
      const fileId = await uploadPhotoToDrive(driveAccessToken, file, `bg-${currentFamily.id}`);
      const previewUrl = URL.createObjectURL(file);

      setPhotoUrls((prev) => ({ ...prev, [fileId]: previewUrl }));
      mutateBook((prev) => ({
        ...prev,
        families: {
          ...prev.families,
          [currentFamily.id]: {
            ...currentFamily,
            backgroundPhotoId: fileId,
          },
        },
      }));
      setStatusMessage('Foto background terunggah. Jangan lupa simpan perubahan.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal unggah foto background.');
    } finally {
      setIsDriveSyncing(false);
    }
  };

  const handleUploadProfilePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const personId = activePhotoPersonId;
    setActivePhotoPersonId(null);

    if (!file || !personId || !book.people[personId]) return;
    if (!driveAccessToken) {
      setStatusMessage('Hubungkan Google Drive terlebih dahulu untuk mengunggah foto profil.');
      return;
    }

    try {
      setIsDriveSyncing(true);
      setStatusMessage('Mengunggah foto profil ke Google Drive...');
      const fileId = await uploadPhotoToDrive(driveAccessToken, file, `profil-${personId}`);
      const previewUrl = URL.createObjectURL(file);

      setPhotoUrls((prev) => ({ ...prev, [fileId]: previewUrl }));
      mutateBook((prev) => ({
        ...prev,
        people: {
          ...prev.people,
          [personId]: {
            ...prev.people[personId],
            photoId: fileId,
          },
        },
      }));
      setStatusMessage('Foto profil terunggah. Jangan lupa simpan perubahan.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal unggah foto profil.');
    } finally {
      setIsDriveSyncing(false);
    }
  };

  const triggerProfilePhotoUpload = (personId: string) => {
    setActivePhotoPersonId(personId);
    profilePhotoInputRef.current?.click();
  };

  // --- In-Book Family & Person Editing ---
  const openCoupleEditor = (side: 'husband' | 'wife' | 'family') => {
    if (!currentFamily) return;
    setEditingCoupleSide(side);
    setEditingChildId(null);
    if (side === 'family') {
      setDraftMarriageYear(currentFamily.marriageYear || '');
      setDraftResidence(currentFamily.residence || '');
      setDraftNotes(currentFamily.notes || '');
      return;
    }
    const targetPerson = side === 'husband' ? husband : wife;
    setDraftName(targetPerson?.name || '');
    setDraftNickname(targetPerson?.nickname || '');
    setDraftGender(targetPerson?.gender || (side === 'husband' ? 'M' : 'F'));
    setDraftBirthYear(targetPerson?.birthYear || '');
    setDraftDeathYear(targetPerson?.deathYear || '');
    setDraftNotes(targetPerson?.notes || '');
  };

  const handleSaveCoupleEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentFamily || !editingCoupleSide) return;

    if (editingCoupleSide === 'family') {
      mutateBook((prev) => ({
        ...prev,
        families: {
          ...prev.families,
          [currentFamily.id]: {
            ...currentFamily,
            marriageYear: draftMarriageYear.trim() || undefined,
            residence: draftResidence.trim() || undefined,
            notes: draftNotes.trim() || undefined,
          },
        },
      }));
      setEditingCoupleSide(null);
      return;
    }

    const existingId =
      editingCoupleSide === 'husband' ? currentFamily.husbandId : currentFamily.wifeId;
    const cleanName = draftName.trim();
    if (!cleanName) return;

    if (existingId && book.people[existingId]) {
      mutateBook((prev) => ({
        ...prev,
        people: {
          ...prev.people,
          [existingId]: {
            ...prev.people[existingId],
            name: cleanName,
            nickname: draftNickname.trim() || undefined,
            gender: draftGender,
            birthYear: draftBirthYear.trim() || undefined,
            deathYear: draftDeathYear.trim() || undefined,
            notes: draftNotes.trim() || undefined,
          },
        },
      }));
    } else {
      const newPersonId = `p-${Date.now()}`;
      const newPerson: Person = {
        id: newPersonId,
        name: cleanName,
        nickname: draftNickname.trim() || undefined,
        gender: draftGender,
        birthYear: draftBirthYear.trim() || undefined,
        deathYear: draftDeathYear.trim() || undefined,
        notes: draftNotes.trim() || undefined,
        parentFamilyId: null,
        ownFamilyIds: [currentFamily.id],
      };
      mutateBook((prev) => ({
        ...prev,
        people: {
          ...prev.people,
          [newPersonId]: newPerson,
        },
        families: {
          ...prev.families,
          [currentFamily.id]: {
            ...currentFamily,
            husbandId: editingCoupleSide === 'husband' ? newPersonId : currentFamily.husbandId,
            wifeId: editingCoupleSide === 'wife' ? newPersonId : currentFamily.wifeId,
          },
        },
      }));
    }

    setEditingCoupleSide(null);
  };

  const handleAddChild = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentFamily || !newChildName.trim()) return;

    const childId = `p-${Date.now()}`;
    const newPerson: Person = {
      id: childId,
      name: newChildName.trim(),
      nickname: newChildNickname.trim() || undefined,
      gender: newChildGender,
      birthYear: newChildBirthYear.trim() || undefined,
      deathYear: newChildDeathYear.trim() || undefined,
      parentFamilyId: currentFamily.id,
      ownFamilyIds: [],
    };

    mutateBook((prev) => ({
      ...prev,
      people: {
        ...prev.people,
        [childId]: newPerson,
      },
      families: {
        ...prev.families,
        [currentFamily.id]: {
          ...currentFamily,
          childrenIds: [...currentFamily.childrenIds, childId],
        },
      },
    }));

    setNewChildName('');
    setNewChildNickname('');
    setNewChildBirthYear('');
    setNewChildDeathYear('');
  };

  const openChildEditor = (child: Person) => {
    setEditingCoupleSide(null);
    setEditingChildId(child.id);
    setDraftName(child.name);
    setDraftNickname(child.nickname || '');
    setDraftGender(child.gender);
    setDraftBirthYear(child.birthYear || '');
    setDraftDeathYear(child.deathYear || '');
    setDraftNotes(child.notes || '');
  };

  const handleSaveChildEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingChildId || !book.people[editingChildId] || !draftName.trim()) return;
    mutateBook((prev) => ({
      ...prev,
      people: {
        ...prev.people,
        [editingChildId]: {
          ...prev.people[editingChildId],
          name: draftName.trim(),
          nickname: draftNickname.trim() || undefined,
          gender: draftGender,
          birthYear: draftBirthYear.trim() || undefined,
          deathYear: draftDeathYear.trim() || undefined,
          notes: draftNotes.trim() || undefined,
        },
      },
    }));
    setEditingChildId(null);
  };

  const handleCreateChildFamilyPage = (child: Person) => {
    const newFamId = `fam-${Date.now()}`;
    const newFamily: NuclearFamily = {
      id: newFamId,
      husbandId: child.gender === 'M' ? child.id : null,
      wifeId: child.gender === 'F' ? child.id : null,
      childrenIds: [],
    };

    mutateBook((prev) => ({
      ...prev,
      people: {
        ...prev.people,
        [child.id]: {
          ...child,
          ownFamilyIds: [...child.ownFamilyIds, newFamId],
        },
      },
      families: {
        ...prev.families,
        [newFamId]: newFamily,
      },
    }));

    goToFamily(newFamId);
  };

  const handleSetRootFamily = (familyId: string) => {
    if (!canManageTables || !book.families[familyId]) return;
    mutateBook((prev) => ({
      ...prev,
      rootFamilyId: familyId,
    }));
    setStatusMessage('Pusat Trah (Generasi 1) berhasil diperbarui.');
  };

  const handleUpdateAncestorLineageTitle = (personId: string, nextTitle: string) => {
    if (!canEditCurrentBook) return;
    mutateBook((prev) => {
      const target = prev.people[personId];
      if (!target) return prev;
      return {
        ...prev,
        people: {
          ...prev.people,
          [personId]: {
            ...target,
            ancestorLineageTitle: nextTitle || undefined,
          },
        },
      };
    });
    setStatusMessage(
      nextTitle
        ? `Judul bagan leluhur diperbarui menjadi "${nextTitle}".`
        : 'Judul bagan leluhur dikembalikan ke bawaan.'
    );
  };

  const handleAddAncestorTable = (payload: AddAncestorTablePayload) => {
    if (!canManageTables) return;
    const targetPerson = book.people[payload.targetPersonId];
    if (!targetPerson) return;

    const baseTs = Date.now();
    const newFamId = `fam-${baseTs}`;
    const fatherId = payload.fatherName ? `p-${baseTs}-f` : null;
    const motherId = payload.motherName ? `p-${baseTs}-m` : null;

    const siblingNames = (payload.siblingsRaw || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const siblingRecords: Record<string, Person> = {};
    const siblingIds: string[] = [];

    siblingNames.forEach((sibName, idx) => {
      const sibId = `p-${baseTs}-s${idx + 1}`;
      siblingIds.push(sibId);
      siblingRecords[sibId] = {
        id: sibId,
        name: sibName,
        gender: 'M',
        parentFamilyId: newFamId,
        ownFamilyIds: [],
      };
    });

    const newFamily: NuclearFamily = {
      id: newFamId,
      husbandId: fatherId,
      wifeId: motherId,
      marriageYear: payload.marriageYear || undefined,
      residence: payload.residence || undefined,
      childrenIds: [targetPerson.id, ...siblingIds],
    };

    mutateBook((prev) => {
      const existingTarget = prev.people[targetPerson.id];
      if (!existingTarget) return prev;
      const nextPeople: Record<string, Person> = {
        ...prev.people,
        ...siblingRecords,
        [targetPerson.id]: {
          ...existingTarget,
          parentFamilyId: newFamId,
          ancestorLineageTitle:
            payload.ancestorLineageTitle || existingTarget.ancestorLineageTitle,
        },
      };

      if (fatherId) {
        nextPeople[fatherId] = {
          id: fatherId,
          name: payload.fatherName,
          nickname: payload.fatherNickname || undefined,
          gender: payload.fatherGender || 'M',
          birthYear: payload.fatherBirthYear || undefined,
          deathYear: payload.fatherDeathYear || undefined,
          parentFamilyId: null,
          ownFamilyIds: [newFamId],
        };
      }
      if (motherId) {
        nextPeople[motherId] = {
          id: motherId,
          name: payload.motherName,
          nickname: payload.motherNickname || undefined,
          gender: payload.motherGender || 'F',
          birthYear: payload.motherBirthYear || undefined,
          deathYear: payload.motherDeathYear || undefined,
          parentFamilyId: null,
          ownFamilyIds: [newFamId],
        };
      }

      return {
        ...prev,
        rootFamilyId: payload.setAsRoot ? newFamId : prev.rootFamilyId,
        people: nextPeople,
        families: {
          ...prev.families,
          [newFamId]: newFamily,
        },
      };
    });

    setIsEditMode(true);
    goToFamily(newFamId);
    setStatusMessage(
      siblingIds.length > 0
        ? `Tabel leluhur di atas ${targetPerson.name} dan ${siblingIds.length} saudara berhasil ditambahkan.`
        : `Tabel leluhur di atas ${targetPerson.name} berhasil ditambahkan.`
    );
  };

  const handleAddStandaloneTable = (payload: AddStandaloneTablePayload) => {
    if (!canManageTables) return;
    const baseTs = Date.now();
    const newFamId = `fam-${baseTs}`;
    const husbandId = payload.husbandName ? `p-${baseTs}-h` : null;
    const wifeId = payload.wifeName ? `p-${baseTs}-w` : null;

    const newFamily: NuclearFamily = {
      id: newFamId,
      husbandId,
      wifeId,
      marriageYear: payload.marriageYear || undefined,
      residence: payload.residence || undefined,
      notes: payload.notes || undefined,
      childrenIds: [],
    };

    mutateBook((prev) => {
      const nextPeople: Record<string, Person> = { ...prev.people };
      if (husbandId) {
        nextPeople[husbandId] = {
          id: husbandId,
          name: payload.husbandName,
          nickname: payload.husbandNickname || undefined,
          gender: payload.husbandGender || 'M',
          birthYear: payload.husbandBirthYear || undefined,
          deathYear: payload.husbandDeathYear || undefined,
          parentFamilyId: null,
          ownFamilyIds: [newFamId],
        };
      }
      if (wifeId) {
        nextPeople[wifeId] = {
          id: wifeId,
          name: payload.wifeName,
          nickname: payload.wifeNickname || undefined,
          gender: payload.wifeGender || 'F',
          birthYear: payload.wifeBirthYear || undefined,
          deathYear: payload.wifeDeathYear || undefined,
          parentFamilyId: null,
          ownFamilyIds: [newFamId],
        };
      }

      return {
        ...prev,
        rootFamilyId: payload.setAsRoot ? newFamId : prev.rootFamilyId,
        people: nextPeople,
        families: {
          ...prev.families,
          [newFamId]: newFamily,
        },
      };
    });

    setIsEditMode(true);
    goToFamily(newFamId);
    setStatusMessage('Tabel keluarga baru berhasil ditambahkan.');
  };

  const handleReplaceTable = (payload: ReplaceTablePayload) => {
    if (!canManageTables) return;
    const targetFamily = book.families[payload.familyId];
    if (!targetFamily) return;

    const baseTs = Date.now();
    mutateBook((prev) => {
      const fam = prev.families[payload.familyId];
      if (!fam) return prev;
      const nextPeople = { ...prev.people };

      let nextHusbandId = fam.husbandId;
      if (payload.husbandName) {
        if (nextHusbandId && nextPeople[nextHusbandId]) {
          nextPeople[nextHusbandId] = {
            ...nextPeople[nextHusbandId],
            name: payload.husbandName,
            nickname: payload.husbandNickname || undefined,
            gender: payload.husbandGender || nextPeople[nextHusbandId].gender,
            birthYear: payload.husbandBirthYear || undefined,
            deathYear: payload.husbandDeathYear || undefined,
          };
        } else {
          nextHusbandId = `p-${baseTs}-h`;
          nextPeople[nextHusbandId] = {
            id: nextHusbandId,
            name: payload.husbandName,
            nickname: payload.husbandNickname || undefined,
            gender: payload.husbandGender || 'M',
            birthYear: payload.husbandBirthYear || undefined,
            deathYear: payload.husbandDeathYear || undefined,
            parentFamilyId: null,
            ownFamilyIds: [fam.id],
          };
        }
      } else if (nextHusbandId && nextPeople[nextHusbandId]) {
        const prevH = nextPeople[nextHusbandId];
        const remainingOwn = prevH.ownFamilyIds.filter((id) => id !== fam.id);
        if (!prevH.parentFamilyId && remainingOwn.length === 0) {
          delete nextPeople[nextHusbandId];
        } else {
          nextPeople[nextHusbandId] = { ...prevH, ownFamilyIds: remainingOwn };
        }
        nextHusbandId = null;
      }

      let nextWifeId = fam.wifeId;
      if (payload.wifeName) {
        if (nextWifeId && nextPeople[nextWifeId]) {
          nextPeople[nextWifeId] = {
            ...nextPeople[nextWifeId],
            name: payload.wifeName,
            nickname: payload.wifeNickname || undefined,
            gender: payload.wifeGender || nextPeople[nextWifeId].gender,
            birthYear: payload.wifeBirthYear || undefined,
            deathYear: payload.wifeDeathYear || undefined,
          };
        } else {
          nextWifeId = `p-${baseTs}-w`;
          nextPeople[nextWifeId] = {
            id: nextWifeId,
            name: payload.wifeName,
            nickname: payload.wifeNickname || undefined,
            gender: payload.wifeGender || 'F',
            birthYear: payload.wifeBirthYear || undefined,
            deathYear: payload.wifeDeathYear || undefined,
            parentFamilyId: null,
            ownFamilyIds: [fam.id],
          };
        }
      } else if (nextWifeId && nextPeople[nextWifeId]) {
        const prevW = nextPeople[nextWifeId];
        const remainingOwn = prevW.ownFamilyIds.filter((id) => id !== fam.id);
        if (!prevW.parentFamilyId && remainingOwn.length === 0) {
          delete nextPeople[nextWifeId];
        } else {
          nextPeople[nextWifeId] = { ...prevW, ownFamilyIds: remainingOwn };
        }
        nextWifeId = null;
      }

      return {
        ...prev,
        people: nextPeople,
        families: {
          ...prev.families,
          [fam.id]: {
            ...fam,
            husbandId: nextHusbandId,
            wifeId: nextWifeId,
            marriageYear: payload.marriageYear || undefined,
            residence: payload.residence || undefined,
            notes: payload.notes || undefined,
          },
        },
      };
    });

    setStatusMessage('Isi tabel keluarga berhasil diperbarui.');
  };

  const handleDeleteTable = (familyId: string) => {
    if (!canManageTables) return;
    const allIds = Object.keys(book.families);
    if (allIds.length <= 1) {
      setStatusMessage('Minimal harus tersisa 1 tabel keluarga dalam buku.');
      return;
    }
    if (!book.families[familyId]) return;

    const remainingIds = allIds.filter((id) => id !== familyId);
    const deletedFam = book.families[familyId];
    const fallbackRootCandidate =
      remainingIds.find((fid) => {
        const f = book.families[fid];
        const hParent = f.husbandId ? book.people[f.husbandId]?.parentFamilyId : null;
        const wParent = f.wifeId ? book.people[f.wifeId]?.parentFamilyId : null;
        return hParent === familyId || wParent === familyId;
      }) || remainingIds[0];

    const nextRootId =
      book.rootFamilyId === familyId ? fallbackRootCandidate : book.rootFamilyId;

    mutateBook((prev) => {
      const nextFamilies = { ...prev.families };
      delete nextFamilies[familyId];
      const remainingFamValues = Object.values(nextFamilies);

      const nextPeople: Record<string, Person> = {};
      Object.values(prev.people).forEach((person) => {
        const nextOwn = person.ownFamilyIds.filter((id) => id !== familyId);
        const nextParent = person.parentFamilyId === familyId ? null : person.parentFamilyId;
        const isStillReferenced = remainingFamValues.some(
          (f) =>
            f.husbandId === person.id ||
            f.wifeId === person.id ||
            f.childrenIds.includes(person.id)
        );
        const belongedToDeleted =
          deletedFam.husbandId === person.id ||
          deletedFam.wifeId === person.id ||
          deletedFam.childrenIds.includes(person.id);

        if (belongedToDeleted && !isStillReferenced && nextOwn.length === 0 && !nextParent) {
          return;
        }

        nextPeople[person.id] = {
          ...person,
          ownFamilyIds: nextOwn,
          parentFamilyId: nextParent,
        };
      });

      return {
        ...prev,
        rootFamilyId: nextRootId,
        people: nextPeople,
        families: nextFamilies,
      };
    });

    setHistoryStack((prev) => prev.filter((id) => id !== familyId));
    if (currentFamilyId === familyId) {
      setCurrentFamilyId(nextRootId);
    }
    setEditingCoupleSide(null);
    setEditingChildId(null);
    setStatusMessage('Tabel keluarga berhasil dihapus.');
  };

  const bgImageUrl = currentFamily?.backgroundPhotoId
    ? photoUrls[currentFamily.backgroundPhotoId]
    : undefined;

  const userRoleLabel = !currentUser
    ? 'Tamu (Mode Lokal)'
    : isAppAdmin
      ? 'Admin Aplikasi'
      : isFamilyAdmin
        ? 'Admin Keluarga'
        : workspace?.memberships.length
          ? 'Anggota Kolaborator (Non-Admin)'
          : 'Pengguna Baru (Belum Terdaftar)';

  return (
    <div className="min-h-screen bg-[#f7f4ee] text-stone-900 flex flex-col">
      {/* Input File Tersembunyi */}
      <input
        ref={importJsonInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImportJsonFile}
        className="hidden"
      />
      <input
        ref={bgPhotoInputRef}
        type="file"
        accept="image/*"
        onChange={handleUploadBackgroundPhoto}
        className="hidden"
      />
      <input
        ref={profilePhotoInputRef}
        type="file"
        accept="image/*"
        onChange={handleUploadProfilePhoto}
        className="hidden"
      />

      {/* Modals */}
      <FamilyAdminRegisterModal
        isOpen={isRegisterAdminOpen}
        isBusy={isWorkspaceBusy}
        existingRequest={workspace?.adminRequest ?? null}
        onClose={() => setIsRegisterAdminOpen(false)}
        onRedeemCode={handleRedeemCbtCode}
        onSubmitRequest={handleSubmitAdminRequest}
      />

      <CreateBookModal
        isOpen={isCreateBookOpen}
        isSubmitting={isWorkspaceBusy}
        onClose={() => setIsCreateBookOpen(false)}
        onCreateBook={handleCreateRealBook}
      />

      {activeCloudBook && (
        <ContributorsModal
          isOpen={isContributorsOpen}
          bookTitle={activeCloudBook.bookTitle}
          members={workspace?.ownBookMembers || []}
          isBusy={isWorkspaceBusy}
          onClose={() => setIsContributorsOpen(false)}
          onAddMember={handleAddContributor}
          onRemoveMember={handleRemoveContributor}
        />
      )}

      <ShortLinkModal
        isOpen={Boolean(shortLinkModalTarget)}
        book={shortLinkModalTarget?.book ?? null}
        currentSlug={shortLinkModalTarget?.currentSlug ?? null}
        isBusy={isWorkspaceBusy}
        onClose={() => setShortLinkModalTarget(null)}
        onSaveSlug={async (targetBook, nextSlug, prevSlug) => {
          if (!currentUser) return;
          setIsWorkspaceBusy(true);
          try {
            const savedSlug = await upsertBookShortLink(targetBook, nextSlug, prevSlug);
            setShortLinkModalTarget({ book: targetBook, currentSlug: savedSlug });
            await refreshWorkspace(currentUser, false);
            setStatusMessage(`Link pendek aktif: /${savedSlug}`);
          } finally {
            setIsWorkspaceBusy(false);
          }
        }}
        onDeleteSlug={async (targetBook, prevSlug) => {
          if (!currentUser) return;
          setIsWorkspaceBusy(true);
          try {
            await deleteBookShortLink(targetBook.id, prevSlug);
            setShortLinkModalTarget({ book: targetBook, currentSlug: null });
            await refreshWorkspace(currentUser, false);
            setStatusMessage(`Link pendek untuk "${targetBook.bookTitle}" telah dihapus.`);
          } finally {
            setIsWorkspaceBusy(false);
          }
        }}
      />

      <ManageTablesModal
        isOpen={manageTablesModalState.isOpen}
        book={book}
        currentFamilyId={currentFamilyId}
        familyGeneration={treeAnalysis.familyGeneration}
        initialTab={manageTablesModalState.tab}
        initialTargetPersonId={manageTablesModalState.targetPersonId}
        onClose={() => setManageTablesModalState((prev) => ({ ...prev, isOpen: false }))}
        onSelectFamily={(famId) => goToFamily(famId)}
        onSetRootFamily={handleSetRootFamily}
        onAddAncestorTable={handleAddAncestorTable}
        onAddStandaloneTable={handleAddStandaloneTable}
        onReplaceTable={handleReplaceTable}
        onDeleteTable={handleDeleteTable}
      />

      {/* Top Bar: 3-Zone Editorial Contract */}
      <header className="bg-[#fbf9f5] border-b border-stone-300 px-6 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveView('book')}
            className="font-serif text-xl font-semibold tracking-tight text-stone-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Buku Silsilah
          </button>

          <nav className="flex items-center gap-6 text-sm font-medium text-stone-600 overflow-x-auto">
            {isSharedView ? (
              <>
                <button
                  type="button"
                  onClick={() => setActiveView('diagram')}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeView === 'diagram'
                      ? 'border-[#78350f] text-stone-900'
                      : 'border-transparent hover:text-stone-900'
                  }`}
                >
                  Bagan Struktur
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('book')}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeView === 'book'
                      ? 'border-[#78350f] text-stone-900'
                      : 'border-transparent hover:text-stone-900'
                  }`}
                >
                  Halaman Buku
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setActiveView('book')}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeView === 'book'
                      ? 'border-[#78350f] text-stone-900'
                      : 'border-transparent hover:text-stone-900'
                  }`}
                >
                  Halaman Buku
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('diagram')}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeView === 'diagram'
                      ? 'border-[#78350f] text-stone-900'
                      : 'border-transparent hover:text-stone-900'
                  }`}
                >
                  Bagan Struktur
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('books')}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeView === 'books'
                      ? 'border-[#78350f] text-stone-900'
                      : 'border-transparent hover:text-stone-900'
                  }`}
                >
                  Daftar Buku
                </button>
                {isAppAdmin && (
                  <button
                    type="button"
                    onClick={() => setActiveView('admin')}
                    className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1 ${
                      activeView === 'admin'
                        ? 'border-[#78350f] text-stone-900 font-semibold'
                        : 'border-transparent hover:text-stone-900'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#78350f]" /> Panel Super Admin
                  </button>
                )}
              </>
            )}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {!authReady ? (
              <span className="text-xs text-stone-500 whitespace-nowrap">Memuat...</span>
            ) : currentUser ? (
              <button
                type="button"
                onClick={() => void handleGoogleSignOut()}
                className="px-4 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" /> Keluar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={isWorkspaceBusy}
                className="px-4 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-stone-50 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" /> Masuk Google
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Workspace Identity & Role Action Strip */}
      <div className="bg-[#f2ede3] border-b border-stone-300/80 px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          {isSharedView ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
                <span className="font-semibold text-stone-900">Mode Baca Saja (Publik)</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-stone-800">/{sharedSlug}</span>
                {sharedBook && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Disusun oleh {sharedBook.ownerName}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>Tampilan utuh tanpa izin edit</span>
              </div>
              <button
                type="button"
                onClick={handleExitSharedMode}
                className="px-3.5 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
              >
                Buka Aplikasi Utama
              </button>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
                <span className="font-semibold text-stone-900">{userRoleLabel}</span>
                {currentUser?.email && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{currentUser.email}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{statusMessage}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Untuk user login yang belum Admin Keluarga (termasuk Anggota Kolaborator) */}
                {currentUser && !isFamilyAdmin && !isAppAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsRegisterAdminOpen(true)}
                    className="px-3.5 py-1.5 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Daftar Admin Keluarga
                  </button>
                )}

                {/* Jika Admin Aplikasi ingin punya buku sendiri atau membuka Panel Super Admin */}
                {currentUser && isAppAdmin && (
                  <button
                    type="button"
                    onClick={() => setActiveView(activeView === 'admin' ? 'book' : 'admin')}
                    className="px-3.5 py-1.5 rounded-lg border border-stone-400 bg-white hover:bg-stone-100 text-stone-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#78350f]" />
                    {activeView === 'admin' ? 'Kembali ke Buku' : 'Panel Super Admin'}
                  </button>
                )}
                {currentUser && isAppAdmin && !isFamilyAdmin && (
                  <button
                    type="button"
                    disabled={isWorkspaceBusy}
                    onClick={async () => {
                      await activateAppAdminAsFamilyAdmin(currentUser);
                      await refreshWorkspace(currentUser, false);
                      setIsCreateBookOpen(true);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <BookPlus className="w-3.5 h-3.5" /> Buat Buku Silsilah Baru
                  </button>
                )}

                {/* Admin Keluarga yang belum membuat 1 bukunya */}
                {currentUser && isFamilyAdmin && !familyAdmin?.bookId && (
                  <button
                    type="button"
                    onClick={() => setIsCreateBookOpen(true)}
                    className="px-4 py-1.5 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <BookPlus className="w-3.5 h-3.5" /> Buat Buku Silsilah Baru
                  </button>
                )}

                {/* Admin Keluarga yang sudah punya 1 buku */}
                {currentUser && isFamilyAdmin && familyAdmin?.bookId && (
                  <>
                    <span className="text-xs text-stone-600 px-2">Kuota Buku: 1 / 1</span>
                    {workspace?.ownBook && (
                      <button
                        type="button"
                        onClick={() => {
                          if (workspace.ownBook) {
                            setShortLinkModalTarget({
                              book: workspace.ownBook,
                              currentSlug: workspace.ownShortLink?.slug ?? null,
                            });
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#78350f]/40 bg-white hover:bg-stone-100 text-[#78350f] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        {workspace.ownShortLink
                          ? `Link: /${workspace.ownShortLink.slug}`
                          : 'Buat Link Pendek'}
                      </button>
                    )}
                    {isBookOwner && (
                      <button
                        type="button"
                        onClick={() => setIsContributorsOpen(true)}
                        className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Users className="w-3.5 h-3.5" /> Anggota Tim ({workspace?.ownBookMembers.length || 0})
                      </button>
                    )}
                  </>
                )}

                {/* Tombol Simpan Cloud saat membuka Buku Cloud */}
                {currentUser && activeCloudBook && canEditCurrentBook && (
                  <button
                    type="button"
                    disabled={isWorkspaceBusy}
                    onClick={() => void handleSaveCloudBook()}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
                      hasUnsavedCloudChanges
                        ? 'bg-[#14532d] hover:bg-emerald-900 text-white'
                        : 'border border-stone-300 bg-white hover:bg-stone-100 text-stone-800'
                    }`}
                  >
                    <Save className="w-3.5 h-3.5" />
                    {hasUnsavedCloudChanges ? 'Simpan Perubahan Cloud *' : 'Simpan Cloud'}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Peringatan Error Login / Verifikasi Admin */}
      {!isSharedView && (authErrorMessage || isUnverifiedAppAdmin) && (
        <div className="bg-red-50 border-b border-red-200 px-6 py-3">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-red-900">
            <div className="space-y-0.5 flex-1 min-w-0">
              {authErrorMessage && <p className="font-medium leading-relaxed">{authErrorMessage}</p>}
              {isUnverifiedAppAdmin && (
                <p className="font-medium leading-relaxed">
                  Akun {APP_ADMIN_EMAIL} terdeteksi belum berstatus email terverifikasi di Firebase
                  Authentication, sehingga menu Panel Super Admin belum dapat dibuka.
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {authErrorMessage &&
                typeof window !== 'undefined' &&
                window.self === window.top &&
                !currentUser && (
                  <button
                    type="button"
                    disabled={isWorkspaceBusy}
                    onClick={() => void handleGoogleSignIn(true)}
                    className="px-3 py-1.5 rounded-lg bg-red-800 hover:bg-red-900 text-white text-xs font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    Coba Login Mode Redirect
                  </button>
                )}
              {authErrorMessage && (
                <button
                  type="button"
                  onClick={() => setAuthErrorMessage(null)}
                  className="p-1 rounded hover:bg-red-100 text-red-700 cursor-pointer"
                  aria-label="Tutup pesan"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-8">
        {!isSharedView &&
          canEditCurrentBook &&
          (activeView === 'book' || activeView === 'diagram') &&
          (isEditMode || hasPendingBackupReminder) &&
          !isBackupReminderDismissed && (
            <div className="mb-5 rounded-xl border border-amber-900/25 bg-[#f7f1e6] px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#78350f]">
                  {hasPendingBackupReminder
                    ? 'Pengingat Penting Editor · Segera Buat Backup Setelah Update Data'
                    : 'Pesan untuk Editor · Wajib Backup Data Setelah Update'}
                </p>
                <p className="text-xs sm:text-sm text-stone-800 leading-relaxed">
                  Selalu buat <strong>backup data</strong> begitu selesai memperbarui data silsilah.
                  Simpan file backup di penyimpanan lokal <strong>HP/PC Anda saat ini</strong>{' '}
                  (<strong>Backup Data</strong>) atau pada{' '}
                  <strong>Google Drive Admin Keluarga</strong>, sehingga jika nanti ada sesuatu
                  hal, data dapat langsung diketahui dan dipulihkan.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleBackupData}
                  className="px-3.5 py-2 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> Backup Data (HP/PC)
                </button>
                {driveAccessToken ? (
                  <button
                    type="button"
                    onClick={() => void handleSaveDrive()}
                    disabled={isDriveSyncing}
                    className="px-3.5 py-2 rounded-lg bg-[#14532d] hover:bg-emerald-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" /> Backup Drive Admin
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void connectGoogleDrive(false)}
                    disabled={isDriveSyncing}
                    className="px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Cloud className="w-3.5 h-3.5 text-[#78350f]" /> Hubungkan Drive Admin
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsBackupReminderDismissed(true)}
                  className="p-2 rounded-lg text-stone-500 hover:text-stone-800 hover:bg-stone-200/60 cursor-pointer"
                  aria-label="Tutup pengingat sementara"
                  title="Tutup pengingat sementara"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        {isSharedView && sharedLoadState === 'loading' ? (
          <div className="max-w-xl mx-auto my-12 p-8 rounded-xl bg-[#fbf9f5] border border-stone-200 text-center space-y-2">
            <p className="text-xs uppercase tracking-widest text-stone-500">Memuat Arsip</p>
            <h2 className="font-serif text-2xl font-semibold text-stone-900">
              Membuka Struktur Silsilah Keluarga...
            </h2>
          </div>
        ) : isSharedView && sharedLoadState === 'not_found' ? (
          <div className="max-w-xl mx-auto my-12 p-8 rounded-xl bg-[#fbf9f5] border border-stone-300 text-center space-y-4">
            <p className="text-xs uppercase tracking-widest text-stone-500">Tautan Tidak Aktif</p>
            <h2 className="font-serif text-2xl font-semibold text-stone-900">
              Link Silsilah Tidak Ditemukan
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Tautan pendek <span className="font-mono text-stone-900">/{sharedSlug}</span> tidak
              tersedia atau sudah dihapus oleh Admin Keluarga.
            </p>
            <button
              type="button"
              onClick={handleExitSharedMode}
              className="px-5 py-2.5 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Kembali ke Aplikasi Utama
            </button>
          </div>
        ) : activeView === 'admin' && isAppAdmin ? (
          workspace?.appAdminData ? (
          <AppAdminPanel
            requests={workspace.appAdminData.requests}
            familyAdmins={workspace.appAdminData.familyAdmins}
            invites={workspace.appAdminData.invites}
            codes={workspace.appAdminData.codes}
            books={workspace.appAdminData.books}
            shortLinks={workspace.appAdminData.shortLinks}
            isBusy={isWorkspaceBusy}
            onRefresh={async () => {
              if (currentUser) await refreshWorkspace(currentUser, false);
            }}
            onManageShortLink={(targetBook, currentSlug) =>
              setShortLinkModalTarget({ book: targetBook, currentSlug })
            }
            onApproveRequest={async (req: AdminRequestRecord) => {
              if (!currentUser) return;
              setIsWorkspaceBusy(true);
              try {
                await approveAdminRequestByAppAdmin(currentUser, req);
                await refreshWorkspace(currentUser, false);
              } finally {
                setIsWorkspaceBusy(false);
              }
            }}
            onRejectRequest={async (req: AdminRequestRecord) => {
              if (!currentUser) return;
              setIsWorkspaceBusy(true);
              try {
                await rejectAdminRequestByAppAdmin(currentUser, req);
                await refreshWorkspace(currentUser, false);
              } finally {
                setIsWorkspaceBusy(false);
              }
            }}
            onAddFamilyAdmin={async (email: string, name: string) => {
              if (!currentUser) return;
              setIsWorkspaceBusy(true);
              try {
                const outcome = await addFamilyAdminByAppAdmin(currentUser, email, name);
                await refreshWorkspace(currentUser, false);
                setStatusMessage(
                  outcome === 'activated'
                    ? `Akun ${email} langsung aktif sebagai Admin Keluarga.`
                    : `Undangan Admin Keluarga dikirim untuk ${email}.`
                );
              } finally {
                setIsWorkspaceBusy(false);
              }
            }}
            onRemoveFamilyAdmin={async (admin: FamilyAdminRecord) => {
              if (!currentUser) return;
              setIsWorkspaceBusy(true);
              try {
                await removeFamilyAdminByAppAdmin(admin);
                await refreshWorkspace(currentUser, false);
                setStatusMessage(`Hak Admin Keluarga untuk ${admin.email} telah dihapus.`);
              } finally {
                setIsWorkspaceBusy(false);
              }
            }}
            onRemoveFamilyAdminInvite={async (email: string) => {
              if (!currentUser) return;
              setIsWorkspaceBusy(true);
              try {
                await removeFamilyAdminInviteByAppAdmin(email);
                await refreshWorkspace(currentUser, false);
                setStatusMessage(`Undangan Admin Keluarga untuk ${email} dibatalkan.`);
              } finally {
                setIsWorkspaceBusy(false);
              }
            }}
            onCreateCode={async (rawCode: string, label: string, maxUses: number) => {
              if (!currentUser) return;
              setIsWorkspaceBusy(true);
              try {
                await createCbtAccessCodeByAppAdmin(currentUser, rawCode, label, maxUses);
                await refreshWorkspace(currentUser, false);
              } finally {
                setIsWorkspaceBusy(false);
              }
            }}
            onToggleCode={async (code: AdminCodeRecord, nextActive: boolean) => {
              if (!currentUser) return;
              setIsWorkspaceBusy(true);
              try {
                await toggleCbtAccessCodeByAppAdmin(code, nextActive);
                await refreshWorkspace(currentUser, false);
              } finally {
                setIsWorkspaceBusy(false);
              }
            }}
            onDeleteCode={async (codeHash: string) => {
              if (!currentUser) return;
              setIsWorkspaceBusy(true);
              try {
                await deleteCbtAccessCodeByAppAdmin(codeHash);
                await refreshWorkspace(currentUser, false);
              } finally {
                setIsWorkspaceBusy(false);
              }
            }}
            onOpenBook={handleOpenCloudBook}
          />
          ) : (
            <div className="max-w-xl mx-auto my-12 p-8 rounded-xl bg-[#fbf9f5] border border-stone-300 text-center space-y-4">
              <p className="text-xs uppercase tracking-widest text-stone-500">Panel Super Admin</p>
              <h2 className="font-serif text-2xl font-semibold text-stone-900">
                {isWorkspaceBusy ? 'Memuat Data Super Admin...' : 'Data Super Admin Belum Termuat'}
              </h2>
              {!isWorkspaceBusy && (
                <button
                  type="button"
                  onClick={() => currentUser && void refreshWorkspace(currentUser, false)}
                  className="px-4 py-2 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Muat Ulang Data Admin
                </button>
              )}
            </div>
          )
        ) : activeView === 'books' ? (
          <div className="space-y-8">
            <div className="border-b border-stone-300 pb-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-widest text-stone-500">
                  Perpustakaan Silsilah
                </p>
                <h2 className="font-serif text-3xl font-semibold text-stone-900 mt-1">
                  Daftar Buku Keluarga & Akses Akun
                </h2>
              </div>
              {!currentUser && (
                <button
                  type="button"
                  disabled={isWorkspaceBusy}
                  onClick={() => void handleGoogleSignIn()}
                  className="px-4 py-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-stone-50 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4" /> Masuk Google untuk Membuat / Mengisi Buku
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Kartu 1: Buku Milik Sendiri (Admin Keluarga) */}
              <section className="p-6 rounded-xl bg-[#fbf9f5] border border-stone-200 space-y-4">
                <p className="text-xs uppercase tracking-widest text-stone-500">
                  Buku Saya (Admin Keluarga)
                </p>
                {!currentUser ? (
                  <>
                    <h3 className="font-serif text-xl font-semibold text-stone-900">
                      Masuk sebagai Admin Keluarga
                    </h3>
                    <p className="text-sm text-stone-600 leading-relaxed">
                      Login dengan akun Google Anda, lalu aktifkan sebagai Admin Keluarga melalui{' '}
                      <strong>Password Akses</strong> atau persetujuan{' '}
                      <strong>{APP_ADMIN_EMAIL}</strong> untuk membuat 1 buku silsilah keluarga.
                    </p>
                    <p className="text-xs text-stone-600 leading-relaxed bg-[#f2ede3] border border-stone-200 rounded-lg px-3.5 py-2.5">
                      Untuk menghubungi Admin (permintaan Password Akses atau persetujuan akun),
                      hubungi Telepon &amp; WhatsApp:{' '}
                      <a
                        href={`https://wa.me/62${APP_ADMIN_PHONE.replace(/^0/, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-[#78350f] hover:underline whitespace-nowrap"
                      >
                        {APP_ADMIN_PHONE}
                      </a>
                      .
                    </p>
                  </>
                ) : workspace?.ownBook ? (
                  <div className="space-y-4">
                    <div>
                      <h3 className="font-serif text-2xl font-semibold text-stone-900">
                        {workspace.ownBook.bookTitle}
                      </h3>
                      <p className="text-xs text-stone-500 mt-1">
                        {Object.keys(workspace.ownBook.people).length} anggota ·{' '}
                        {Object.keys(workspace.ownBook.families).length} halaman keluarga ·{' '}
                        {workspace.ownBookMembers.length} anggota pembantu
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (workspace.ownBook) {
                            applyBookToStage(workspace.ownBook, workspace.ownBook);
                            setActiveView('book');
                          }
                        }}
                        className="px-4 py-2 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Buka Buku Saya
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (workspace.ownBook) {
                            applyBookToStage(workspace.ownBook, workspace.ownBook);
                            setIsContributorsOpen(true);
                          }
                        }}
                        className="px-4 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-medium cursor-pointer whitespace-nowrap"
                      >
                        Kelola Anggota Tim
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (workspace.ownBook) {
                            setShortLinkModalTarget({
                              book: workspace.ownBook,
                              currentSlug: workspace.ownShortLink?.slug ?? null,
                            });
                          }
                        }}
                        className="px-4 py-2 rounded-lg border border-[#78350f]/40 bg-white hover:bg-stone-100 text-[#78350f] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        {workspace.ownShortLink ? 'Atur Link Pendek' : 'Buat Link Pendek'}
                      </button>
                    </div>
                    {workspace.ownShortLink && (
                      <p className="text-xs text-emerald-800 font-medium break-all">
                        Link publik aktif:{' '}
                        <span className="font-mono">
                          {typeof window !== 'undefined' ? window.location.origin : ''}/
                          {workspace.ownShortLink.slug}
                        </span>
                      </p>
                    )}
                    <p className="text-[11px] text-stone-500">
                      Aturan aktif: 1 akun Admin Keluarga maksimal memiliki 1 buku silsilah.
                    </p>
                  </div>
                ) : isFamilyAdmin ? (
                  <div className="space-y-4">
                    <h3 className="font-serif text-xl font-semibold text-stone-900">
                      Akun Anda Siap Membuat Buku Silsilah
                    </h3>
                    <p className="text-sm text-stone-600">
                      Anda telah disetujui sebagai Admin Keluarga dan belum menggunakan jatah 1 buku
                      Anda.
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsCreateBookOpen(true)}
                      className="px-5 py-2.5 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <BookPlus className="w-4 h-4" /> Buat Buku Silsilah Baru
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <h3 className="font-serif text-xl font-semibold text-stone-900">
                      Belum Terdaftar sebagai Admin Keluarga
                    </h3>
                    <p className="text-sm text-stone-600 leading-relaxed">
                      Walaupun Anda sudah terdaftar sebagai Anggota pada buku keluarga lain, Anda
                      belum bisa membuat buku baru sebelum mendaftar sebagai Admin Keluarga.
                    </p>
                    <p className="text-xs text-stone-600 leading-relaxed bg-[#f2ede3] border border-stone-200 rounded-lg px-3.5 py-2.5">
                      Hubungi Admin Aplikasi ({APP_ADMIN_EMAIL}) melalui Telepon &amp; WhatsApp:{' '}
                      <a
                        href={`https://wa.me/62${APP_ADMIN_PHONE.replace(/^0/, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-[#78350f] hover:underline whitespace-nowrap"
                      >
                        {APP_ADMIN_PHONE}
                      </a>
                      .
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsRegisterAdminOpen(true)}
                      className="px-4 py-2.5 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <KeyRound className="w-4 h-4" /> Daftar Admin Keluarga
                    </button>
                  </div>
                )}
              </section>

              {/* Kartu 2: Buku Kolaborasi (Sebagai Anggota) + Mode Contoh */}
              <section className="p-6 rounded-xl bg-[#fbf9f5] border border-stone-200 space-y-5">
                <div>
                  <p className="text-xs uppercase tracking-widest text-stone-500">
                    Buku Kolaborasi (Peran Anggota)
                  </p>
                  <h3 className="font-serif text-xl font-semibold text-stone-900 mt-1">
                    Buku yang Anda Bantu Isi
                  </h3>
                </div>

                {!currentUser ? (
                  <p className="text-sm text-stone-600">
                    Masuk dengan akun Google yang didaftarkan oleh Admin Keluarga Anda untuk melihat
                    daftar buku kolaborasi.
                  </p>
                ) : workspace?.memberships.length ? (
                  <ul className="divide-y divide-stone-200 border border-stone-200 rounded-lg bg-white">
                    {workspace.memberships.map((m) => (
                      <li
                        key={m.id}
                        className="p-4 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-stone-900 text-sm truncate">
                            {m.bookTitle}
                          </p>
                          <p className="text-stone-500 mt-0.5 truncate">
                            Admin Keluarga: {m.ownerName}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleOpenCloudBook(m.bookId)}
                          className="px-3.5 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-stone-50 font-medium cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Buka & Bantu Isi
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-stone-500 py-4 border border-dashed border-stone-300 rounded-lg text-center">
                    Belum ada Admin Keluarga yang menambahkan email Anda sebagai anggota pembantu.
                  </p>
                )}

                <div className="pt-4 border-t border-stone-200 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-stone-800">Buku Contoh Lokal</p>
                    <p className="text-[11px] text-stone-500">
                      Simulasi tampilan halaman buku tanpa mengubah data Cloud.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      applyBookToStage(createInitialBookData(), null);
                      setActiveView('book');
                      setStatusMessage('Mode Contoh Lokal');
                    }}
                    className="px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Buka Contoh
                  </button>
                </div>
              </section>
            </div>
          </div>
        ) : activeView === 'diagram' ? (
          <FamilyTreeDiagram
            book={book}
            bookTitle={book.bookTitle}
            analysis={treeAnalysis}
            photoUrls={photoUrls}
            focusedPersonId={diagramFocusPersonId}
            onChangeFocusedPersonId={setDiagramFocusPersonId}
            canEditTitle={canEditCurrentBook}
            onUpdateAncestorTitle={handleUpdateAncestorLineageTitle}
            onOpenFamilyPage={(famId) => {
              if (book.families[famId]) {
                setCurrentFamilyId(famId);
              }
              setActiveView('book');
            }}
          />
        ) : (
          /* View: Halaman Buku Silsilah */
          <div className="flex flex-col gap-5">
            {/* Banner Ajakan Buat Buku jika Admin Keluarga belum membuat bukunya */}
            {currentUser && isFamilyAdmin && !familyAdmin?.bookId && !activeCloudBook && (
              <div className="p-5 rounded-xl bg-[#fbf9f5] border border-amber-900/25 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-widest text-[#78350f] font-semibold">
                    Akun Admin Keluarga Aktif
                  </p>
                  <p className="font-serif text-lg font-semibold text-stone-900 mt-0.5">
                    Saat ini Anda sedang melihat contoh lokal. Mulai buat buku keluarga Anda
                    sendiri sekarang.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateBookOpen(true)}
                  className="px-5 py-2.5 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <BookPlus className="w-4 h-4" /> Buat Buku Silsilah Baru
                </button>
              </div>
            )}

                {/* Judul Buku Aktif + Toolbar Drive & Mode Edit */}
            <div className="flex flex-wrap items-center justify-between gap-4 bg-[#fbf9f5] border border-stone-200 rounded-xl px-5 py-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <BookOpen className="w-5 h-5 text-[#78350f] shrink-0" />
                <div className="min-w-0">
                  {isEditMode && canEditCurrentBook && (!activeCloudBook || isBookOwner || isAppAdmin) ? (
                    <input
                      type="text"
                      value={book.bookTitle}
                      onChange={(e) =>
                        mutateBook((prev) => ({ ...prev, bookTitle: e.target.value }))
                      }
                      className="font-serif text-lg font-semibold text-stone-900 bg-white border border-stone-300 rounded-md px-2.5 py-0.5 w-full max-w-md focus:outline-none focus:border-amber-900"
                    />
                  ) : (
                    <h1 className="font-serif text-lg font-semibold text-stone-900 truncate">
                      {book.bookTitle}
                    </h1>
                  )}
                  <p className="text-xs text-stone-500">
                    {isSharedView && sharedBook
                      ? `Tautan Publik (Baca Saja) · Disusun oleh ${sharedBook.ownerName}`
                      : activeCloudBook
                        ? `Buku Cloud · Pemilik: ${activeCloudBook.ownerName}`
                        : 'Buku Contoh / Lokal'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isSharedView && (
                  <button
                    type="button"
                    onClick={() => void connectGoogleDrive(false)}
                    disabled={isDriveSyncing}
                    className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Cloud className="w-3.5 h-3.5 text-[#78350f]" />
                    {driveAccessToken ? 'Drive Terhubung' : 'Hubungkan Drive'}
                  </button>
                )}

                {!isSharedView && driveAccessToken && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleSwitchDriveAccount()}
                      disabled={isDriveSyncing}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Ganti Akun Drive
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveDrive()}
                      disabled={isDriveSyncing}
                      className="px-3 py-1.5 rounded-lg bg-[#14532d] hover:bg-emerald-900 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Save className="w-3.5 h-3.5" /> Backup Drive
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={handleBackupData}
                  className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> Backup Data
                </button>

                {!isSharedView && (!activeCloudBook || isBookOwner || isAppAdmin) && (
                  <button
                    type="button"
                    onClick={() => importJsonInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" /> Import Data
                  </button>
                )}

                {canEditCurrentBook && (
                  <button
                    type="button"
                    onClick={() => setIsEditMode((v) => !v)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      isEditMode
                        ? 'bg-stone-900 text-stone-50 hover:bg-stone-800'
                        : 'bg-[#78350f] text-amber-50 hover:bg-[#5f2a0c]'
                    }`}
                  >
                    {isEditMode ? (
                      <>
                        <Eye className="w-3.5 h-3.5" /> Mode Baca
                      </>
                    ) : (
                      <>
                        <Edit3 className="w-3.5 h-3.5" /> Mode Edit
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Baris Navigasi Halaman & Pencarian Nama */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#fbf9f5] border border-stone-200 rounded-xl px-5 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex items-center gap-1.5 font-medium text-stone-800 tabular-nums">
                  <Home className="w-4 h-4 text-[#78350f]" />
                  Halaman {currentPageIndex + 1} dari {familyKeys.length}
                </span>

                <select
                  value={currentFamilyId}
                  onChange={(e) => goToFamily(e.target.value)}
                  className="border border-stone-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:border-amber-900"
                >
                  {Object.values(book.families).map((fam, idx) => {
                    const h = fam.husbandId ? book.people[fam.husbandId]?.name : '—';
                    const w = fam.wifeId ? book.people[fam.wifeId]?.name : '—';
                    return (
                      <option key={fam.id} value={fam.id}>
                        Hal {idx + 1}: {h} &amp; {w}
                        {fam.id === book.rootFamilyId ? ' (Pusat Trah)' : ''}
                      </option>
                    );
                  })}
                </select>

                {isEditMode && canManageTables && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setManageTablesModalState({
                          isOpen: true,
                          tab: 'list',
                          targetPersonId: null,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Layers className="w-3.5 h-3.5 text-[#78350f]" /> Kelola Tabel
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setManageTablesModalState({
                          isOpen: true,
                          tab: 'ancestor',
                          targetPersonId:
                            currentFamily?.husbandId &&
                            !book.people[currentFamily.husbandId]?.parentFamilyId
                              ? currentFamily.husbandId
                              : currentFamily?.wifeId &&
                                  !book.people[currentFamily.wifeId]?.parentFamilyId
                                ? currentFamily.wifeId
                                : null,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg border border-[#78350f]/40 bg-white hover:bg-amber-50 text-[#78350f] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <ArrowUpCircle className="w-3.5 h-3.5" /> + Tabel Leluhur
                    </button>
                  </>
                )}

                {isEditMode && canEditCurrentBook && (
                  <button
                    type="button"
                    onClick={() => bgPhotoInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-[#78350f]" /> Upload Background Halaman
                  </button>
                )}
              </div>

              {/* Kotak Pencarian Nama */}
              <div className="relative w-full md:w-72">
                <div className="relative">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama anggota keluarga..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-stone-300 text-xs bg-white focus:outline-none focus:border-amber-900"
                  />
                </div>

                {searchResults.length > 0 && (
                  <div className="absolute right-0 mt-1 w-full bg-white border border-stone-200 rounded-xl shadow-lg z-30 py-1">
                    {searchResults.map(({ person, targetFamilyId }) => {
                      const kInfo = treeAnalysis.kinshipByPersonId[person.id];
                      return (
                        <button
                          key={person.id}
                          type="button"
                          disabled={!targetFamilyId}
                          onClick={() => targetFamilyId && goToFamily(targetFamilyId)}
                          className="w-full text-left px-3 py-2 hover:bg-stone-100 flex items-center justify-between text-xs disabled:opacity-40 cursor-pointer"
                        >
                          <div className="min-w-0 pr-2">
                            <p className="font-semibold text-stone-900 truncate">
                              {person.name}
                              {person.nickname ? (
                                <span className="font-normal text-stone-500">
                                  {' '}
                                  ({person.nickname})
                                </span>
                              ) : null}
                            </p>
                            <p className="text-[11px] text-stone-500 truncate">
                              {kInfo ? kInfo.shortRole : 'Anggota Keluarga'}
                              {' · '}
                              {person.gender === 'M' ? 'Laki-laki' : 'Perempuan'}
                              {person.birthYear ? ` · Lahir ${person.birthYear}` : ''}
                              {person.deathYear ? ` – Meninggal ${person.deathYear}` : ''}
                            </p>
                          </div>
                          <span className="text-[#78350f] font-medium shrink-0">Buka →</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Dua Halaman Buku */}
            {currentFamily ? (
              <div className="relative grid grid-cols-1 lg:grid-cols-2 bg-[#fbf9f5] border border-stone-300 rounded-xl shadow-sm overflow-hidden">
                {bgImageUrl && (
                  <div
                    className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-15"
                    style={{ backgroundImage: `url(${bgImageUrl})` }}
                  />
                )}

                {/* Halaman Kiri: Keluarga Inti */}
                <section className="relative z-10 p-6 md:p-8 border-b lg:border-b-0 lg:border-r border-stone-200 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-xs uppercase tracking-widest text-stone-500 mb-5">
                      <span className="flex items-center gap-1.5 font-semibold text-[#78350f]">
                        <Heart className="w-3.5 h-3.5" /> Keluarga Inti
                      </span>
                      {currentFamily.marriageYear && (
                        <span className="tabular-nums">Menikah {currentFamily.marriageYear}</span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                      {[husband, wife].map((person, idx) => {
                        const side = idx === 0 ? 'husband' : 'wife';
                        const pImg = person?.photoId ? photoUrls[person.photoId] : undefined;
                        const pKinship = person ? treeAnalysis.kinshipByPersonId[person.id] : undefined;
                        const isMarriedIn = Boolean(pKinship?.isInLaw);
                        const expectedSpouseLabel = getExpectedSpouseInLawLabel(currentFamilyGen);
                        return (
                          <div
                            key={person?.id ?? `empty-${idx}`}
                            className={`p-4 rounded-lg border ${
                              isMarriedIn
                                ? 'bg-[#f3ede2]/95 border-dashed border-[#78350f]/50'
                                : 'bg-[#f7f4ee]/90 border-stone-200'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-12 h-12 rounded-full border overflow-hidden shrink-0 flex items-center justify-center text-sm font-serif font-semibold ${
                                  isMarriedIn
                                    ? 'bg-[#e6dccb] border-[#78350f]/35 text-[#78350f]'
                                    : 'bg-stone-200 border-stone-300 text-stone-700'
                                }`}
                              >
                                {pImg ? (
                                  <img
                                    src={pImg}
                                    alt={person?.name || 'Foto'}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span>{person?.name?.[0] || '?'}</span>
                                )}
                              </div>

                              <div className="min-w-0 flex-1">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                                  {idx === 0 ? 'Suami / Ayah' : 'Istri / Ibu'}
                                </p>
                                {person ? (
                                  <div>
                                    <h2 className="font-serif text-base font-semibold text-stone-900 truncate">
                                      {person.name}
                                    </h2>
                                    {person.nickname && (
                                      <p className="text-xs text-stone-600 truncate">
                                        Panggilan: {person.nickname}
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <p className="text-xs text-stone-400 italic">Belum tercatat</p>
                                )}
                              </div>
                            </div>

                            {pKinship && (
                              <p
                                className={`mt-2 text-xs flex items-center gap-1.5 ${
                                  isMarriedIn ? 'text-[#78350f] font-semibold' : 'text-stone-600 font-medium'
                                }`}
                              >
                                {isMarriedIn && <HeartHandshake className="w-3.5 h-3.5 shrink-0" />}
                                <span>{pKinship.shortRole}</span>
                              </p>
                            )}

                            {person && (
                              <>
                                <p className="text-xs text-stone-500 mt-1.5 tabular-nums">
                                  {person.gender === 'M' ? 'Laki-laki' : 'Perempuan'}
                                  {' · '}
                                  {person.birthYear
                                    ? `Lahir ${person.birthYear}`
                                    : 'Tahun lahir belum diisi'}
                                  {person.deathYear ? ` – Meninggal ${person.deathYear}` : ''}
                                </p>
                                {person.notes && (
                                  <p className="text-xs text-stone-600 mt-1.5 leading-relaxed">
                                    {person.notes}
                                  </p>
                                )}
                              </>
                            )}

                            <div className="mt-3 flex flex-wrap items-center gap-3">
                              {person?.parentFamilyId && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => goToFamily(person.parentFamilyId!)}
                                    className="text-xs text-[#78350f] hover:underline font-medium cursor-pointer"
                                  >
                                    ← Keluarga Asal
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDiagramFocusPersonId(person.id);
                                      setActiveView('diagram');
                                    }}
                                    className="text-xs text-stone-700 hover:text-[#78350f] hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
                                    title="Tampilkan bagan tokoh ini & saudaranya hingga leluhur paling atas"
                                  >
                                    <GitBranch className="w-3 h-3" /> Bagan Leluhur
                                  </button>
                                </>
                              )}
                              {isEditMode && canEditCurrentBook && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openCoupleEditor(side)}
                                    className="text-xs text-stone-700 hover:text-stone-950 underline inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />{' '}
                                    {person ? 'Edit' : `+ Tambah ${expectedSpouseLabel}`}
                                  </button>
                                  {person && (
                                    <button
                                      type="button"
                                      onClick={() => triggerProfilePhotoUpload(person.id)}
                                      className="text-xs text-stone-700 hover:text-stone-950 underline cursor-pointer"
                                    >
                                      Upload Foto
                                    </button>
                                  )}
                                  {canManageTables && person && !person.parentFamilyId && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setManageTablesModalState({
                                          isOpen: true,
                                          tab: 'ancestor',
                                          targetPersonId: person.id,
                                        })
                                      }
                                      className="text-xs text-[#78350f] hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <ArrowUpCircle className="w-3 h-3" /> + Tabel Leluhur
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Inline Form Edit Pasangan / Info Keluarga Inti */}
                    {isEditMode && editingCoupleSide && (
                      <form
                        onSubmit={handleSaveCoupleEdit}
                        className="mb-5 p-4 rounded-lg bg-white border border-stone-300 space-y-3"
                      >
                        <p className="text-xs font-semibold text-stone-800">
                          {editingCoupleSide === 'family'
                            ? 'Edit Detail Keluarga Inti'
                            : editingCoupleSide === 'husband'
                              ? 'Edit Data Suami / Ayah'
                              : 'Edit Data Istri / Ibu'}
                        </p>
                        {editingCoupleSide === 'family' ? (
                          <div className="space-y-2.5">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <input
                                type="text"
                                placeholder="Tahun menikah"
                                value={draftMarriageYear}
                                onChange={(e) => setDraftMarriageYear(e.target.value)}
                                className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
                              />
                              <input
                                type="text"
                                placeholder="Domisili"
                                value={draftResidence}
                                onChange={(e) => setDraftResidence(e.target.value)}
                                className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
                              />
                            </div>
                            <textarea
                              rows={2}
                              placeholder="Catatan keluarga"
                              value={draftNotes}
                              onChange={(e) => setDraftNotes(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
                            />
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            <input
                              type="text"
                              placeholder="Nama lengkap"
                              value={draftName}
                              onChange={(e) => setDraftName(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
                              required
                            />
                            <div className="grid grid-cols-2 gap-2.5">
                              <input
                                type="text"
                                placeholder="Nama panggilan (opsional)"
                                value={draftNickname}
                                onChange={(e) => setDraftNickname(e.target.value)}
                                className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
                              />
                              <select
                                value={draftGender}
                                onChange={(e) => setDraftGender(e.target.value as Gender)}
                                className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                              >
                                <option value="M">Laki-laki</option>
                                <option value="F">Perempuan</option>
                              </select>
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                              <input
                                type="text"
                                placeholder="Tahun lahir (opsional)"
                                value={draftBirthYear}
                                onChange={(e) => setDraftBirthYear(e.target.value)}
                                className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
                              />
                              <input
                                type="text"
                                placeholder="Tahun meninggal (opsional)"
                                value={draftDeathYear}
                                onChange={(e) => setDraftDeathYear(e.target.value)}
                                className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
                              />
                            </div>
                            <textarea
                              rows={2}
                              placeholder="Catatan singkat"
                              value={draftNotes}
                              onChange={(e) => setDraftNotes(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
                            />
                          </div>
                        )}
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            className="px-3.5 py-1.5 rounded-lg bg-[#78350f] text-amber-50 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> Simpan
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCoupleSide(null)}
                            className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="space-y-2">
                      {currentFamily.residence && (
                        <p className="text-xs text-stone-700">
                          <span className="font-semibold">Domisili:</span> {currentFamily.residence}
                        </p>
                      )}
                      {currentFamily.notes && (
                        <p className="text-sm text-stone-700 bg-white/85 p-3.5 rounded-lg border border-stone-200 leading-relaxed">
                          {currentFamily.notes}
                        </p>
                      )}
                      {isEditMode && canEditCurrentBook && (
                        <button
                          type="button"
                          onClick={() => openCoupleEditor('family')}
                          className="text-xs text-[#78350f] underline inline-flex items-center gap-1 cursor-pointer pt-1"
                        >
                          <Pencil className="w-3 h-3" /> Edit Tahun Nikah / Domisili / Catatan
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="pt-6 mt-6 border-t border-stone-200 flex items-center justify-between text-xs text-stone-500">
                    <span>Halaman Kiri</span>
                    <span>
                      {currentFamily.backgroundPhotoId ? 'Memakai Background' : 'Tanpa Background'}
                    </span>
                  </div>
                </section>

                {/* Halaman Kanan: Daftar Anak */}
                <section className="relative z-10 p-6 md:p-8 flex flex-col justify-between bg-[#fffefa]/80">
                  <div>
                    <div className="flex items-center justify-between text-xs uppercase tracking-widest text-stone-500 mb-5">
                      <span className="flex items-center gap-1.5 font-semibold text-[#78350f] tabular-nums">
                        <Users className="w-3.5 h-3.5" /> Anak-Anak ({children.length})
                      </span>
                      <span>Generasi Berikutnya</span>
                    </div>

                    {children.length === 0 ? (
                      <div className="text-center py-8 px-4 rounded-lg border border-dashed border-stone-300 text-stone-500 text-sm bg-white/70">
                        Belum ada data anak tercatat pada halaman keluarga inti ini.
                      </div>
                    ) : (
                      <ul className="space-y-3">
                        {children.map((child, index) => {
                          const hasOwnFamily = child.ownFamilyIds.length > 0;
                          const targetFamilyId = child.ownFamilyIds[0];
                          const cImg = child.photoId ? photoUrls[child.photoId] : undefined;
                          const childKinship = treeAnalysis.kinshipByPersonId[child.id];
                          const ownFam = targetFamilyId ? book.families[targetFamilyId] : undefined;
                          const spouseId = ownFam
                            ? ownFam.husbandId === child.id
                              ? ownFam.wifeId
                              : ownFam.husbandId
                            : null;
                          const spouse = spouseId ? book.people[spouseId] : undefined;
                          const spouseKinship = spouse
                            ? treeAnalysis.kinshipByPersonId[spouse.id]
                            : undefined;

                          return (
                            <li
                              key={child.id}
                              className="p-3.5 rounded-lg border border-stone-200 bg-white/90 hover:border-stone-400 transition space-y-3"
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-10 h-10 rounded-full bg-stone-200 border border-stone-300 overflow-hidden shrink-0 flex items-center justify-center text-xs font-serif font-semibold text-stone-700">
                                    {cImg ? (
                                      <img
                                        src={cImg}
                                        alt={child.name}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <span>{child.name[0]}</span>
                                    )}
                                  </div>

                                  <div className="min-w-0">
                                    <h3 className="font-serif font-semibold text-stone-900 truncate">
                                      {child.name}
                                      {child.nickname ? (
                                        <span className="font-sans text-xs font-normal text-stone-600">
                                          {' '}
                                          ({child.nickname})
                                        </span>
                                      ) : null}
                                    </h3>
                                    <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                                      Anak ke-{index + 1} ·{' '}
                                      {childKinship ? `${childKinship.label} (Gen. ${childKinship.generation}) · ` : ''}
                                      {child.gender === 'M' ? 'Laki-laki' : 'Perempuan'}
                                      {child.birthYear ? ` · Lahir ${child.birthYear}` : ''}
                                      {child.deathYear ? ` – Meninggal ${child.deathYear}` : ''}
                                    </p>
                                    {spouse && (
                                      <p className="text-[11px] text-[#78350f] font-medium mt-1 flex items-center gap-1">
                                        <HeartHandshake className="w-3 h-3 shrink-0" />
                                        <span>
                                          Pasangan: {spouse.name} ({spouseKinship?.label || 'Menantu'})
                                        </span>
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  {hasOwnFamily ? (
                                    <button
                                      type="button"
                                      onClick={() => goToFamily(targetFamilyId)}
                                      className="px-3 py-1.5 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-medium cursor-pointer whitespace-nowrap"
                                    >
                                      Buka Keluarga →
                                    </button>
                                  ) : isEditMode && canEditCurrentBook ? (
                                    <button
                                      type="button"
                                      onClick={() => handleCreateChildFamilyPage(child)}
                                      className="px-3 py-1.5 rounded-lg border border-[#78350f] text-[#78350f] hover:bg-stone-100 text-xs font-medium cursor-pointer whitespace-nowrap"
                                    >
                                      + Buat Halaman
                                    </button>
                                  ) : null}
                                </div>
                              </div>

                              {isEditMode && canEditCurrentBook && (
                                <div className="flex flex-wrap items-center gap-3 text-xs pl-13">
                                  <button
                                    type="button"
                                    onClick={() => openChildEditor(child)}
                                    className="text-stone-700 hover:text-stone-950 underline cursor-pointer"
                                  >
                                    Edit Data
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => triggerProfilePhotoUpload(child.id)}
                                    className="text-stone-700 hover:text-stone-950 underline cursor-pointer"
                                  >
                                    Upload Foto
                                  </button>
                                  {!hasOwnFamily && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        mutateBook((prev) => {
                                          const nextPeople = { ...prev.people };
                                          delete nextPeople[child.id];
                                          return {
                                            ...prev,
                                            people: nextPeople,
                                            families: {
                                              ...prev.families,
                                              [currentFamily.id]: {
                                                ...currentFamily,
                                                childrenIds: currentFamily.childrenIds.filter(
                                                  (id) => id !== child.id
                                                ),
                                              },
                                            },
                                          };
                                        });
                                      }}
                                      className="text-red-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" /> Hapus
                                    </button>
                                  )}
                                </div>
                              )}

                              {isEditMode && editingChildId === child.id && (
                                <form
                                  onSubmit={handleSaveChildEdit}
                                  className="p-3 rounded-lg bg-[#f7f4ee] border border-stone-200 space-y-2.5"
                                >
                                  <input
                                    type="text"
                                    value={draftName}
                                    onChange={(e) => setDraftName(e.target.value)}
                                    placeholder="Nama lengkap"
                                    className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                                    required
                                  />
                                  <div className="grid grid-cols-2 gap-2">
                                    <input
                                      type="text"
                                      value={draftNickname}
                                      onChange={(e) => setDraftNickname(e.target.value)}
                                      placeholder="Nama panggilan (opsional)"
                                      className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                                    />
                                    <select
                                      value={draftGender}
                                      onChange={(e) => setDraftGender(e.target.value as Gender)}
                                      className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                                    >
                                      <option value="M">Laki-laki</option>
                                      <option value="F">Perempuan</option>
                                    </select>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <input
                                      type="text"
                                      value={draftBirthYear}
                                      onChange={(e) => setDraftBirthYear(e.target.value)}
                                      placeholder="Tahun lahir (opsional)"
                                      className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                                    />
                                    <input
                                      type="text"
                                      value={draftDeathYear}
                                      onChange={(e) => setDraftDeathYear(e.target.value)}
                                      placeholder="Tahun meninggal (opsional)"
                                      className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                                    />
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="submit"
                                      className="px-3 py-1.5 rounded-lg bg-[#78350f] text-amber-50 text-xs font-medium cursor-pointer"
                                    >
                                      Simpan
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingChildId(null)}
                                      className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs cursor-pointer"
                                    >
                                      Batal
                                    </button>
                                  </div>
                                </form>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {isEditMode && canEditCurrentBook && (
                      <form
                        onSubmit={handleAddChild}
                        className="mt-5 p-4 rounded-lg bg-[#f7f4ee] border border-stone-200 space-y-3"
                      >
                        <p className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
                          <UserPlus className="w-3.5 h-3.5 text-[#78350f]" /> Tambah Anak ke Keluarga
                          Ini
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder="Nama lengkap anak *"
                            value={newChildName}
                            onChange={(e) => setNewChildName(e.target.value)}
                            className="border border-stone-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:border-amber-900"
                            required
                          />
                          <input
                            type="text"
                            placeholder="Nama panggilan (opsional)"
                            value={newChildNickname}
                            onChange={(e) => setNewChildNickname(e.target.value)}
                            className="border border-stone-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:border-amber-900"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <select
                            value={newChildGender}
                            onChange={(e) => setNewChildGender(e.target.value as Gender)}
                            className="border border-stone-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:border-amber-900"
                          >
                            <option value="M">Laki-laki</option>
                            <option value="F">Perempuan</option>
                          </select>
                          <input
                            type="text"
                            placeholder="Tahun lahir (opsional)"
                            value={newChildBirthYear}
                            onChange={(e) => setNewChildBirthYear(e.target.value)}
                            className="border border-stone-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:border-amber-900"
                          />
                          <input
                            type="text"
                            placeholder="Tahun meninggal (opsional)"
                            value={newChildDeathYear}
                            onChange={(e) => setNewChildDeathYear(e.target.value)}
                            className="border border-stone-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:border-amber-900"
                          />
                        </div>
                        <button
                          type="submit"
                          className="px-3.5 py-1.5 rounded-lg bg-[#78350f] hover:bg-[#5f2a0c] text-amber-50 text-xs font-medium cursor-pointer whitespace-nowrap"
                        >
                          Tambahkan Anak
                        </button>
                      </form>
                    )}
                  </div>

                  <div className="pt-6 mt-6 border-t border-stone-200 flex items-center justify-between text-xs text-stone-500">
                    <span>Halaman Kanan</span>
                    <span>Klik nama hasil cari untuk melompat halaman</span>
                  </div>
                </section>
              </div>
            ) : null}

            {/* Navigasi Halaman Bawah */}
            <footer className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={handleBackPage}
                disabled={historyStack.length === 0 && currentPageIndex <= 0}
                className="px-4 py-2 rounded-lg bg-white border border-stone-300 hover:bg-stone-100 text-xs font-medium flex items-center gap-1.5 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4" /> Halaman Sebelumnya
              </button>

              <button
                type="button"
                onClick={handleNextPage}
                disabled={currentPageIndex >= familyKeys.length - 1}
                className="px-4 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-stone-50 text-xs font-medium flex items-center gap-1.5 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Halaman Berikutnya <ChevronRight className="w-4 h-4" />
              </button>
            </footer>
          </div>
        )}
      </main>

      {!isSharedView && (
        <footer className="border-t border-stone-200 bg-[#fbf9f5] px-6 py-3.5 text-xs text-stone-600">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span>Buku Silsilah Keluarga</span>
            <span>
              Kontak Admin: <strong className="text-stone-800">{APP_ADMIN_EMAIL}</strong> · Telepon
              &amp; WA:{' '}
              <a
                href={`https://wa.me/62${APP_ADMIN_PHONE.replace(/^0/, '')}`}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[#78350f] hover:underline whitespace-nowrap"
              >
                {APP_ADMIN_PHONE}
              </a>
            </span>
          </div>
        </footer>
      )}
    </div>
  );
}
