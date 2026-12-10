import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  Download,
  HeartHandshake,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { FamilyTreeAnalysis, TreeUnitNode } from '../utils/familyKinship';

interface FamilyTreeDiagramProps {
  bookTitle: string;
  analysis: FamilyTreeAnalysis;
  photoUrls: Record<string, string>;
  onOpenFamilyPage: (familyId: string) => void;
}

type LayoutDirection = 'vertical' | 'mindmap';

interface PositionedNode {
  unit: TreeUnitNode;
  x: number;
  y: number;
  width: number;
  height: number;
  parentX?: number;
  parentY?: number;
}

const SINGLE_W = 196;
const COUPLE_W = 360;
const NODE_H = 112;
const H_GAP = 42;
const V_GAP = 86;

const MINDMAP_NODE_H = 110;
const MINDMAP_V_GAP = 28;
const MINDMAP_H_GAP = 88;

function getNodeSize(unit: TreeUnitNode) {
  return {
    w: unit.spousePerson ? COUPLE_W : SINGLE_W,
    h: NODE_H,
  };
}

function layoutVerticalTree(root: TreeUnitNode): {
  nodes: PositionedNode[];
  edges: Array<{ x1: number; y1: number; x2: number; y2: number; key: string }>;
  canvasW: number;
  canvasH: number;
} {
  const subtreeWidth = new Map<string, number>();

  const measure = (node: TreeUnitNode): number => {
    const { w } = getNodeSize(node);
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
  const nodes: PositionedNode[] = [];
  const edges: Array<{ x1: number; y1: number; x2: number; y2: number; key: string }> = [];
  let maxBottom = 0;

  const place = (node: TreeUnitNode, leftX: number, topY: number) => {
    const { w, h } = getNodeSize(node);
    const spanW = subtreeWidth.get(node.id) || w;
    const nodeX = leftX + (spanW - w) / 2;
    const nodeY = topY;

    nodes.push({ unit: node, x: nodeX, y: nodeY, width: w, height: h });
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
        const childSize = getNodeSize(child);
        const childBoxX = cursorX + (childSpan - childSize.w) / 2;

        edges.push({
          key: `${node.id}->${child.id}`,
          x1: nodeX + w / 2,
          y1: nodeY + h,
          x2: childBoxX + childSize.w / 2,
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

function layoutMindMapHorizontal(root: TreeUnitNode): {
  nodes: PositionedNode[];
  edges: Array<{ x1: number; y1: number; x2: number; y2: number; key: string }>;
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
  const nodes: PositionedNode[] = [];
  const edges: Array<{ x1: number; y1: number; x2: number; y2: number; key: string }> = [];
  let maxRight = 0;

  const place = (node: TreeUnitNode, leftX: number, topY: number) => {
    const { w } = getNodeSize(node);
    const h = MINDMAP_NODE_H;
    const spanH = subtreeHeight.get(node.id) || h;
    const nodeY = topY + (spanH - h) / 2;

    nodes.push({ unit: node, x: leftX, y: nodeY, width: w, height: h });
    maxRight = Math.max(maxRight, leftX + w);

    if (node.children.length > 0) {
      const childrenTotal = node.children.reduce(
        (acc, c, idx) => acc + (subtreeHeight.get(c.id) || MINDMAP_NODE_H) + (idx > 0 ? MINDMAP_V_GAP : 0),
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

export const FamilyTreeDiagram: React.FC<FamilyTreeDiagramProps> = ({
  bookTitle,
  analysis,
  photoUrls,
  onOpenFamilyPage,
}) => {
  const [direction, setDirection] = useState<LayoutDirection>('vertical');
  const [zoom, setZoom] = useState<number>(0.95);
  const [showInLaws, setShowInLaws] = useState<boolean>(true);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({ active: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });

  const layout = useMemo(() => {
    if (!analysis.rootTree) {
      return { nodes: [], edges: [], canvasW: 800, canvasH: 400 };
    }
    return direction === 'vertical'
      ? layoutVerticalTree(analysis.rootTree)
      : layoutMindMapHorizontal(analysis.rootTree);
  }, [analysis.rootTree, direction]);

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
      .map(({ unit, x, y, width, height }) => {
        const hasSpouse = Boolean(unit.spousePerson && showInLaws);
        const cardW = hasSpouse ? (width - 14) / 2 : width;
        const pName = escapeXml(unit.primaryPerson.name);
        const pRole = escapeXml(unit.primaryKinship.label);
        let out = `
          <rect x="${x}" y="${y}" width="${cardW}" height="${height}" rx="10" fill="#fbf9f5" stroke="#d6d3d1" stroke-width="1.5" />
          <text x="${x + 12}" y="${y + 26}" font-family="Georgia, serif" font-size="13" font-weight="bold" fill="#1c1917">${pName.slice(0, 22)}</text>
          <text x="${x + 12}" y="${y + 46}" font-family="sans-serif" font-size="10" fill="#78350f">${pRole} · Gen. ${unit.generation}</text>
        `;
        if (hasSpouse && unit.spousePerson && unit.spouseKinship) {
          const sx = x + cardW + 14;
          const sName = escapeXml(unit.spousePerson.name);
          const sRole = escapeXml(unit.spouseKinship.label);
          out += `
            <line x1="${x + cardW}" y1="${y + height / 2}" x2="${sx}" y2="${y + height / 2}" stroke="#92400e" stroke-dasharray="4 3" stroke-width="1.5" />
            <rect x="${sx}" y="${y}" width="${cardW}" height="${height}" rx="10" fill="#f3ede2" stroke="#92400e" stroke-dasharray="5 3" stroke-width="1.3" />
            <text x="${sx + 12}" y="${y + 26}" font-family="Georgia, serif" font-size="13" font-weight="bold" fill="#1c1917">${sName.slice(0, 22)}</text>
            <text x="${sx + 12}" y="${y + 46}" font-family="sans-serif" font-size="10" fill="#92400e">${sRole}</text>
          `;
        }
        return out;
      })
      .join('\n');

    const svgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${layout.canvasW}" height="${layout.canvasH}" viewBox="0 0 ${layout.canvasW} ${layout.canvasH}">
  <rect width="100%" height="100%" fill="#f7f4ee" />
  <text x="48" y="30" font-family="Georgia, serif" font-size="16" font-weight="bold" fill="#1c1917">${escapeXml(bookTitle)}</text>
  ${paths}
  ${boxes}
</svg>`;

    const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bagan-silsilah-${new Date().toISOString().slice(0, 10)}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!analysis.rootTree) {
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
      {/* Header & Controls Bagan */}
      <div className="bg-[#fbf9f5] border border-stone-300 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-stone-500">
            Peta Silsilah & Garis Pernikahan
          </p>
          <h2 className="font-serif text-2xl font-semibold text-stone-900 mt-0.5">
            {bookTitle}
          </h2>
          <p className="text-xs text-stone-600 mt-1 tabular-nums">
            {analysis.totalGenerations} Generasi ·{' '}
            {Object.keys(analysis.kinshipByPersonId).length} Anggota Tercatat ·{' '}
            {analysis.inLawCount} Menantu / Anggota dari Pernikahan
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
            {showInLaws ? 'Tampilkan Menantu' : 'Sembunyikan Menantu'}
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

          {/* Kartu Tokoh & Menantu */}
          {layout.nodes.map(({ unit, x, y, width, height }) => {
            const hasSpouse = Boolean(unit.spousePerson && showInLaws);
            const pPhoto = unit.primaryPerson.photoId
              ? photoUrls[unit.primaryPerson.photoId]
              : undefined;
            const sPhoto =
              unit.spousePerson?.photoId && photoUrls[unit.spousePerson.photoId]
                ? photoUrls[unit.spousePerson.photoId]
                : undefined;

            return (
              <div
                key={unit.id}
                style={{ left: x, top: y, width, height }}
                className="absolute flex items-stretch gap-3"
              >
                {/* Anggota Keturunan / Perintis */}
                <button
                  type="button"
                  onClick={() => unit.familyId && onOpenFamilyPage(unit.familyId)}
                  className="flex-1 text-left p-3 rounded-xl bg-[#fbf9f5] border border-stone-300 hover:border-[#78350f] shadow-sm transition flex flex-col justify-between cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-stone-200 border border-stone-300 overflow-hidden shrink-0 flex items-center justify-center font-serif text-xs font-semibold text-stone-800">
                      {pPhoto ? (
                        <img
                          src={pPhoto}
                          alt={unit.primaryPerson.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{unit.primaryPerson.name[0]}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-serif text-sm font-semibold text-stone-900 truncate group-hover:text-[#78350f]">
                        {unit.primaryPerson.name}
                      </p>
                      <p className="text-[11px] text-stone-500 truncate tabular-nums">
                        {unit.primaryKinship.label} · Gen. {unit.generation}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-stone-500 pt-1.5 border-t border-stone-200/80">
                    <span className="tabular-nums truncate">
                      {unit.primaryPerson.birthYear
                        ? `${unit.primaryPerson.birthYear}${unit.primaryPerson.deathYear ? `–${unit.primaryPerson.deathYear}` : ''}`
                        : unit.residence || 'Detail'}
                    </span>
                    {unit.familyId && (
                      <span className="inline-flex items-center gap-1 text-[#78350f] font-medium shrink-0">
                        <BookOpen className="w-3 h-3" /> Buku
                      </span>
                    )}
                  </div>
                </button>

                {/* Garis Penghubung Pernikahan + Kartu Menantu / Pasangan */}
                {hasSpouse && unit.spousePerson && unit.spouseKinship && (
                  <>
                    <div className="flex items-center justify-center shrink-0 -mx-2 z-10">
                      <span
                        className="w-6 h-6 rounded-full bg-[#fbf9f5] border border-[#78350f]/50 flex items-center justify-center text-[#78350f]"
                        title={`Ikatan Pernikahan (${unit.spouseKinship.label})`}
                      >
                        <HeartHandshake className="w-3.5 h-3.5" />
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => unit.familyId && onOpenFamilyPage(unit.familyId)}
                      className="flex-1 text-left p-3 rounded-xl bg-[#f3ede2] border border-dashed border-[#78350f]/55 hover:border-[#78350f] shadow-sm transition flex flex-col justify-between cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-[#e6dccb] border border-[#78350f]/30 overflow-hidden shrink-0 flex items-center justify-center font-serif text-xs font-semibold text-[#78350f]">
                          {sPhoto ? (
                            <img
                              src={sPhoto}
                              alt={unit.spousePerson.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span>{unit.spousePerson.name[0]}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-serif text-sm font-semibold text-stone-900 truncate group-hover:text-[#78350f]">
                            {unit.spousePerson.name}
                          </p>
                          <p className="text-[11px] font-medium text-[#78350f] truncate">
                            {unit.spouseKinship.label}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-stone-600 pt-1.5 border-t border-[#78350f]/15">
                        <span className="tabular-nums truncate">
                          {unit.spousePerson.birthYear
                            ? `${unit.spousePerson.birthYear}${unit.spousePerson.deathYear ? `–${unit.spousePerson.deathYear}` : ''}`
                            : 'Dari Pernikahan'}
                        </span>
                        {unit.marriageYear && (
                          <span className="tabular-nums text-[#78350f] shrink-0">
                            Nikah {unit.marriageYear}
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
