// Lossless XML mutation engine for 1C:Enterprise SpreadsheetDocument (MXL / Template.xml)
// Preserves all untouched elements, namespaces, drawings, pictures, and print settings.

import { MxlFont } from './mxlParser';

const NS_SPREADSHEET = 'http://v8.1c.ru/8.2/data/spreadsheet';
const NS_V8 = 'http://v8.1c.ru/8.1/data/core';
const NS_XSI = 'http://www.w3.org/2001/XMLSchema-instance';

export interface MxlCellRange {
  r1: number; // 0-based inclusive
  c1: number;
  r2: number;
  c2: number;
}

export interface MxlFormatPatch {
  font?: number;
  width?: number | null;
  height?: number | null;
  border?: number | null;
  leftBorder?: number | null;
  rightBorder?: number | null;
  topBorder?: number | null;
  bottomBorder?: number | null;
  drawingHaveTopBorder?: boolean | null;
  drawingHaveBottomBorder?: boolean | null;
  drawingHaveLeftBorder?: boolean | null;
  drawingHaveRightBorder?: boolean | null;
  horizontalAlignment?: string | null; // Left | Center | Right | Justify
  verticalAlignment?: string | null; // Top | Center | Bottom
  textPlacement?: string | null; // Auto | Wrap | Cut | Block
  fillType?: string | null; // Text | Parameter | Template
  backColor?: string | null;
  textColor?: string | null;
  formatStr?: string | null;
  indent?: number | null;
}

export type MxlBorderPreset = 'all' | 'outer' | 'top' | 'bottom' | 'left' | 'right' | 'none';

export interface MxlCellContentPatch {
  fillType?: 'Text' | 'Parameter' | 'Template';
  text?: string;
  parameter?: string;
  detailParameter?: string;
}

export function normalizeRange(r1: number, c1: number, r2: number, c2: number): MxlCellRange {
  return {
    r1: Math.max(0, Math.min(r1, r2)),
    c1: Math.max(0, Math.min(c1, c2)),
    r2: Math.max(0, Math.max(r1, r2)),
    c2: Math.max(0, Math.max(c1, c2)),
  };
}

function getChildren(parent: Element, localName: string): Element[] {
  const out: Element[] = [];
  for (let i = 0; i < parent.children.length; i++) {
    const ch = parent.children[i];
    if (ch.localName === localName) out.push(ch);
  }
  return out;
}

function getChild(parent: Element, localName: string): Element | undefined {
  for (let i = 0; i < parent.children.length; i++) {
    const ch = parent.children[i];
    if (ch.localName === localName) return ch;
  }
  return undefined;
}

function getChildText(parent: Element, localName: string): string | undefined {
  return getChild(parent, localName)?.textContent ?? undefined;
}

function createEl(doc: Document, root: Element, localName: string): Element {
  const ns = root.namespaceURI || NS_SPREADSHEET;
  return doc.createElementNS(ns, localName);
}

function setChildText(doc: Document, root: Element, parent: Element, localName: string, text: string): Element {
  let el = getChild(parent, localName);
  if (!el) {
    el = createEl(doc, root, localName);
    parent.appendChild(el);
  }
  el.textContent = text;
  return el;
}

function removeChildByName(parent: Element, localName: string): void {
  const el = getChild(parent, localName);
  if (el) parent.removeChild(el);
}

function insertAfterLast(root: Element, tagName: string, newEl: Element, fallbackBeforeTags: string[] = []): void {
  const existing = getChildren(root, tagName);
  if (existing.length > 0) {
    const last = existing[existing.length - 1];
    last.parentNode?.insertBefore(newEl, last.nextSibling);
    return;
  }
  for (const beforeTag of fallbackBeforeTags) {
    const first = getChild(root, beforeTag);
    if (first) {
      root.insertBefore(newEl, first);
      return;
    }
  }
  root.appendChild(newEl);
}

function parseDoc(xmlText: string): { doc: Document; root: Element; hadXmlDecl: boolean; hadBom: boolean } | null {
  const hadBom = xmlText.startsWith('\uFEFF');
  const clean = hadBom ? xmlText.slice(1) : xmlText;
  const hadXmlDecl = /^\s*<\?xml\b/i.test(clean);
  const parser = new DOMParser();
  const doc = parser.parseFromString(clean, 'application/xml');
  const root = doc.documentElement;
  if (!root || root.localName !== 'document' || doc.getElementsByTagName('parsererror').length > 0) {
    return null;
  }
  // Ensure v8 and xsi namespace declarations exist on root if needed
  if (!root.getAttribute('xmlns:v8')) {
    root.setAttribute('xmlns:v8', NS_V8);
  }
  if (!root.getAttribute('xmlns:xsi')) {
    root.setAttribute('xmlns:xsi', NS_XSI);
  }
  return { doc, root, hadXmlDecl, hadBom };
}

function serializeDoc(doc: Document, hadXmlDecl: boolean, hadBom: boolean): string {
  const serializer = new XMLSerializer();
  let xml = serializer.serializeToString(doc);
  // Remove redundant xmlns declarations injected on children by XMLSerializer
  xml = xml.replace(/\s+xmlns="http:\/\/v8\.1c\.ru\/8\.2\/data\/spreadsheet"/g, (m, offset) =>
    offset < 220 ? m : ''
  );
  if (hadXmlDecl && !/^\s*<\?xml\b/i.test(xml)) {
    xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + xml;
  }
  return hadBom ? '\uFEFF' + xml : xml;
}

function mutateXml(xmlText: string, fn: (doc: Document, root: Element) => void): string {
  const parsed = parseDoc(xmlText);
  if (!parsed) return xmlText;
  fn(parsed.doc, parsed.root);
  return serializeDoc(parsed.doc, parsed.hadXmlDecl, parsed.hadBom);
}

// --- Font / Line / Format pool management ---

