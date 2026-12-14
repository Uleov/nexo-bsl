// Parser for 1C:Enterprise SpreadsheetDocument XML (http://v8.1c.ru/8.2/data/spreadsheet)

export interface MxlFont {
  faceName?: string;
  height?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikeout?: boolean;
}

export interface MxlLine {
  width: number;
  style: string; // Solid | Dotted | Dashed | Double | None
}

export interface MxlFormat {
  font?: number;
  width?: number;
  height?: number;
  border?: number;
  leftBorder?: number;
  rightBorder?: number;
  topBorder?: number;
  bottomBorder?: number;
  drawingBorder?: number;
  drawingHaveTopBorder?: boolean;
  drawingHaveBottomBorder?: boolean;
  drawingHaveLeftBorder?: boolean;
  drawingHaveRightBorder?: boolean;
  horizontalAlignment?: string;
  verticalAlignment?: string;
  textPlacement?: string;
  fillType?: string;
  bySelectedColumns?: boolean;
  backColor?: string;
  textColor?: string;
  formatStr?: string;
  indent?: number;
}

export interface MxlCell {
  row: number; // 0-based
  col: number; // 0-based
  text: string;
  parameter?: string;
  detailParameter?: string;
  fillType?: string;
  formatIndex?: number;
  colSpan: number;
  rowSpan: number;
  covered?: boolean;
}

export interface MxlNamedArea {
  name: string;
  type: string; // Rows | Columns | Rectangle
  beginRow: number; // 0-based, -1 if all
  endRow: number;
  beginCol: number;
  endCol: number;
}

export interface MxlDrawing {
  id: string;
  drawingType: string; // Text | Line | Rectangle | Picture | ...
  text: string;
  formatIndex?: number;
  pictureIndex?: number;
  pictureSize?: string;
  zOrder: number;
  beginRow: number;
  beginRowOffset: number;
  endRow: number;
  endRowOffset: number;
  beginCol: number;
  beginColOffset: number;
  endCol: number;
  endColOffset: number;
}

export interface MxlDocument {
  rowCount: number;
  colCount: number;
  defaultFormatIndex?: number;
  colWidths: number[]; // in px
  rowHeights: (number | undefined)[]; // in px
  rowFormatIndices: (number | undefined)[];
  colFormatIndices: (number | undefined)[];
  fonts: MxlFont[];
  lines: MxlLine[];
  formats: MxlFormat[];
  pictures: Map<number, string>; // 0-based index -> data URL
  cells: Map<string, MxlCell>; // `${r}:${c}`
  namedAreas: MxlNamedArea[];
  drawings: MxlDrawing[];
}

export function isSpreadsheetXml(content: string): boolean {
  const head = content.slice(0, 600);
  return head.includes('http://v8.1c.ru/8.2/data/spreadsheet') || /<document\b[^>]*spreadsheet/i.test(head);
}

function getChildText(parent: Element, localName: string): string | undefined {
  for (let i = 0; i < parent.children.length; i++) {
    const ch = parent.children[i];
    if (ch.localName === localName) {
      return ch.textContent ?? '';
    }
  }
  return undefined;
}

function getChildEl(parent: Element, localName: string): Element | undefined {
  for (let i = 0; i < parent.children.length; i++) {
    const ch = parent.children[i];
    if (ch.localName === localName) return ch;
  }
  return undefined;
}

function getChildrenByLocalName(parent: Element, localName: string): Element[] {
  const out: Element[] = [];
  for (let i = 0; i < parent.children.length; i++) {
    const ch = parent.children[i];
    if (ch.localName === localName) out.push(ch);
  }
  return out;
}

function extractLocalizedText(tlEl: Element): string {
  const items = getChildrenByLocalName(tlEl, 'item');
  let fallback = '';
  for (const it of items) {
    const lang = getChildText(it, 'lang')?.trim().toLowerCase() ?? '';
    const content = getChildText(it, 'content') ?? '';
    if (lang === 'ru') return content;
    if (!fallback && content) fallback = content;
  }
  return fallback;
}

