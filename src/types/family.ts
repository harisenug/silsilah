export type Gender = 'M' | 'F';

export interface Person {
  id: string;
  name: string;
  nickname?: string;
  gender: Gender;
  birthYear?: string;
  deathYear?: string;
  photoId?: string; // File ID foto profil di Google Drive
  notes?: string;
  ancestorLineageTitle?: string;
  parentFamilyId: string | null;
  ownFamilyIds: string[];
}

export interface NuclearFamily {
  id: string;
  husbandId: string | null;
  wifeId: string | null;
  marriageYear?: string;
  residence?: string;
  backgroundPhotoId?: string; // File ID foto background halaman keluarga di Drive
  notes?: string;
  childrenIds: string[];
}

export interface FamilyBookData {
  bookTitle: string;
  rootFamilyId: string;
  updatedAt: string;
  people: Record<string, Person>;
  families: Record<string, NuclearFamily>;
}

export interface FamilyAdminRecord {
  uid: string;
  email: string;
  displayName: string;
  approvedBy: 'admin' | 'code';
  codeHash?: string;
  bookId: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FamilyAdminInviteRecord {
  email: string;
  displayName: string;
  invitedBy: string;
  createdAt?: unknown;
}

export interface AdminRequestRecord {
  uid: string;
  email: string;
  displayName: string;
  familyTitle: string;
  note?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminCodeRecord {
  codeHash: string;
  rawCode: string;
  label: string;
  active: boolean;
  maxUses: number;
  usedCount?: number;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BookMemberRecord {
  bookId: string;
  email: string;
  name: string;
  addedByUid: string;
  createdAt?: unknown;
}

export interface BookMembershipRecord {
  id: string;
  bookId: string;
  bookTitle: string;
  ownerUid: string;
  ownerName: string;
  email: string;
  memberName: string;
  createdAt?: unknown;
}

export interface CloudBookRecord extends FamilyBookData {
  id: string;
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export interface ShortLinkRecord {
  slug: string;
  bookId: string;
  ownerUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicBookRecord extends FamilyBookData {
  id: string;
  bookId: string;
  activeSlug: string;
  ownerUid: string;
  ownerName: string;
}