function ensureFont(doc: Document, root: Element, spec: MxlFont): number {
  const faceName = spec.faceName || 'Arial';
  const height = spec.height && spec.height > 0 ? spec.height : 9;
  const bold = Boolean(spec.bold);
  const italic = Boolean(spec.italic);
  const underline = Boolean(spec.underline);
  const strikeout = Boolean(spec.strikeout);

  const fonts = getChildren(root, 'font');
  for (let i = 0; i < fonts.length; i++) {
    const f = fonts[i];
    const fFace = f.getAttribute('faceName') || 'Arial';
    const fHeight = Number(f.getAttribute('height') || '9');
    const fBold = f.getAttribute('bold') === 'true';
    const fItalic = f.getAttribute('italic') === 'true';
    const fUnder = f.getAttribute('underline') === 'true';
    const fStrike = f.getAttribute('strikeout') === 'true';
    if (
      fFace.toLowerCase() === faceName.toLowerCase() &&
      fHeight === height &&
      fBold === bold &&
      fItalic === italic &&
      fUnder === underline &&
      fStrike === strikeout
    ) {
      return i;
    }
  }

  const el = createEl(doc, root, 'font');
  el.setAttribute('faceName', faceName);
  el.setAttribute('height', String(height));
  el.setAttribute('bold', bold ? 'true' : 'false');
  el.setAttribute('italic', italic ? 'true' : 'false');
  el.setAttribute('underline', underline ? 'true' : 'false');
  el.setAttribute('strikeout', strikeout ? 'true' : 'false');
  el.setAttribute('kind', 'Absolute');
  el.setAttribute('scale', '100');
  insertAfterLast(root, 'font', el, ['format', 'line']);
  return fonts.length; // 0-based
}

function ensureLine(doc: Document, root: Element, style: string, width: number): number {
  const normStyle = style || 'Solid';
  const normWidth = Math.max(0, Math.min(3, Math.round(width)));
  const lines = getChildren(root, 'line');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const w = Number(l.getAttribute('width') ?? '1');
    const s = getChildText(l, 'style')?.trim() || 'Solid';
    if (w === normWidth && s.toLowerCase() === normStyle.toLowerCase()) {
      return i;
    }
  }

  const el = createEl(doc, root, 'line');
  el.setAttribute('width', String(normWidth));
  el.setAttribute('gap', 'false');
  const styleEl = createEl(doc, root, 'style');
  styleEl.textContent = normStyle;
  el.appendChild(styleEl);
  insertAfterLast(root, 'line', el, ['font', 'format']);
  return lines.length; // 0-based
}

const FORMAT_TAG_ORDER = [
  'font',
  'width',
  'height',
  'border',
  'leftBorder',
  'topBorder',
  'rightBorder',
  'bottomBorder',
  'horizontalAlignment',
  'verticalAlignment',
  'textColor',
  'backColor',
  'textPlacement',
  'fillType',
  'format',
  'indent',
];

function serializeFormatSignature(entries: Map<string, string>): string {
  const keys = Array.from(entries.keys()).sort();
  return keys.map((k) => `${k}=${entries.get(k)}`).join('|');
}

function readFormatEntries(fmtEl: Element): Map<string, string> {
  const map = new Map<string, string>();
  for (let i = 0; i < fmtEl.children.length; i++) {
    const ch = fmtEl.children[i];
    map.set(ch.localName, (ch.textContent ?? '').trim());
  }
  return map;
}

function ensureFormat(doc: Document, root: Element, baseFormatIndex: number | undefined, patch: MxlFormatPatch): number {
  const formats = getChildren(root, 'format');
  const baseEl =
    baseFormatIndex !== undefined && baseFormatIndex >= 1 && baseFormatIndex <= formats.length
      ? formats[baseFormatIndex - 1]
      : undefined;

  const entries = baseEl ? readFormatEntries(baseEl) : new Map<string, string>();

  const setOrDel = (tag: string, val: string | number | null | undefined) => {
    if (val === undefined) return;
    if (val === null || val === '') entries.delete(tag);
    else entries.set(tag, String(val));
  };

  setOrDel('font', patch.font);
  setOrDel('width', patch.width);
  setOrDel('height', patch.height);
  setOrDel('border', patch.border);
  setOrDel('leftBorder', patch.leftBorder);
  setOrDel('rightBorder', patch.rightBorder);
  setOrDel('topBorder', patch.topBorder);
  setOrDel('bottomBorder', patch.bottomBorder);
  setOrDel('drawingHaveTopBorder', patch.drawingHaveTopBorder === undefined ? undefined : patch.drawingHaveTopBorder === null ? null : String(patch.drawingHaveTopBorder));
  setOrDel('drawingHaveBottomBorder', patch.drawingHaveBottomBorder === undefined ? undefined : patch.drawingHaveBottomBorder === null ? null : String(patch.drawingHaveBottomBorder));
  setOrDel('drawingHaveLeftBorder', patch.drawingHaveLeftBorder === undefined ? undefined : patch.drawingHaveLeftBorder === null ? null : String(patch.drawingHaveLeftBorder));
  setOrDel('drawingHaveRightBorder', patch.drawingHaveRightBorder === undefined ? undefined : patch.drawingHaveRightBorder === null ? null : String(patch.drawingHaveRightBorder));
  setOrDel('horizontalAlignment', patch.horizontalAlignment);
  setOrDel('verticalAlignment', patch.verticalAlignment);
  setOrDel('textPlacement', patch.textPlacement);
  setOrDel('fillType', patch.fillType);
  setOrDel('backColor', patch.backColor);
  setOrDel('textColor', patch.textColor);
  setOrDel('format', patch.formatStr);
  setOrDel('indent', patch.indent);

  const targetSig = serializeFormatSignature(entries);
  for (let i = 0; i < formats.length; i++) {
    if (serializeFormatSignature(readFormatEntries(formats[i])) === targetSig) {
      return i + 1; // 1-based!
    }
  }

  const newFmt = createEl(doc, root, 'format');
  const orderedKeys = [
    ...FORMAT_TAG_ORDER.filter((k) => entries.has(k)),
    ...Array.from(entries.keys()).filter((k) => !FORMAT_TAG_ORDER.includes(k)),
  ];
  for (const k of orderedKeys) {
    const ch = createEl(doc, root, k);
    ch.textContent = entries.get(k)!;
    newFmt.appendChild(ch);
  }
  insertAfterLast(root, 'format', newFmt);
  return formats.length + 1; // 1-based!
}

