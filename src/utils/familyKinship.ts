import { FamilyBookData, NuclearFamily, Person } from '../types/family';

export interface PersonKinshipInfo {
  personId: string;
  generation: number; // 1 = Perintis, 2 = Anak/Menantu, 3 = Cucu/Cucu Menantu, 4 = Buyut/Buyut Menantu
  isInLaw: boolean;
  label: string;
  shortRole: string;
  spouseName?: string;
}

export interface TreeUnitNode {
  id: string;
  familyId: string | null;
  generation: number;
  primaryPerson: Person;
  spousePerson?: Person;
  primaryKinship: PersonKinshipInfo;
  spouseKinship?: PersonKinshipInfo;
  marriageYear?: string;
  residence?: string;
  children: TreeUnitNode[];
}

export interface FamilyTreeAnalysis {
  kinshipByPersonId: Record<string, PersonKinshipInfo>;
  familyGeneration: Record<string, number>;
  rootTree: TreeUnitNode | null;
  totalGenerations: number;
  inLawCount: number;
}

const DIRECT_GEN_NAMES: Record<number, string> = {
  1: 'Perintis',
  2: 'Anak',
  3: 'Cucu',
  4: 'Buyut',
  5: 'Canggah',
  6: 'Wareng',
};

export function getKinshipTitle(generation: number, isInLaw: boolean): string {
  const base = DIRECT_GEN_NAMES[generation] || `Keturunan Gen. ${generation}`;
  if (!isInLaw) return base;
  if (generation <= 1) return 'Pasangan Perintis';
  if (generation === 2) return 'Menantu';
  return `${base} Menantu`;
}

export function getExpectedSpouseInLawLabel(generation: number): string {
  if (generation <= 1) return 'Pasangan Perintis';
  if (generation === 2) return 'Menantu';
  const base = DIRECT_GEN_NAMES[generation] || `Gen. ${generation}`;
  return `${base} Menantu`;
}

