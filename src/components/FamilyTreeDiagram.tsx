import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  Check,
  Download,
  GitBranch,
  HeartHandshake,
  Maximize2,
  Pencil,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { FamilyBookData, Person } from '../types/family';
import {
  AncestorCoupleNode,
  buildFocusedAncestorLineage,
  FamilyTreeAnalysis,
  FocusedAncestorLineage,
  getAncestorLineageOptions,
  TreeUnitNode,
} from '../utils/familyKinship';

interface FamilyTreeDiagramProps {
  book: FamilyBookData;
  bookTitle: string;
  analysis: FamilyTreeAnalysis;
  photoUrls: Record<string, string>;
  focusedPersonId: string | null;
  onChangeFocusedPersonId: (personId: string | null) => void;
  onOpenFamilyPage: (familyId: string) => void;
  canEditTitle?: boolean;
  onUpdateAncestorTitle?: (personId: string, nextTitle: string) => void;
}

type LayoutDirection = 'vertical' | 'mindmap';

interface DiagramBoxNode {
  id: string;
  familyId: string | null;
  primaryPerson: Person;
  primaryRoleLine: string;
  primaryFooter: string;
  spousePerson?: Person;
  spouseRoleLine?: string;
  spouseFooter?: string;
  marriageYear?: string;
  spouseIsDashedInLaw: boolean;
  isFocusHighlight?: boolean;
  hasBookLink: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface DiagramEdge {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  key: string;
}

const SINGLE_W = 200;
const COUPLE_W = 368;
const NODE_H = 114;
const H_GAP = 42;
const V_GAP = 86;

const MINDMAP_NODE_H = 110;
const MINDMAP_V_GAP = 28;
const MINDMAP_H_GAP = 88;

function formatLifeYears(birthYear?: string, deathYear?: string): string {
  if (!birthYear && !deathYear) return '';
  return `${birthYear ? `Lahir ${birthYear}` : ''}${birthYear && deathYear ? ' – ' : ''}${deathYear ? `Meninggal ${deathYear}` : ''}`;
}

function layoutVerticalMainTree(
  root: TreeUnitNode,
  showInLaws: boolean
): {
  nodes: DiagramBoxNode[];
  edges: DiagramEdge[];
  canvasW: number;
  canvasH: number;
} {
  const subtreeWidth = new Map<string, number>();

  const measure = (node: TreeUnitNode): number => {
    const w = node.spousePerson && showInLaws ? COUPLE_W : SINGLE_W;
    if (node.children.length === 0) {
      subtreeWidth.set(node.id, w);
      return w;
    }
    const childrenSum = node.children.reduce(
      (acc, child, idx) => acc + measure(child) + (idx > 0 ? H_GAP : 0),
      0
    );
    const total = Math.max(w, childrenSum);
    subtreeWidth.set(node.id, total);
    return total;
  };

  const totalW = measure(root);
  const nodes: DiagramBoxNode[] = [];
  const edges: DiagramEdge[] = [];
  let maxBottom = 0;

  const place = (node: TreeUnitNode, leftX: number, topY: number) => {
    const hasSpouse = Boolean(node.spousePerson && showInLaws);
    const w = hasSpouse ? COUPLE_W : SINGLE_W;
    const h = NODE_H;
    const spanW = subtreeWidth.get(node.id) || w;
    const nodeX = leftX + (spanW - w) / 2;
    const nodeY = topY;

    const pLife = formatLifeYears(node.primaryPerson.birthYear, node.primaryPerson.deathYear);
    const sLife = node.spousePerson
      ? formatLifeYears(node.spousePerson.birthYear, node.spousePerson.deathYear)
      : '';

    nodes.push({
      id: node.id,
      familyId: node.familyId,
      primaryPerson: node.primaryPerson,
      primaryRoleLine: `${node.primaryKinship.label} · Gen. ${node.generation} · ${
        node.primaryPerson.gender === 'M' ? 'L' : 'P'
      }`,
      primaryFooter: pLife || node.residence || 'Detail',
      spousePerson: hasSpouse ? node.spousePerson : undefined,
      spouseRoleLine:
        hasSpouse && node.spousePerson && node.spouseKinship
          ? `${node.spouseKinship.label} · ${node.spousePerson.gender === 'M' ? 'L' : 'P'}`
          : undefined,
      spouseFooter: sLife || 'Dari Pernikahan',
      marriageYear: node.marriageYear,
      spouseIsDashedInLaw: true,
      hasBookLink: Boolean(node.familyId),
      x: nodeX,
      y: nodeY,
      width: w,
      height: h,
    });

    maxBottom = Math.max(maxBottom, nodeY + h);

    if (node.children.length > 0) {
      const childrenTotal = node.children.reduce(
        (acc, c, idx) => acc + (subtreeWidth.get(c.id) || SINGLE_W) + (idx > 0 ? H_GAP : 0),
        0
      );
      let cursorX = leftX + (spanW - childrenTotal) / 2;
      const childY = topY + h + V_GAP;

      for (const child of node.children) {
        const childSpan = subtreeWidth.get(child.id) || SINGLE_W;
        const childW = child.spousePerson && showInLaws ? COUPLE_W : SINGLE_W;
        const childBoxX = cursorX + (childSpan - childW) / 2;

        edges.push({
          key: `${node.id}->${child.id}`,
          x1: nodeX + w / 2,
          y1: nodeY + h,
          x2: childBoxX + childW / 2,
          y2: childY,
        });

        place(child, cursorX, childY);
        cursorX += childSpan + H_GAP;
      }
    }
  };

  const pad = 48;
  place(root, pad, pad);

  return {
    nodes,
    edges,
    canvasW: Math.max(820, totalW + pad * 2),
    canvasH: Math.max(460, maxBottom + pad),
  };
}

function layoutMindMapMainTree(
  root: TreeUnitNode,
  showInLaws: boolean
): {
  nodes: DiagramBoxNode[];
  edges: DiagramEdge[];
  canvasW: number;
  canvasH: number;
} {
  const subtreeHeight = new Map<string, number>();

  const measure = (node: TreeUnitNode): number => {
    if (node.children.length === 0) {
      subtreeHeight.set(node.id, MINDMAP_NODE_H);
      return MINDMAP_NODE_H;
    }
    const sum = node.children.reduce(
      (acc, child, idx) => acc + measure(child) + (idx > 0 ? MINDMAP_V_GAP : 0),
      0
    );
    const total = Math.max(MINDMAP_NODE_H, sum);
    subtreeHeight.set(node.id, total);
    return total;
  };

  const totalH = measure(root);
  const nodes: DiagramBoxNode[] = [];
  const edges: DiagramEdge[] = [];
  let maxRight = 0;

  const place = (node: TreeUnitNode, leftX: number, topY: number) => {
    const hasSpouse = Boolean(node.spousePerson && showInLaws);
    const w = hasSpouse ? COUPLE_W : SINGLE_W;
    const h = MINDMAP_NODE_H;
    const spanH = subtreeHeight.get(node.id) || h;
    const nodeY = topY + (spanH - h) / 2;

    const pLife = formatLifeYears(node.primaryPerson.birthYear, node.primaryPerson.deathYear);
    const sLife = node.spousePerson
      ? formatLifeYears(node.spousePerson.birthYear, node.spousePerson.deathYear)
      : '';

    nodes.push({
      id: node.id,
      familyId: node.familyId,
      primaryPerson: node.primaryPerson,
      primaryRoleLine: `${node.primaryKinship.label} · Gen. ${node.generation} · ${
        node.primaryPerson.gender === 'M' ? 'L' : 'P'
      }`,
      primaryFooter: pLife || node.residence || 'Detail',
      spousePerson: hasSpouse ? node.spousePerson : undefined,
      spouseRoleLine:
        hasSpouse && node.spousePerson && node.spouseKinship
          ? `${node.spouseKinship.label} · ${node.spousePerson.gender === 'M' ? 'L' : 'P'}`
          : undefined,
      spouseFooter: sLife || 'Dari Pernikahan',
      marriageYear: node.marriageYear,
      spouseIsDashedInLaw: true,
      hasBookLink: Boolean(node.familyId),
      x: leftX,
      y: nodeY,
      width: w,
      height: h,
    });

    maxRight = Math.max(maxRight, leftX + w);

    if (node.children.length > 0) {
      const childrenTotal = node.children.reduce(
        (acc, c, idx) =>
          acc + (subtreeHeight.get(c.id) || MINDMAP_NODE_H) + (idx > 0 ? MINDMAP_V_GAP : 0),
        0
      );
      let cursorY = topY + (spanH - childrenTotal) / 2;
      const childX = leftX + w + MINDMAP_H_GAP;

      for (const child of node.children) {
        const childSpan = subtreeHeight.get(child.id) || MINDMAP_NODE_H;
        const childY = cursorY + (childSpan - MINDMAP_NODE_H) / 2;

        edges.push({
          key: `${node.id}->${child.id}`,
          x1: leftX + w,
          y1: nodeY + h / 2,
          x2: childX,
          y2: childY + MINDMAP_NODE_H / 2,
        });

        place(child, childX, cursorY);
        cursorY += childSpan + MINDMAP_V_GAP;
      }
    }
  };

  const pad = 48;
  place(root, pad, pad);

  return {
    nodes,
    edges,
    canvasW: Math.max(920, maxRight + pad),
    canvasH: Math.max(520, totalH + pad * 2),
  };
}

function getAncestorBoxWidth(node: AncestorCoupleNode): number {
  return node.husband && node.wife ? COUPLE_W : SINGLE_W;
}

function buildAncestorBoxNode(
  node: AncestorCoupleNode,
  x: number,
  y: number,
  width: number,
  height: number
): DiagramBoxNode | null {
  const primary = node.husband || node.wife;
  if (!primary) return null;
  const spouse = node.husband && node.wife ? node.wife : undefined;

  const pLabel =
    node.depthFromParents === 0
      ? node.husband
        ? 'Ayah'
        : 'Ibu'
      : node.roleLabel;
  const sLabel =
    node.depthFromParents === 0 ? 'Ibu' : node.roleLabel;

  const pLife = formatLifeYears(primary.birthYear, primary.deathYear);
  const sLife = spouse ? formatLifeYears(spouse.birthYear, spouse.deathYear) : '';

  return {
    id: `anc-${node.familyId}`,
    familyId: node.familyId,
    primaryPerson: primary,
    primaryRoleLine: `${pLabel} · ${primary.gender === 'M' ? 'L' : 'P'}`,
    primaryFooter: pLife || node.residence || 'Detail',
    spousePerson: spouse,
    spouseRoleLine: spouse ? `${sLabel} · ${spouse.gender === 'M' ? 'L' : 'P'}` : undefined,
    spouseFooter: sLife || 'Pasangan Leluhur',
    marriageYear: node.marriageYear,
    spouseIsDashedInLaw: false,
    hasBookLink: true,
    x,
    y,
    width,
    height,
  };
}

function layoutVerticalFocusedAncestor(
  lineage: FocusedAncestorLineage,
  showInLaws: boolean
): {
  nodes: DiagramBoxNode[];
  edges: DiagramEdge[];
  canvasW: number;
  canvasH: number;
} {
  const spanCache = new Map<string, number>();

  const measureAnc = (node: AncestorCoupleNode): number => {
    const boxW = getAncestorBoxWidth(node);
    const branches = [node.fatherParent, node.motherParent].filter(
      (x): x is AncestorCoupleNode => Boolean(x)
    );
    if (branches.length === 0) {
      spanCache.set(node.familyId, boxW);
      return boxW;
    }
    const sum = branches.reduce((acc, b, i) => acc + measureAnc(b) + (i > 0 ? H_GAP : 0), 0);
    const total = Math.max(boxW, sum);
    spanCache.set(node.familyId, total);
    return total;
  };

  const ancTopSpan = measureAnc(lineage.topAncestorTree);
  const siblingWidths = lineage.siblings.map((s) =>
    s.isFocus && s.spouse && showInLaws ? COUPLE_W : SINGLE_W
  );
  const siblingsTotalW = siblingWidths.reduce(
    (acc, w, i) => acc + w + (i > 0 ? H_GAP : 0),
    0
  );

  const rootSpan = Math.max(ancTopSpan, siblingsTotalW);
  const pad = 48;
  const maxDepth = lineage.maxAncestorDepth;
  const centerRootX = pad + rootSpan / 2;

  const nodes: DiagramBoxNode[] = [];
  const edges: DiagramEdge[] = [];

  const placeAnc = (node: AncestorCoupleNode, centerX: number) => {
    const w = getAncestorBoxWidth(node);
    const h = NODE_H;
    const x = centerX - w / 2;
    const y = pad + (maxDepth - node.depthFromParents) * (NODE_H + V_GAP);

    const box = buildAncestorBoxNode(node, x, y, w, h);
    if (box) nodes.push(box);

    const hasFather = Boolean(node.fatherParent);
    const hasMother = Boolean(node.motherParent);

    if (node.fatherParent && node.motherParent) {
      const fSpan = spanCache.get(node.fatherParent.familyId) || SINGLE_W;
      const mSpan = spanCache.get(node.motherParent.familyId) || SINGLE_W;
      const totalP = fSpan + H_GAP + mSpan;
      const fCenter = centerX - totalP / 2 + fSpan / 2;
      const mCenter = centerX + totalP / 2 - mSpan / 2;

      const py = pad + (maxDepth - node.fatherParent.depthFromParents) * (NODE_H + V_GAP);
      edges.push({
        key: `${node.fatherParent.familyId}->${node.familyId}-f`,
        x1: fCenter,
        y1: py + NODE_H,
        x2: x + w * 0.25,
        y2: y,
      });
      edges.push({
        key: `${node.motherParent.familyId}->${node.familyId}-m`,
        x1: mCenter,
        y1: py + NODE_H,
        x2: x + w * 0.75,
        y2: y,
      });

      placeAnc(node.fatherParent, fCenter);
      placeAnc(node.motherParent, mCenter);
    } else if (hasFather && node.fatherParent) {
      const py = pad + (maxDepth - node.fatherParent.depthFromParents) * (NODE_H + V_GAP);
      edges.push({
        key: `${node.fatherParent.familyId}->${node.familyId}-f`,
        x1: centerX,
        y1: py + NODE_H,
        x2: hasMother ? x + w * 0.25 : x + w / 2,
        y2: y,
      });
      placeAnc(node.fatherParent, centerX);
    } else if (hasMother && node.motherParent) {
      const py = pad + (maxDepth - node.motherParent.depthFromParents) * (NODE_H + V_GAP);
      edges.push({
        key: `${node.motherParent.familyId}->${node.familyId}-m`,
        x1: centerX,
        y1: py + NODE_H,
        x2: x + w / 2,
        y2: y,
      });
      placeAnc(node.motherParent, centerX);
    }
  };

  placeAnc(lineage.topAncestorTree, centerRootX);

  // Tempatkan baris Saya & Saudara di bawah Ayah & Ibu
  const parentBoxW = getAncestorBoxWidth(lineage.topAncestorTree);
  const parentBoxY = pad + maxDepth * (NODE_H + V_GAP);
  const siblingsY = pad + (maxDepth + 1) * (NODE_H + V_GAP);
  let sibCursorX = centerRootX - siblingsTotalW / 2;

  lineage.siblings.forEach((sib, idx) => {
    const sibW = siblingWidths[idx];
    const hasSpouse = Boolean(sib.isFocus && sib.spouse && showInLaws);
    const targetFamId = sib.ownFamilyId || lineage.parentFamily.id;
    const pLife = formatLifeYears(sib.person.birthYear, sib.person.deathYear);
    const sLife = sib.spouse ? formatLifeYears(sib.spouse.birthYear, sib.spouse.deathYear) : '';

    nodes.push({
      id: `sib-${sib.person.id}`,
      familyId: targetFamId,
      primaryPerson: sib.person,
      primaryRoleLine: `${sib.roleLabel} · ${sib.person.gender === 'M' ? 'L' : 'P'}`,
      primaryFooter: pLife || (sib.ownFamilyId ? 'Keluarga Sendiri' : 'Anak Kandung'),
      spousePerson: hasSpouse ? sib.spouse : undefined,
      spouseRoleLine:
        hasSpouse && sib.spouse
          ? `Pasangan · ${sib.spouse.gender === 'M' ? 'L' : 'P'}`
          : undefined,
      spouseFooter: sLife || 'Ikatan Pernikahan',
      spouseIsDashedInLaw: true,
      isFocusHighlight: sib.isFocus,
      hasBookLink: true,
      x: sibCursorX,
      y: siblingsY,
      width: sibW,
      height: NODE_H,
    });

    edges.push({
      key: `${lineage.topAncestorTree.familyId}->sib-${sib.person.id}`,
      x1: centerRootX - parentBoxW / 2 + parentBoxW / 2,
      y1: parentBoxY + NODE_H,
      x2: sibCursorX + sibW / 2,
      y2: siblingsY,
    });

    sibCursorX += sibW + H_GAP;
  });

  return {
    nodes,
    edges,
    canvasW: Math.max(820, rootSpan + pad * 2),
    canvasH: Math.max(460, siblingsY + NODE_H + pad),
  };
}

function layoutMindMapFocusedAncestor(
  lineage: FocusedAncestorLineage,
  showInLaws: boolean
): {
  nodes: DiagramBoxNode[];
  edges: DiagramEdge[];
  canvasW: number;
  canvasH: number;
} {
  const spanCache = new Map<string, number>();

  const measureAncH = (node: AncestorCoupleNode): number => {
    const branches = [node.fatherParent, node.motherParent].filter(
      (x): x is AncestorCoupleNode => Boolean(x)
    );
    if (branches.length === 0) {
      spanCache.set(node.familyId, MINDMAP_NODE_H);
      return MINDMAP_NODE_H;
    }
    const sum = branches.reduce(
      (acc, b, i) => acc + measureAncH(b) + (i > 0 ? MINDMAP_V_GAP : 0),
      0
    );
    const total = Math.max(MINDMAP_NODE_H, sum);
    spanCache.set(node.familyId, total);
    return total;
  };

  const ancSpanH = measureAncH(lineage.topAncestorTree);
  const siblingsTotalH =
    lineage.siblings.length * MINDMAP_NODE_H +
    Math.max(0, lineage.siblings.length - 1) * MINDMAP_V_GAP;
  const totalSpanH = Math.max(ancSpanH, siblingsTotalH);

  const pad = 48;
  const maxDepth = lineage.maxAncestorDepth;
  const colStep = COUPLE_W + MINDMAP_H_GAP;
  const centerRootY = pad + totalSpanH / 2;

  const nodes: DiagramBoxNode[] = [];
  const edges: DiagramEdge[] = [];

  const placeAnc = (node: AncestorCoupleNode, centerY: number) => {
    const w = getAncestorBoxWidth(node);
    const h = MINDMAP_NODE_H;
    const colLeft = pad + (maxDepth - node.depthFromParents) * colStep;
    // Ratakan kanan pada kolom agar jalur masuk ke kolom berikutnya rapi
    const x = colLeft + (COUPLE_W - w);
    const y = centerY - h / 2;

    const box = buildAncestorBoxNode(node, x, y, w, h);
    if (box) nodes.push(box);

    if (node.fatherParent && node.motherParent) {
      const fSpan = spanCache.get(node.fatherParent.familyId) || MINDMAP_NODE_H;
      const mSpan = spanCache.get(node.motherParent.familyId) || MINDMAP_NODE_H;
      const totalP = fSpan + MINDMAP_V_GAP + mSpan;
      const fCenter = centerY - totalP / 2 + fSpan / 2;
      const mCenter = centerY + totalP / 2 - mSpan / 2;
      const px = pad + (maxDepth - node.fatherParent.depthFromParents) * colStep + COUPLE_W;

      edges.push({
        key: `${node.fatherParent.familyId}->${node.familyId}-f`,
        x1: px,
        y1: fCenter,
        x2: x,
        y2: y + h * 0.3,
      });
      edges.push({
        key: `${node.motherParent.familyId}->${node.familyId}-m`,
        x1: px,
        y1: mCenter,
        x2: x,
        y2: y + h * 0.7,
      });

      placeAnc(node.fatherParent, fCenter);
      placeAnc(node.motherParent, mCenter);
    } else if (node.fatherParent) {
      const px = pad + (maxDepth - node.fatherParent.depthFromParents) * colStep + COUPLE_W;
      edges.push({
        key: `${node.fatherParent.familyId}->${node.familyId}-f`,
        x1: px,
        y1: centerY,
        x2: x,
        y2: centerY,
      });
      placeAnc(node.fatherParent, centerY);
    } else if (node.motherParent) {
      const px = pad + (maxDepth - node.motherParent.depthFromParents) * colStep + COUPLE_W;
      edges.push({
        key: `${node.motherParent.familyId}->${node.familyId}-m`,
        x1: px,
        y1: centerY,
        x2: x,
        y2: centerY,
      });
      placeAnc(node.motherParent, centerY);
    }
  };

  placeAnc(lineage.topAncestorTree, centerRootY);

  const parentRightX = pad + maxDepth * colStep + COUPLE_W;
  const siblingsX = pad + (maxDepth + 1) * colStep;
  let sibCursorY = centerRootY - siblingsTotalH / 2;
  let maxRight = parentRightX;

  lineage.siblings.forEach((sib) => {
    const hasSpouse = Boolean(sib.isFocus && sib.spouse && showInLaws);
    const sibW = hasSpouse ? COUPLE_W : SINGLE_W;
    const targetFamId = sib.ownFamilyId || lineage.parentFamily.id;
    const pLife = formatLifeYears(sib.person.birthYear, sib.person.deathYear);
    const sLife = sib.spouse ? formatLifeYears(sib.spouse.birthYear, sib.spouse.deathYear) : '';

    nodes.push({
      id: `sib-${sib.person.id}`,
      familyId: targetFamId,
      primaryPerson: sib.person,
      primaryRoleLine: `${sib.roleLabel} · ${sib.person.gender === 'M' ? 'L' : 'P'}`,
      primaryFooter: pLife || (sib.ownFamilyId ? 'Keluarga Sendiri' : 'Anak Kandung'),
      spousePerson: hasSpouse ? sib.spouse : undefined,
      spouseRoleLine:
        hasSpouse && sib.spouse
          ? `Pasangan · ${sib.spouse.gender === 'M' ? 'L' : 'P'}`
          : undefined,
      spouseFooter: sLife || 'Ikatan Pernikahan',
      spouseIsDashedInLaw: true,
      isFocusHighlight: sib.isFocus,
      hasBookLink: true,
      x: siblingsX,
      y: sibCursorY,
      width: sibW,
      height: MINDMAP_NODE_H,
    });

    edges.push({
      key: `${lineage.topAncestorTree.familyId}->sib-${sib.person.id}`,
      x1: parentRightX,
      y1: centerRootY,
      x2: siblingsX,
      y2: sibCursorY + MINDMAP_NODE_H / 2,
    });

    maxRight = Math.max(maxRight, siblingsX + sibW);
    sibCursorY += MINDMAP_NODE_H + MINDMAP_V_GAP;
  });

  return {
    nodes,
    edges,
    canvasW: Math.max(920, maxRight + pad),
    canvasH: Math.max(520, totalSpanH + pad * 2),
  };
}

export const FamilyTreeDiagram: React.FC<FamilyTreeDiagramProps> = ({
  book,
  bookTitle,
  analysis,
  photoUrls,
  focusedPersonId,
  onChangeFocusedPersonId,
  onOpenFamilyPage,
  canEditTitle = false,
  onUpdateAncestorTitle,
}) => {
  const [direction, setDirection] = useState<LayoutDirection>('vertical');
  const [zoom, setZoom] = useState<number>(0.95);
  const [showInLaws, setShowInLaws] = useState<boolean>(true);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({ active: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });

  const lineageOptions = useMemo(
    () => getAncestorLineageOptions(book, analysis),
    [book, analysis]
  );

  const externalLineageOptions = useMemo(
    () => lineageOptions.filter((opt) => opt.isExternalToMainTree),
    [lineageOptions]
  );

  const focusedLineage = useMemo(() => {
    if (!focusedPersonId) return null;
    return buildFocusedAncestorLineage(book, focusedPersonId);
  }, [book, focusedPersonId]);

  useEffect(() => {
    setIsEditingTitle(false);
    if (focusedLineage) {
      setDraftTitle(focusedLineage.focusPerson.ancestorLineageTitle || focusedLineage.title);
    } else {
      setDraftTitle('');
    }
  }, [focusedPersonId, focusedLineage]);

  const activeDiagramTitle = focusedLineage ? focusedLineage.title : bookTitle;

  const layout = useMemo(() => {
    if (focusedLineage) {
      return direction === 'vertical'
        ? layoutVerticalFocusedAncestor(focusedLineage, showInLaws)
        : layoutMindMapFocusedAncestor(focusedLineage, showInLaws);
    }
    if (!analysis.rootTree) {
      return { nodes: [], edges: [], canvasW: 800, canvasH: 400 };
    }
    return direction === 'vertical'
      ? layoutVerticalMainTree(analysis.rootTree, showInLaws)
      : layoutMindMapMainTree(analysis.rootTree, showInLaws);
  }, [analysis.rootTree, direction, focusedLineage, showInLaws]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    if (!viewportRef.current) return;
    dragStateRef.current = {
      active: true,
      startX: e.pageX - viewportRef.current.offsetLeft,
      startY: e.pageY - viewportRef.current.offsetTop,
      scrollLeft: viewportRef.current.scrollLeft,
      scrollTop: viewportRef.current.scrollTop,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active || !viewportRef.current) return;
    e.preventDefault();
    const x = e.pageX - viewportRef.current.offsetLeft;
    const y = e.pageY - viewportRef.current.offsetTop;
    viewportRef.current.scrollLeft =
      dragStateRef.current.scrollLeft - (x - dragStateRef.current.startX);
    viewportRef.current.scrollTop =
      dragStateRef.current.scrollTop - (y - dragStateRef.current.startY);
  };

  const stopDragging = () => {
    dragStateRef.current.active = false;
  };

  const handleSaveTitle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!focusedLineage || !onUpdateAncestorTitle) return;
    onUpdateAncestorTitle(focusedLineage.focusPerson.id, draftTitle.trim());
    setIsEditingTitle(false);
  };

  const handleDownloadSvg = () => {
    const escapeXml = (s: string) =>
      s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const paths = layout.edges
      .map((edge) => {
        if (direction === 'vertical') {
          const midY = (edge.y1 + edge.y2) / 2;
          return `<path d="M ${edge.x1} ${edge.y1} C ${edge.x1} ${midY}, ${edge.x2} ${midY}, ${edge.x2} ${edge.y2}" fill="none" stroke="#92400e" stroke-opacity="0.45" stroke-width="2" />`;
        }
        const midX = (edge.x1 + edge.x2) / 2;
        return `<path d="M ${edge.x1} ${edge.y1} C ${midX} ${edge.y1}, ${midX} ${edge.y2}, ${edge.x2} ${edge.y2}" fill="none" stroke="#92400e" stroke-opacity="0.45" stroke-width="2" />`;
      })
      .join('\n');

    const boxes = layout.nodes
      .map((node) => {
        const hasSpouse = Boolean(node.spousePerson);
        const cardW = hasSpouse ? (node.width - 14) / 2 : node.width;
        const pLabel = `${node.primaryPerson.name}${
          node.primaryPerson.nickname ? ` (${node.primaryPerson.nickname})` : ''
        }`;
        const pName = escapeXml(pLabel);
        const pRole = escapeXml(node.primaryRoleLine);
        const pLife = escapeXml(
          formatLifeYears(node.primaryPerson.birthYear, node.primaryPerson.deathYear)
        );
        const fillColor = node.isFocusHighlight ? '#fef3c7' : '#fbf9f5';
        const strokeColor = node.isFocusHighlight ? '#92400e' : '#d6d3d1';
        let out = `
          <rect x="${node.x}" y="${node.y}" width="${cardW}" height="${node.height}" rx="10" fill="${fillColor}" stroke="${strokeColor}" stroke-width="1.5" />
          <text x="${node.x + 12}" y="${node.y + 26}" font-family="Georgia, serif" font-size="13" font-weight="bold" fill="#1c1917">${pName.slice(0, 26)}</text>
          <text x="${node.x + 12}" y="${node.y + 46}" font-family="sans-serif" font-size="10" fill="#78350f">${pRole}</text>
          ${pLife ? `<text x="${node.x + 12}" y="${node.y + 64}" font-family="sans-serif" font-size="9" fill="#57534e">${pLife}</text>` : ''}
        `;
        if (hasSpouse && node.spousePerson && node.spouseRoleLine) {
          const sx = node.x + cardW + 14;
          const sLabel = `${node.spousePerson.name}${
            node.spousePerson.nickname ? ` (${node.spousePerson.nickname})` : ''
          }`;
          const sName = escapeXml(sLabel);
          const sRole = escapeXml(node.spouseRoleLine);
          const sLife = escapeXml(
            formatLifeYears(node.spousePerson.birthYear, node.spousePerson.deathYear)
          );
          const spouseFill = node.spouseIsDashedInLaw ? '#f3ede2' : '#fbf9f5';
          const spouseDash = node.spouseIsDashedInLaw ? 'stroke-dasharray="5 3"' : '';
          out += `
            <line x1="${node.x + cardW}" y1="${node.y + node.height / 2}" x2="${sx}" y2="${node.y + node.height / 2}" stroke="#92400e" stroke-dasharray="4 3" stroke-width="1.5" />
            <rect x="${sx}" y="${node.y}" width="${cardW}" height="${node.height}" rx="10" fill="${spouseFill}" stroke="#92400e" ${spouseDash} stroke-width="1.3" />
            <text x="${sx + 12}" y="${node.y + 26}" font-family="Georgia, serif" font-size="13" font-weight="bold" fill="#1c1917">${sName.slice(0, 26)}</text>
            <text x="${sx + 12}" y="${node.y + 46}" font-family="sans-serif" font-size="10" fill="#92400e">${sRole}</text>
            ${sLife ? `<text x="${sx + 12}" y="${node.y + 64}" font-family="sans-serif" font-size="9" fill="#57534e">${sLife}</text>` : ''}
          `;
        }
        return out;
      })
      .join('\n');

    const svgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${layout.canvasW}" height="${layout.canvasH}" viewBox="0 0 ${layout.canvasW} ${layout.canvasH}">
  <rect width="100%" height="100%" fill="#f7f4ee" />
  <text x="48" y="30" font-family="Georgia, serif" font-size="16" font-weight="bold" fill="#1c1917">${escapeXml(activeDiagramTitle)}</text>
  ${paths}
  ${boxes}
</svg>`;

    const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeSlug = activeDiagramTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    a.download = `bagan-${safeSlug || 'silsilah'}-${new Date().toISOString().slice(0, 10)}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!analysis.rootTree && !focusedLineage) {
    return (
      <div className="p-10 rounded-xl bg-[#fbf9f5] border border-stone-300 text-center space-y-2">
        <p className="font-serif text-xl font-semibold text-stone-900">
          Struktur keluarga belum dapat digambar
        </p>
        <p className="text-sm text-stone-600">
          Tambahkan minimal satu tokoh perintis pada Halaman Buku terlebih dahulu.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Bar Pemilih Silsilah Utama vs Silsilah Leluhur (Pihak Ayah / Ibu / Anggota) */}
      <div className="bg-[#fbf9f5] border border-stone-300 rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-stone-600 inline-flex items-center gap-1.5 mr-1">
            <GitBranch className="w-3.5 h-3.5 text-[#78350f]" /> Pilih Bagan:
          </span>

          <button
            type="button"
            onClick={() => onChangeFocusedPersonId(null)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              !focusedLineage
                ? 'bg-[#78350f] border-[#78350f] text-amber-50'
                : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-100'
            }`}
          >
            Silsilah Utama ({bookTitle})
          </button>

          {externalLineageOptions.map((opt) => (
            <button
              key={opt.person.id}
              type="button"
              onClick={() => onChangeFocusedPersonId(opt.person.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                focusedPersonId === opt.person.id
                  ? 'bg-[#78350f] border-[#78350f] text-amber-50'
                  : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-100'
              }`}
            >
              {opt.title}
            </button>
          ))}
        </div>

        {lineageOptions.length > 0 && (
          <div className="flex items-center gap-2">
            <label htmlFor="focus-lineage-select" className="text-xs text-stone-500 whitespace-nowrap">
              Fokus Leluhur Anggota:
            </label>
            <select
              id="focus-lineage-select"
              value={focusedPersonId || ''}
              onChange={(e) => onChangeFocusedPersonId(e.target.value || null)}
              className="border border-stone-300 rounded-lg px-2.5 py-1.5 text-xs bg-white text-stone-800 focus:outline-none focus:border-amber-900 max-w-[240px]"
            >
              <option value="">— Silsilah Utama (Keluarga Besar) —</option>
              {lineageOptions.map((opt) => (
                <option key={opt.person.id} value={opt.person.id}>
                  {opt.title} ({opt.topDepth} tingkat ke atas)
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Header & Controls Bagan */}
      <div className="bg-[#fbf9f5] border border-stone-300 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-widest text-stone-500">
            {focusedLineage
              ? `Bagan Silsilah Leluhur · Diri & Saudara hingga Leluhur Teratas${
                  focusedLineage.hasPaternalLine && focusedLineage.hasMaternalLine
                    ? ' (Pihak Ayah & Ibu)'
                    : focusedLineage.hasPaternalLine
                      ? ' (Pihak Ayah)'
                      : focusedLineage.hasMaternalLine
                        ? ' (Pihak Ibu)'
                        : ''
                }`
              : 'Peta Silsilah Utama & Garis Pernikahan'}
          </p>

          {isEditingTitle && focusedLineage ? (
            <form onSubmit={handleSaveTitle} className="mt-1.5 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder={`Contoh: Trah ${focusedLineage.focusPerson.name}`}
                className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-sm font-serif font-semibold text-stone-900 focus:outline-none focus:border-amber-900 w-72"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-[#78350f] text-amber-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" /> Simpan
              </button>
              <button
                type="button"
                onClick={() => setIsEditingTitle(false)}
                className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs text-stone-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" /> Batal
              </button>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5 mt-0.5">
              <h2 className="font-serif text-2xl font-semibold text-stone-900">
                {activeDiagramTitle}
              </h2>
              {focusedLineage && canEditTitle && onUpdateAncestorTitle && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftTitle(focusedLineage.focusPerson.ancestorLineageTitle || focusedLineage.title);
                    setIsEditingTitle(true);
                  }}
                  className="text-xs text-[#78350f] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Pencil className="w-3 h-3" /> Ubah Judul
                </button>
              )}
            </div>
          )}

          <p className="text-xs text-stone-600 mt-1 tabular-nums">
            {focusedLineage ? (
              <>
                Tokoh Fokus: {focusedLineage.focusPerson.name} ·{' '}
                {focusedLineage.maxAncestorDepth + 2} Tingkat Generasi ·{' '}
                {focusedLineage.siblings.length} Diri &amp; Saudara Kandung
              </>
            ) : (
              <>
                {analysis.totalGenerations} Generasi ·{' '}
                {Object.keys(analysis.kinshipByPersonId).length} Anggota Tercatat ·{' '}
                {analysis.inLawCount} Menantu / Anggota dari Pernikahan
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-stone-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setDirection('vertical')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                direction === 'vertical'
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <ArrowDown className="w-3.5 h-3.5" /> Pohon Vertikal
            </button>
            <button
              type="button"
              onClick={() => setDirection('mindmap')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                direction === 'mindmap'
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <ArrowRight className="w-3.5 h-3.5" /> Mind-Map Melebar
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowInLaws((v) => !v)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              showInLaws
                ? 'border-[#78350f] bg-[#f3ede2] text-[#78350f]'
                : 'border-stone-300 bg-white text-stone-700'
            }`}
          >
            <HeartHandshake className="w-3.5 h-3.5" />
            {focusedLineage
              ? showInLaws
                ? 'Tampilkan Pasangan Fokus'
                : 'Sembunyikan Pasangan'
              : showInLaws
                ? 'Tampilkan Menantu'
                : 'Sembunyikan Menantu'}
          </button>

          <div className="flex items-center border border-stone-300 rounded-lg bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))))}
              className="p-2 hover:bg-stone-100 text-stone-700 cursor-pointer"
              title="Perkecil"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2.5 text-xs font-mono tabular-nums text-stone-700">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
              className="p-2 hover:bg-stone-100 text-stone-700 cursor-pointer"
              title="Perbesar"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(0.95)}
              className="p-2 border-l border-stone-200 hover:bg-stone-100 text-stone-700 cursor-pointer"
              title="Reset ukuran"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadSvg}
            className="px-3.5 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-stone-50 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Unduh Bagan SVG
          </button>
        </div>
      </div>

      {/* Legenda Visual Singkat (Tanpa Pill) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-2 text-xs text-stone-600">
        {focusedLineage ? (
          <div className="flex flex-wrap items-center gap-5">
            <span className="inline-flex items-center gap-2">
              <span className="w-5 h-3.5 rounded-sm bg-[#fbf9f5] border border-stone-400 inline-block" />
              Leluhur (Pihak Ayah / Pihak Ibu) &amp; Saudara Kandung
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-5 h-3.5 rounded-sm bg-amber-50 border-2 border-[#78350f] inline-block" />
              Tokoh Fokus ({focusedLineage.focusPerson.name})
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-5">
            <span className="inline-flex items-center gap-2">
              <span className="w-5 h-3.5 rounded-sm bg-[#fbf9f5] border border-stone-400 inline-block" />
              Keturunan Langsung (Perintis · Anak · Cucu · Buyut)
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-5 h-3.5 rounded-sm bg-[#f2ebe0] border border-dashed border-[#78350f] inline-block" />
              Ikatan Pernikahan (Menantu · Cucu Menantu · Buyut Menantu)
            </span>
          </div>
        )}
        <span className="text-stone-500">
          Geser kanvas dengan mouse · Klik kartu keluarga untuk membuka halaman buku
        </span>
      </div>

      {/* Kanvas Bagan Artistik */}
      <div
        ref={viewportRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={stopDragging}
        onMouseLeave={stopDragging}
        className="relative w-full h-[66vh] min-h-[480px] overflow-auto rounded-xl border border-stone-300 bg-[#f9f6ef] cursor-grab active:cursor-grabbing select-none"
        style={{
          backgroundImage: 'radial-gradient(rgba(120, 53, 15, 0.12) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
        }}
      >
        <div
          className="relative origin-top-left transition-transform duration-150"
          style={{
            width: layout.canvasW,
            height: layout.canvasH,
            transform: `scale(${zoom})`,
          }}
        >
          {/* Kurva Bezier Artistik Penghubung Generasi */}
          <svg
            width={layout.canvasW}
            height={layout.canvasH}
            className="absolute inset-0 pointer-events-none"
          >
            <defs>
              <linearGradient id="lineageStroke" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#78350f" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#a16207" stopOpacity="0.35" />
              </linearGradient>
            </defs>
            {layout.edges.map((edge) => {
              const d =
                direction === 'vertical'
                  ? `M ${edge.x1} ${edge.y1} C ${edge.x1} ${(edge.y1 + edge.y2) / 2}, ${edge.x2} ${(edge.y1 + edge.y2) / 2}, ${edge.x2} ${edge.y2}`
                  : `M ${edge.x1} ${edge.y1} C ${(edge.x1 + edge.x2) / 2} ${edge.y1}, ${(edge.x1 + edge.x2) / 2} ${edge.y2}, ${edge.x2} ${edge.y2}`;

              return (
                <g key={edge.key}>
                  <path
                    d={d}
                    fill="none"
                    stroke="url(#lineageStroke)"
                    strokeWidth={2.2}
                    strokeLinecap="round"
                  />
                  <circle cx={edge.x1} cy={edge.y1} r={3.5} fill="#78350f" fillOpacity="0.6" />
                  <circle cx={edge.x2} cy={edge.y2} r={3.5} fill="#78350f" fillOpacity="0.6" />
                </g>
              );
            })}
          </svg>

          {/* Kartu Tokoh & Pasangan */}
          {layout.nodes.map((node) => {
            const hasSpouse = Boolean(node.spousePerson);
            const pPhoto = node.primaryPerson.photoId
              ? photoUrls[node.primaryPerson.photoId]
              : undefined;
            const sPhoto =
              node.spousePerson?.photoId && photoUrls[node.spousePerson.photoId]
                ? photoUrls[node.spousePerson.photoId]
                : undefined;

            return (
              <div
                key={node.id}
                style={{ left: node.x, top: node.y, width: node.width, height: node.height }}
                className="absolute flex items-stretch gap-3"
              >
                {/* Kartu Utama */}
                <button
                  type="button"
                  onClick={() => node.familyId && onOpenFamilyPage(node.familyId)}
                  className={`flex-1 text-left p-3 rounded-xl shadow-sm transition flex flex-col justify-between cursor-pointer group ${
                    node.isFocusHighlight
                      ? 'bg-amber-50 border-2 border-[#78350f] hover:bg-amber-100/70'
                      : 'bg-[#fbf9f5] border border-stone-300 hover:border-[#78350f]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-full border overflow-hidden shrink-0 flex items-center justify-center font-serif text-xs font-semibold ${
                        node.isFocusHighlight
                          ? 'bg-[#78350f] border-[#78350f] text-amber-50'
                          : 'bg-stone-200 border-stone-300 text-stone-700'
                      }`}
                    >
                      {pPhoto ? (
                        <img
                          src={pPhoto}
                          alt={node.primaryPerson.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{node.primaryPerson.name[0]}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-serif text-sm font-semibold text-stone-900 truncate group-hover:text-[#78350f]">
                        {node.primaryPerson.name}
                        {node.primaryPerson.nickname ? ` (${node.primaryPerson.nickname})` : ''}
                      </p>
                      <p
                        className={`text-[11px] truncate tabular-nums ${
                          node.isFocusHighlight ? 'text-[#78350f] font-semibold' : 'text-stone-500'
                        }`}
                      >
                        {node.primaryRoleLine}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-stone-500 pt-1.5 border-t border-stone-200/80">
                    <span className="tabular-nums truncate">{node.primaryFooter}</span>
                    {node.hasBookLink && (
                      <span className="inline-flex items-center gap-1 text-[#78350f] font-medium shrink-0">
                        {node.isFocusHighlight ? (
                          <Users className="w-3 h-3" />
                        ) : (
                          <BookOpen className="w-3 h-3" />
                        )}{' '}
                        Buku
                      </span>
                    )}
                  </div>
                </button>

                {/* Garis Penghubung Pernikahan + Kartu Pasangan / Menantu */}
                {hasSpouse && node.spousePerson && node.spouseRoleLine && (
                  <>
                    <div className="flex items-center justify-center shrink-0 -mx-2 z-10">
                      <span
                        className="w-6 h-6 rounded-full bg-[#fbf9f5] border border-[#78350f]/50 flex items-center justify-center text-[#78350f]"
                        title={`Ikatan Pernikahan (${node.spouseRoleLine})`}
                      >
                        <HeartHandshake className="w-3.5 h-3.5" />
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => node.familyId && onOpenFamilyPage(node.familyId)}
                      className={`flex-1 text-left p-3 rounded-xl shadow-sm transition flex flex-col justify-between cursor-pointer group ${
                        node.spouseIsDashedInLaw
                          ? 'bg-[#f3ede2] border border-dashed border-[#78350f]/55 hover:border-[#78350f]'
                          : 'bg-[#fbf9f5] border border-stone-300 hover:border-[#78350f]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-[#e6dccb] border border-[#78350f]/30 overflow-hidden shrink-0 flex items-center justify-center font-serif text-xs font-semibold text-[#78350f]">
                          {sPhoto ? (
                            <img
                              src={sPhoto}
                              alt={node.spousePerson.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span>{node.spousePerson.name[0]}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-serif text-sm font-semibold text-stone-900 truncate group-hover:text-[#78350f]">
                            {node.spousePerson.name}
                            {node.spousePerson.nickname ? ` (${node.spousePerson.nickname})` : ''}
                          </p>
                          <p className="text-[11px] font-medium text-[#78350f] truncate">
                            {node.spouseRoleLine}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-stone-600 pt-1.5 border-t border-[#78350f]/15">
                        <span className="tabular-nums truncate">{node.spouseFooter}</span>
                        {node.marriageYear && (
                          <span className="tabular-nums text-[#78350f] shrink-0">
                            Nikah {node.marriageYear}
                          </span>
                        )}
                      </div>
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