// --- Row & Cell lookup/creation ---

function getMainColumnsEl(root: Element): Element | undefined {
  const cols = getChildren(root, 'columns');
  return cols.find((el) => !getChildText(el, 'id')) ?? cols[0];
}

function ensureMainColumnsEl(doc: Document, root: Element): Element {
  let cols = getMainColumnsEl(root);
  if (!cols) {
    cols = createEl(doc, root, 'columns');
    setChildText(doc, root, cols, 'size', '1');
    const firstRow = getChild(root, 'rowsItem');
    if (firstRow) root.insertBefore(cols, firstRow);
    else root.appendChild(cols);
  }
  return cols;
}

function ensureColumnCount(doc: Document, root: Element, minCols: number): void {
  const cols = ensureMainColumnsEl(doc, root);
  const cur = Number(getChildText(cols, 'size') ?? '0') || 0;
  if (minCols > cur) {
    setChildText(doc, root, cols, 'size', String(minCols));
  }
}

function updateHeightTags(doc: Document, root: Element, minRows: number, exact = false): void {
  const curH = Number(getChildText(root, 'height') ?? '0') || 0;
  const nextH = exact ? Math.max(1, minRows) : Math.max(curH, minRows);
  setChildText(doc, root, root, 'height', String(nextH));
  const vg = getChild(root, 'vgRows');
  if (vg) {
    const curVg = Number(vg.textContent ?? '0') || 0;
    vg.textContent = String(exact ? Math.max(1, minRows) : Math.max(curVg, nextH));
  }
}

function findOrCreateRowEl(doc: Document, root: Element, rIdx: number): Element {
  const rowItems = getChildren(root, 'rowsItem');
  let insertBeforeEl: Element | null = null;
  for (const ri of rowItems) {
    const idx = Number(getChildText(ri, 'index'));
    if (idx === rIdx) {
      let rowEl = getChild(ri, 'row');
      if (!rowEl) {
        rowEl = createEl(doc, root, 'row');
        ri.appendChild(rowEl);
      }
      return rowEl;
    }
    if (idx > rIdx && !insertBeforeEl) {
      insertBeforeEl = ri;
    }
  }

  const newRi = createEl(doc, root, 'rowsItem');
  const idxEl = createEl(doc, root, 'index');
  idxEl.textContent = String(rIdx);
  const rowEl = createEl(doc, root, 'row');
  newRi.appendChild(idxEl);
  newRi.appendChild(rowEl);

  if (insertBeforeEl) {
    root.insertBefore(newRi, insertBeforeEl);
  } else if (rowItems.length > 0) {
    const last = rowItems[rowItems.length - 1];
    root.insertBefore(newRi, last.nextSibling);
  } else {
    const templateMode = getChild(root, 'templateMode') ?? getChild(root, 'defaultFormatIndex');
    if (templateMode) root.insertBefore(newRi, templateMode);
    else root.appendChild(newRi);
  }
  updateHeightTags(doc, root, rIdx + 1, false);
  return rowEl;
}

function parseRowCells(rowEl: Element): { col: number; wrapper: Element; inner: Element }[] {
  const result: { col: number; wrapper: Element; inner: Element }[] = [];
  let autoCol = 0;
  for (const wrapper of getChildren(rowEl, 'c')) {
    const iStr = getChildText(wrapper, 'i');
    const col = iStr !== undefined && iStr !== '' ? Number(iStr) : autoCol;
    autoCol = col + 1;
    const inner = getChild(wrapper, 'c');
    if (Number.isFinite(col) && col >= 0 && inner) {
      result.push({ col, wrapper, inner });
    }
  }
  return result;
}

function normalizeRowCellIndices(doc: Document, root: Element, rowEl: Element): void {
  const cells = parseRowCells(rowEl);
  // Make sure every <c> wrapper has an explicit <i> tag so inserting/reordering never shifts implicit columns!
  for (const item of cells) {
    if (!getChild(item.wrapper, 'i')) {
      const iEl = createEl(doc, root, 'i');
      iEl.textContent = String(item.col);
      item.wrapper.insertBefore(iEl, item.wrapper.firstChild);
    }
  }
}

function findOrCreateCellInner(doc: Document, root: Element, rIdx: number, cIdx: number): Element {
  ensureColumnCount(doc, root, cIdx + 1);
  const rowEl = findOrCreateRowEl(doc, root, rIdx);
  normalizeRowCellIndices(doc, root, rowEl);

  const existing = parseRowCells(rowEl);
  let insertBeforeEl: Element | null = null;
  for (const item of existing) {
    if (item.col === cIdx) return item.inner;
    if (item.col > cIdx && !insertBeforeEl) {
      insertBeforeEl = item.wrapper;
    }
  }

  const wrapper = createEl(doc, root, 'c');
  const iEl = createEl(doc, root, 'i');
  iEl.textContent = String(cIdx);
  const inner = createEl(doc, root, 'c');
  wrapper.appendChild(iEl);
  wrapper.appendChild(inner);

  if (insertBeforeEl) {
    rowEl.insertBefore(wrapper, insertBeforeEl);
  } else {
    rowEl.appendChild(wrapper);
  }
  return inner;
}

function setLocalizedText(doc: Document, root: Element, inner: Element, text: string): void {
  removeChildByName(inner, 'tl');
  if (!text) return;
  const tl = createEl(doc, root, 'tl');
  const item = doc.createElementNS(NS_V8, 'v8:item');
  const lang = doc.createElementNS(NS_V8, 'v8:lang');
  lang.textContent = 'ru';
  const content = doc.createElementNS(NS_V8, 'v8:content');
  content.textContent = text;
  item.appendChild(lang);
  item.appendChild(content);
  tl.appendChild(item);
  inner.appendChild(tl);
}