export function analyzeFamilyTree(book: FamilyBookData): FamilyTreeAnalysis {
  const kinshipByPersonId: Record<string, PersonKinshipInfo> = {};
  const familyGeneration: Record<string, number> = {};

  const rootFamId =
    book.rootFamilyId && book.families[book.rootFamilyId]
      ? book.rootFamilyId
      : Object.keys(book.families)[0];

  const rootFamily: NuclearFamily | undefined = rootFamId
    ? book.families[rootFamId]
    : undefined;

  if (!rootFamily) {
    return {
      kinshipByPersonId,
      familyGeneration,
      rootTree: null,
      totalGenerations: 0,
      inLawCount: 0,
    };
  }

  const visitedFamilies = new Set<string>();
  const visitedPeople = new Set<string>();

  const registerPerson = (
    person: Person,
    generation: number,
    isInLaw: boolean,
    spouse?: Person
  ): PersonKinshipInfo => {
    const label = getKinshipTitle(generation, isInLaw);
    const info: PersonKinshipInfo = {
      personId: person.id,
      generation,
      isInLaw,
      label,
      shortRole: isInLaw
        ? `${label} (Pernikahan)`
        : `${label} · Gen. ${generation}`,
      spouseName: spouse?.name,
    };
    // Pertahankan status keturunan langsung jika sebelumnya sudah tercatat sebagai darah daging
    const prev = kinshipByPersonId[person.id];
    if (!prev || (prev.isInLaw && !isInLaw) || generation < prev.generation) {
      kinshipByPersonId[person.id] = info;
    }
    return kinshipByPersonId[person.id];
  };

  // BFS untuk memastikan setiap orang & keluarga mendapat generasi terpendek yang akurat
  interface QueueItem {
    familyId: string;
    generation: number;
    descendantAnchorId: string | null; // null hanya di rootFamily
  }

  const queue: QueueItem[] = [
    {
      familyId: rootFamily.id,
      generation: 1,
      descendantAnchorId: null,
    },
  ];
  visitedFamilies.add(rootFamily.id);

  while (queue.length > 0) {
    const { familyId, generation, descendantAnchorId } = queue.shift()!;
    const fam = book.families[familyId];
    if (!fam) continue;

    familyGeneration[familyId] = generation;

    const husband = fam.husbandId ? book.people[fam.husbandId] : undefined;
    const wife = fam.wifeId ? book.people[fam.wifeId] : undefined;

    if (generation === 1 && !descendantAnchorId) {
      if (husband) registerPerson(husband, 1, false, wife);
      if (wife) registerPerson(wife, 1, false, husband);
    } else {
      if (husband) {
        const isHusbandDirect = husband.id === descendantAnchorId || Boolean(husband.parentFamilyId && familyGeneration[husband.parentFamilyId]);
        registerPerson(husband, generation, !isHusbandDirect, wife);
      }
      if (wife) {
        const isWifeDirect = wife.id === descendantAnchorId || Boolean(wife.parentFamilyId && familyGeneration[wife.parentFamilyId]);
        registerPerson(wife, generation, !isWifeDirect, husband);
      }
    }

    for (const childId of fam.childrenIds) {
      const child = book.people[childId];
      if (!child) continue;
      const childGen = generation + 1;
      const childFirstFam = child.ownFamilyIds[0] ? book.families[child.ownFamilyIds[0]] : undefined;
      const childSpouseId = childFirstFam
        ? childFirstFam.husbandId === child.id
          ? childFirstFam.wifeId
          : childFirstFam.husbandId
        : null;
      const childSpouse = childSpouseId ? book.people[childSpouseId] : undefined;

      registerPerson(child, childGen, false, childSpouse);

      for (const ownFamId of child.ownFamilyIds) {
        if (book.families[ownFamId] && !visitedFamilies.has(ownFamId)) {
          visitedFamilies.add(ownFamId);
          queue.push({
            familyId: ownFamId,
            generation: childGen,
            descendantAnchorId: child.id,
          });
        }
      }
    }
  }

  // Bangun pohon hierarkis untuk Bagan Struktur Keluarga
  const buildTreeFromPerson = (
    primaryPerson: Person,
    generation: number,
    visitedTreeFams: Set<string>
  ): TreeUnitNode => {
    const ownFamId = primaryPerson.ownFamilyIds.find(
      (fid) => Boolean(book.families[fid]) && !visitedTreeFams.has(fid)
    );
    const ownFam = ownFamId ? book.families[ownFamId] : undefined;
    if (ownFamId) visitedTreeFams.add(ownFamId);

    const spouseId = ownFam
      ? ownFam.husbandId === primaryPerson.id
        ? ownFam.wifeId
        : ownFam.husbandId
      : null;
    const spousePerson = spouseId ? book.people[spouseId] : undefined;

    const primaryKinship =
      kinshipByPersonId[primaryPerson.id] ||
      registerPerson(primaryPerson, generation, false, spousePerson);
    const spouseKinship = spousePerson
      ? kinshipByPersonId[spousePerson.id] ||
        registerPerson(spousePerson, generation, true, primaryPerson)
      : undefined;

    const children: TreeUnitNode[] = [];
    if (ownFam) {
      for (const childId of ownFam.childrenIds) {
        const child = book.people[childId];
        if (!child || visitedPeople.has(child.id)) continue;
        visitedPeople.add(child.id);
        children.push(buildTreeFromPerson(child, generation + 1, visitedTreeFams));
      }
    }

    return {
      id: ownFam ? ownFam.id : `single-${primaryPerson.id}`,
      familyId: ownFam ? ownFam.id : primaryPerson.parentFamilyId,
      generation,
      primaryPerson,
      spousePerson,
      primaryKinship,
      spouseKinship,
      marriageYear: ownFam?.marriageYear,
      residence: ownFam?.residence,
      children,
    };
  };

  let rootTree: TreeUnitNode | null = null;
  const rootPrimary =
    (rootFamily.husbandId && book.people[rootFamily.husbandId]) ||
    (rootFamily.wifeId && book.people[rootFamily.wifeId]) ||
    undefined;

  if (rootPrimary) {
    const rootSpouseId =
      rootFamily.husbandId === rootPrimary.id ? rootFamily.wifeId : rootFamily.husbandId;
    const rootSpouse = rootSpouseId ? book.people[rootSpouseId] : undefined;
    const visitedTreeFams = new Set<string>([rootFamily.id]);
    visitedPeople.add(rootPrimary.id);
    if (rootSpouse) visitedPeople.add(rootSpouse.id);

    const children: TreeUnitNode[] = [];
    for (const childId of rootFamily.childrenIds) {
      const child = book.people[childId];
      if (!child || visitedPeople.has(child.id)) continue;
      visitedPeople.add(child.id);
      children.push(buildTreeFromPerson(child, 2, visitedTreeFams));
    }

    rootTree = {
      id: rootFamily.id,
      familyId: rootFamily.id,
      generation: 1,
      primaryPerson: rootPrimary,
      spousePerson: rootSpouse,
      primaryKinship: kinshipByPersonId[rootPrimary.id],
      spouseKinship: rootSpouse ? kinshipByPersonId[rootSpouse.id] : undefined,
      marriageYear: rootFamily.marriageYear,
      residence: rootFamily.residence,
      children,
    };
  }

  let totalGenerations = 0;
  let inLawCount = 0;
  Object.values(kinshipByPersonId).forEach((info) => {
    if (info.generation > totalGenerations) totalGenerations = info.generation;
    if (info.isInLaw) inLawCount += 1;
  });

  return {
    kinshipByPersonId,
    familyGeneration,
    rootTree,
    totalGenerations,
    inLawCount,
  };
}

