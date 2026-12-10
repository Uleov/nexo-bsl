export interface QueryTable {
  id: string;
  /** e.g. "Документ.ЗаказКлиента" or "РегистрНакопления.КА_ОстаткиНаСкладе.Остатки" or "ВТ_Товары" */
  sourcePath: string;
  /** Virtual table arguments inside (...), e.g. "&Дата, Склад = &Склад" */
  virtualParams: string;
  /** Alias after КАК, e.g. "ЗаказКлиента" */
  alias: string;
  isTempTable?: boolean;
}

export interface QueryField {
  id: string;
  /** e.g. "КА_ОстаткиНаСкладеОстатки.Номенклатура" or "СУММА(Т.Сумма)" */
  expression: string;
  /** Alias after КАК (empty means no explicit КАК) */
  alias: string;
}

export type QueryJoinType = 'ЛЕВОЕ' | 'ПРАВОЕ' | 'ВНУТРЕННЕЕ' | 'ПОЛНОЕ';

export interface QueryJoin {
  id: string;
  joinType: QueryJoinType;
  leftAlias: string;
  rightAlias: string;
  /** Full ПО condition, e.g. "Т1.Номенклатура = Т2.Ссылка" */
  condition: string;
}

export type QueryAggregateFunc =
  | 'СУММА'
  | 'КОЛИЧЕСТВО'
  | 'КОЛИЧЕСТВО РАЗЛИЧНЫХ'
  | 'МАКСИМУМ'
  | 'МИНИМУМ'
  | 'СРЕДНЕЕ';

export interface QueryGroupAggregate {
  id: string;
  expression: string;
  func: QueryAggregateFunc;
  alias: string;
}

export interface QueryCondition {
  id: string;
  logicalOp: 'И' | 'ИЛИ';
  custom: boolean;
  field: string;
  operator: string;
  value: string;
  rawExpression: string;
}

export interface QueryOrderItem {
  id: string;
  expression: string;
  direction: 'ВОЗР' | 'УБЫВ';
}

export interface QueryTotalAggregate {
  id: string;
  expression: string;
  func: QueryAggregateFunc;
  alias: string;
}

export interface QueryBatchModel {
  id: string;
  batchType: 'SELECT' | 'DROP_TEMP';
  dropTableName: string;
  distinct: boolean;
  topN: string;
  allowed: boolean;
  forUpdate: boolean;
  autoOrder: boolean;
  tempTableName: string;
  indexBy: string[];
  tables: QueryTable[];
  fields: QueryField[];
  joins: QueryJoin[];
  groupBy: string[];
  aggregates: QueryGroupAggregate[];
  conditions: QueryCondition[];
  orderBy: QueryOrderItem[];
  totalsGeneral: boolean;
  totalsAggregates: QueryTotalAggregate[];
  totalsBy: string[];
}

export interface QueryDocumentModel {
  batches: QueryBatchModel[];
}

export interface ExtractedQueryLiteral {
  found: boolean;
  looksLikeQuery: boolean;
  queryText: string;
  startLine: number;
  startCol: number;
  endLine: number;
  endCol: number;
  indent: string;
  isQueryTextAssignment: boolean;
}