// --- Public Editing Operations ---

export function updateCellContent(
  xmlText: string,
  row: number,
  col: number,
  patch: MxlCellContentPatch
): string {
  return mutateXml(xmlText, (doc, root) => {
    const inner = findOrCreateCellInner(doc, root, row, col);
    const curFmtRaw = getChildText(inner, 'f');
    const curFmt = curFmtRaw !== undefined && curFmtRaw !== '' ? Number(curFmtRaw) : undefined;

    if (patch.fillType === 'Parameter') {
      removeChildByName(inner, 'tl');
      const paramName = (patch.parameter ?? patch.text ?? '').trim().replace(/^<|>$/g, '');
      if (paramName) setChildText(doc, root, inner, 'parameter', paramName);
      else removeChildByName(inner, 'parameter');
      const nextFmt = ensureFormat(doc, root, curFmt, { fillType: 'Parameter' });
      setChildText(doc, root, inner, 'f', String(nextFmt));
    } else if (patch.fillType === 'Template') {
      removeChildByName(inner, 'parameter');
      setLocalizedText(doc, root, inner, patch.text ?? '');
      const nextFmt = ensureFormat(doc, root, curFmt, { fillType: 'Template' });
      setChildText(doc, root, inner, 'f', String(nextFmt));
    } else {
      // Text (or keeping existing fillType if omitted)
      if (patch.fillType === 'Text') {
        removeChildByName(inner, 'parameter');
        const nextFmt = ensureFormat(doc, root, curFmt, { fillType: 'Text' });
        setChildText(doc, root, inner, 'f', String(nextFmt));
      }
      if (patch.text !== undefined) {
        setLocalizedText(doc, root, inner, patch.text);
      }
      if (patch.parameter !== undefined) {
        if (patch.parameter.trim()) setChildText(doc, root, inner, 'parameter', patch.parameter.trim());
        else removeChildByName(inner, 'parameter');
      }
    }

    if (patch.detailParameter !== undefined) {
      if (patch.detailParameter.trim()) {
        setChildText(doc, root, inner, 'detailParameter', patch.detailParameter.trim());
      } else {
        removeChildByName(inner, 'detailParameter');
      }
    }
  });
}

export function clearRangeContent(xmlText: string, range: MxlCellRange): string {
  const norm = normalizeRange(range.r1, range.c1, range.r2, range.c2);
  return mutateXml(xmlText, (doc, root) => {
    for (const ri of getChildren(root, 'rowsItem')) {
      const rIdx = Number(getChildText(ri, 'index'));
      if (rIdx < norm.r1 || rIdx > norm.r2) continue;
      const rowEl = getChild(ri, 'row');
      if (!rowEl) continue;
      for (const item of parseRowCells(rowEl)) {
        if (item.col < norm.c1 || item.col > norm.c2) continue;
        removeChildByName(item.inner, 'tl');
        removeChildByName(item.inner, 'parameter');
        removeChildByName(item.inner, 'detailParameter');
      }
    }
  });
}

export function updateRangeFormat(
  xmlText: string,
  range: MxlCellRange,
  patch: MxlFormatPatch,
  fontPatch?: Partial<MxlFont>
): string {
  const norm = normalizeRange(range.r1, range.c1, range.r2, range.c2);
  return mutateXml(xmlText, (doc, root) => {
    const fonts = getChildren(root, 'font');
    const formats = getChildren(root, 'format');
    const readFontAt = (idx?: number): MxlFont => {
      if (idx === undefined || idx < 0 || idx >= fonts.length) {
        return { faceName: 'Arial', height: 9, bold: false, italic: false, underline: false, strikeout: false };
      }
      const f = fonts[idx];
      return {
        faceName: f.getAttribute('faceName') || 'Arial',
        height: Number(f.getAttribute('height') || '9') || 9,
        bold: f.getAttribute('bold') === 'true',
        italic: f.getAttribute('italic') === 'true',
        underline: f.getAttribute('underline') === 'true',
        strikeout: f.getAttribute('strikeout') === 'true',
      };
    };

    for (let r = norm.r1; r <= norm.r2; r++) {
      for (let c = norm.c1; c <= norm.c2; c++) {
        const inner = findOrCreateCellInner(doc, root, r, c);
        const curFmtRaw = getChildText(inner, 'f');
        const curFmt = curFmtRaw !== undefined && curFmtRaw !== '' ? Number(curFmtRaw) : undefined;
        let finalPatch: MxlFormatPatch = { ...patch };
        if (fontPatch) {
          let curFontIdx: number | undefined;
          if (curFmt !== undefined && curFmt >= 1 && curFmt <= formats.length) {
            const fRaw = getChildText(formats[curFmt - 1], 'font');
            if (fRaw !== undefined && fRaw !== '') curFontIdx = Number(fRaw);
          }
          const mergedFont: MxlFont = { ...readFontAt(curFontIdx), ...fontPatch };
          finalPatch.font = ensureFont(doc, root, mergedFont);
        }
        const nextFmt = ensureFormat(doc, root, curFmt, finalPatch);
        setChildText(doc, root, inner, 'f', String(nextFmt));
      }
    }
  });
}