export type AncestorLineageSide = 'parents' | 'paternal' | 'maternal';

export interface AncestorCoupleNode {
  familyId: string;
  husband?: Person;
  wife?: Person;
  depthFromParents: number; // 0 = Orang Tua (Ayah & Ibu), 1 = Kakek/Nenek, 2 = Buyut, dst.
  side: AncestorLineageSide;
  roleLabel: string;
  marriageYear?: string;
  residence?: string;
  fatherParent?: AncestorCoupleNode;
  motherParent?: AncestorCoupleNode;
}

export interface FocusedSiblingItem {
  person: Person;
  spouse?: Person;
  ownFamilyId?: string;
  isFocus: boolean;
  roleLabel: string;
}

export interface FocusedAncestorLineage {
  focusPerson: Person;
  title: string;
  parentFamily: NuclearFamily;
  topAncestorTree: AncestorCoupleNode;
  siblings: FocusedSiblingItem[];
  maxAncestorDepth: number;
  hasPaternalLine: boolean;
  hasMaternalLine: boolean;
}

export interface AncestorLineageOption {
  person: Person;
  title: string;
  isExternalToMainTree: boolean;
  topDepth: number;
}

const ANCESTOR_DEPTH_NAMES: Record<number, string> = {
  0: 'Orang Tua',
  1: 'Kakek & Nenek',
  2: 'Buyut',
  3: 'Canggah',
  4: 'Wareng',
};

function getAncestorRoleLabel(depth: number, side: AncestorLineageSide): string {
  const base = ANCESTOR_DEPTH_NAMES[depth] || `Leluhur Tingkat ${depth + 1}`;
  if (depth === 0 || side === 'parents') return 'Orang Tua (Ayah & Ibu)';
  return side === 'paternal' ? `${base} (Pihak Ayah)` : `${base} (Pihak Ibu)`;
}