let uidSeq = 1;
export function nextQueryUid(prefix = 'q'): string {
  uidSeq += 1;
  return `${prefix}_${uidSeq}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createEmptyBatch(): QueryBatchModel {
  return {
    id: nextQueryUid('batch'),
    batchType: 'SELECT',
    dropTableName: '',
    distinct: false,
    topN: '',
    allowed: false,
    forUpdate: false,
    autoOrder: false,
    tempTableName: '',
    indexBy: [],
    tables: [],
    fields: [],
    joins: [],
    groupBy: [],
    aggregates: [],
    conditions: [],
    orderBy: [],
    totalsGeneral: false,
    totalsAggregates: [],
    totalsBy: [],
  };
}

export function createEmptyDocument(): QueryDocumentModel {
  return { batches: [createEmptyBatch()] };
}

export function defaultAliasForSource(sourcePath: string, existingAliases: string[]): string {
  const parts = sourcePath.split('.').filter(Boolean);
  let base =
    parts.length >= 3
      ? parts.slice(1).join('')
      : parts.length === 2
        ? parts[1]
        : parts[0] || 'Таблица';
  base = base.replace(/[^А-Яа-яЁёA-Za-z0-9_]/g, '');
  if (!base || /^[0-9]/.test(base)) base = `Т_${base || 'Таблица'}`;
  const lowerSet = new Set(existingAliases.map((a) => a.toLowerCase()));
  if (!lowerSet.has(base.toLowerCase())) return base;
  let i = 1;
  while (lowerSet.has(`${base}${i}`.toLowerCase())) i += 1;
  return `${base}${i}`;
}

export function defaultAliasForField(expression: string): string {
  const clean = expression.trim();
  const dotIdx = clean.lastIndexOf('.');
  if (dotIdx !== -1 && /^[А-Яа-яЁёA-Za-z0-9_.]+$/.test(clean)) {
    return clean.slice(dotIdx + 1);
  }
  const inner = clean.match(/\(([^()]+)\)/);
  if (inner) {
    const innerExpr = inner[1].replace(/^РАЗЛИЧНЫЕ\s+/i, '').trim();
    const d = innerExpr.lastIndexOf('.');
    if (d !== -1) return innerExpr.slice(d + 1);
  }
  return '';
}

/**
 * Splits text by delimiter regex/char only at parenthesis depth 0 and outside single/double quotes.
 */
function splitTopLevel(input: string, sepChar: string): string[] {
  const result: string[] = [];
  let depth = 0;
  let inQuote: '"' | "'" | null = null;
  let start = 0;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inQuote) {
      if (ch === inQuote) {
        if (input[i + 1] === inQuote) {
          i += 1;
        } else {
          inQuote = null;
        }
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      continue;
    }
    if (ch === '(') depth += 1;
    else if (ch === ')' && depth > 0) depth -= 1;
    else if (depth === 0 && ch === sepChar) {
      result.push(input.slice(start, i));
      start = i + 1;
    }
  }
  result.push(input.slice(start));
  return result;
}

function stripSqlComments(sql: string): string {
  const lines = sql.split(/\r?\n/);
  const cleaned: string[] = [];
  for (const line of lines) {
    let inQuote: '"' | "'" | null = null;
    let cutAt = line.length;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (inQuote) {
        if (ch === inQuote) {
          if (line[i + 1] === inQuote) i += 1;
          else inQuote = null;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        inQuote = ch;
        continue;
      }
      if (ch === '/' && line[i + 1] === '/') {
        cutAt = i;
        break;
      }
    }
    cleaned.push(line.slice(0, cutAt));
  }
  return cleaned.join('\n');
}

interface TopToken {
  text: string;
  upper: string;
  start: number;
  end: number;
}

function tokenizeTopLevelWords(src: string): TopToken[] {
  const tokens: TopToken[] = [];
  let depth = 0;
  let inQuote: '"' | "'" | null = null;
  const wordRe = /[А-Яа-яЁёA-Za-z0-9_]/;

  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (inQuote) {
      if (ch === inQuote) {
        if (src[i + 1] === inQuote) i += 2;
        else {
          inQuote = null;
          i += 1;
        }
      } else {
        i += 1;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      i += 1;
      continue;
    }
    if (ch === '(') {
      depth += 1;
      i += 1;
      continue;
    }
    if (ch === ')') {
      if (depth > 0) depth -= 1;
      i += 1;
      continue;
    }
    if (depth === 0 && wordRe.test(ch)) {
      const start = i;
      while (i < src.length && wordRe.test(src[i])) i += 1;
      const text = src.slice(start, i);
      tokens.push({ text, upper: text.toUpperCase(), start, end: i });
      continue;
    }
    i += 1;
  }
  return tokens;
}

type ClauseKind =
  | 'SELECT'
  | 'INTO'
  | 'FROM'
  | 'WHERE'
  | 'GROUP_BY'
  | 'HAVING'
  | 'ORDER_BY'
  | 'TOTALS'
  | 'AUTOORDER'
  | 'FOR_UPDATE'
  | 'INDEX_BY';

function extractClauses(batchText: string): Partial<Record<ClauseKind, string>> {
  const tokens = tokenizeTopLevelWords(batchText);
  const markers: { kind: ClauseKind; start: number; bodyStart: number }[] = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const u = tokens[i].upper;
    const next = tokens[i + 1]?.upper ?? '';
    const next2 = tokens[i + 2]?.upper ?? '';

    if (u === 'ВЫБРАТЬ' || u === 'SELECT') {
      markers.push({ kind: 'SELECT', start: tokens[i].start, bodyStart: tokens[i].end });
    } else if (u === 'ПОМЕСТИТЬ' || u === 'INTO') {
      markers.push({ kind: 'INTO', start: tokens[i].start, bodyStart: tokens[i].end });
    } else if (u === 'ИЗ' || u === 'FROM') {
      markers.push({ kind: 'FROM', start: tokens[i].start, bodyStart: tokens[i].end });
    } else if (u === 'ГДЕ' || u === 'WHERE') {
      markers.push({ kind: 'WHERE', start: tokens[i].start, bodyStart: tokens[i].end });
    } else if ((u === 'СГРУППИРОВАТЬ' && next === 'ПО') || (u === 'GROUP' && next === 'BY')) {
      markers.push({ kind: 'GROUP_BY', start: tokens[i].start, bodyStart: tokens[i + 1].end });
      i += 1;
    } else if (u === 'ИМЕЮЩИЕ' || u === 'HAVING') {
      markers.push({ kind: 'HAVING', start: tokens[i].start, bodyStart: tokens[i].end });
    } else if ((u === 'УПОРЯДОЧИТЬ' && next === 'ПО') || (u === 'ORDER' && next === 'BY')) {
      markers.push({ kind: 'ORDER_BY', start: tokens[i].start, bodyStart: tokens[i + 1].end });
      i += 1;
    } else if (u === 'ИТОГИ' || u === 'TOTALS') {
      markers.push({ kind: 'TOTALS', start: tokens[i].start, bodyStart: tokens[i].end });
    } else if (u === 'АВТОУПОРЯДОЧИВАНИЕ' || u === 'AUTOORDER') {
      markers.push({ kind: 'AUTOORDER', start: tokens[i].start, bodyStart: tokens[i].end });
    } else if ((u === 'ДЛЯ' && next === 'ИЗМЕНЕНИЯ') || (u === 'FOR' && next === 'UPDATE')) {
      markers.push({ kind: 'FOR_UPDATE', start: tokens[i].start, bodyStart: tokens[i + 1].end });
      i += 1;
    } else if (
      (u === 'ИНДЕКСИРОВАТЬ' && next === 'ПО') ||
      (u === 'INDEX' && next === 'BY')
    ) {
      markers.push({ kind: 'INDEX_BY', start: tokens[i].start, bodyStart: tokens[i + 1].end });
      i += 1;
    } else if (u === 'УПОРЯДОЧИТЬ' && next === 'ПО' && next2 === '') {
      // handled above
    }
  }

  const out: Partial<Record<ClauseKind, string>> = {};
  for (let i = 0; i < markers.length; i += 1) {
    const cur = markers[i];
    const end = i + 1 < markers.length ? markers[i + 1].start : batchText.length;
    out[cur.kind] = batchText.slice(cur.bodyStart, end).trim();
  }
  return out;
}

function parseFieldAndAlias(exprRaw: string): { expression: string; alias: string } {
  const s = exprRaw.trim();
  const tokens = tokenizeTopLevelWords(s);
  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    if (tokens[i].upper === 'КАК' || tokens[i].upper === 'AS') {
      const expr = s.slice(0, tokens[i].start).trim();
      const alias = s.slice(tokens[i].end).trim();
      if (expr && alias) return { expression: expr, alias };
    }
  }
  return { expression: s, alias: '' };
}

function parseTableRef(raw: string): QueryTable {
  const { expression, alias } = parseFieldAndAlias(raw);
  let sourcePath = expression.trim();
  let virtualParams = '';

  // Detect virtual table parentheses: e.g. РегистрНакопления.ОстаткиНаСкладе.Остатки(&Дата, Склад = &Склад)
  const parenStart = sourcePath.indexOf('(');
  if (parenStart > 0 && sourcePath.endsWith(')')) {
    virtualParams = sourcePath.slice(parenStart + 1, -1).trim();
    sourcePath = sourcePath.slice(0, parenStart).trim();
  }

  const isTempTable = !sourcePath.includes('.') && !sourcePath.startsWith('(');
  const finalAlias = alias || defaultAliasForSource(sourcePath, []);

  return {
    id: nextQueryUid('tbl'),
    sourcePath,
    virtualParams,
    alias: finalAlias,
    isTempTable,
  };
}

function parseFromClause(fromText: string): { tables: QueryTable[]; joins: QueryJoin[] } {
  const tables: QueryTable[] = [];
  const joins: QueryJoin[] = [];
  if (!fromText.trim()) return { tables, joins };

  // Find top-level JOIN keywords in FROM clause
  const tokens = tokenizeTopLevelWords(fromText);
  const joinMarks: {
    start: number;
    end: number;
    joinType: QueryJoinType;
  }[] = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const u = tokens[i].upper;
    const u1 = tokens[i + 1]?.upper ?? '';
    const u2 = tokens[i + 2]?.upper ?? '';

    if (
      (u === 'ЛЕВОЕ' || u === 'LEFT') &&
      ((u1 === 'СОЕДИНЕНИЕ' || u1 === 'JOIN') ||
        ((u1 === 'ВНЕШНЕЕ' || u1 === 'OUTER') && (u2 === 'СОЕДИНЕНИЕ' || u2 === 'JOIN')))
    ) {
      const endTok = u1 === 'ВНЕШНЕЕ' || u1 === 'OUTER' ? tokens[i + 2] : tokens[i + 1];
      joinMarks.push({ start: tokens[i].start, end: endTok.end, joinType: 'ЛЕВОЕ' });
      i += u1 === 'ВНЕШНЕЕ' || u1 === 'OUTER' ? 2 : 1;
    } else if (
      (u === 'ПРАВОЕ' || u === 'RIGHT') &&
      ((u1 === 'СОЕДИНЕНИЕ' || u1 === 'JOIN') ||
        ((u1 === 'ВНЕШНЕЕ' || u1 === 'OUTER') && (u2 === 'СОЕДИНЕНИЕ' || u2 === 'JOIN')))
    ) {
      const endTok = u1 === 'ВНЕШНЕЕ' || u1 === 'OUTER' ? tokens[i + 2] : tokens[i + 1];
      joinMarks.push({ start: tokens[i].start, end: endTok.end, joinType: 'ПРАВОЕ' });
      i += u1 === 'ВНЕШНЕЕ' || u1 === 'OUTER' ? 2 : 1;
    } else if (
      (u === 'ВНУТРЕННЕЕ' || u === 'INNER') &&
      (u1 === 'СОЕДИНЕНИЕ' || u1 === 'JOIN')
    ) {
      joinMarks.push({ start: tokens[i].start, end: tokens[i + 1].end, joinType: 'ВНУТРЕННЕЕ' });
      i += 1;
    } else if (
      (u === 'ПОЛНОЕ' || u === 'FULL') &&
      ((u1 === 'СОЕДИНЕНИЕ' || u1 === 'JOIN') ||
        ((u1 === 'ВНЕШНЕЕ' || u1 === 'OUTER') && (u2 === 'СОЕДИНЕНИЕ' || u2 === 'JOIN')))
    ) {
      const endTok = u1 === 'ВНЕШНЕЕ' || u1 === 'OUTER' ? tokens[i + 2] : tokens[i + 1];
      joinMarks.push({ start: tokens[i].start, end: endTok.end, joinType: 'ПОЛНОЕ' });
      i += u1 === 'ВНЕШНЕЕ' || u1 === 'OUTER' ? 2 : 1;
    } else if (u === 'СОЕДИНЕНИЕ' || u === 'JOIN') {
      joinMarks.push({ start: tokens[i].start, end: tokens[i].end, joinType: 'ВНУТРЕННЕЕ' });
    }
  }

  const firstChunk = joinMarks.length > 0 ? fromText.slice(0, joinMarks[0].start).trim() : fromText.trim();
  for (const part of splitTopLevel(firstChunk, ',')) {
    const clean = part.trim();
    if (clean) tables.push(parseTableRef(clean));
  }

  for (let idx = 0; idx < joinMarks.length; idx += 1) {
    const jm = joinMarks[idx];
    const segEnd = idx + 1 < joinMarks.length ? joinMarks[idx + 1].start : fromText.length;
    const seg = fromText.slice(jm.end, segEnd).trim();
    const segTokens = tokenizeTopLevelWords(seg);
    const onTok = segTokens.find((t) => t.upper === 'ПО' || t.upper === 'ON');
    const tablePart = onTok ? seg.slice(0, onTok.start).trim() : seg;
    const condPart = onTok ? seg.slice(onTok.end).trim() : '';

    const rightTbl = parseTableRef(tablePart);
    tables.push(rightTbl);

    // Infer leftAlias from condition if possible, else first table
    let leftAlias = tables[0]?.alias ?? '';
    if (condPart) {
      const refMatches = condPart.match(/([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\./g) ?? [];
      for (const rm of refMatches) {
        const cand = rm.slice(0, -1);
        if (cand.toLowerCase() !== rightTbl.alias.toLowerCase()) {
          const found = tables.find((t) => t.alias.toLowerCase() === cand.toLowerCase());
          if (found) {
            leftAlias = found.alias;
            break;
          }
        }
      }
    }

    joins.push({
      id: nextQueryUid('join'),
      joinType: jm.joinType,
      leftAlias,
      rightAlias: rightTbl.alias,
      condition: condPart,
    });
  }

  return { tables, joins };
}

function detectAggregateFunc(expr: string): { func: QueryAggregateFunc; innerExpr: string } | null {
  const m = expr.trim().match(/^(СУММА|SUM|КОЛИЧЕСТВО|COUNT|МАКСИМУМ|MAX|МИНИМУМ|MIN|СРЕДНЕЕ|AVG)\s*\(([\s\S]+)\)$/i);
  if (!m) return null;
  const rawFn = m[1].toUpperCase();
  let inner = m[2].trim();
  let func: QueryAggregateFunc = 'СУММА';
  if (rawFn === 'СУММА' || rawFn === 'SUM') func = 'СУММА';
  else if (rawFn === 'КОЛИЧЕСТВО' || rawFn === 'COUNT') {
    if (/^(РАЗЛИЧНЫЕ|DISTINCT)\s+/i.test(inner)) {
      func = 'КОЛИЧЕСТВО РАЗЛИЧНЫХ';
      inner = inner.replace(/^(РАЗЛИЧНЫЕ|DISTINCT)\s+/i, '').trim();
    } else {
      func = 'КОЛИЧЕСТВО';
    }
  } else if (rawFn === 'МАКСИМУМ' || rawFn === 'MAX') func = 'МАКСИМУМ';
  else if (rawFn === 'МИНИМУМ' || rawFn === 'MIN') func = 'МИНИМУМ';
  else if (rawFn === 'СРЕДНЕЕ' || rawFn === 'AVG') func = 'СРЕДНЕЕ';
  return { func, innerExpr: inner };
}

function parseWhereConditions(whereText: string): QueryCondition[] {
  if (!whereText.trim()) return [];
  const tokens = tokenizeTopLevelWords(whereText);
  const cuts: { start: number; end: number; op: 'И' | 'ИЛИ' }[] = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const u = tokens[i].upper;
    if (u === 'И' || u === 'AND') {
      // Avoid splitting BETWEEN a AND b
      const prevTokens = tokens.slice(Math.max(0, i - 4), i).map((t) => t.upper);
      if (prevTokens.includes('МЕЖДУ') || prevTokens.includes('BETWEEN')) continue;
      cuts.push({ start: tokens[i].start, end: tokens[i].end, op: 'И' });
    } else if (u === 'ИЛИ' || u === 'OR') {
      cuts.push({ start: tokens[i].start, end: tokens[i].end, op: 'ИЛИ' });
    }
  }

  const parts: { op: 'И' | 'ИЛИ'; raw: string }[] = [];
  let pos = 0;
  let curOp: 'И' | 'ИЛИ' = 'И';
  for (const c of cuts) {
    parts.push({ op: curOp, raw: whereText.slice(pos, c.start).trim() });
    curOp = c.op;
    pos = c.end;
  }
  parts.push({ op: curOp, raw: whereText.slice(pos).trim() });

  return parts
    .filter((p) => p.raw)
    .map((p) => {
      const raw = p.raw;
      // Try structured match: Field OP Value
      const nullMatch = raw.match(/^([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_.]*)\s+(ЕСТЬ\s+НЕ\s+NULL|ЕСТЬ\s+NULL|IS\s+NOT\s+NULL|IS\s+NULL)$/i);
      if (nullMatch) {
        const isNot = /НЕ|NOT/i.test(nullMatch[2]);
        return {
          id: nextQueryUid('cond'),
          logicalOp: p.op,
          custom: false,
          field: nullMatch[1],
          operator: isNot ? 'ЕСТЬ НЕ NULL' : 'ЕСТЬ NULL',
          value: '',
          rawExpression: raw,
        };
      }
      const binMatch = raw.match(
        /^([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_.]*)\s+(<>|>=|<=|=|>|<|В\s+ИЕРАРХИИ|НЕ\s+В|В|ПОДОБНО|МЕЖДУ|IN\s+HIERARCHY|NOT\s+IN|IN|LIKE|BETWEEN)\s+([\s\S]+)$/i
      );
      if (binMatch && !raw.startsWith('(')) {
        let op = binMatch[2].replace(/\s+/g, ' ').toUpperCase();
        if (op === 'IN HIERARCHY') op = 'В ИЕРАРХИИ';
        else if (op === 'NOT IN') op = 'НЕ В';
        else if (op === 'IN') op = 'В';
        else if (op === 'LIKE') op = 'ПОДОБНО';
        else if (op === 'BETWEEN') op = 'МЕЖДУ';
        return {
          id: nextQueryUid('cond'),
          logicalOp: p.op,
          custom: false,
          field: binMatch[1],
          operator: op,
          value: binMatch[3].trim(),
          rawExpression: raw,
        };
      }
      return {
        id: nextQueryUid('cond'),
        logicalOp: p.op,
        custom: true,
        field: '',
        operator: '=',
        value: '',
        rawExpression: raw,
      };
    });
}

function parseSingleBatch(rawBatch: string): QueryBatchModel {
  const batch = createEmptyBatch();
  const clean = stripSqlComments(rawBatch).trim();
  if (!clean) return batch;

  const dropMatch = clean.match(/^(?:УНИЧТОЖИТЬ|DROP)\s+([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)/i);
  if (dropMatch) {
    batch.batchType = 'DROP_TEMP';
    batch.dropTableName = dropMatch[1];
    return batch;
  }

  const clauses = extractClauses(clean);

  // SELECT modifiers + fields
  let selectBody = (clauses.SELECT ?? '').trim();
  let scanning = true;
  while (scanning) {
    scanning = false;
    const mAllowed = selectBody.match(/^(?:РАЗРЕШЕННЫЕ|ALLOWED)(?=$|[\s(;,])\s*/i);
    if (mAllowed) {
      batch.allowed = true;
      selectBody = selectBody.slice(mAllowed[0].length);
      scanning = true;
      continue;
    }
    const mDist = selectBody.match(/^(?:РАЗЛИЧНЫЕ|DISTINCT)(?=$|[\s(;,])\s*/i);
    if (mDist) {
      batch.distinct = true;
      selectBody = selectBody.slice(mDist[0].length);
      scanning = true;
      continue;
    }
    const mTop = selectBody.match(/^(?:ПЕРВЫЕ|TOP)\s+(\d+)(?=$|[\s(;,])\s*/i);
    if (mTop) {
      batch.topN = mTop[1];
      selectBody = selectBody.slice(mTop[0].length);
      scanning = true;
      continue;
    }
  }

  const parsedFields: QueryField[] = [];
  for (const part of splitTopLevel(selectBody, ',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const { expression, alias } = parseFieldAndAlias(trimmed);
    parsedFields.push({
      id: nextQueryUid('fld'),
      expression,
      alias,
    });
  }

  // INTO (ПОМЕСТИТЬ)
  if (clauses.INTO) {
    batch.tempTableName = clauses.INTO.split(/\s+/)[0] ?? '';
  }

  // FROM + JOINs
  if (clauses.FROM) {
    const { tables, joins } = parseFromClause(clauses.FROM);
    batch.tables = tables;
    batch.joins = joins;
  }

  // WHERE
  if (clauses.WHERE) {
    batch.conditions = parseWhereConditions(clauses.WHERE);
  }

  // GROUP BY
  if (clauses.GROUP_BY) {
    batch.groupBy = splitTopLevel(clauses.GROUP_BY, ',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  // Separate aggregate fields if GROUP BY exists or aggregates are explicitly used
  if (batch.groupBy.length > 0) {
    const nonAgg: QueryField[] = [];
    for (const f of parsedFields) {
      const agg = detectAggregateFunc(f.expression);
      if (agg) {
        batch.aggregates.push({
          id: nextQueryUid('agg'),
          expression: agg.innerExpr,
          func: agg.func,
          alias: f.alias,
        });
      } else {
        nonAgg.push(f);
      }
    }
    batch.fields = nonAgg;
  } else {
    batch.fields = parsedFields;
  }

  // ORDER BY
  if (clauses.ORDER_BY) {
    batch.orderBy = splitTopLevel(clauses.ORDER_BY, ',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((item) => {
        const descMatch = item.match(/^([\s\S]+?)\s+(УБЫВ|DESC)$/i);
        if (descMatch) {
          return {
            id: nextQueryUid('ord'),
            expression: descMatch[1].trim(),
            direction: 'УБЫВ' as const,
          };
        }
        const ascMatch = item.match(/^([\s\S]+?)\s+(ВОЗР|ASC)$/i);
        return {
          id: nextQueryUid('ord'),
          expression: (ascMatch ? ascMatch[1] : item).trim(),
          direction: 'ВОЗР' as const,
        };
      });
  }

  // TOTALS (ИТОГИ ... ПО ...)
  if (clauses.TOTALS) {
    const tTokens = tokenizeTopLevelWords(clauses.TOTALS);
    const byTok = tTokens.find((t) => t.upper === 'ПО' || t.upper === 'BY');
    const aggPart = byTok ? clauses.TOTALS.slice(0, byTok.start).trim() : clauses.TOTALS.trim();
    const byPart = byTok ? clauses.TOTALS.slice(byTok.end).trim() : '';

    for (const part of splitTopLevel(aggPart, ',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const { expression, alias } = parseFieldAndAlias(trimmed);
      const agg = detectAggregateFunc(expression);
      if (agg) {
        batch.totalsAggregates.push({
          id: nextQueryUid('tot'),
          expression: agg.innerExpr,
          func: agg.func,
          alias,
        });
      }
    }
    for (const part of splitTopLevel(byPart, ',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      if (/^(ОБЩИЕ|OVERALL)$/i.test(trimmed)) {
        batch.totalsGeneral = true;
      } else {
        batch.totalsBy.push(trimmed);
      }
    }
  }

  // AUTOORDER / FOR UPDATE / INDEX BY
  if (clauses.AUTOORDER !== undefined) batch.autoOrder = true;
  if (clauses.FOR_UPDATE !== undefined) batch.forUpdate = true;
  if (clauses.INDEX_BY) {
    batch.indexBy = splitTopLevel(clauses.INDEX_BY, ',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  return batch;
}

export function parse1CQuery(queryText: string): QueryDocumentModel {
  const clean = stripSqlComments(queryText).trim();
  if (!clean) return createEmptyDocument();
  const rawBatches = splitTopLevel(clean, ';')
    .map((s) => s.trim())
    .filter(Boolean);
  if (rawBatches.length === 0) return createEmptyDocument();
  return {
    batches: rawBatches.map(parseSingleBatch),
  };
}

function formatAggregateExpr(func: QueryAggregateFunc, innerExpr: string): string {
  if (func === 'КОЛИЧЕСТВО РАЗЛИЧНЫХ') return `КОЛИЧЕСТВО(РАЗЛИЧНЫЕ ${innerExpr})`;
  return `${func}(${innerExpr})`;
}

export function generateBatchQuery(batch: QueryBatchModel): string {
  if (batch.batchType === 'DROP_TEMP') {
    const name = batch.dropTableName.trim() || 'ВТ_Таблица';
    return `УНИЧТОЖИТЬ ${name}`;
  }

  const lines: string[] = [];

  // SELECT header
  const headerMods: string[] = ['ВЫБРАТЬ'];
  if (batch.allowed) headerMods.push('РАЗРЕШЕННЫЕ');
  if (batch.distinct) headerMods.push('РАЗЛИЧНЫЕ');
  if (batch.topN.trim() && /^\d+$/.test(batch.topN.trim())) {
    headerMods.push(`ПЕРВЫЕ ${batch.topN.trim()}`);
  }
  lines.push(headerMods.join(' '));

  // Fields + aggregates
  const selectLines: string[] = [];
  for (const f of batch.fields) {
    const expr = f.expression.trim();
    if (!expr) continue;
    const alias = f.alias.trim();
    const defAlias = defaultAliasForField(expr);
    if (alias && alias !== defAlias) {
      selectLines.push(`\t${expr} КАК ${alias}`);
    } else if (alias) {
      selectLines.push(`\t${expr} КАК ${alias}`);
    } else {
      selectLines.push(`\t${expr}`);
    }
  }
  for (const agg of batch.aggregates) {
    const expr = agg.expression.trim();
    if (!expr) continue;
    const formatted = formatAggregateExpr(agg.func, expr);
    const alias = agg.alias.trim() || defaultAliasForField(expr);
    selectLines.push(alias ? `\t${formatted} КАК ${alias}` : `\t${formatted}`);
  }

  if (selectLines.length === 0) {
    if (batch.tables.length > 0) {
      selectLines.push(`\t${batch.tables[0].alias}.*`);
    } else {
      selectLines.push('\t1 КАК Поле1');
    }
  }
  for (let i = 0; i < selectLines.length; i += 1) {
    lines.push(selectLines[i] + (i < selectLines.length - 1 ? ',' : ''));
  }

  // ПОМЕСТИТЬ
  if (batch.tempTableName.trim()) {
    lines.push(`ПОМЕСТИТЬ ${batch.tempTableName.trim()}`);
  }

  // ИЗ + СОЕДИНЕНИЕ
  if (batch.tables.length > 0) {
    lines.push('ИЗ');
    const formatTbl = (t: QueryTable) => {
      const vp = t.virtualParams.trim();
      const src = vp ? `${t.sourcePath}(${vp})` : t.sourcePath;
      return t.alias.trim() ? `${src} КАК ${t.alias.trim()}` : src;
    };

    const joinedAliases = new Set(batch.joins.map((j) => j.rightAlias.toLowerCase()));
    const baseTables = batch.tables.filter(
      (t, idx) => idx === 0 || !joinedAliases.has(t.alias.toLowerCase())
    );
    const tblByAlias = new Map(batch.tables.map((t) => [t.alias.toLowerCase(), t]));

    for (let i = 0; i < baseTables.length; i += 1) {
      const suffix = i < baseTables.length - 1 ? ',' : '';
      lines.push(`\t${formatTbl(baseTables[i])}${suffix}`);
    }

    for (const j of batch.joins) {
      const rightTbl = tblByAlias.get(j.rightAlias.toLowerCase());
      if (!rightTbl) continue;
      lines.push(`\t\t${j.joinType} СОЕДИНЕНИЕ ${formatTbl(rightTbl)}`);
      lines.push(`\t\tПО ${j.condition.trim() || 'ИСТИНА'}`);
    }
  }

  // ГДЕ
  const activeConds = batch.conditions.filter((c) =>
    c.custom ? Boolean(c.rawExpression.trim()) : Boolean(c.field.trim())
  );
  if (activeConds.length > 0) {
    lines.push('ГДЕ');
    activeConds.forEach((c, idx) => {
      let expr = '';
      if (c.custom) {
        expr = c.rawExpression.trim();
      } else if (c.operator === 'ЕСТЬ NULL' || c.operator === 'ЕСТЬ НЕ NULL') {
        expr = `${c.field.trim()} ${c.operator}`;
      } else {
        expr = `${c.field.trim()} ${c.operator} ${c.value.trim() || '&Параметр'}`;
      }
      const prefix = idx === 0 ? '\t' : `\t${c.logicalOp} `;
      lines.push(`${prefix}${expr}`);
    });
  }

  // СГРУППИРОВАТЬ ПО
  const groups = batch.groupBy.map((g) => g.trim()).filter(Boolean);
  if (groups.length > 0) {
    lines.push('СГРУППИРОВАТЬ ПО');
    groups.forEach((g, idx) => {
      lines.push(`\t${g}${idx < groups.length - 1 ? ',' : ''}`);
    });
  }

  // УПОРЯДОЧИТЬ ПО
  const orders = batch.orderBy.filter((o) => o.expression.trim());
  if (orders.length > 0) {
    lines.push('УПОРЯДОЧИТЬ ПО');
    orders.forEach((o, idx) => {
      const dir = o.direction === 'УБЫВ' ? ' УБЫВ' : '';
      lines.push(`\t${o.expression.trim()}${dir}${idx < orders.length - 1 ? ',' : ''}`);
    });
  }

  // ИТОГИ
  const totAggs = batch.totalsAggregates.filter((a) => a.expression.trim());
  const totBy = batch.totalsBy.map((x) => x.trim()).filter(Boolean);
  if (totAggs.length > 0 || batch.totalsGeneral || totBy.length > 0) {
    lines.push('ИТОГИ');
    totAggs.forEach((a, idx) => {
      const formatted = formatAggregateExpr(a.func, a.expression.trim());
      const alias = a.alias.trim();
      lines.push(`\t${formatted}${alias ? ` КАК ${alias}` : ''}${idx < totAggs.length - 1 ? ',' : ''}`);
    });
    const byList = [...(batch.totalsGeneral ? ['ОБЩИЕ'] : []), ...totBy];
    if (byList.length > 0) {
      lines.push('ПО');
      byList.forEach((b, idx) => {
        lines.push(`\t${b}${idx < byList.length - 1 ? ',' : ''}`);
      });
    }
  }

  if (batch.autoOrder) {
    lines.push('АВТОУПОРЯДОЧИВАНИЕ');
  }
  if (batch.forUpdate) {
    lines.push('ДЛЯ ИЗМЕНЕНИЯ');
  }

  const idxFields = batch.indexBy.map((f) => f.trim()).filter(Boolean);
  if (idxFields.length > 0 && batch.tempTableName.trim()) {
    lines.push('ИНДЕКСИРОВАТЬ ПО');
    idxFields.forEach((f, idx) => {
      lines.push(`\t${f}${idx < idxFields.length - 1 ? ',' : ''}`);
    });
  }

  return lines.join('\n');
}

export function generate1CQuery(model: QueryDocumentModel): string {
  if (!model.batches || model.batches.length === 0) return '';
  return model.batches
    .map(generateBatchQuery)
    .join('\n;\n\n////////////////////////////////////////////////////////////////////////////////\n');
}

export function extractQueryParameters(queryText: string): string[] {
  const clean = stripSqlComments(queryText);
  const params: string[] = [];
  const seen = new Set<string>();
  let inQuote: '"' | "'" | null = null;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuote) {
      if (ch === inQuote) {
        if (clean[i + 1] === inQuote) i += 1;
        else inQuote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      continue;
    }
    if (ch === '&') {
      const rest = clean.slice(i + 1);
      const m = rest.match(/^([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)/);
      if (m) {
        const name = m[1];
        const low = name.toLowerCase();
        if (!seen.has(low)) {
          seen.add(low);
          params.push(name);
        }
        i += name.length;
      }
    }
  }
  return params;
}

export function formatQueryBslLiteral(queryText: string, indent: string): string {
  const normalized = queryText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  return lines
    .map((line, idx) => {
      const escaped = line.replace(/"/g, '""');
      const open = idx === 0 ? '"' : `${indent}|`;
      const close = idx === lines.length - 1 ? '"' : '';
      return `${open}${escaped}${close}`;
    })
    .join('\n');
}

export function generateQueryWithResultProcessing(queryText: string, indent: string): string {
  const params = extractQueryParameters(queryText);
  const literal = formatQueryBslLiteral(queryText, `${indent}\t`);
  const hasTotals = /(?:^|\s)(?:ИТОГИ|TOTALS)(?=$|[\s(;,])/i.test(stripSqlComments(queryText));

  const out: string[] = [];
  out.push(`${indent}Запрос = Новый Запрос;`);
  out.push(`${indent}Запрос.Текст =`);
  out.push(`${indent}\t${literal};`);
  out.push('');

  if (params.length > 0) {
    for (const p of params) {
      out.push(`${indent}Запрос.УстановитьПараметр("${p}", ${p});`);
    }
    out.push('');
  }

  out.push(`${indent}РезультатЗапроса = Запрос.Выполнить();`);
  out.push('');

  if (hasTotals) {
    out.push(`${indent}ВыборкаДетальныеЗаписи = РезультатЗапроса.Выбрать(ОбходРезультатаЗапроса.ПоГруппировкам);`);
  } else {
    out.push(`${indent}ВыборкаДетальныеЗаписи = РезультатЗапроса.Выбрать();`);
  }
  out.push('');
  out.push(`${indent}Пока ВыборкаДетальныеЗаписи.Следующий() Цикл`);
  out.push(`${indent}\t// Вставить обработку выборки ВыборкаДетальныеЗаписи`);
  out.push(`${indent}КонецЦикла;`);

  return out.join('\n');
}