export function applyRangeBorders(
  xmlText: string,
  range: MxlCellRange,
  preset: MxlBorderPreset,
  lineStyle = 'Solid',
  lineWidth = 1
): string {
  const norm = normalizeRange(range.r1, range.c1, range.r2, range.c2);
  return mutateXml(xmlText, (doc, root) => {
    const noneLineIdx = preset === 'none' ? ensureLine(doc, root, 'None', 0) : null;
    const lineIdx = preset === 'none' ? noneLineIdx : ensureLine(doc, root, lineStyle, lineWidth);

    // Helper to clear a single border side on an existing cell (expanding <border> if needed)
    const clearNeighborSide = (
      nr: number,
      nc: number,
      side: 'topBorder' | 'bottomBorder' | 'leftBorder' | 'rightBorder'
    ) => {
      if (nr < 0 || nc < 0) return;
      const rowItem = getChildren(root, 'rowsItem').find((ri) => Number(getChildText(ri, 'index')) === nr);
      const rowEl = rowItem ? getChild(rowItem, 'row') : undefined;
      if (!rowEl) return;
      const cellItem = parseRowCells(rowEl).find((it) => it.col === nc);
      if (!cellItem) return;
      const fRaw = getChildText(cellItem.inner, 'f');
      const curFmt = fRaw !== undefined && fRaw !== '' ? Number(fRaw) : undefined;
      if (!curFmt) return;
      const formats = getChildren(root, 'format');
      const fmtEl = curFmt >= 1 && curFmt <= formats.length ? formats[curFmt - 1] : undefined;
      if (!fmtEl) return;
      const entries = readFormatEntries(fmtEl);
      const hasSide = entries.has(side) || entries.has('border');
      if (!hasSide) return;
      const patch: MxlFormatPatch = { [side]: noneLineIdx };
      const nextFmt = ensureFormat(doc, root, curFmt, patch);
      setChildText(doc, root, cellItem.inner, 'f', String(nextFmt));
    };

    for (let r = norm.r1; r <= norm.r2; r++) {
      for (let c = norm.c1; c <= norm.c2; c++) {
        const inner = findOrCreateCellInner(doc, root, r, c);
        const curFmtRaw = getChildText(inner, 'f');
        const curFmt = curFmtRaw !== undefined && curFmtRaw !== '' ? Number(curFmtRaw) : undefined;

        let patch: MxlFormatPatch = {};
        if (preset === 'none') {
          // Use explicit None line so inherited row/col/default borders are overridden!
          patch = {
            border: noneLineIdx,
            leftBorder: noneLineIdx,
            rightBorder: noneLineIdx,
            topBorder: noneLineIdx,
            bottomBorder: noneLineIdx,
          };
        } else if (preset === 'all') {
          patch = {
            border: lineIdx,
            leftBorder: null,
            rightBorder: null,
            topBorder: null,
            bottomBorder: null,
          };
        } else if (preset === 'outer') {
          if (r === norm.r1) patch.topBorder = lineIdx;
          if (r === norm.r2) patch.bottomBorder = lineIdx;
          if (c === norm.c1) patch.leftBorder = lineIdx;
          if (c === norm.c2) patch.rightBorder = lineIdx;
          if (Object.keys(patch).length === 0) continue;
        } else if (preset === 'top') {
          if (r !== norm.r1) continue;
          patch.topBorder = lineIdx;
        } else if (preset === 'bottom') {
          if (r !== norm.r2) continue;
          patch.bottomBorder = lineIdx;
        } else if (preset === 'left') {
          if (c !== norm.c1) continue;
          patch.leftBorder = lineIdx;
        } else if (preset === 'right') {
          if (c !== norm.c2) continue;
          patch.rightBorder = lineIdx;
        }

        const nextFmt = ensureFormat(doc, root, curFmt, patch);
        setChildText(doc, root, inner, 'f', String(nextFmt));
      }
    }

    // When clearing borders, also clear touching shared borders on immediate neighbors
    if (preset === 'none') {
      for (let c = norm.c1; c <= norm.c2; c++) {
        clearNeighborSide(norm.r1 - 1, c, 'bottomBorder');
        clearNeighborSide(norm.r2 + 1, c, 'topBorder');
      }
      for (let r = norm.r1; r <= norm.r2; r++) {
        clearNeighborSide(r, norm.c1 - 1, 'rightBorder');
        clearNeighborSide(r, norm.c2 + 1, 'leftBorder');
      }
    }
  });
}

// --- Drawings (Lines, Signature labels, Pictures) ---

export function updateDrawing(
  xmlText: string,
  drawingId: string,
  patch: {
    text?: string;
    drawingHaveTopBorder?: boolean;
    drawingHaveBottomBorder?: boolean;
    drawingHaveLeftBorder?: boolean;
    drawingHaveRightBorder?: boolean;
  }
): string {
  return mutateXml(xmlText, (doc, root) => {
    const dEl = getChildren(root, 'drawing').find((el) => (getChildText(el, 'id')?.trim() || '') === drawingId);
    if (!dEl) return;

    if (patch.text !== undefined) {
      removeChildByName(dEl, 'text');
      if (patch.text) {
        const textEl = createEl(doc, root, 'text');
        const item = doc.createElementNS(NS_V8, 'v8:item');
        const lang = doc.createElementNS(NS_V8, 'v8:lang');
        lang.textContent = 'ru';
        const content = doc.createElementNS(NS_V8, 'v8:content');
        content.textContent = patch.text;
        item.appendChild(lang);
        item.appendChild(content);
        textEl.appendChild(item);
        dEl.appendChild(textEl);
      }
    }

    const fmtPatch: MxlFormatPatch = {};
    if (patch.drawingHaveTopBorder !== undefined) fmtPatch.drawingHaveTopBorder = patch.drawingHaveTopBorder;
    if (patch.drawingHaveBottomBorder !== undefined) fmtPatch.drawingHaveBottomBorder = patch.drawingHaveBottomBorder;
    if (patch.drawingHaveLeftBorder !== undefined) fmtPatch.drawingHaveLeftBorder = patch.drawingHaveLeftBorder;
    if (patch.drawingHaveRightBorder !== undefined) fmtPatch.drawingHaveRightBorder = patch.drawingHaveRightBorder;

    if (Object.keys(fmtPatch).length > 0) {
      const curFmtRaw = getChildText(dEl, 'formatIndex');
      const curFmt = curFmtRaw !== undefined && curFmtRaw !== '' ? Number(curFmtRaw) : undefined;
      const nextFmt = ensureFormat(doc, root, curFmt, fmtPatch);
      setChildText(doc, root, dEl, 'formatIndex', String(nextFmt));
    }
  });
}

