import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { APP_ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AdminCodeRecord,
  AdminRequestRecord,
  BookMemberRecord,
  BookMembershipRecord,
  CloudBookRecord,
  FamilyAdminInviteRecord,
  FamilyAdminRecord,
  FamilyBookData,
  NuclearFamily,
  Person,
  PublicBookRecord,
  ShortLinkRecord,
} from '../types/family';

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
export const normalizeCode = (code: string) => code.trim().toUpperCase();

const RESERVED_SHORT_SLUGS = new Set([
  'assets',
  'src',
  'api',
  'public',
  'admin',
  'login',
  'logout',
  'app',
  'books',
  'book',
  'diagram',
  's',
  'k',
  'favicon',
  'robots',
  'sitemap',
  'manifest',
  'index',
]);

export const normalizeShortSlug = (input: string): string =>
  input
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase()
    .replace(/[_\s]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

export const validateShortSlug = (slug: string): string | null => {
  if (slug.length < 3 || slug.length > 60) {
    return 'Nama link pendek harus 3–60 karakter (huruf kecil, angka, atau tanda "-").';
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    return 'Link pendek hanya boleh huruf kecil, angka, dan tanda "-" di tengah.';
  }
  if (RESERVED_SHORT_SLUGS.has(slug)) {
    return 'Nama link tersebut dipesan oleh sistem. Silakan gunakan nama keluarga Anda.';
  }
  return null;
};

export const isAppAdminUser = (user: User | null): boolean =>
  Boolean(user?.email && user.emailVerified && normalizeEmail(user.email) === APP_ADMIN_EMAIL);

export async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function cleanPerson(p: Person): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: p.id,
    name: p.name,
    gender: p.gender,
    parentFamilyId: p.parentFamilyId ?? null,
    ownFamilyIds: Array.isArray(p.ownFamilyIds) ? p.ownFamilyIds : [],
  };
  if (p.nickname) out.nickname = p.nickname;
  if (p.birthYear) out.birthYear = p.birthYear;
  if (p.deathYear) out.deathYear = p.deathYear;
  if (p.photoId) out.photoId = p.photoId;
  if (p.notes) out.notes = p.notes;
  if (p.ancestorLineageTitle) out.ancestorLineageTitle = p.ancestorLineageTitle;
  return out;
}

function cleanFamily(f: NuclearFamily): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: f.id,
    husbandId: f.husbandId ?? null,
    wifeId: f.wifeId ?? null,
    childrenIds: Array.isArray(f.childrenIds) ? f.childrenIds : [],
  };
  if (f.marriageYear) out.marriageYear = f.marriageYear;
  if (f.residence) out.residence = f.residence;
  if (f.backgroundPhotoId) out.backgroundPhotoId = f.backgroundPhotoId;
  if (f.notes) out.notes = f.notes;
  return out;
}

export function sanitizeBookPayload(data: FamilyBookData) {
  const people: Record<string, Record<string, unknown>> = {};
  Object.entries(data.people || {}).forEach(([k, v]) => {
    if (v && v.id && v.name) people[k] = cleanPerson(v);
  });

  const families: Record<string, Record<string, unknown>> = {};
  Object.entries(data.families || {}).forEach(([k, v]) => {
    if (v && v.id) families[k] = cleanFamily(v);
  });

  return {
    bookTitle: (data.bookTitle || 'Buku Silsilah Keluarga').trim().slice(0, 160),
    rootFamilyId: data.rootFamilyId || Object.keys(families)[0] || 'fam-1',
    people,
    families,
  };
}