function parseColor(raw?: string): string | undefined {
  if (!raw) return undefined;
  const s = raw.trim();
  if (s.startsWith('#')) return s;
  if (s.startsWith('web:')) {
    const name = s.slice(4);
    if (/^[A-Za-z]+$/.test(name)) return name;
  }
  return undefined;
}

export function parseSpreadsheetXml(xmlText: string): MxlDocument | null {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText.replace(/^\uFEFF/, ''), 'application/xml');
    const root = doc.documentElement;
    if (!root || root.localName !== 'document') return null;

    // 1. Fonts (0-based in 1C XML)
    const fonts: MxlFont[] = [];
    for (const fEl of getChildrenByLocalName(root, 'font')) {
      const hRaw = fEl.getAttribute('height');
      fonts.push({
        faceName: fEl.getAttribute('faceName') || undefined,
        height: hRaw ? Number(hRaw) : undefined,
        bold: fEl.getAttribute('bold') === 'true',
        italic: fEl.getAttribute('italic') === 'true',
        underline: fEl.getAttribute('underline') === 'true',
        strikeout: fEl.getAttribute('strikeout') === 'true',
      });
    }

    // 1b. Line styles (0-based in 1C XML)
    const lines: MxlLine[] = [];
    for (const lEl of getChildrenByLocalName(root, 'line')) {
      const wRaw = lEl.getAttribute('width');
      const styleText = getChildText(lEl, 'style')?.trim() || 'Solid';
      lines.push({
        width: wRaw !== null ? Number(wRaw) : 1,
        style: styleText,
      });
    }

    // 2. Formats (1-based index in 1C XML -> formats[0] is dummy)
    const formats: MxlFormat[] = [{}];
    for (const fmtEl of getChildrenByLocalName(root, 'format')) {
      const num = (name: string): number | undefined => {
        const v = getChildText(fmtEl, name);
        if (v === undefined || v === '') return undefined;
        const n = Number(v);
        return Number.isFinite(n) ? n : undefined;
      };
      formats.push({
        font: num('font'),
        width: num('width'),
        height: num('height'),
        border: num('border'),
        leftBorder: num('leftBorder'),
        rightBorder: num('rightBorder'),
        topBorder: num('topBorder'),
        bottomBorder: num('bottomBorder'),
        drawingBorder: num('drawingBorder'),
        drawingHaveTopBorder: getChildText(fmtEl, 'drawingHaveTopBorder') === 'true',
        drawingHaveBottomBorder: getChildText(fmtEl, 'drawingHaveBottomBorder') === 'true',
        drawingHaveLeftBorder: getChildText(fmtEl, 'drawingHaveLeftBorder') === 'true',
        drawingHaveRightBorder: getChildText(fmtEl, 'drawingHaveRightBorder') === 'true',
        horizontalAlignment: getChildText(fmtEl, 'horizontalAlignment'),
        verticalAlignment: getChildText(fmtEl, 'verticalAlignment'),
        textPlacement: getChildText(fmtEl, 'textPlacement'),
        fillType: getChildText(fmtEl, 'fillType'),
        bySelectedColumns: getChildText(fmtEl, 'bySelectedColumns') === 'true',
        backColor: parseColor(getChildText(fmtEl, 'backColor')),
        textColor: parseColor(getChildText(fmtEl, 'textColor')),
        formatStr: getChildText(fmtEl, 'format') || undefined,
        indent: num('indent'),
      });
    }

    const defFmtRaw = getChildText(root, 'defaultFormatIndex');
    const defaultFormatIndex =
      defFmtRaw !== undefined && defFmtRaw !== '' && Number.isFinite(Number(defFmtRaw))
        ? Number(defFmtRaw)
        : undefined;

    // 3. Columns (prefer default <columns> without <id>, fallback to first)
    let colCount = 0;
    const colFormatMap = new Map<number, number>();
    const columnsEls = getChildrenByLocalName(root, 'columns');
    const mainColsEl = columnsEls.find((el) => !getChildText(el, 'id')) ?? columnsEls[0];
    if (mainColsEl) {
      const sizeStr = getChildText(mainColsEl, 'size');
      if (sizeStr) colCount = Math.max(colCount, Number(sizeStr) || 0);
      for (const ci of getChildrenByLocalName(mainColsEl, 'columnsItem')) {
        const idx = Number(getChildText(ci, 'index'));
        const colEl = getChildEl(ci, 'column');
        const fmtIdx = colEl ? Number(getChildText(colEl, 'formatIndex')) : NaN;
        if (Number.isFinite(idx) && idx >= 0) {
          colCount = Math.max(colCount, idx + 1);
          if (Number.isFinite(fmtIdx)) colFormatMap.set(idx, fmtIdx);
        }
      }
    }

    // 4. Rows & Cells
    let rowCount = 0;
    const rowFormatMap = new Map<number, number>();
    const rowColumnsIdMap = new Map<number, string>();
    const cells = new Map<string, MxlCell>();

    for (const ri of getChildrenByLocalName(root, 'rowsItem')) {
      const rIdx = Number(getChildText(ri, 'index'));
      if (!Number.isFinite(rIdx) || rIdx < 0) continue;
      rowCount = Math.max(rowCount, rIdx + 1);

      const rowEl = getChildEl(ri, 'row');
      if (!rowEl) continue;

      const rColsId = getChildText(rowEl, 'columnsID')?.trim();
      if (rColsId) rowColumnsIdMap.set(rIdx, rColsId);

      const rFmt = Number(getChildText(rowEl, 'formatIndex'));
      if (Number.isFinite(rFmt)) rowFormatMap.set(rIdx, rFmt);

      let autoCol = 0;
      for (const cellWrapper of getChildrenByLocalName(rowEl, 'c')) {
        const iStr = getChildText(cellWrapper, 'i');
        const cIdx = iStr !== undefined && iStr !== '' ? Number(iStr) : autoCol;
        autoCol = cIdx + 1;
        if (!Number.isFinite(cIdx) || cIdx < 0) continue;
        colCount = Math.max(colCount, cIdx + 1);

        const innerC = getChildEl(cellWrapper, 'c');
        if (!innerC) continue;

        const fStr = getChildText(innerC, 'f');
        const formatIndex = fStr !== undefined && fStr !== '' ? Number(fStr) : undefined;
        const param = getChildText(innerC, 'parameter')?.trim();
        const detailParam = getChildText(innerC, 'detailParameter')?.trim();
        const tlEl = getChildEl(innerC, 'tl');
        let text = tlEl ? extractLocalizedText(tlEl) : '';
        const fmt = formatIndex !== undefined ? formats[formatIndex] : undefined;
        if (!text && param) {
          text = `<${param}>`;
        }

        cells.set(`${rIdx}:${cIdx}`, {
          row: rIdx,
          col: cIdx,
          text,
          parameter: param || undefined,
          detailParameter: detailParam || undefined,
          fillType: fmt?.fillType,
          formatIndex,
          colSpan: 1,
          rowSpan: 1,
        });
      }
    }

    // 5. Merges (only apply merges matching the row's columnsID)
    for (const mEl of getChildrenByLocalName(root, 'merge')) {
      const r = Number(getChildText(mEl, 'r'));
      const c = Number(getChildText(mEl, 'c'));
      const w = Number(getChildText(mEl, 'w') ?? '0');
      const h = Number(getChildText(mEl, 'h') ?? '0');
      const mColsId = getChildText(mEl, 'columnsID')?.trim() || '';
      if (!Number.isFinite(r) || !Number.isFinite(c) || r < 0 || c < 0) continue;
      const rowColsId = rowColumnsIdMap.get(r) || '';
      if (mColsId !== rowColsId) continue;
      const colSpan = Math.max(1, (Number.isFinite(w) ? w : 0) + 1);
      const rowSpan = Math.max(1, (Number.isFinite(h) ? h : 0) + 1);
      rowCount = Math.max(rowCount, r + rowSpan);
      colCount = Math.max(colCount, c + colSpan);

      const key = `${r}:${c}`;
      let anchor = cells.get(key);
      if (!anchor) {
        anchor = { row: r, col: c, text: '', colSpan, rowSpan };
        cells.set(key, anchor);
      } else {
        anchor.colSpan = colSpan;
        anchor.rowSpan = rowSpan;
      }

      for (let rr = r; rr < r + rowSpan; rr++) {
        for (let cc = c; cc < c + colSpan; cc++) {
          if (rr === r && cc === c) continue;
          const ck = `${rr}:${cc}`;
          const existing = cells.get(ck);
          if (existing) {
            existing.covered = true;
          } else {
            cells.set(ck, { row: rr, col: cc, text: '', colSpan: 1, rowSpan: 1, covered: true });
          }
        }
      }
    }

    // 5b. Visual horizontal merge for 1C <bySelectedColumns>true</bySelectedColumns>
    const isVisibleLine = (lineIdx?: number): boolean => {
      if (lineIdx === undefined) return false;
      const ln = lines[lineIdx];
      return Boolean(ln && ln.width > 0 && ln.style !== 'None');
    };
    for (let r = 0; r < rowCount; r++) {
      for (let c = 0; c < colCount; c++) {
        const cell = cells.get(`${r}:${c}`);
        if (!cell || cell.covered || cell.colSpan > 1 || cell.rowSpan > 1) continue;
        const fmt = cell.formatIndex !== undefined ? formats[cell.formatIndex] : undefined;
        if (!fmt?.bySelectedColumns || !cell.text) continue;
        if (isVisibleLine(fmt.rightBorder ?? fmt.border)) continue;

        let span = 1;
        while (c + span < colCount) {
          const next = cells.get(`${r}:${c + span}`);
          if (!next || next.covered || next.text || next.colSpan > 1 || next.rowSpan > 1) break;
          const nFmt = next.formatIndex !== undefined ? formats[next.formatIndex] : undefined;
          if (!nFmt?.bySelectedColumns) break;
          if (isVisibleLine(nFmt.leftBorder)) break;
          next.covered = true;
          span++;
          if (isVisibleLine(nFmt.rightBorder ?? nFmt.border)) break;
        }
        if (span > 1) {
          cell.colSpan = span;
        }
      }
    }

    // 6. Named areas (Области)
    const namedAreas: MxlNamedArea[] = [];
    for (const ni of getChildrenByLocalName(root, 'namedItem')) {
      const name = getChildText(ni, 'name')?.trim();
      const areaEl = getChildEl(ni, 'area');
      if (!name || !areaEl) continue;
      const type = getChildText(areaEl, 'type') || 'Rows';
      const beginRow = Number(getChildText(areaEl, 'beginRow') ?? '-1');
      const endRow = Number(getChildText(areaEl, 'endRow') ?? '-1');
      const beginCol = Number(getChildText(areaEl, 'beginColumn') ?? '-1');
      const endCol = Number(getChildText(areaEl, 'endColumn') ?? '-1');
      if (endRow >= 0) rowCount = Math.max(rowCount, endRow + 1);
      if (endCol >= 0) colCount = Math.max(colCount, endCol + 1);
      namedAreas.push({ name, type, beginRow, endRow, beginCol, endCol });
    }

    // 7. Drawings (Text overlays like 'должность', 'подпись', 'прописью', Lines, Pictures)
    const drawings: MxlDrawing[] = [];
    for (const dEl of getChildrenByLocalName(root, 'drawing')) {
      const drawingType = getChildText(dEl, 'drawingType')?.trim() || 'Text';
      const id = getChildText(dEl, 'id')?.trim() || String(drawings.length + 1);
      const fmtRaw = getChildText(dEl, 'formatIndex');
      const formatIndex = fmtRaw !== undefined && fmtRaw !== '' ? Number(fmtRaw) : undefined;
      const picIdxRaw = getChildText(dEl, 'pictureIndex');
      const pictureIndex = picIdxRaw !== undefined && picIdxRaw !== '' ? Number(picIdxRaw) : undefined;
      const pictureSize = getChildText(dEl, 'pictureSize')?.trim() || undefined;
      const zOrder = Number(getChildText(dEl, 'zOrder') ?? '0') || 0;
      const textEl = getChildEl(dEl, 'text');
      const text = textEl ? extractLocalizedText(textEl) : '';
      const beginRow = Number(getChildText(dEl, 'beginRow') ?? '-1');
      const beginRowOffset = Number(getChildText(dEl, 'beginRowOffset') ?? '0') || 0;
      const endRow = Number(getChildText(dEl, 'endRow') ?? String(beginRow));
      const endRowOffset = Number(getChildText(dEl, 'endRowOffset') ?? '0') || 0;
      const beginCol = Number(getChildText(dEl, 'beginColumn') ?? '-1');
      const beginColOffset = Number(getChildText(dEl, 'beginColumnOffset') ?? '0') || 0;
      const endCol = Number(getChildText(dEl, 'endColumn') ?? String(beginCol));
      const endColOffset = Number(getChildText(dEl, 'endColumnOffset') ?? '0') || 0;
      if (beginRow < 0 || beginCol < 0) continue;
      rowCount = Math.max(rowCount, endRow + 1);
      colCount = Math.max(colCount, endCol + 1);
      drawings.push({
        id,
        drawingType,
        text,
        formatIndex: formatIndex !== undefined && Number.isFinite(formatIndex) ? formatIndex : undefined,
        pictureIndex: pictureIndex !== undefined && Number.isFinite(pictureIndex) ? pictureIndex : undefined,
        pictureSize,
        zOrder,
        beginRow,
        beginRowOffset,
        endRow: Math.max(beginRow, endRow),
        endRowOffset,
        beginCol,
        beginColOffset,
        endCol: Math.max(beginCol, endCol),
        endColOffset,
      });
    }

    // 8. Embedded Pictures (<picture><index>0</index><picture>BASE64</picture></picture>)
    const pictures = new Map<number, string>();
    for (const pEl of getChildrenByLocalName(root, 'picture')) {
      const idx = Number(getChildText(pEl, 'index') ?? '-1');
      const innerPic = getChildEl(pEl, 'picture');
      const b64 = (innerPic?.textContent ?? '').replace(/\s+/g, '');
      if (Number.isFinite(idx) && idx >= 0 && b64.length > 16) {
        let mime = 'image/png';
        if (b64.startsWith('/9j/')) mime = 'image/jpeg';
        else if (b64.startsWith('R0lGOD')) mime = 'image/gif';
        else if (b64.startsWith('Qk')) mime = 'image/bmp';
        pictures.set(idx, `data:${mime};base64,${b64}`);
      }
    }

    // Cap extreme dimensions for smooth rendering
    const safeRows = Math.min(Math.max(rowCount, 1), 600);
    const safeCols = Math.min(Math.max(colCount, 1), 120);

    const colWidths: number[] = [];
    const colFormatIndices: (number | undefined)[] = [];
    for (let c = 0; c < safeCols; c++) {
      const fIdx = colFormatMap.get(c);
      colFormatIndices.push(fIdx);
      const rawW = fIdx !== undefined ? formats[fIdx]?.width : undefined;
      // 1C XML width is already in ~px units (default 72)
      colWidths.push(rawW && rawW > 0 ? Math.max(16, Math.min(Math.round(rawW * 0.95), 420)) : 68);
    }

    const rowHeights: (number | undefined)[] = [];
    const rowFormatIndices: (number | undefined)[] = [];
    for (let r = 0; r < safeRows; r++) {
      const fIdx = rowFormatMap.get(r);
      rowFormatIndices.push(fIdx);
      const rawH = fIdx !== undefined ? formats[fIdx]?.height : undefined;
      // 1C height is in 1/3 pt (~ rawH / 3 * 1.33 ≈ rawH * 0.44), or direct px if small
      rowHeights.push(rawH && rawH > 0 ? Math.max(16, Math.min(Math.round(rawH / 3.5), 140)) : undefined);
    }

    return {
      rowCount: safeRows,
      colCount: safeCols,
      defaultFormatIndex,
      colWidths,
      rowHeights,
      rowFormatIndices,
      colFormatIndices,
      fonts,
      lines,
      formats,
      pictures,
      cells,
      namedAreas,
      drawings,
    };
  } catch {
    return null;
  }
}