export function deleteDrawing(xmlText: string, drawingId: string): string {
  return mutateXml(xmlText, (_doc, root) => {
    for (const dEl of getChildren(root, 'drawing')) {
      if ((getChildText(dEl, 'id')?.trim() || '') === drawingId) {
        root.removeChild(dEl);
      }
    }
  });
}

// --- Merge & Unmerge ---

export function mergeRange(xmlText: string, range: MxlCellRange): string {
  const norm = normalizeRange(range.r1, range.c1, range.r2, range.c2);
  if (norm.r1 === norm.r2 && norm.c1 === norm.c2) return xmlText;
  return mutateXml(xmlText, (doc, root) => {
    // Check if anchor row uses custom columnsID
    let rowColsId = '';
    for (const ri of getChildren(root, 'rowsItem')) {
      if (Number(getChildText(ri, 'index')) === norm.r1) {
        rowColsId = getChild(ri, 'row') ? getChildText(getChild(ri, 'row')!, 'columnsID')?.trim() || '' : '';
        break;
      }
    }

    // Remove overlapping merges
    for (const mEl of getChildren(root, 'merge')) {
      const mr = Number(getChildText(mEl, 'r'));
      const mc = Number(getChildText(mEl, 'c'));
      const mw = Number(getChildText(mEl, 'w') ?? '0') || 0;
      const mh = Number(getChildText(mEl, 'h') ?? '0') || 0;
      const mColsId = getChildText(mEl, 'columnsID')?.trim() || '';
      if (mColsId !== rowColsId) continue;
      const overlaps =
        mr <= norm.r2 && mr + mh >= norm.r1 && mc <= norm.c2 && mc + mw >= norm.c1;
      if (overlaps) root.removeChild(mEl);
    }

    const mEl = createEl(doc, root, 'merge');
    setChildText(doc, root, mEl, 'r', String(norm.r1));
    setChildText(doc, root, mEl, 'c', String(norm.c1));
    if (norm.c2 > norm.c1) setChildText(doc, root, mEl, 'w', String(norm.c2 - norm.c1));
    if (norm.r2 > norm.r1) setChildText(doc, root, mEl, 'h', String(norm.r2 - norm.r1));
    if (rowColsId) setChildText(doc, root, mEl, 'columnsID', rowColsId);

    insertAfterLast(root, 'merge', mEl, ['namedItem', 'line', 'font', 'format']);
  });
}

export function unmergeRange(xmlText: string, range: MxlCellRange): string {
  const norm = normalizeRange(range.r1, range.c1, range.r2, range.c2);
  return mutateXml(xmlText, (_doc, root) => {
    for (const mEl of getChildren(root, 'merge')) {
      const mr = Number(getChildText(mEl, 'r'));
      const mc = Number(getChildText(mEl, 'c'));
      const mw = Number(getChildText(mEl, 'w') ?? '0') || 0;
      const mh = Number(getChildText(mEl, 'h') ?? '0') || 0;
      const overlaps =
        mr <= norm.r2 && mr + mh >= norm.r1 && mc <= norm.c2 && mc + mw >= norm.c1;
      if (overlaps) root.removeChild(mEl);
    }
  });
}

// --- Row & Column structural operations ---

export function insertRow(xmlText: string, atRow: number): string {
  const idx = Math.max(0, atRow);
  return mutateXml(xmlText, (doc, root) => {
    let maxRow = idx;
    for (const ri of getChildren(root, 'rowsItem')) {
      const r = Number(getChildText(ri, 'index'));
      if (Number.isFinite(r)) {
        if (r >= idx) {
          setChildText(doc, root, ri, 'index', String(r + 1));
          maxRow = Math.max(maxRow, r + 1);
        } else {
          maxRow = Math.max(maxRow, r);
        }
      }
    }
    for (const mEl of getChildren(root, 'merge')) {
      const mr = Number(getChildText(mEl, 'r'));
      const mh = Number(getChildText(mEl, 'h') ?? '0') || 0;
      if (mr >= idx) {
        setChildText(doc, root, mEl, 'r', String(mr + 1));
      } else if (mr < idx && mr + mh >= idx) {
        setChildText(doc, root, mEl, 'h', String(mh + 1));
      }
    }
    for (const ni of getChildren(root, 'namedItem')) {
      const area = getChild(ni, 'area');
      if (!area) continue;
      const bR = Number(getChildText(area, 'beginRow') ?? '-1');
      const eR = Number(getChildText(area, 'endRow') ?? '-1');
      if (bR >= 0 && bR >= idx) setChildText(doc, root, area, 'beginRow', String(bR + 1));
      if (eR >= 0 && eR >= idx) setChildText(doc, root, area, 'endRow', String(eR + 1));
    }
    for (const dEl of getChildren(root, 'drawing')) {
      const bR = Number(getChildText(dEl, 'beginRow') ?? '-1');
      const eR = Number(getChildText(dEl, 'endRow') ?? '-1');
      if (bR >= 0 && bR >= idx) setChildText(doc, root, dEl, 'beginRow', String(bR + 1));
      if (eR >= 0 && eR >= idx) setChildText(doc, root, dEl, 'endRow', String(eR + 1));
    }
    const prevH = Number(getChildText(root, 'height') ?? '0') || 0;
    updateHeightTags(doc, root, Math.max(prevH + 1, maxRow + 1), true);
  });
}