export async function syncUserProfile(user: User): Promise<void> {
  if (!user.email) return;
  const userRef = doc(db, 'users', user.uid);
  const path = `users/${user.uid}`;
  try {
    const existing = await getDoc(userRef);
    const emailLower = normalizeEmail(user.email);
    const displayName = (user.displayName || emailLower.split('@')[0] || 'Pengguna').slice(0, 120);
    if (!existing.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email: user.email,
        emailLower,
        displayName,
        ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const batch = writeBatch(db);
      batch.update(userRef, {
        email: user.email,
        emailLower,
        displayName,
        ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface WorkspaceSnapshot {
  familyAdmin: FamilyAdminRecord | null;
  adminRequest: AdminRequestRecord | null;
  ownBook: CloudBookRecord | null;
  ownBookMembers: BookMemberRecord[];
  ownShortLink: ShortLinkRecord | null;
  memberships: BookMembershipRecord[];
  appAdminData: {
    requests: AdminRequestRecord[];
    familyAdmins: FamilyAdminRecord[];
    invites: FamilyAdminInviteRecord[];
    codes: AdminCodeRecord[];
    books: CloudBookRecord[];
    shortLinks: ShortLinkRecord[];
  } | null;
}

function docToCloudBook(id: string, raw: Record<string, unknown>): CloudBookRecord {
  return {
    id,
    ownerUid: String(raw.ownerUid || ''),
    ownerEmail: String(raw.ownerEmail || ''),
    ownerName: String(raw.ownerName || ''),
    bookTitle: String(raw.bookTitle || 'Buku Silsilah Keluarga'),
    rootFamilyId: String(raw.rootFamilyId || 'fam-1'),
    updatedAt:
      typeof raw.updatedAt === 'string'
        ? raw.updatedAt
        : new Date().toISOString(),
    people: (raw.people as Record<string, Person>) || {},
    families: (raw.families as Record<string, NuclearFamily>) || {},
    updatedByUid: raw.updatedByUid ? String(raw.updatedByUid) : undefined,
    updatedByName: raw.updatedByName ? String(raw.updatedByName) : undefined,
  };
}

export async function fetchWorkspaceSnapshot(user: User): Promise<WorkspaceSnapshot> {
  const emailLower = user.email ? normalizeEmail(user.email) : '';

  let familyAdmin: FamilyAdminRecord | null = null;
  try {
    const faSnap = await getDoc(doc(db, 'familyAdmins', user.uid));
    if (faSnap.exists()) {
      familyAdmin = faSnap.data() as FamilyAdminRecord;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `familyAdmins/${user.uid}`);
  }

  if (!familyAdmin && emailLower && user.email && user.emailVerified) {
    try {
      const inviteRef = doc(db, 'familyAdminInvites', emailLower);
      const inviteSnap = await getDoc(inviteRef);
      if (inviteSnap.exists()) {
        const inviteData = inviteSnap.data() as FamilyAdminInviteRecord;
        const claimedDisplayName = (
          user.displayName ||
          inviteData.displayName ||
          emailLower.split('@')[0] ||
          'Admin Keluarga'
        ).slice(0, 120);
        const batch = writeBatch(db);
        batch.set(doc(db, 'familyAdmins', user.uid), {
          uid: user.uid,
          email: user.email,
          displayName: claimedDisplayName,
          approvedBy: 'admin',
          bookId: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.delete(inviteRef);
        await batch.commit();
        familyAdmin = {
          uid: user.uid,
          email: user.email,
          displayName: claimedDisplayName,
          approvedBy: 'admin',
          bookId: null,
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `familyAdmins/${user.uid}`);
    }
  }

  let adminRequest: AdminRequestRecord | null = null;
  try {
    const reqSnap = await getDoc(doc(db, 'adminRequests', user.uid));
    if (reqSnap.exists()) {
      adminRequest = reqSnap.data() as AdminRequestRecord;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `adminRequests/${user.uid}`);
  }

  let ownBook: CloudBookRecord | null = null;
  let ownBookMembers: BookMemberRecord[] = [];
  let ownShortLink: ShortLinkRecord | null = null;
  if (familyAdmin?.bookId) {
    try {
      const bookSnap = await getDoc(doc(db, 'books', familyAdmin.bookId));
      if (bookSnap.exists()) {
        ownBook = docToCloudBook(bookSnap.id, bookSnap.data() as Record<string, unknown>);
        const [membersSnap, shortLinkSnap] = await Promise.all([
          getDocs(query(collection(db, 'books', familyAdmin.bookId, 'members'), limit(100))),
          getDocs(query(collection(db, 'shortLinks'), where('ownerUid', '==', user.uid), limit(5))),
        ]);
        ownBookMembers = membersSnap.docs.map((d) => d.data() as BookMemberRecord);
        const matchingLink = shortLinkSnap.docs
          .map((d) => d.data() as ShortLinkRecord)
          .find((l) => l.bookId === familyAdmin?.bookId);
        ownShortLink = matchingLink ?? null;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `books/${familyAdmin.bookId}`);
    }
  }

  let memberships: BookMembershipRecord[] = [];
  if (emailLower) {
    try {
      const memSnap = await getDocs(
        query(collection(db, 'bookMemberships'), where('email', '==', emailLower), limit(25))
      );
      memberships = memSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<BookMembershipRecord, 'id'>),
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'bookMemberships');
    }
  }

  let appAdminData: WorkspaceSnapshot['appAdminData'] = null;
  if (isAppAdminUser(user)) {
    try {
      const [
        reqListSnap,
        faListSnap,
        invitesSnap,
        adminCodesSnap,
        accessCodesSnap,
        booksSnap,
        shortLinksSnap,
      ] = await Promise.all([
        getDocs(query(collection(db, 'adminRequests'), limit(50))),
        getDocs(query(collection(db, 'familyAdmins'), limit(50))),
        getDocs(query(collection(db, 'familyAdminInvites'), limit(50))),
        getDocs(query(collection(db, 'adminCodes'), limit(50))),
        getDocs(query(collection(db, 'accessCodes'), limit(50))),
        getDocs(query(collection(db, 'books'), limit(50))),
        getDocs(query(collection(db, 'shortLinks'), limit(50))),
      ]);

      const usageMap = new Map<string, number>();
      accessCodesSnap.docs.forEach((d) => {
        const data = d.data() as { usedCount?: number };
        usageMap.set(d.id, Number(data.usedCount || 0));
      });

      appAdminData = {
        requests: reqListSnap.docs.map((d) => d.data() as AdminRequestRecord),
        familyAdmins: faListSnap.docs.map((d) => d.data() as FamilyAdminRecord),
        invites: invitesSnap.docs.map((d) => d.data() as FamilyAdminInviteRecord),
        codes: adminCodesSnap.docs.map((d) => {
          const data = d.data() as AdminCodeRecord;
          return {
            ...data,
            usedCount: usageMap.get(d.id) ?? 0,
          };
        }),
        books: booksSnap.docs.map((d) =>
          docToCloudBook(d.id, d.data() as Record<string, unknown>)
        ),
        shortLinks: shortLinksSnap.docs.map((d) => d.data() as ShortLinkRecord),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'admin-console');
    }
  }

  return {
    familyAdmin,
    adminRequest,
    ownBook,
    ownBookMembers,
    ownShortLink,
    memberships,
    appAdminData,
  };
}

export async function loadBookById(bookId: string): Promise<CloudBookRecord | null> {
  const path = `books/${bookId}`;
  try {
    const snap = await getDoc(doc(db, 'books', bookId));
    if (!snap.exists()) return null;
    return docToCloudBook(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function redeemAccessCodeAsFamilyAdmin(user: User, rawCode: string): Promise<void> {
  if (!user.email) throw new Error('Akun Google Anda tidak memiliki alamat email.');
  const normalized = normalizeCode(rawCode);
  if (normalized.length < 4) {
    throw new Error('Kode akses minimal 4 karakter.');
  }
  const codeHash = await sha256Hex(normalized);
  const codeRef = doc(db, 'accessCodes', codeHash);

  let codeSnap;
  try {
    codeSnap = await getDoc(codeRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `accessCodes/${codeHash}`);
  }

  if (!codeSnap.exists()) {
    throw new Error('Password / kode akses tidak ditemukan. Periksa kembali dari Admin Aplikasi.');
  }

  const codeData = codeSnap.data() as {
    active: boolean;
    maxUses: number;
    usedCount: number;
    label: string;
  };

  if (!codeData.active) {
    throw new Error('Kode akses tersebut sudah dinonaktifkan oleh Admin Aplikasi.');
  }
  if (codeData.maxUses > 0 && codeData.usedCount >= codeData.maxUses) {
    throw new Error('Kuota pemakaian kode akses tersebut sudah habis.');
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'familyAdmins', user.uid), {
    uid: user.uid,
    email: user.email,
    displayName: (user.displayName || user.email.split('@')[0]).slice(0, 120),
    approvedBy: 'code',
    codeHash,
    bookId: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(codeRef, {
    usedCount: codeData.usedCount + 1,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `familyAdmins/${user.uid}`);
  }
}

export async function submitAdminRegistrationRequest(
  user: User,
  familyTitle: string,
  note: string
): Promise<void> {
  if (!user.email) throw new Error('Email akun Google diperlukan.');
  const reqRef = doc(db, 'adminRequests', user.uid);
  const trimmedTitle = familyTitle.trim().slice(0, 160);
  if (!trimmedTitle) {
    throw new Error('Judul rencana buku keluarga wajib diisi.');
  }
  try {
    const existing = await getDoc(reqRef);
    const payload = {
      uid: user.uid,
      email: user.email,
      displayName: (user.displayName || user.email.split('@')[0]).slice(0, 120),
      familyTitle: trimmedTitle,
      ...(note.trim() ? { note: note.trim().slice(0, 400) } : {}),
      status: 'pending',
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      await setDoc(reqRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      const batch = writeBatch(db);
      batch.update(reqRef, payload);
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `adminRequests/${user.uid}`);
  }
}

export async function activateAppAdminAsFamilyAdmin(user: User): Promise<void> {
  if (!user.email) return;
  const ref = doc(db, 'familyAdmins', user.uid);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) return;
    await setDoc(ref, {
      uid: user.uid,
      email: user.email,
      displayName: (user.displayName || user.email.split('@')[0]).slice(0, 120),
      approvedBy: 'admin',
      bookId: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `familyAdmins/${user.uid}`);
  }
}

export async function createSingleFamilyBook(
  user: User,
  bookData: FamilyBookData
): Promise<string> {
  if (!user.email) throw new Error('Email akun Google diperlukan.');
  const bookId = `book_${user.uid}`;
  const clean = sanitizeBookPayload(bookData);
  const ownerName = (user.displayName || user.email.split('@')[0]).slice(0, 120);

  const batch = writeBatch(db);
  batch.set(doc(db, 'books', bookId), {
    id: bookId,
    ownerUid: user.uid,
    ownerEmail: user.email,
    ownerName,
    bookTitle: clean.bookTitle,
    rootFamilyId: clean.rootFamilyId,
    people: clean.people,
    families: clean.families,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    updatedByUid: user.uid,
    updatedByName: ownerName,
  });
  batch.update(doc(db, 'familyAdmins', user.uid), {
    bookId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return bookId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `books/${bookId}`);
  }
}

export async function saveBookToCloud(
  user: User,
  bookId: string,
  bookData: FamilyBookData,
  isBookOwner: boolean
): Promise<void> {
  const clean = sanitizeBookPayload(bookData);
  const updaterName = (user.displayName || user.email?.split('@')[0] || 'Anggota').slice(0, 120);
  const bookRef = doc(db, 'books', bookId);

  const updatePayload: Record<string, unknown> = {
    people: clean.people,
    families: clean.families,
    updatedAt: serverTimestamp(),
    updatedByUid: user.uid,
    updatedByName: updaterName,
  };

  if (isBookOwner) {
    updatePayload.bookTitle = clean.bookTitle;
    updatePayload.rootFamilyId = clean.rootFamilyId;
  }

  try {
    const publicBookRef = doc(db, 'publicBooks', bookId);
    const pubSnap = await getDoc(publicBookRef);
    const batch = writeBatch(db);
    batch.update(bookRef, updatePayload);
    if (pubSnap.exists()) {
      const publicUpdate: Record<string, unknown> = {
        people: clean.people,
        families: clean.families,
        updatedAt: serverTimestamp(),
      };
      if (isBookOwner) {
        publicUpdate.bookTitle = clean.bookTitle;
        publicUpdate.rootFamilyId = clean.rootFamilyId;
      }
      batch.update(publicBookRef, publicUpdate);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `books/${bookId}`);
  }
}

export async function addContributorToBook(
  owner: User,
  book: CloudBookRecord,
  memberEmail: string,
  memberName: string
): Promise<void> {
  const emailLower = normalizeEmail(memberEmail);
  const cleanName = memberName.trim().slice(0, 120);
  if (!emailLower || !emailLower.includes('@')) {
    throw new Error('Masukkan alamat email Google anggota yang valid.');
  }
  if (!cleanName) {
    throw new Error('Nama anggota wajib diisi.');
  }

  const membershipId = `${book.id}__${emailLower}`;
  const batch = writeBatch(db);
  batch.set(doc(db, 'books', book.id, 'members', emailLower), {
    bookId: book.id,
    email: emailLower,
    name: cleanName,
    addedByUid: owner.uid,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'bookMemberships', membershipId), {
    bookId: book.id,
    bookTitle: book.bookTitle.slice(0, 160),
    ownerUid: book.ownerUid,
    ownerName: book.ownerName.slice(0, 120),
    email: emailLower,
    memberName: cleanName,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `books/${book.id}/members/${emailLower}`);
  }
}

export async function removeContributorFromBook(
  bookId: string,
  memberEmail: string
): Promise<void> {
  const emailLower = normalizeEmail(memberEmail);
  const membershipId = `${bookId}__${emailLower}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'books', bookId, 'members', emailLower));
  batch.delete(doc(db, 'bookMemberships', membershipId));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `books/${bookId}/members/${emailLower}`);
  }
}

// --- App Admin Operations ---

export async function approveAdminRequestByAppAdmin(
  appAdmin: User,
  req: AdminRequestRecord
): Promise<void> {
  const faRef = doc(db, 'familyAdmins', req.uid);
  const reqRef = doc(db, 'adminRequests', req.uid);

  try {
    const existingFa = await getDoc(faRef);
    const batch = writeBatch(db);
    if (!existingFa.exists()) {
      batch.set(faRef, {
        uid: req.uid,
        email: req.email,
        displayName: req.displayName,
        approvedBy: 'admin',
        bookId: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(reqRef, {
      status: 'approved',
      reviewedBy: appAdmin.email || APP_ADMIN_EMAIL,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `adminRequests/${req.uid}`);
  }
}

export async function rejectAdminRequestByAppAdmin(
  appAdmin: User,
  req: AdminRequestRecord
): Promise<void> {
  const reqRef = doc(db, 'adminRequests', req.uid);
  try {
    const batch = writeBatch(db);
    batch.update(reqRef, {
      status: 'rejected',
      reviewedBy: appAdmin.email || APP_ADMIN_EMAIL,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `adminRequests/${req.uid}`);
  }
}

export async function createCbtAccessCodeByAppAdmin(
  appAdmin: User,
  rawCode: string,
  label: string,
  maxUses: number
): Promise<void> {
  const normalized = normalizeCode(rawCode);
  const cleanLabel = label.trim().slice(0, 100);
  if (normalized.length < 4 || normalized.length > 64) {
    throw new Error('Password / kode akses harus 4–64 karakter.');
  }
  if (!cleanLabel) {
    throw new Error('Label kode akses wajib diisi.');
  }
  const safeMaxUses = Number.isFinite(maxUses) && maxUses >= 0 ? Math.floor(maxUses) : 0;
  const codeHash = await sha256Hex(normalized);

  const batch = writeBatch(db);
  batch.set(doc(db, 'accessCodes', codeHash), {
    label: cleanLabel,
    active: true,
    maxUses: safeMaxUses,
    usedCount: 0,
    createdByUid: appAdmin.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'adminCodes', codeHash), {
    codeHash,
    rawCode: normalized,
    label: cleanLabel,
    active: true,
    maxUses: safeMaxUses,
    createdByUid: appAdmin.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `adminCodes/${codeHash}`);
  }
}

export async function toggleCbtAccessCodeByAppAdmin(
  code: AdminCodeRecord,
  nextActive: boolean
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'accessCodes', code.codeHash), {
    active: nextActive,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'adminCodes', code.codeHash), {
    active: nextActive,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `adminCodes/${code.codeHash}`);
  }
}

export async function deleteCbtAccessCodeByAppAdmin(codeHash: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'accessCodes', codeHash));
  batch.delete(doc(db, 'adminCodes', codeHash));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `adminCodes/${codeHash}`);
  }
}

export async function addFamilyAdminByAppAdmin(
  appAdmin: User,
  email: string,
  displayName: string
): Promise<'activated' | 'invited'> {
  const emailLower = normalizeEmail(email);
  const cleanName = displayName.trim().slice(0, 120);
  if (!emailLower || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
    throw new Error('Masukkan alamat email Google yang valid.');
  }
  if (!cleanName) {
    throw new Error('Nama Admin Keluarga wajib diisi.');
  }

  let matchedUserDoc: { uid: string; email: string; displayName: string } | null = null;
  try {
    const usersSnap = await getDocs(
      query(collection(db, 'users'), where('emailLower', '==', emailLower), limit(1))
    );
    if (!usersSnap.empty) {
      const raw = usersSnap.docs[0].data() as {
        uid?: string;
        email?: string;
        displayName?: string;
      };
      matchedUserDoc = {
        uid: usersSnap.docs[0].id,
        email: raw.email || emailLower,
        displayName: (raw.displayName || cleanName).slice(0, 120),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }

  if (matchedUserDoc) {
    const faRef = doc(db, 'familyAdmins', matchedUserDoc.uid);
    const existingFa = await getDoc(faRef);
    if (existingFa.exists()) {
      throw new Error('Akun tersebut sudah terdaftar sebagai Admin Keluarga.');
    }

    const potentialBookId = `book_${matchedUserDoc.uid}`;
    let restoredBookId: string | null = null;
    try {
      const existingBookSnap = await getDoc(doc(db, 'books', potentialBookId));
      if (existingBookSnap.exists()) {
        restoredBookId = potentialBookId;
      }
    } catch {
      restoredBookId = null;
    }

    const inviteRef = doc(db, 'familyAdminInvites', emailLower);
    const inviteSnap = await getDoc(inviteRef);
    const batch = writeBatch(db);
    batch.set(faRef, {
      uid: matchedUserDoc.uid,
      email: matchedUserDoc.email,
      displayName: cleanName || matchedUserDoc.displayName,
      approvedBy: 'admin',
      bookId: restoredBookId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (inviteSnap.exists()) {
      batch.delete(inviteRef);
    }

    try {
      await batch.commit();
      return 'activated';
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `familyAdmins/${matchedUserDoc.uid}`);
    }
  }

  const inviteRef = doc(db, 'familyAdminInvites', emailLower);
  try {
    const existingInvite = await getDoc(inviteRef);
    if (existingInvite.exists()) {
      throw new Error('Email ini sudah ada di daftar undangan Admin Keluarga.');
    }
    await setDoc(inviteRef, {
      email: emailLower,
      displayName: cleanName,
      invitedBy: appAdmin.email || APP_ADMIN_EMAIL,
      createdAt: serverTimestamp(),
    });
    return 'invited';
  } catch (error) {
    if (error instanceof Error && error.message.includes('sudah ada di daftar undangan')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `familyAdminInvites/${emailLower}`);
  }
}

export async function removeFamilyAdminByAppAdmin(admin: FamilyAdminRecord): Promise<void> {
  const emailLower = normalizeEmail(admin.email);
  const batch = writeBatch(db);
  batch.delete(doc(db, 'familyAdmins', admin.uid));

  try {
    const inviteRef = doc(db, 'familyAdminInvites', emailLower);
    const inviteSnap = await getDoc(inviteRef);
    if (inviteSnap.exists()) {
      batch.delete(inviteRef);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `familyAdmins/${admin.uid}`);
  }
}

export async function removeFamilyAdminInviteByAppAdmin(inviteEmail: string): Promise<void> {
  const emailLower = normalizeEmail(inviteEmail);
  const batch = writeBatch(db);
  batch.delete(doc(db, 'familyAdminInvites', emailLower));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `familyAdminInvites/${emailLower}`);
  }
}

// --- Custom Short Link & Public Read-Only Sharing ---

export async function loadPublicBookBySlug(rawSlug: string): Promise<PublicBookRecord | null> {
  const slug = normalizeShortSlug(rawSlug);
  if (validateShortSlug(slug)) return null;

  try {
    const linkSnap = await getDoc(doc(db, 'shortLinks', slug));
    if (!linkSnap.exists()) return null;
    const linkData = linkSnap.data() as ShortLinkRecord;
    const pubSnap = await getDoc(doc(db, 'publicBooks', linkData.bookId));
    if (!pubSnap.exists()) return null;
    const raw = pubSnap.data() as Record<string, unknown>;
    return {
      id: pubSnap.id,
      bookId: String(raw.bookId || linkData.bookId),
      activeSlug: String(raw.activeSlug || slug),
      ownerUid: String(raw.ownerUid || linkData.ownerUid),
      ownerName: String(raw.ownerName || 'Admin Keluarga'),
      bookTitle: String(raw.bookTitle || 'Buku Silsilah Keluarga'),
      rootFamilyId: String(raw.rootFamilyId || 'fam-1'),
      updatedAt:
        typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
      people: (raw.people as Record<string, Person>) || {},
      families: (raw.families as Record<string, NuclearFamily>) || {},
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `shortLinks/${slug}`);
  }
}

export async function upsertBookShortLink(
  book: CloudBookRecord,
  customSlug: string,
  existingSlug?: string | null
): Promise<string> {
  const nextSlug = normalizeShortSlug(customSlug);
  const validationErr = validateShortSlug(nextSlug);
  if (validationErr) {
    throw new Error(validationErr);
  }

  const publicBookRef = doc(db, 'publicBooks', book.id);
  let pubSnap;
  try {
    pubSnap = await getDoc(publicBookRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `publicBooks/${book.id}`);
  }

  const prevSlugFromPub = pubSnap.exists()
    ? normalizeShortSlug(String((pubSnap.data() as { activeSlug?: string }).activeSlug || ''))
    : '';
  const prevSlug = normalizeShortSlug(existingSlug || prevSlugFromPub);

  if (nextSlug !== prevSlug) {
    let existingLinkSnap;
    try {
      existingLinkSnap = await getDoc(doc(db, 'shortLinks', nextSlug));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `shortLinks/${nextSlug}`);
    }
    if (existingLinkSnap.exists()) {
      const existingData = existingLinkSnap.data() as ShortLinkRecord;
      if (existingData.bookId !== book.id) {
        throw new Error(
          `Link "/${nextSlug}" sudah digunakan keluarga lain. Silakan pilih kata lain.`
        );
      }
    }
  }

  const clean = sanitizeBookPayload(book);
  const batch = writeBatch(db);

  if (prevSlug && prevSlug !== nextSlug) {
    batch.delete(doc(db, 'shortLinks', prevSlug));
  }
  if (nextSlug !== prevSlug) {
    batch.set(doc(db, 'shortLinks', nextSlug), {
      slug: nextSlug,
      bookId: book.id,
      ownerUid: book.ownerUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const publicPayload = {
    id: book.id,
    bookId: book.id,
    activeSlug: nextSlug,
    ownerUid: book.ownerUid,
    ownerName: (book.ownerName || 'Admin Keluarga').slice(0, 120),
    bookTitle: clean.bookTitle,
    rootFamilyId: clean.rootFamilyId,
    people: clean.people,
    families: clean.families,
    updatedAt: serverTimestamp(),
  };

  if (!pubSnap.exists()) {
    batch.set(publicBookRef, {
      ...publicPayload,
      createdAt: serverTimestamp(),
    });
  } else {
    batch.update(publicBookRef, publicPayload);
  }

  try {
    await batch.commit();
    return nextSlug;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shortLinks/${nextSlug}`);
  }
}

export async function deleteBookShortLink(
  bookId: string,
  existingSlug: string
): Promise<void> {
  const prevSlug = normalizeShortSlug(existingSlug);
  const publicBookRef = doc(db, 'publicBooks', bookId);

  try {
    const pubSnap = await getDoc(publicBookRef);
    const batch = writeBatch(db);
    if (prevSlug) {
      batch.delete(doc(db, 'shortLinks', prevSlug));
    }
    if (pubSnap.exists()) {
      batch.delete(publicBookRef);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `shortLinks/${prevSlug}`);
  }
}
