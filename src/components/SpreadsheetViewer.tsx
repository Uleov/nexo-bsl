import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Code2,
  Columns,
  Grid,
  Italic,
  Merge,
  Minus,
  PanelRight,
  Plus,
  Redo2,
  Rows,
  Save,
  Split,
  Strikethrough,
  Table2,
  Trash2,
  Underline,
  Undo2,
  WrapText,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { MxlFormat, MxlLine, MxlNamedArea, parseSpreadsheetXml } from '../bsl/mxlParser';
import {
  applyRangeBorders,
  clearRangeContent,
  deleteColumn,
  deleteDrawing,
  deleteNamedArea,
  deleteRow,
  insertColumn,
  insertRow,
  mergeRange,
  MxlBorderPreset,
  MxlCellRange,
  normalizeRange,
  setColumnWidth,
  setRowHeight,
  unmergeRange,
  updateCellContent,
  updateDrawing,
  updateRangeFormat,
  upsertNamedArea,
} from '../bsl/mxlEditor';
import { BslEditorPane } from './BslEditorPane';

interface SpreadsheetViewerProps {
  xmlContent: string;
  themeMode: 'dark' | 'light';
  readOnly: boolean;
  onChangeXml: (val: string) => void;
  onSave?: () => void;
}

const FONT_FAMILIES = ['Arial', 'Times New Roman', 'Calibri', 'Tahoma', 'Verdana', 'Courier New'];
const FONT_SIZES = [7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24];

function borderCss(borderCode: number | undefined, lines: MxlLine[]): string | undefined {
  if (borderCode === undefined || borderCode === null) return undefined;
  const ln = lines[borderCode];
  if (!ln) return undefined;
  if (ln.width <= 0 || ln.style === 'None') return undefined;
  const w = Math.max(1, Math.min(ln.width, 3));
  const low = ln.style.toLowerCase();
  if (low.includes('double')) return `${w >= 2 ? 4 : 3}px double #000000`;
  if (low.includes('dash')) return `${w}px dashed #1f2937`;
  if (low.includes('dot')) return `${w}px dotted #1f2937`;
  return `${w}px solid #000000`;
}

function mapHAlign(h?: string): React.CSSProperties['textAlign'] {
  if (!h) return undefined;
  const low = h.toLowerCase();
  if (low === 'center') return 'center';
  if (low === 'right') return 'right';
  if (low === 'justify') return 'justify';
  return 'left';
}

function mapVAlign(v?: string): React.CSSProperties['verticalAlign'] {
  if (!v) return 'middle';
  const low = v.toLowerCase();
  if (low === 'top') return 'top';
  if (low === 'bottom') return 'bottom';
  return 'middle';
}