export function deleteRow(xmlText: string, atRow: number): string {
  const idx = Math.max(0, atRow);
  return mutateXml(xmlText, (doc, root) => {
    for (const ri of getChildren(root, 'rowsItem')) {
      const r = Number(getChildText(ri, 'index'));
      if (r === idx) {
        root.removeChild(ri);
      } else if (r > idx) {
        setChildText(doc, root, ri, 'index', String(r - 1));
      }
    }
    for (const mEl of getChildren(root, 'merge')) {
      const mr = Number(getChildText(mEl, 'r'));
      const mh = Number(getChildText(mEl, 'h') ?? '0') || 0;
      if (mr === idx && mh === 0) {
        root.removeChild(mEl);
      } else if (mr > idx) {
        setChildText(doc, root, mEl, 'r', String(mr - 1));
      } else if (mr <= idx && mr + mh >= idx) {
        const nextH = mh - 1;
        if (nextH <= 0) removeChildByName(mEl, 'h');
        else setChildText(doc, root, mEl, 'h', String(nextH));
      }
    }
    for (const ni of getChildren(root, 'namedItem')) {
      const area = getChild(ni, 'area');
      if (!area) continue;
      const bR = Number(getChildText(area, 'beginRow') ?? '-1');
      const eR = Number(getChildText(area, 'endRow') ?? '-1');
      if (bR === idx && eR === idx) {
        root.removeChild(ni);
        continue;
      }
      if (bR > idx) setChildText(doc, root, area, 'beginRow', String(bR - 1));
      if (eR >= idx) setChildText(doc, root, area, 'endRow', String(Math.max(bR >= 0 ? (bR > idx ? bR - 1 : bR) : 0, eR - 1)));
    }
    for (const dEl of getChildren(root, 'drawing')) {
      const bR = Number(getChildText(dEl, 'beginRow') ?? '-1');
      const eR = Number(getChildText(dEl, 'endRow') ?? '-1');
      if (bR > idx) setChildText(doc, root, dEl, 'beginRow', String(bR - 1));
      if (eR > idx) setChildText(doc, root, dEl, 'endRow', String(eR - 1));
      else if (eR === idx && bR < idx) setChildText(doc, root, dEl, 'endRow', String(Math.max(0, eR - 1)));
    }
    const prevH = Number(getChildText(root, 'height') ?? '1') || 1;
    updateHeightTags(doc, root, Math.max(1, prevH - 1), true);
  });
}

export function insertColumn(xmlText: string, atCol: number): string {
  const idx = Math.max(0, atCol);
  return mutateXml(xmlText, (doc, root) => {
    const colsEl = ensureMainColumnsEl(doc, root);
    const curSize = Number(getChildText(colsEl, 'size') ?? '1') || 1;
    setChildText(doc, root, colsEl, 'size', String(Math.max(curSize + 1, idx + 1)));
    for (const ci of getChildren(colsEl, 'columnsItem')) {
      const c = Number(getChildText(ci, 'index'));
      if (Number.isFinite(c) && c >= idx) {
        setChildText(doc, root, ci, 'index', String(c + 1));
      }
    }
    for (const ri of getChildren(root, 'rowsItem')) {
      const rowEl = getChild(ri, 'row');
      if (!rowEl) continue;
      normalizeRowCellIndices(doc, root, rowEl);
      for (const item of parseRowCells(rowEl)) {
        if (item.col >= idx) {
          setChildText(doc, root, item.wrapper, 'i', String(item.col + 1));
        }
      }
    }
    for (const mEl of getChildren(root, 'merge')) {
      const mc = Number(getChildText(mEl, 'c'));
      const mw = Number(getChildText(mEl, 'w') ?? '0') || 0;
      if (mc >= idx) {
        setChildText(doc, root, mEl, 'c', String(mc + 1));
      } else if (mc < idx && mc + mw >= idx) {
        setChildText(doc, root, mEl, 'w', String(mw + 1));
      }
    }
    for (const ni of getChildren(root, 'namedItem')) {
      const area = getChild(ni, 'area');
      if (!area) continue;
      const bC = Number(getChildText(area, 'beginColumn') ?? '-1');
      const eC = Number(getChildText(area, 'endColumn') ?? '-1');
      if (bC >= 0 && bC >= idx) setChildText(doc, root, area, 'beginColumn', String(bC + 1));
      if (eC >= 0 && eC >= idx) setChildText(doc, root, area, 'endColumn', String(eC + 1));
    }
    for (const dEl of getChildren(root, 'drawing')) {
      const bC = Number(getChildText(dEl, 'beginColumn') ?? '-1');
      const eC = Number(getChildText(dEl, 'endColumn') ?? '-1');
      if (bC >= 0 && bC >= idx) setChildText(doc, root, dEl, 'beginColumn', String(bC + 1));
      if (eC >= 0 && eC >= idx) setChildText(doc, root, dEl, 'endColumn', String(eC + 1));
    }
  });
}

export function deleteColumn(xmlText: string, atCol: number): string {
  const idx = Math.max(0, atCol);
  return mutateXml(xmlText, (doc, root) => {
    const colsEl = ensureMainColumnsEl(doc, root);
    const curSize = Number(getChildText(colsEl, 'size') ?? '1') || 1;
    setChildText(doc, root, colsEl, 'size', String(Math.max(1, curSize - 1)));
    for (const ci of getChildren(colsEl, 'columnsItem')) {
      const c = Number(getChildText(ci, 'index'));
      if (c === idx) colsEl.removeChild(ci);
      else if (c > idx) setChildText(doc, root, ci, 'index', String(c - 1));
    }
    for (const ri of getChildren(root, 'rowsItem')) {
      const rowEl = getChild(ri, 'row');
      if (!rowEl) continue;
      normalizeRowCellIndices(doc, root, rowEl);
      for (const item of parseRowCells(rowEl)) {
        if (item.col === idx) rowEl.removeChild(item.wrapper);
        else if (item.col > idx) setChildText(doc, root, item.wrapper, 'i', String(item.col - 1));
      }
    }
    for (const mEl of getChildren(root, 'merge')) {
      const mc = Number(getChildText(mEl, 'c'));
      const mw = Number(getChildText(mEl, 'w') ?? '0') || 0;
      if (mc === idx && mw === 0) {
        root.removeChild(mEl);
      } else if (mc > idx) {
        setChildText(doc, root, mEl, 'c', String(mc - 1));
      } else if (mc <= idx && mc + mw >= idx) {
        const nextW = mw - 1;
        if (nextW <= 0) removeChildByName(mEl, 'w');
        else setChildText(doc, root, mEl, 'w', String(nextW));
      }
    }
    for (const ni of getChildren(root, 'namedItem')) {
      const area = getChild(ni, 'area');
      if (!area) continue;
      const bC = Number(getChildText(area, 'beginColumn') ?? '-1');
      const eC = Number(getChildText(area, 'endColumn') ?? '-1');
      if (bC === idx && eC === idx) {
        root.removeChild(ni);
        continue;
      }
      if (bC > idx) setChildText(doc, root, area, 'beginColumn', String(bC - 1));
      if (eC >= idx) setChildText(doc, root, area, 'endColumn', String(Math.max(bC >= 0 ? (bC > idx ? bC - 1 : bC) : 0, eC - 1)));
    }
    for (const dEl of getChildren(root, 'drawing')) {
      const bC = Number(getChildText(dEl, 'beginColumn') ?? '-1');
      const eC = Number(getChildText(dEl, 'endColumn') ?? '-1');
      if (bC > idx) setChildText(doc, root, dEl, 'beginColumn', String(bC - 1));
      if (eC > idx) setChildText(doc, root, dEl, 'endColumn', String(eC - 1));
      else if (eC === idx && bC < idx) setChildText(doc, root, dEl, 'endColumn', String(Math.max(0, eC - 1)));
    }
  });
}