/**
 * Scans BSL code to check whether the cursor (1-based lineNumber & column) is inside a 1C string literal
 * (single-line or multiline with `|`). If so, returns its exact Monaco range and unescaped query text.
 */
export function extractQueryAtCursor(
  code: string,
  lineNumber: number,
  column = 1
): ExtractedQueryLiteral {
  const empty: ExtractedQueryLiteral = {
    found: false,
    looksLikeQuery: false,
    queryText: '',
    startLine: lineNumber,
    startCol: column,
    endLine: lineNumber,
    endCol: column,
    indent: '',
    isQueryTextAssignment: false,
  };

  const lines = code.replace(/\r\n/g, '\n').split('\n');
  let inString = false;
  let strStartLine = 0;
  let strStartCol = 0;
  let bufLines: string[] = [];
  let curBuf = '';

  const finishString = (endLine: number, endCol: number): ExtractedQueryLiteral | null => {
    bufLines.push(curBuf);
    const inside =
      (lineNumber > strStartLine && lineNumber < endLine) ||
      (lineNumber === strStartLine && lineNumber === endLine && column >= strStartCol && column <= endCol) ||
      (lineNumber === strStartLine && lineNumber < endLine && column >= strStartCol) ||
      (lineNumber === endLine && lineNumber > strStartLine && column <= endCol);

    if (!inside) return null;

    const queryText = bufLines.join('\n');
    const firstLineText = lines[strStartLine - 1] ?? '';
    const indentMatch = firstLineText.match(/^(\s*)/);
    const indent = indentMatch ? indentMatch[1] : '';
    const beforeQuote = firstLineText.slice(0, Math.max(0, strStartCol - 1));
    const prevLineText = strStartLine > 1 ? lines[strStartLine - 2] ?? '' : '';
    const isQueryTextAssignment =
      /\.Текст\s*=\s*$/i.test(beforeQuote) ||
      /\.Текст\s*=\s*$/i.test(prevLineText.trim()) ||
      /ТекстЗапроса\s*=\s*$/i.test(beforeQuote);
    const looksLikeQuery =
      /(?:^|\s)(?:ВЫБРАТЬ|SELECT|УНИЧТОЖИТЬ|DROP)(?=$|[\s(;,])/i.test(stripSqlComments(queryText)) ||
      isQueryTextAssignment;

    return {
      found: true,
      looksLikeQuery,
      queryText,
      startLine: strStartLine,
      startCol: strStartCol,
      endLine,
      endCol,
      indent,
      isQueryTextAssignment,
    };
  };

  for (let li = 0; li < lines.length; li += 1) {
    const line = lines[li];
    const ln = li + 1;
    let ci = 0;

    if (inString) {
      // Skip leading whitespace and `|` continuation marker
      const trimmedLead = line.match(/^(\s*)\|/);
      if (trimmedLead) {
        ci = trimmedLead[0].length;
        curBuf = '';
      } else if (/^\s*\/\//.test(line)) {
        // Comment line inside multiline string in 1C is allowed before `|`
        bufLines.push(line.trim());
        continue;
      } else {
        // Unterminated string
        inString = false;
        bufLines = [];
        curBuf = '';
        continue;
      }
    }

    while (ci < line.length) {
      const ch = line[ci];
      if (!inString) {
        if (ch === '/' && line[ci + 1] === '/') {
          break; // line comment
        }
        if (ch === '"') {
          inString = true;
          strStartLine = ln;
          strStartCol = ci + 1; // 1-based inclusive
          bufLines = [];
          curBuf = '';
          ci += 1;
          continue;
        }
        ci += 1;
      } else {
        if (ch === '"') {
          if (line[ci + 1] === '"') {
            curBuf += '"';
            ci += 2;
            continue;
          }
          // Closing quote!
          const hit = finishString(ln, ci + 2); // 1-based exclusive endCol
          if (hit) return hit;
          inString = false;
          bufLines = [];
          curBuf = '';
          ci += 1;
          continue;
        }
        curBuf += ch;
        ci += 1;
      }
    }

    if (inString) {
      bufLines.push(curBuf);
      curBuf = '';
    }
  }

  // Fallback: if cursor is on `Запрос.Текст =` line and the string starts on the very next line
  const curLineStr = lines[lineNumber - 1] ?? '';
  if (/\.Текст\s*=\s*$/i.test(curLineStr.trim()) && lineNumber < lines.length) {
    const nextLine = lines[lineNumber] ?? '';
    const qIdx = nextLine.indexOf('"');
    if (qIdx !== -1) {
      return extractQueryAtCursor(code, lineNumber + 1, qIdx + 2);
    }
  }

  return empty;
}