export function buildFocusedAncestorLineage(
  book: FamilyBookData,
  focusPersonId: string
): FocusedAncestorLineage | null {
  const focusPerson = book.people[focusPersonId];
  if (!focusPerson || !focusPerson.parentFamilyId) return null;

  const parentFamily = book.families[focusPerson.parentFamilyId];
  if (!parentFamily) return null;

  const visitedFamilies = new Set<string>();
  let maxAncestorDepth = 0;

  const buildNode = (
    familyId: string,
    depth: number,
    side: AncestorLineageSide
  ): AncestorCoupleNode | undefined => {
    if (visitedFamilies.has(familyId)) return undefined;
    const fam = book.families[familyId];
    if (!fam) return undefined;

    visitedFamilies.add(familyId);
    if (depth > maxAncestorDepth) maxAncestorDepth = depth;

    const husband = fam.husbandId ? book.people[fam.husbandId] : undefined;
    const wife = fam.wifeId ? book.people[fam.wifeId] : undefined;

    const nextFatherSide: AncestorLineageSide = depth === 0 ? 'paternal' : side;
    const nextMotherSide: AncestorLineageSide = depth === 0 ? 'maternal' : side;

    const fatherParent =
      husband?.parentFamilyId && book.families[husband.parentFamilyId]
        ? buildNode(husband.parentFamilyId, depth + 1, nextFatherSide)
        : undefined;

    const motherParent =
      wife?.parentFamilyId && book.families[wife.parentFamilyId]
        ? buildNode(wife.parentFamilyId, depth + 1, nextMotherSide)
        : undefined;

    return {
      familyId: fam.id,
      husband,
      wife,
      depthFromParents: depth,
      side,
      roleLabel: getAncestorRoleLabel(depth, side),
      marriageYear: fam.marriageYear,
      residence: fam.residence,
      fatherParent,
      motherParent,
    };
  };

  const topAncestorTree = buildNode(parentFamily.id, 0, 'parents');
  if (!topAncestorTree) return null;

  const childIds = parentFamily.childrenIds.includes(focusPerson.id)
    ? parentFamily.childrenIds
    : [focusPerson.id, ...parentFamily.childrenIds];

  const siblings: FocusedSiblingItem[] = [];
  for (const cid of childIds) {
    const person = book.people[cid];
    if (!person) continue;
    const ownFamId = person.ownFamilyIds.find((fid) => Boolean(book.families[fid]));
    const ownFam = ownFamId ? book.families[ownFamId] : undefined;
    const spouseId = ownFam
      ? ownFam.husbandId === person.id
        ? ownFam.wifeId
        : ownFam.husbandId
      : null;
    const spouse = spouseId ? book.people[spouseId] : undefined;
    const isFocus = person.id === focusPerson.id;

    siblings.push({
      person,
      spouse,
      ownFamilyId: ownFamId,
      isFocus,
      roleLabel: isFocus ? 'Tokoh Fokus' : 'Saudara Kandung',
    });
  }

  return {
    focusPerson,
    title: focusPerson.ancestorLineageTitle?.trim() || `Leluhur ${focusPerson.name}`,
    parentFamily,
    topAncestorTree,
    siblings,
    maxAncestorDepth,
    hasPaternalLine: Boolean(topAncestorTree.fatherParent),
    hasMaternalLine: Boolean(topAncestorTree.motherParent),
  };
}

export function getAncestorLineageOptions(
  book: FamilyBookData,
  analysis: FamilyTreeAnalysis
): AncestorLineageOption[] {
  const options: AncestorLineageOption[] = [];

  for (const person of Object.values(book.people)) {
    if (!person.parentFamilyId || !book.families[person.parentFamilyId]) continue;

    const inMainTree = Boolean(analysis.kinshipByPersonId[person.id]);
    const parentInMainTree = Boolean(analysis.familyGeneration[person.parentFamilyId]);
    const isExternalToMainTree = inMainTree && !parentInMainTree;

    // Hitung kedalaman singkat ke atas
    let depth = 0;
    const queue: Array<{ famId: string; d: number }> = [{ famId: person.parentFamilyId, d: 1 }];
    const seen = new Set<string>();
    while (queue.length > 0) {
      const { famId, d } = queue.shift()!;
      if (seen.has(famId)) continue;
      seen.add(famId);
      if (d > depth) depth = d;
      const fam = book.families[famId];
      if (!fam) continue;
      const h = fam.husbandId ? book.people[fam.husbandId] : undefined;
      const w = fam.wifeId ? book.people[fam.wifeId] : undefined;
      if (h?.parentFamilyId) queue.push({ famId: h.parentFamilyId, d: d + 1 });
      if (w?.parentFamilyId) queue.push({ famId: w.parentFamilyId, d: d + 1 });
    }

    options.push({
      person,
      title: person.ancestorLineageTitle?.trim() || `Leluhur ${person.name}`,
      isExternalToMainTree,
      topDepth: depth,
    });
  }

  options.sort((a, b) => {
    if (a.isExternalToMainTree !== b.isExternalToMainTree) {
      return a.isExternalToMainTree ? -1 : 1;
    }
    if (b.topDepth !== a.topDepth) return b.topDepth - a.topDepth;
    return a.person.name.localeCompare(b.person.name);
  });

  return options;
}