// --- Column width & Row height ---

export function setColumnWidth(xmlText: string, colIndex: number, widthPx: number): string {
  const cIdx = Math.max(0, colIndex);
  const raw1cWidth = Math.max(16, Math.min(440, Math.round(widthPx / 0.95)));
  return mutateXml(xmlText, (doc, root) => {
    const colsEl = ensureMainColumnsEl(doc, root);
    ensureColumnCount(doc, root, cIdx + 1);
    const items = getChildren(colsEl, 'columnsItem');
    let targetItem: Element | undefined;
    let insertBeforeEl: Element | null = null;
    for (const ci of items) {
      const i = Number(getChildText(ci, 'index'));
      if (i === cIdx) {
        targetItem = ci;
        break;
      }
      if (i > cIdx && !insertBeforeEl) insertBeforeEl = ci;
    }
    if (!targetItem) {
      targetItem = createEl(doc, root, 'columnsItem');
      setChildText(doc, root, targetItem, 'index', String(cIdx));
      const colEl = createEl(doc, root, 'column');
      targetItem.appendChild(colEl);
      if (insertBeforeEl) colsEl.insertBefore(targetItem, insertBeforeEl);
      else colsEl.appendChild(targetItem);
    }
    let colEl = getChild(targetItem, 'column');
    if (!colEl) {
      colEl = createEl(doc, root, 'column');
      targetItem.appendChild(colEl);
    }
    const curFmtRaw = getChildText(colEl, 'formatIndex');
    const curFmt = curFmtRaw !== undefined && curFmtRaw !== '' ? Number(curFmtRaw) : undefined;
    const nextFmt = ensureFormat(doc, root, curFmt, { width: raw1cWidth });
    setChildText(doc, root, colEl, 'formatIndex', String(nextFmt));
  });
}

export function setRowHeight(xmlText: string, rowIndex: number, heightPx: number | null): string {
  const rIdx = Math.max(0, rowIndex);
  const raw1cHeight = heightPx && heightPx > 0 ? Math.max(48, Math.min(500, Math.round(heightPx * 3.5))) : null;
  return mutateXml(xmlText, (doc, root) => {
    const rowEl = findOrCreateRowEl(doc, root, rIdx);
    const curFmtRaw = getChildText(rowEl, 'formatIndex');
    const curFmt = curFmtRaw !== undefined && curFmtRaw !== '' ? Number(curFmtRaw) : undefined;
    const nextFmt = ensureFormat(doc, root, curFmt, { height: raw1cHeight });
    setChildText(doc, root, rowEl, 'formatIndex', String(nextFmt));
  });
}

// --- Named Areas (Области) ---

export function upsertNamedArea(
  xmlText: string,
  name: string,
  type: 'Rows' | 'Columns' | 'Rectangle',
  range: MxlCellRange
): string {
  const cleanName = name.trim();
  if (!cleanName) return xmlText;
  const norm = normalizeRange(range.r1, range.c1, range.r2, range.c2);
  return mutateXml(xmlText, (doc, root) => {
    let existing = getChildren(root, 'namedItem').find(
      (ni) => (getChildText(ni, 'name')?.trim() || '').toLowerCase() === cleanName.toLowerCase()
    );
    if (!existing) {
      existing = createEl(doc, root, 'namedItem');
      existing.setAttributeNS(NS_XSI, 'xsi:type', 'NamedItemCells');
      insertAfterLast(root, 'namedItem', existing, ['line', 'font', 'format']);
    }
    setChildText(doc, root, existing, 'name', cleanName);
    let area = getChild(existing, 'area');
    if (!area) {
      area = createEl(doc, root, 'area');
      existing.appendChild(area);
    }
    setChildText(doc, root, area, 'type', type);
    setChildText(doc, root, area, 'beginRow', type === 'Columns' ? '-1' : String(norm.r1));
    setChildText(doc, root, area, 'endRow', type === 'Columns' ? '-1' : String(norm.r2));
    setChildText(doc, root, area, 'beginColumn', type === 'Rows' ? '-1' : String(norm.c1));
    setChildText(doc, root, area, 'endColumn', type === 'Rows' ? '-1' : String(norm.c2));
  });
}

export function deleteNamedArea(xmlText: string, name: string): string {
  const cleanName = name.trim().toLowerCase();
  if (!cleanName) return xmlText;
  return mutateXml(xmlText, (_doc, root) => {
    for (const ni of getChildren(root, 'namedItem')) {
      if ((getChildText(ni, 'name')?.trim() || '').toLowerCase() === cleanName) {
        root.removeChild(ni);
      }
    }
  });
}