export const SpreadsheetViewer: React.FC<SpreadsheetViewerProps> = ({
  xmlContent,
  themeMode,
  readOnly,
  onChangeXml,
  onSave,
}) => {
  const [viewMode, setViewMode] = useState<'visual' | 'xml'>('visual');
  const [zoom, setZoom] = useState<number>(100);
  const [showProps, setShowProps] = useState<boolean>(true);
  const [selection, setSelection] = useState<MxlCellRange | null>({ r1: 0, c1: 0, r2: 0, c2: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragAnchorRef = useRef<{ r: number; c: number } | null>(null);
  const [highlightedArea, setHighlightedArea] = useState<MxlNamedArea | null>(null);
  const [inlineEdit, setInlineEdit] = useState<{ r: number; c: number; value: string } | null>(null);
  const [formulaValue, setFormulaValue] = useState<string>('');
  const [borderStyle, setBorderStyle] = useState<'Solid' | 'Dashed' | 'Dotted' | 'Double'>('Solid');
  const [borderWidth, setBorderWidth] = useState<number>(1);
  const [newAreaName, setNewAreaName] = useState<string>('');
  const [newAreaType, setNewAreaType] = useState<'Rows' | 'Columns' | 'Rectangle'>('Rows');
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);

  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollWrapRef = useRef<HTMLDivElement | null>(null);
  const tableRef = useRef<HTMLTableElement | null>(null);
  const [drawingRects, setDrawingRects] = useState<
    { id: string; left: number; top: number; width: number; height: number }[]
  >([]);

  const doc = useMemo(() => parseSpreadsheetXml(xmlContent), [xmlContent]);
  const scale = zoom / 100;

  const normSel = useMemo(
    () => (selection ? normalizeRange(selection.r1, selection.c1, selection.r2, selection.c2) : null),
    [selection]
  );

  const activeCellPos = useMemo(
    () => (normSel ? { r: normSel.r1, c: normSel.c1 } : null),
    [normSel]
  );

  const commitXml = useCallback(
    (nextXml: string) => {
      if (readOnly || nextXml === xmlContent) return;
      setUndoStack((prev) => [...prev.slice(-39), xmlContent]);
      setRedoStack([]);
      onChangeXml(nextXml);
    },
    [onChangeXml, readOnly, xmlContent]
  );

  const handleUndo = useCallback(() => {
    if (readOnly || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s.slice(-39), xmlContent]);
    onChangeXml(prev);
  }, [onChangeXml, readOnly, undoStack, xmlContent]);

  const handleRedo = useCallback(() => {
    if (readOnly || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s.slice(-39), xmlContent]);
    onChangeXml(next);
  }, [onChangeXml, readOnly, redoStack, xmlContent]);

  // Keep formula bar synced with selected cell
  useEffect(() => {
    if (!doc || !activeCellPos) {
      setFormulaValue('');
      return;
    }
    const cell = doc.cells.get(`${activeCellPos.r}:${activeCellPos.c}`);
    if (cell?.parameter) {
      setFormulaValue(cell.parameter);
    } else {
      setFormulaValue(cell?.text ?? '');
    }
  }, [doc, activeCellPos]);

  // Global mouseup ends drag selection
  useEffect(() => {
    if (!isDragging) return;
    const onUp = () => {
      setIsDragging(false);
      dragAnchorRef.current = null;
    };
    window.addEventListener('mouseup', onUp);
    return () => window.removeEventListener('mouseup', onUp);
  }, [isDragging]);

  useLayoutEffect(() => {
    if (!doc || viewMode !== 'visual' || doc.drawings.length === 0) {
      setDrawingRects([]);
      return;
    }
    const tbl = tableRef.current;
    if (!tbl) return;

    const measure = () => {
      const colHeaders = Array.from(tbl.querySelectorAll('thead th.mxl-hdr-col')) as HTMLElement[];
      const rows = Array.from(tbl.querySelectorAll('tbody tr[data-mxl-row]')) as HTMLElement[];
      if (colHeaders.length === 0 || rows.length === 0) return;

      const tblRect = tbl.getBoundingClientRect();
      const rects: { id: string; left: number; top: number; width: number; height: number }[] = [];
      for (const d of doc.drawings) {
        const c1 = colHeaders[Math.min(d.beginCol, colHeaders.length - 1)];
        const c2 = colHeaders[Math.min(d.endCol, colHeaders.length - 1)];
        const r1 = rows[Math.min(d.beginRow, rows.length - 1)];
        const r2 = rows[Math.min(d.endRow, rows.length - 1)];
        if (!c1 || !c2 || !r1 || !r2) continue;

        const c1R = c1.getBoundingClientRect();
        const c2R = c2.getBoundingClientRect();
        const r1R = r1.getBoundingClientRect();
        const r2R = r2.getBoundingClientRect();

        const startX = (c1R.left - tblRect.left) + Math.min(c1R.width, Math.round((d.beginColOffset / 3) * scale));
        const endX =
          d.endColOffset > 0
            ? (c2R.left - tblRect.left) + Math.min(c2R.width, Math.round((d.endColOffset / 3) * scale))
            : (c2R.right - tblRect.left);
        const startY = (r1R.top - tblRect.top) + Math.min(r1R.height, Math.round((d.beginRowOffset / 3) * scale));
        const endY =
          d.endRowOffset > 0
            ? (r2R.top - tblRect.top) + Math.min(r2R.height, Math.round((d.endRowOffset / 3) * scale))
            : (r2R.bottom - tblRect.top);

        const width = Math.max(16 * scale, endX - startX);
        const height = Math.max(13 * scale, endY - startY);
        rects.push({ id: d.id, left: startX, top: startY, width, height });
      }
      setDrawingRects(rects);
    };

    measure();
    const ro = new ResizeObserver(() => measure());
    ro.observe(tbl);
    return () => ro.disconnect();
  }, [doc, viewMode, scale]);

  const rowAreas = useMemo(() => {
    if (!doc) return [] as MxlNamedArea[];
    return doc.namedAreas
      .filter((a) => a.type === 'Rows' && a.beginRow >= 0 && a.endRow >= a.beginRow)
      .sort((a, b) => a.beginRow - b.beginRow || a.endRow - b.endRow);
  }, [doc]);

  const { areaStartByRow, areaBoundaryTopRows, areaBoundaryBottomRows, areaByRow } = useMemo(() => {
    const startMap = new Map<number, MxlNamedArea>();
    const topSet = new Set<number>();
    const bottomSet = new Set<number>();
    const rowMap = new Map<number, MxlNamedArea>();
    for (const a of rowAreas) {
      if (!startMap.has(a.beginRow)) startMap.set(a.beginRow, a);
      topSet.add(a.beginRow);
      bottomSet.add(a.endRow);
      for (let r = a.beginRow; r <= a.endRow; r++) {
        if (!rowMap.has(r)) rowMap.set(r, a);
      }
    }
    return {
      areaStartByRow: startMap,
      areaBoundaryTopRows: topSet,
      areaBoundaryBottomRows: bottomSet,
      areaByRow: rowMap,
    };
  }, [rowAreas]);

  const jumpToArea = (area: MxlNamedArea) => {
    const rowEl = scrollWrapRef.current?.querySelector(`tr[data-mxl-row="${Math.max(0, area.beginRow)}"]`) as HTMLElement | null;
    if (rowEl) {
      rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setHighlightedArea(area);
    if (doc) {
      setSelection({
        r1: Math.max(0, area.beginRow),
        c1: area.beginCol >= 0 ? area.beginCol : 0,
        r2: area.endRow >= 0 ? area.endRow : doc.rowCount - 1,
        c2: area.endCol >= 0 ? area.endCol : doc.colCount - 1,
      });
    }
  };

  // Resolve effective format & font of the active cell
  const activeResolved = useMemo(() => {
    if (!doc || !activeCellPos) return null;
    const { r, c } = activeCellPos;
    const cell = doc.cells.get(`${r}:${c}`);
    const defFmt = doc.defaultFormatIndex !== undefined ? doc.formats[doc.defaultFormatIndex] : undefined;
    const rFmt = doc.rowFormatIndices[r] !== undefined ? doc.formats[doc.rowFormatIndices[r]!] : undefined;
    const cFmt = doc.colFormatIndices[c] !== undefined ? doc.formats[doc.colFormatIndices[c]!] : undefined;
    const cellFmt = cell?.formatIndex !== undefined ? doc.formats[cell.formatIndex] : undefined;
    const pick = <K extends keyof MxlFormat>(k: K): MxlFormat[K] =>
      cellFmt?.[k] ?? rFmt?.[k] ?? cFmt?.[k] ?? defFmt?.[k];
    const fontIdx = pick('font');
    const font = fontIdx !== undefined ? doc.fonts[fontIdx] : undefined;
    const fillType: 'Text' | 'Parameter' | 'Template' =
      cell?.parameter || pick('fillType') === 'Parameter'
        ? 'Parameter'
        : pick('fillType') === 'Template'
          ? 'Template'
          : 'Text';
    return {
      cell,
      fillType,
      font: {
        faceName: font?.faceName || 'Arial',
        height: font?.height || 9,
        bold: Boolean(font?.bold),
        italic: Boolean(font?.italic),
        underline: Boolean(font?.underline),
        strikeout: Boolean(font?.strikeout),
      },
      horizontalAlignment: pick('horizontalAlignment') || 'Left',
      verticalAlignment: pick('verticalAlignment') || 'Center',
      textPlacement: pick('textPlacement') || 'Auto',
      textColor: pick('textColor') || '#111827',
      backColor: pick('backColor') || '#ffffff',
      hasBackColor: Boolean(pick('backColor')),
      hasTextColor: Boolean(pick('textColor')),
      formatStr: pick('formatStr') || '',
      indent: pick('indent') ?? 0,
      colWidth: doc.colWidths[c] ?? 68,
      rowHeight: doc.rowHeights[r] ?? 0,
    };
  }, [doc, activeCellPos]);

  const commitInlineEdit = useCallback(
    (editState: { r: number; c: number; value: string }) => {
      if (!doc || readOnly) {
        setInlineEdit(null);
        return;
      }
      const cell = doc.cells.get(`${editState.r}:${editState.c}`);
      const isParam = Boolean(cell?.parameter) || cell?.fillType === 'Parameter';
      const nextXml = updateCellContent(
        xmlContent,
        editState.r,
        editState.c,
        isParam ? { fillType: 'Parameter', parameter: editState.value } : { text: editState.value }
      );
      commitXml(nextXml);
      setInlineEdit(null);
    },
    [commitXml, doc, readOnly, xmlContent]
  );

  const handleFormulaCommit = useCallback(() => {
    if (!doc || !activeCellPos || !activeResolved || readOnly) return;
    const { r, c } = activeCellPos;
    const nextXml = updateCellContent(
      xmlContent,
      r,
      c,
      activeResolved.fillType === 'Parameter'
        ? { fillType: 'Parameter', parameter: formulaValue }
        : { fillType: activeResolved.fillType, text: formulaValue }
    );
    commitXml(nextXml);
  }, [activeCellPos, activeResolved, commitXml, doc, formulaValue, readOnly, xmlContent]);

  // Keyboard shortcuts on grid container
  const handleRootKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        onSave?.();
        return;
      }
      if (inInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (!doc) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (!readOnly && selectedDrawingId) {
          e.preventDefault();
          commitXml(deleteDrawing(xmlContent, selectedDrawingId));
          setSelectedDrawingId(null);
          return;
        }
        if (!readOnly && normSel) {
          e.preventDefault();
          commitXml(clearRangeContent(xmlContent, normSel));
        }
        return;
      }
      if (!normSel) return;
      if (e.key === 'F2' || e.key === 'Enter') {
        if (!readOnly) {
          e.preventDefault();
          const cell = doc.cells.get(`${normSel.r1}:${normSel.c1}`);
          setInlineEdit({
            r: normSel.r1,
            c: normSel.c1,
            value: cell?.parameter ?? cell?.text ?? '',
          });
        }
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const dr = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
        const dc = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
        const nr = Math.max(0, Math.min(doc.rowCount - 1, normSel.r1 + dr));
        const nc = Math.max(0, Math.min(doc.colCount - 1, normSel.c1 + dc));
        setSelection({ r1: nr, c1: nc, r2: nr, c2: nc });
        setHighlightedArea(null);
        setSelectedDrawingId(null);
      }
    },
    [commitXml, doc, handleRedo, handleUndo, normSel, onSave, readOnly, selectedDrawingId, xmlContent]
  );

  if (!doc || viewMode === 'xml') {
    return (
      <div className="mxl-root">
        <div className="mxl-toolbar">
          <div className="mxl-mode-switch">
            <button
              type="button"
              className={`mxl-mode-btn ${viewMode === 'visual' ? 'active' : ''}`}
              disabled={!doc}
              onClick={() => setViewMode('visual')}
            >
              <Table2 size={13} /> Макет
            </button>
            <button
              type="button"
              className={`mxl-mode-btn ${viewMode === 'xml' ? 'active' : ''}`}
              onClick={() => setViewMode('xml')}
            >
              <Code2 size={13} /> XML
            </button>
          </div>
          {!doc && (
            <span className="mxl-hint">Не удалось разобрать как табличный документ 1С — открыт XML.</span>
          )}
        </div>
        <div style={{ flex: 1, minHeight: 0 }}>
          <BslEditorPane
            value={xmlContent}
            language="xml"
            themeMode={themeMode}
            readOnly={readOnly}
            onChange={onChangeXml}
            onSave={onSave}
          />
        </div>
      </div>
    );
  }

  const resolveCellStyle = (
    r: number,
    c: number,
    fmtIdx?: number
  ): { style: React.CSSProperties; overflowLeft: boolean } => {
    const defFmt = doc.defaultFormatIndex !== undefined ? doc.formats[doc.defaultFormatIndex] : undefined;
    const rFmt = doc.rowFormatIndices[r] !== undefined ? doc.formats[doc.rowFormatIndices[r]!] : undefined;
    const cFmt = doc.colFormatIndices[c] !== undefined ? doc.formats[doc.colFormatIndices[c]!] : undefined;
    const cellFmt = fmtIdx !== undefined ? doc.formats[fmtIdx] : undefined;

    const pick = <K extends keyof MxlFormat>(k: K): MxlFormat[K] =>
      cellFmt?.[k] ?? rFmt?.[k] ?? cFmt?.[k] ?? defFmt?.[k];

    const fontIdx = pick('font');
    const font = fontIdx !== undefined ? doc.fonts[fontIdx] : undefined;

    const allBorder = pick('border');
    const bTop = borderCss(pick('topBorder') ?? allBorder, doc.lines);
    const bBottom = borderCss(pick('bottomBorder') ?? allBorder, doc.lines);
    const bLeft = borderCss(pick('leftBorder') ?? allBorder, doc.lines);
    const bRight = borderCss(pick('rightBorder') ?? allBorder, doc.lines);

    const placement = pick('textPlacement')?.toLowerCase();
    const wrap = placement === 'wrap';
    const cut = placement === 'cut';
    const hAlign = mapHAlign(pick('horizontalAlignment'));
    const curCell = doc.cells.get(`${r}:${c}`);
    const span = curCell?.colSpan ?? 1;

    let allowOverflow = false;
    let overflowLeft = false;
    if (!wrap && !cut && curCell?.text) {
      if (hAlign === 'right') {
        const leftNeighbor = c > 0 ? doc.cells.get(`${r}:${c - 1}`) : undefined;
        if (c > 0 && !bLeft && (!leftNeighbor || (!leftNeighbor.text && !leftNeighbor.covered))) {
          allowOverflow = true;
          overflowLeft = true;
        }
      } else if (hAlign !== 'center') {
        const rightCol = c + span;
        const rightNeighbor = rightCol < doc.colCount ? doc.cells.get(`${r}:${rightCol}`) : undefined;
        if (rightCol < doc.colCount && !bRight && (!rightNeighbor || (!rightNeighbor.text && !rightNeighbor.covered))) {
          allowOverflow = true;
        }
      }
    }

    const deco: string[] = [];
    if (font?.underline) deco.push('underline');
    if (font?.strikeout) deco.push('line-through');

    return {
      style: {
        fontFamily: font?.faceName ? `'${font.faceName}', Arial, sans-serif` : 'Arial, sans-serif',
        fontSize: `${(font?.height ? Math.max(8, Math.min(font.height * 1.2, 24)) : 10.5) * scale}px`,
        fontWeight: font?.bold ? 700 : 400,
        fontStyle: font?.italic ? 'italic' : undefined,
        textDecoration: deco.length > 0 ? deco.join(' ') : undefined,
        textAlign: hAlign,
        verticalAlign: mapVAlign(pick('verticalAlignment')),
        whiteSpace: wrap ? 'pre-wrap' : 'nowrap',
        overflow: allowOverflow ? 'visible' : 'hidden',
        backgroundColor: pick('backColor') || 'transparent',
        color: pick('textColor') || '#111827',
        borderTop: bTop,
        borderBottom: bBottom,
        borderLeft: bLeft,
        borderRight: bRight,
      } as React.CSSProperties,
      overflowLeft,
    };
  };

  const coordLabel = normSel
    ? normSel.r1 === normSel.r2 && normSel.c1 === normSel.c2
      ? `R${normSel.r1 + 1}C${normSel.c1 + 1}`
      : `R${normSel.r1 + 1}C${normSel.c1 + 1}:R${normSel.r2 + 1}C${normSel.c2 + 1}`
    : '';

  const applyFmt = (patch: Parameters<typeof updateRangeFormat>[2], fontPatch?: Parameters<typeof updateRangeFormat>[3]) => {
    if (!normSel || readOnly) return;
    commitXml(updateRangeFormat(xmlContent, normSel, patch, fontPatch));
  };

  const applyBorder = (preset: MxlBorderPreset) => {
    if (!normSel || readOnly) return;
    commitXml(applyRangeBorders(xmlContent, normSel, preset, borderStyle, borderWidth));
  };

  const isCellInSelection = (r: number, c: number, colSpan = 1, rowSpan = 1): boolean => {
    if (!normSel) return false;
    return r + rowSpan - 1 >= normSel.r1 && r <= normSel.r2 && c + colSpan - 1 >= normSel.c1 && c <= normSel.c2;
  };

  return (
    <div className="mxl-root" ref={rootRef} tabIndex={0} onKeyDown={handleRootKeyDown}>
      {/* Top toolbar */}
      <div className="mxl-toolbar mxl-toolbar-wrap">
        <div className="mxl-mode-switch">
          <button type="button" className="mxl-mode-btn active" onClick={() => setViewMode('visual')}>
            <Table2 size={13} /> Макет
          </button>
          <button type="button" className="mxl-mode-btn" onClick={() => setViewMode('xml')}>
            <Code2 size={13} /> XML
          </button>
        </div>

        {!readOnly && (
          <>
            <div className="mxl-tb-group">
              {onSave && (
                <button type="button" className="mxl-tb-btn" title="Сохранить макет (Ctrl+S)" onClick={onSave}>
                  <Save size={13} />
                </button>
              )}
              <button
                type="button"
                className="mxl-tb-btn"
                title="Отменить (Ctrl+Z)"
                disabled={undoStack.length === 0}
                onClick={handleUndo}
              >
                <Undo2 size={13} />
              </button>
              <button
                type="button"
                className="mxl-tb-btn"
                title="Повторить (Ctrl+Y)"
                disabled={redoStack.length === 0}
                onClick={handleRedo}
              >
                <Redo2 size={13} />
              </button>
            </div>

            <div className="mxl-tb-group">
              <select
                aria-label="Шрифт макета"
                className="mxl-tb-select"
                style={{ width: 108 }}
                value={activeResolved?.font.faceName ?? 'Arial'}
                onChange={(e) => applyFmt({}, { faceName: e.target.value })}
              >
                {FONT_FAMILIES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
              <select
                aria-label="Размер шрифта"
                className="mxl-tb-select"
                style={{ width: 52 }}
                value={activeResolved?.font.height ?? 9}
                onChange={(e) => applyFmt({}, { height: Number(e.target.value) })}
              >
                {FONT_SIZES.map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={`mxl-tb-btn ${activeResolved?.font.bold ? 'active' : ''}`}
                title="Полужирный"
                aria-label="Полужирный"
                onClick={() => applyFmt({}, { bold: !activeResolved?.font.bold })}
              >
                <Bold size={13} />
              </button>
              <button
                type="button"
                className={`mxl-tb-btn ${activeResolved?.font.italic ? 'active' : ''}`}
                title="Курсив"
                aria-label="Курсив"
                onClick={() => applyFmt({}, { italic: !activeResolved?.font.italic })}
              >
                <Italic size={13} />
              </button>
              <button
                type="button"
                className={`mxl-tb-btn ${activeResolved?.font.underline ? 'active' : ''}`}
                title="Подчёркнутый"
                aria-label="Подчёркнутый"
                onClick={() => applyFmt({}, { underline: !activeResolved?.font.underline })}
              >
                <Underline size={13} />
              </button>
              <button
                type="button"
                className={`mxl-tb-btn ${activeResolved?.font.strikeout ? 'active' : ''}`}
                title="Зачёркнутый"
                aria-label="Зачёркнутый"
                onClick={() => applyFmt({}, { strikeout: !activeResolved?.font.strikeout })}
              >
                <Strikethrough size={13} />
              </button>
            </div>

            <div className="mxl-tb-group">
              <button
                type="button"
                className={`mxl-tb-btn ${activeResolved?.horizontalAlignment === 'Left' ? 'active' : ''}`}
                title="По левому краю"
                onClick={() => applyFmt({ horizontalAlignment: 'Left' })}
              >
                <AlignLeft size={13} />
              </button>
              <button
                type="button"
                className={`mxl-tb-btn ${activeResolved?.horizontalAlignment === 'Center' ? 'active' : ''}`}
                title="По центру"
                onClick={() => applyFmt({ horizontalAlignment: 'Center' })}
              >
                <AlignCenter size={13} />
              </button>
              <button
                type="button"
                className={`mxl-tb-btn ${activeResolved?.horizontalAlignment === 'Right' ? 'active' : ''}`}
                title="По правому краю"
                onClick={() => applyFmt({ horizontalAlignment: 'Right' })}
              >
                <AlignRight size={13} />
              </button>
              <button
                type="button"
                className={`mxl-tb-btn ${activeResolved?.textPlacement === 'Wrap' ? 'active' : ''}`}
                title="Перенос текста"
                onClick={() =>
                  applyFmt({ textPlacement: activeResolved?.textPlacement === 'Wrap' ? 'Auto' : 'Wrap' })
                }
              >
                <WrapText size={13} />
              </button>
            </div>

            <div className="mxl-tb-group">
              <button
                type="button"
                className="mxl-tb-btn"
                title="Все границы"
                onClick={() => applyBorder('all')}
              >
                <Grid size={13} />
              </button>
              <button
                type="button"
                className="mxl-tb-btn"
                title="Объединить выделенные ячейки"
                aria-label="Объединить ячейки"
                disabled={!normSel || (normSel.r1 === normSel.r2 && normSel.c1 === normSel.c2)}
                onClick={() => normSel && commitXml(mergeRange(xmlContent, normSel))}
              >
                <Merge size={13} />
              </button>
              <button
                type="button"
                className="mxl-tb-btn"
                title="Разъединить ячейки"
                aria-label="Разъединить ячейки"
                disabled={!normSel}
                onClick={() => normSel && commitXml(unmergeRange(xmlContent, normSel))}
              >
                <Split size={13} />
              </button>
            </div>

            <div className="mxl-tb-group">
              <button
                type="button"
                className="mxl-tb-btn"
                title="Вставить строку выше"
                aria-label="Вставить строку"
                onClick={() => commitXml(insertRow(xmlContent, normSel?.r1 ?? doc.rowCount))}
              >
                <Rows size={12} />
                <Plus size={10} />
              </button>
              <button
                type="button"
                className="mxl-tb-btn"
                title="Удалить текущую строку"
                aria-label="Удалить строку"
                disabled={doc.rowCount <= 1}
                onClick={() => normSel && commitXml(deleteRow(xmlContent, normSel.r1))}
              >
                <Rows size={12} />
                <Minus size={10} />
              </button>
              <button
                type="button"
                className="mxl-tb-btn"
                title="Вставить колонку слева"
                aria-label="Вставить колонку"
                onClick={() => commitXml(insertColumn(xmlContent, normSel?.c1 ?? doc.colCount))}
              >
                <Columns size={12} />
                <Plus size={10} />
              </button>
              <button
                type="button"
                className="mxl-tb-btn"
                title="Удалить текущую колонку"
                aria-label="Удалить колонку"
                disabled={doc.colCount <= 1}
                onClick={() => normSel && commitXml(deleteColumn(xmlContent, normSel.c1))}
              >
                <Columns size={12} />
                <Minus size={10} />
              </button>
            </div>
          </>
        )}

        {rowAreas.length > 0 && (
          <select
            className="mxl-area-select"
            value={highlightedArea ? `${highlightedArea.name}:${highlightedArea.beginRow}` : ''}
            onChange={(e) => {
              if (!e.target.value) {
                setHighlightedArea(null);
                return;
              }
              const found = rowAreas.find((a) => `${a.name}:${a.beginRow}` === e.target.value);
              if (found) jumpToArea(found);
            }}
            title="Перейти к именованной области макета"
          >
            <option value="">Области ({rowAreas.length})...</option>
            {rowAreas.map((a) => (
              <option key={`${a.name}:${a.beginRow}`} value={`${a.name}:${a.beginRow}`}>
                {a.name} (стр. {a.beginRow + 1}–{a.endRow + 1})
              </option>
            ))}
          </select>
        )}

        <div style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <div className="mxl-zoom-group">
            <button
              type="button"
              className="mxl-zoom-btn"
              title="Уменьшить"
              onClick={() => setZoom((z) => Math.max(50, z - 15))}
            >
              <ZoomOut size={13} />
            </button>
            <span className="mxl-zoom-val">{zoom}%</span>
            <button
              type="button"
              className="mxl-zoom-btn"
              title="Увеличить"
              onClick={() => setZoom((z) => Math.min(150, z + 15))}
            >
              <ZoomIn size={13} />
            </button>
          </div>
          <button
            type="button"
            className={`mxl-tb-btn ${showProps ? 'active' : ''}`}
            title="Панель свойств макета"
            aria-label="Панель свойств макета"
            onClick={() => setShowProps((v) => !v)}
          >
            <PanelRight size={14} />
          </button>
        </div>
      </div>

      {/* Formula / Cell value bar */}
      <div className="mxl-formula-bar">
        <span className="mxl-coord">{coordLabel || '—'}</span>
        {activeCellPos && areaByRow.get(activeCellPos.r) && (
          <span className="mxl-area-pill">{areaByRow.get(activeCellPos.r)!.name}</span>
        )}
        <select
          aria-label="Заполнение ячейки"
          className="mxl-tb-select"
          style={{ width: 96 }}
          disabled={readOnly || !activeCellPos}
          value={activeResolved?.fillType ?? 'Text'}
          onChange={(e) => {
            if (!activeCellPos || readOnly) return;
            const nextFill = e.target.value as 'Text' | 'Parameter' | 'Template';
            commitXml(
              updateCellContent(
                xmlContent,
                activeCellPos.r,
                activeCellPos.c,
                nextFill === 'Parameter'
                  ? { fillType: 'Parameter', parameter: formulaValue }
                  : { fillType: nextFill, text: formulaValue }
              )
            );
          }}
        >
          <option value="Text">Текст</option>
          <option value="Parameter">Параметр</option>
          <option value="Template">Шаблон</option>
        </select>
        <input
          aria-label="Содержимое ячейки"
          className="mxl-formula-input"
          type="text"
          disabled={readOnly || !activeCellPos}
          value={formulaValue}
          onChange={(e) => setFormulaValue(e.target.value)}
          onBlur={handleFormulaCommit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleFormulaCommit();
              rootRef.current?.focus();
            }
          }}
          placeholder={
            activeResolved?.fillType === 'Parameter'
              ? 'Имя параметра (например: НомерДокумента)'
              : activeResolved?.fillType === 'Template'
                ? 'Шаблон (например: Счёт № [Номер] от [Дата])'
                : 'Текст ячейки...'
          }
        />
        <span className="mxl-hint" style={{ flexShrink: 0 }}>
          {doc.rowCount}×{doc.colCount}
        </span>
      </div>

      {/* Main workspace: Grid + Property Palette */}
      <div className="mxl-workspace">
        <div className="mxl-canvas-scroll" ref={scrollWrapRef}>
          <div className="mxl-sheet-wrap" style={{ position: 'relative' }}>
            <table
              ref={tableRef}
              className="mxl-table"
              style={{
                width:
                  (rowAreas.length > 0 ? Math.round(96 * scale) : 0) +
                  Math.round(36 * scale) +
                  doc.colWidths.reduce((sum, w) => sum + Math.round(w * scale), 0),
              }}
            >
              <colgroup>
                {rowAreas.length > 0 && <col style={{ width: Math.round(96 * scale) }} />}
                <col style={{ width: Math.round(36 * scale) }} />
                {doc.colWidths.map((w, ci) => (
                  <col key={ci} style={{ width: Math.round(w * scale) }} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  {rowAreas.length > 0 && <th className="mxl-hdr-corner">Области</th>}
                  <th
                    className="mxl-hdr-corner"
                    title="Выделить весь макет"
                    onClick={() =>
                      setSelection({ r1: 0, c1: 0, r2: doc.rowCount - 1, c2: doc.colCount - 1 })
                    }
                  />
                  {doc.colWidths.map((_, ci) => {
                    const colSel = normSel !== null && ci >= normSel.c1 && ci <= normSel.c2;
                    return (
                      <th
                        key={ci}
                        className={`mxl-hdr-col ${colSel ? 'active' : ''}`}
                        onClick={() =>
                          setSelection({ r1: 0, c1: ci, r2: doc.rowCount - 1, c2: ci })
                        }
                      >
                        {ci + 1}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: doc.rowCount }, (_, r) => {
                  const startArea = areaStartByRow.get(r);
                  const inAnyArea = areaByRow.get(r);
                  const isTopRed = areaBoundaryTopRows.has(r);
                  const isBottomRed = areaBoundaryBottomRows.has(r);
                  const rHeight = doc.rowHeights[r];

                  const isInHighlightedArea =
                    highlightedArea !== null &&
                    r >= highlightedArea.beginRow &&
                    r <= highlightedArea.endRow;
                  const rowSel = normSel !== null && r >= normSel.r1 && r <= normSel.r2;

                  return (
                    <tr
                      key={r}
                      data-mxl-row={r}
                      style={rHeight ? { height: Math.round(rHeight * scale) } : undefined}
                      className={`${isTopRed ? 'mxl-area-top' : ''} ${isBottomRed ? 'mxl-area-bottom' : ''} ${isInHighlightedArea ? 'mxl-row-area-active' : ''}`}
                    >
                      {rowAreas.length > 0 && (
                        <td
                          className={`mxl-area-gutter ${startArea ? 'has-label' : ''} ${inAnyArea ? 'in-area' : ''} ${isInHighlightedArea ? 'active' : ''}`}
                          title={
                            inAnyArea
                              ? `Область: ${inAnyArea.name} (стр. ${inAnyArea.beginRow + 1}–${inAnyArea.endRow + 1})`
                              : undefined
                          }
                          onClick={() => {
                            if (inAnyArea) jumpToArea(inAnyArea);
                          }}
                        >
                          {startArea ? startArea.name : ''}
                        </td>
                      )}
                      <td
                        className={`mxl-hdr-row ${isInHighlightedArea || rowSel ? 'active' : ''}`}
                        onClick={() =>
                          setSelection({ r1: r, c1: 0, r2: r, c2: doc.colCount - 1 })
                        }
                      >
                        {r + 1}
                      </td>
                      {Array.from({ length: doc.colCount }, (_, c) => {
                        const cell = doc.cells.get(`${r}:${c}`);
                        if (cell?.covered) return null;
                        const cSpan = cell?.colSpan ?? 1;
                        const rSpan = cell?.rowSpan ?? 1;
                        const inSel = isCellInSelection(r, c, cSpan, rSpan);
                        const isAnchor = activeCellPos?.r === r && activeCellPos?.c === c;
                        const isEditingThis = inlineEdit?.r === r && inlineEdit?.c === c;
                        const { style, overflowLeft } = resolveCellStyle(r, c, cell?.formatIndex);
                        const isParam = Boolean(cell?.parameter) || cell?.fillType === 'Parameter';

                        return (
                          <td
                            key={c}
                            data-mxl-cell={`${r}:${c}`}
                            colSpan={cSpan > 1 ? cSpan : undefined}
                            rowSpan={rSpan > 1 ? rSpan : undefined}
                            className={`mxl-cell ${inSel ? 'mxl-cell-in-range' : ''} ${isAnchor ? 'mxl-cell-selected' : ''} ${isParam ? 'mxl-cell-param' : ''}`}
                            style={style}
                            onMouseDown={(e) => {
                              if (e.button !== 0 || isEditingThis) return;
                              setHighlightedArea(null);
                              setSelectedDrawingId(null);
                              if (e.shiftKey && selection) {
                                setSelection({
                                  r1: selection.r1,
                                  c1: selection.c1,
                                  r2: r + rSpan - 1,
                                  c2: c + cSpan - 1,
                                });
                              } else {
                                dragAnchorRef.current = { r, c };
                                setIsDragging(true);
                                setSelection({ r1: r, c1: c, r2: r + rSpan - 1, c2: c + cSpan - 1 });
                              }
                            }}
                            onMouseEnter={() => {
                              if (!isDragging || !dragAnchorRef.current) return;
                              setSelection({
                                r1: dragAnchorRef.current.r,
                                c1: dragAnchorRef.current.c,
                                r2: r + rSpan - 1,
                                c2: c + cSpan - 1,
                              });
                            }}
                            onDoubleClick={() => {
                              if (readOnly) return;
                              setInlineEdit({
                                r,
                                c,
                                value: cell?.parameter ?? cell?.text ?? '',
                              });
                            }}
                          >
                            {isEditingThis ? (
                              <input
                                autoFocus
                                className="mxl-inline-input"
                                value={inlineEdit.value}
                                onChange={(e) =>
                                  setInlineEdit((prev) => (prev ? { ...prev, value: e.target.value } : null))
                                }
                                onBlur={() => commitInlineEdit(inlineEdit)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    commitInlineEdit(inlineEdit);
                                    rootRef.current?.focus();
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setInlineEdit(null);
                                    rootRef.current?.focus();
                                  }
                                }}
                              />
                            ) : overflowLeft ? (
                              <span style={{ float: 'right' }}>{cell?.text || ''}</span>
                            ) : (
                              cell?.text || ''
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {drawingRects.length > 0 && (
              <div className="mxl-drawings-layer">
                {doc.drawings.map((d) => {
                  const rect = drawingRects.find((r) => r.id === d.id);
                  if (!rect) return null;
                  const fmt = d.formatIndex !== undefined ? doc.formats[d.formatIndex] : undefined;
                  const font = fmt?.font !== undefined ? doc.fonts[fmt.font] : undefined;
                  const drawLineCss = borderCss(fmt?.drawingBorder, doc.lines) || '1px solid #111827';
                  const isLine = d.drawingType.toLowerCase() === 'line';
                  const isPicture = d.drawingType.toLowerCase() === 'picture';
                  const picUrl =
                    isPicture && d.pictureIndex !== undefined
                      ? doc.pictures.get(d.pictureIndex - 1) ?? doc.pictures.get(d.pictureIndex)
                      : undefined;
                  const fallbackDashed = isPicture && !picUrl ? '1px dashed #94a3b8' : undefined;
                  const bTop =
                    borderCss(fmt?.topBorder ?? fmt?.border, doc.lines) ||
                    (fmt?.drawingHaveTopBorder || isLine ? drawLineCss : undefined) ||
                    fallbackDashed;
                  const bBottom =
                    borderCss(fmt?.bottomBorder ?? fmt?.border, doc.lines) ||
                    (fmt?.drawingHaveBottomBorder ? drawLineCss : undefined) ||
                    fallbackDashed;
                  const bLeft =
                    borderCss(fmt?.leftBorder ?? fmt?.border, doc.lines) ||
                    (fmt?.drawingHaveLeftBorder ? drawLineCss : undefined) ||
                    fallbackDashed;
                  const bRight =
                    borderCss(fmt?.rightBorder ?? fmt?.border, doc.lines) ||
                    (fmt?.drawingHaveRightBorder ? drawLineCss : undefined) ||
                    fallbackDashed;
                  const vAlign = fmt?.verticalAlignment?.toLowerCase();
                  const isSelectedDrawing = selectedDrawingId === d.id;
                  return (
                    <div
                      key={d.id}
                      data-mxl-drawing={d.id}
                      className={`mxl-drawing-item ${isSelectedDrawing ? 'mxl-drawing-selected' : ''}`}
                      title={`Рисунок/линия #${d.id}${d.text ? `: ${d.text}` : ''} (клик — выбрать, Delete — удалить)`}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        setSelectedDrawingId(d.id);
                      }}
                      style={{
                        left: rect.left,
                        top: rect.top,
                        width: rect.width,
                        height: rect.height,
                        zIndex: 2 + d.zOrder,
                        fontFamily: font?.faceName ? `'${font.faceName}', Arial, sans-serif` : 'Arial, sans-serif',
                        fontSize: `${(font?.height ? Math.max(8, Math.min(font.height * 1.15, 20)) : 9.5) * scale}px`,
                        fontWeight: font?.bold ? 700 : 400,
                        fontStyle: font?.italic ? 'italic' : undefined,
                        justifyContent:
                          fmt?.horizontalAlignment === 'Right'
                            ? 'flex-end'
                            : fmt?.horizontalAlignment === 'Left'
                              ? 'flex-start'
                              : 'center',
                        alignItems:
                          vAlign === 'top' ? 'flex-start' : vAlign === 'bottom' ? 'flex-end' : 'center',
                        borderTop: bTop,
                        borderBottom: bBottom,
                        borderLeft: bLeft,
                        borderRight: bRight,
                        background: isPicture && !picUrl ? 'rgba(241, 245, 249, 0.7)' : 'transparent',
                      }}
                    >
                      {isPicture ? (
                        picUrl ? (
                          <img
                            src={picUrl}
                            alt=""
                            style={{
                              maxWidth: '100%',
                              maxHeight: '100%',
                              width: d.pictureSize === 'Stretch' ? '100%' : undefined,
                              height: d.pictureSize === 'Stretch' ? '100%' : undefined,
                              objectFit: d.pictureSize === 'Stretch' ? 'fill' : 'contain',
                            }}
                          />
                        ) : (
                          <span style={{ fontSize: 10, color: '#64748b' }}>[Изображение]</span>
                        )
                      ) : (
                        d.text
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Property Palette */}
        {showProps && (
          <aside className="mxl-props-panel" aria-label="Свойства макета">
            <div className="mxl-props-head">
              <span>Свойства {coordLabel ? `(${coordLabel})` : ''}</span>
              {readOnly && <span className="mxl-hint">только чтение</span>}
            </div>

            <div className="mxl-props-scroll">
              {selectedDrawingId && (() => {
                const d = doc.drawings.find((item) => item.id === selectedDrawingId);
                if (!d) return null;
                const dFmt = d.formatIndex !== undefined ? doc.formats[d.formatIndex] : undefined;
                return (
                  <>
                    <div className="mxl-prop-sec">Рисунок / Линия (#{d.id})</div>
                    <div className="mxl-prop-row">
                      <label>Тип: {d.drawingType}</label>
                    </div>
                    {d.drawingType.toLowerCase() !== 'picture' && (
                      <div className="mxl-prop-row">
                        <label>Текст рисунка</label>
                        <input
                          type="text"
                          aria-label="Текст рисунка"
                          disabled={readOnly}
                          defaultValue={d.text}
                          key={`drw_txt_${d.id}_${d.text}`}
                          onBlur={(e) => commitXml(updateDrawing(xmlContent, d.id, { text: e.target.value }))}
                          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                        />
                      </div>
                    )}
                    <div className="mxl-prop-row">
                      <label>Границы рисунка</label>
                      <div className="mxl-border-grid">
                        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
                          <input
                            type="checkbox"
                            aria-label="Верхняя граница рисунка"
                            disabled={readOnly}
                            checked={Boolean(dFmt?.drawingHaveTopBorder)}
                            onChange={(e) =>
                              commitXml(updateDrawing(xmlContent, d.id, { drawingHaveTopBorder: e.target.checked }))
                            }
                          />
                          Верхняя
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
                          <input
                            type="checkbox"
                            disabled={readOnly}
                            checked={Boolean(dFmt?.drawingHaveBottomBorder)}
                            onChange={(e) =>
                              commitXml(updateDrawing(xmlContent, d.id, { drawingHaveBottomBorder: e.target.checked }))
                            }
                          />
                          Нижняя
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
                          <input
                            type="checkbox"
                            disabled={readOnly}
                            checked={Boolean(dFmt?.drawingHaveLeftBorder)}
                            onChange={(e) =>
                              commitXml(updateDrawing(xmlContent, d.id, { drawingHaveLeftBorder: e.target.checked }))
                            }
                          />
                          Левая
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
                          <input
                            type="checkbox"
                            disabled={readOnly}
                            checked={Boolean(dFmt?.drawingHaveRightBorder)}
                            onChange={(e) =>
                              commitXml(updateDrawing(xmlContent, d.id, { drawingHaveRightBorder: e.target.checked }))
                            }
                          />
                          Правая
                        </label>
                      </div>
                    </div>
                    {!readOnly && (
                      <button
                        type="button"
                        className="btn-secondary-sm"
                        style={{ justifyContent: 'center', width: '100%' }}
                        onClick={() => {
                          commitXml(deleteDrawing(xmlContent, d.id));
                          setSelectedDrawingId(null);
                        }}
                      >
                        <Trash2 size={12} /> Удалить рисунок / линию
                      </button>
                    )}
                  </>
                );
              })()}
              {activeResolved && activeCellPos && (
                <>
                  <div className="mxl-prop-sec">Данные ячейки</div>
                  <div className="mxl-prop-row">
                    <label>Заполнение</label>
                    <select
                      disabled={readOnly}
                      value={activeResolved.fillType}
                      onChange={(e) => {
                        const nextFill = e.target.value as 'Text' | 'Parameter' | 'Template';
                        commitXml(
                          updateCellContent(
                            xmlContent,
                            activeCellPos.r,
                            activeCellPos.c,
                            nextFill === 'Parameter'
                              ? { fillType: 'Parameter', parameter: formulaValue }
                              : { fillType: nextFill, text: formulaValue }
                          )
                        );
                      }}
                    >
                      <option value="Text">Текст</option>
                      <option value="Parameter">Параметр</option>
                      <option value="Template">Шаблон</option>
                    </select>
                  </div>
                  <div className="mxl-prop-row">
                    <label>{activeResolved.fillType === 'Parameter' ? 'Параметр' : 'Текст'}</label>
                    <input
                      type="text"
                      disabled={readOnly}
                      value={formulaValue}
                      onChange={(e) => setFormulaValue(e.target.value)}
                      onBlur={handleFormulaCommit}
                      onKeyDown={(e) => e.key === 'Enter' && handleFormulaCommit()}
                    />
                  </div>
                  <div className="mxl-prop-row">
                    <label>Расшифровка</label>
                    <input
                      type="text"
                      aria-label="Параметр расшифровки"
                      disabled={readOnly}
                      defaultValue={activeResolved.cell?.detailParameter ?? ''}
                      key={`det_${activeCellPos.r}_${activeCellPos.c}_${activeResolved.cell?.detailParameter ?? ''}`}
                      placeholder="detailParameter"
                      onBlur={(e) =>
                        commitXml(
                          updateCellContent(xmlContent, activeCellPos.r, activeCellPos.c, {
                            detailParameter: e.target.value,
                          })
                        )
                      }
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    />
                  </div>
                  <div className="mxl-prop-row">
                    <label>Формат</label>
                    <input
                      type="text"
                      aria-label="Строка формата"
                      disabled={readOnly}
                      defaultValue={activeResolved.formatStr}
                      key={`fmt_${activeCellPos.r}_${activeCellPos.c}_${activeResolved.formatStr}`}
                      placeholder="ЧДЦ=2; ЧГ=3"
                      onBlur={(e) => applyFmt({ formatStr: e.target.value.trim() || null })}
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    />
                  </div>

                  <div className="mxl-prop-sec">Оформление</div>
                  <div className="mxl-prop-row">
                    <label>Выравнивание (верт.)</label>
                    <select
                      aria-label="Вертикальное выравнивание"
                      disabled={readOnly}
                      value={activeResolved.verticalAlignment}
                      onChange={(e) => applyFmt({ verticalAlignment: e.target.value })}
                    >
                      <option value="Top">По верху</option>
                      <option value="Center">По центру</option>
                      <option value="Bottom">По низу</option>
                    </select>
                  </div>
                  <div className="mxl-prop-row">
                    <label>Размещение текста</label>
                    <select
                      aria-label="Размещение текста"
                      disabled={readOnly}
                      value={activeResolved.textPlacement}
                      onChange={(e) => applyFmt({ textPlacement: e.target.value })}
                    >
                      <option value="Auto">Авто</option>
                      <option value="Wrap">Переносить</option>
                      <option value="Cut">Обрезать</option>
                      <option value="Block">Забивать</option>
                    </select>
                  </div>
                  <div className="mxl-prop-row">
                    <label>Цвет текста</label>
                    <div className="mxl-color-wrap">
                      <input
                        type="color"
                        aria-label="Цвет текста"
                        disabled={readOnly}
                        value={activeResolved.textColor.startsWith('#') ? activeResolved.textColor : '#111827'}
                        onChange={(e) => applyFmt({ textColor: e.target.value })}
                      />
                      <button
                        type="button"
                        className="btn-secondary-sm"
                        style={{ fontSize: 10.5, padding: '2px 6px' }}
                        disabled={readOnly || !activeResolved.hasTextColor}
                        onClick={() => applyFmt({ textColor: null })}
                      >
                        Сброс
                      </button>
                    </div>
                  </div>
                  <div className="mxl-prop-row">
                    <label>Цвет фона</label>
                    <div className="mxl-color-wrap">
                      <input
                        type="color"
                        aria-label="Цвет фона"
                        disabled={readOnly}
                        value={activeResolved.backColor.startsWith('#') ? activeResolved.backColor : '#ffffff'}
                        onChange={(e) => applyFmt({ backColor: e.target.value })}
                      />
                      <button
                        type="button"
                        className="btn-secondary-sm"
                        style={{ fontSize: 10.5, padding: '2px 6px' }}
                        disabled={readOnly || !activeResolved.hasBackColor}
                        onClick={() => applyFmt({ backColor: null })}
                      >
                        Сброс
                      </button>
                    </div>
                  </div>

                  <div className="mxl-prop-sec">Границы</div>
                  <div className="mxl-prop-two">
                    <select
                      aria-label="Стиль границы"
                      disabled={readOnly}
                      value={borderStyle}
                      onChange={(e) => setBorderStyle(e.target.value as typeof borderStyle)}
                    >
                      <option value="Solid">Сплошная</option>
                      <option value="Dashed">Пунктир</option>
                      <option value="Dotted">Точечная</option>
                      <option value="Double">Двойная</option>
                    </select>
                    <select
                      aria-label="Толщина границы"
                      disabled={readOnly}
                      value={borderWidth}
                      onChange={(e) => setBorderWidth(Number(e.target.value))}
                    >
                      <option value={1}>1 px</option>
                      <option value={2}>2 px</option>
                      <option value={3}>3 px</option>
                    </select>
                  </div>
                  <div className="mxl-border-grid">
                    <button type="button" className="btn-secondary-sm" disabled={readOnly} onClick={() => applyBorder('all')}>
                      Все
                    </button>
                    <button type="button" className="btn-secondary-sm" disabled={readOnly} onClick={() => applyBorder('outer')}>
                      Внешняя
                    </button>
                    <button type="button" className="btn-secondary-sm" disabled={readOnly} onClick={() => applyBorder('top')}>
                      Верх
                    </button>
                    <button type="button" className="btn-secondary-sm" disabled={readOnly} onClick={() => applyBorder('bottom')}>
                      Низ
                    </button>
                    <button type="button" className="btn-secondary-sm" disabled={readOnly} onClick={() => applyBorder('left')}>
                      Лево
                    </button>
                    <button type="button" className="btn-secondary-sm" disabled={readOnly} onClick={() => applyBorder('right')}>
                      Право
                    </button>
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      style={{ gridColumn: 'span 2' }}
                      disabled={readOnly}
                      onClick={() => applyBorder('none')}
                    >
                      Убрать границы
                    </button>
                  </div>

                  <div className="mxl-prop-sec">Размеры</div>
                  <div className="mxl-prop-two">
                    <div className="mxl-prop-col">
                      <label>Ширина кол. (px)</label>
                      <input
                        type="number"
                        aria-label="Ширина колонки"
                        min={16}
                        max={420}
                        disabled={readOnly}
                        defaultValue={activeResolved.colWidth}
                        key={`cw_${activeCellPos.c}_${activeResolved.colWidth}`}
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v >= 16) {
                            commitXml(setColumnWidth(xmlContent, activeCellPos.c, v));
                          }
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                      />
                    </div>
                    <div className="mxl-prop-col">
                      <label>Высота стр. (px)</label>
                      <input
                        type="number"
                        aria-label="Высота строки"
                        min={0}
                        max={200}
                        disabled={readOnly}
                        defaultValue={activeResolved.rowHeight}
                        key={`rh_${activeCellPos.r}_${activeResolved.rowHeight}`}
                        placeholder="Авто"
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          commitXml(setRowHeight(xmlContent, activeCellPos.r, v > 0 ? v : null));
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="mxl-prop-sec">Именованные области ({doc.namedAreas.length})</div>
              {!readOnly && normSel && (
                <form
                  className="mxl-area-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newAreaName.trim()) return;
                    commitXml(upsertNamedArea(xmlContent, newAreaName.trim(), newAreaType, normSel));
                    setNewAreaName('');
                  }}
                >
                  <input
                    type="text"
                    aria-label="Имя области"
                    value={newAreaName}
                    onChange={(e) => setNewAreaName(e.target.value)}
                    placeholder="Имя области (например: Шапка)"
                  />
                  <div className="mxl-prop-two">
                    <select
                      aria-label="Тип области"
                      value={newAreaType}
                      onChange={(e) => setNewAreaType(e.target.value as typeof newAreaType)}
                    >
                      <option value="Rows">Строки</option>
                      <option value="Columns">Колонки</option>
                      <option value="Rectangle">Прямоугольник</option>
                    </select>
                    <button type="submit" className="btn-primary-sm" disabled={!newAreaName.trim()}>
                      Назначить
                    </button>
                  </div>
                </form>
              )}

              <div className="mxl-area-list">
                {doc.namedAreas.length === 0 ? (
                  <div className="mxl-hint">Области не заданы</div>
                ) : (
                  doc.namedAreas.map((a) => (
                    <div
                      key={`${a.name}_${a.beginRow}_${a.beginCol}`}
                      className={`mxl-area-list-item ${highlightedArea?.name === a.name ? 'active' : ''}`}
                      onClick={() => jumpToArea(a)}
                    >
                      <div className="mxl-area-list-info">
                        <span className="mxl-area-list-name">{a.name}</span>
                        <span className="mxl-hint">
                          {a.type === 'Rows'
                            ? `стр. ${a.beginRow + 1}–${a.endRow + 1}`
                            : a.type === 'Columns'
                              ? `кол. ${a.beginCol + 1}–${a.endCol + 1}`
                              : `R${a.beginRow + 1}C${a.beginCol + 1}:R${a.endRow + 1}C${a.endCol + 1}`}
                        </span>
                      </div>
                      {!readOnly && (
                        <button
                          type="button"
                          className="git-act-btn"
                          title={`Удалить область «${a.name}»`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (highlightedArea?.name === a.name) setHighlightedArea(null);
                            commitXml(deleteNamedArea(xmlContent, a.name));
                          }}
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
