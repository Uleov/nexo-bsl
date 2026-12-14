import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Code2, Table2, ZoomIn, ZoomOut } from 'lucide-react';
import { MxlFormat, MxlLine, MxlNamedArea, parseSpreadsheetXml } from '../bsl/mxlParser';
import { BslEditorPane } from './BslEditorPane';

interface SpreadsheetViewerProps {
  xmlContent: string;
  themeMode: 'dark' | 'light';
  readOnly: boolean;
  onChangeXml: (val: string) => void;
  onSave?: () => void;
}

function borderCss(borderCode: number | undefined, lines: MxlLine[]): string | undefined {
  if (borderCode === undefined || borderCode === null) return undefined;
  const ln = lines[borderCode];
  if (!ln) return undefined;
  if (ln.width <= 0 || ln.style === 'None') return undefined;
  const w = Math.max(1, Math.min(ln.width, 3));
  const low = ln.style.toLowerCase();
  if (low.includes('double')) return `${Math.max(3, w + 1)}px double #111827`;
  if (low.includes('dash')) return `${w}px dashed #334155`;
  if (low.includes('dot')) return `${w}px dotted #334155`;
  return `${w}px solid #111827`;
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
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number } | null>(null);
  const [highlightedArea, setHighlightedArea] = useState<MxlNamedArea | null>(null);
  const scrollWrapRef = useRef<HTMLDivElement | null>(null);
  const tableRef = useRef<HTMLTableElement | null>(null);
  const [drawingRects, setDrawingRects] = useState<
    { id: string; left: number; top: number; width: number; height: number }[]
  >([]);

  const doc = useMemo(() => parseSpreadsheetXml(xmlContent), [xmlContent]);
  const scale = zoom / 100;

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

  // Map row -> first named area starting at this row & set of area boundary rows (for red lines!)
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
    const rowEl = scrollWrapRef.current?.querySelector(`tr[data-mxl-row="${area.beginRow}"]`) as HTMLElement | null;
    if (rowEl) {
      rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setSelectedCell(null);
    setHighlightedArea(area);
  };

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

  const selCellData = selectedCell ? doc.cells.get(`${selectedCell.r}:${selectedCell.c}`) : undefined;
  const selArea = selectedCell ? areaByRow.get(selectedCell.r) : undefined;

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

    return {
      style: {
        fontFamily: font?.faceName ? `'${font.faceName}', Arial, sans-serif` : 'Arial, sans-serif',
        fontSize: `${(font?.height ? Math.max(8, Math.min(font.height * 1.2, 22)) : 10.5) * scale}px`,
        fontWeight: font?.bold ? 700 : 400,
        fontStyle: font?.italic ? 'italic' : undefined,
        textDecoration: font?.underline ? 'underline' : font?.strikeout ? 'line-through' : undefined,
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

  return (
    <div className="mxl-root">
      <div className="mxl-toolbar">
        <div className="mxl-mode-switch">
          <button
            type="button"
            className="mxl-mode-btn active"
            onClick={() => setViewMode('visual')}
          >
            <Table2 size={13} /> Макет
          </button>
          <button
            type="button"
            className="mxl-mode-btn"
            onClick={() => setViewMode('xml')}
          >
            <Code2 size={13} /> XML
          </button>
        </div>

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
            title="Перейти к именованной области макета (строки)"
          >
            <option value="">Области ({rowAreas.length})...</option>
            {rowAreas.map((a) => (
              <option key={`${a.name}:${a.beginRow}`} value={`${a.name}:${a.beginRow}`}>
                {a.name} (стр. {a.beginRow + 1}–{a.endRow + 1})
              </option>
            ))}
          </select>
        )}

        <div className="mxl-cell-info">
          {selectedCell ? (
            <>
              <span className="mxl-coord">
                R{selectedCell.r + 1}C{selectedCell.c + 1}
              </span>
              {selArea && <span className="mxl-area-pill">{selArea.name}</span>}
              {selCellData?.parameter && (
                <span className="mxl-param-pill">Параметр: {selCellData.parameter}</span>
              )}
              {selCellData?.detailParameter && (
                <span className="mxl-param-pill">Расшифровка: {selCellData.detailParameter}</span>
              )}
              {selCellData?.text && <span className="mxl-cell-text">{selCellData.text}</span>}
            </>
          ) : highlightedArea ? (
            <>
              <span className="mxl-area-pill">{highlightedArea.name}</span>
              <span className="mxl-hint">
                Строки {highlightedArea.beginRow + 1}–{highlightedArea.endRow + 1}
              </span>
            </>
          ) : (
            <span className="mxl-hint">
              Строк: {doc.rowCount}, колонок: {doc.colCount}
              {rowAreas.length > 0 ? `, областей: ${rowAreas.length}` : ''}
            </span>
          )}
        </div>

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
      </div>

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
                <th className="mxl-hdr-corner" />
                {doc.colWidths.map((_, ci) => (
                  <th key={ci} className="mxl-hdr-col">
                    {ci + 1}
                  </th>
                ))}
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
                        title={inAnyArea ? `Область: ${inAnyArea.name} (стр. ${inAnyArea.beginRow + 1}–${inAnyArea.endRow + 1})` : undefined}
                        onClick={() => {
                          if (inAnyArea) {
                            setSelectedCell(null);
                            setHighlightedArea(inAnyArea);
                          }
                        }}
                      >
                        {startArea ? startArea.name : ''}
                      </td>
                    )}
                    <td className={`mxl-hdr-row ${isInHighlightedArea ? 'active' : ''}`}>{r + 1}</td>
                    {Array.from({ length: doc.colCount }, (_, c) => {
                      const cell = doc.cells.get(`${r}:${c}`);
                      if (cell?.covered) return null;
                      const isSel = selectedCell?.r === r && selectedCell?.c === c;
                      const { style, overflowLeft } = resolveCellStyle(r, c, cell?.formatIndex);
                      const isParam = Boolean(cell?.parameter) || cell?.fillType === 'Parameter';
                      return (
                        <td
                          key={c}
                          colSpan={cell?.colSpan && cell.colSpan > 1 ? cell.colSpan : undefined}
                          rowSpan={cell?.rowSpan && cell.rowSpan > 1 ? cell.rowSpan : undefined}
                          className={`mxl-cell ${isSel ? 'mxl-cell-selected' : ''} ${isParam ? 'mxl-cell-param' : ''}`}
                          style={style}
                          onClick={() => {
                            setHighlightedArea(null);
                            setSelectedCell({ r, c });
                          }}
                        >
                          {overflowLeft ? (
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
                const drawLineCss =
                  borderCss(fmt?.drawingBorder, doc.lines) || '1px solid #111827';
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
                return (
                  <div
                    key={d.id}
                    className="mxl-drawing-item"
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
                        vAlign === 'top'
                          ? 'flex-start'
                          : vAlign === 'bottom'
                          ? 'flex-end'
                          : 'center',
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
    </div>
  );
};
