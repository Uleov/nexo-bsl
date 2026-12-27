// NexoLint — ultra-fast native TypeScript BSL (1C:Enterprise) static analyzer & Quick-Fix engine.
// Runs in <2ms per module without Java/JVM overhead. Shared by live Monaco editor and project-wide checks.

export interface NexoLintFixEdit {
  startLine: number; // 1-based
  startColumn: number; // 1-based
  endLine: number; // 1-based
  endColumn: number; // 1-based
  newText: string;
}

export interface NexoLintFix {
  title: string;
  isPreferred?: boolean;
  edits: NexoLintFixEdit[];
}

export interface NexoLintDiagnostic {
  code: string;
  source: 'NexoLint';
  line: number;
  column: number;
  endLine: number;
  endColumn: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
  fixes?: NexoLintFix[];
}

export interface NexoLintMethodInfo {
  name: string;
  nameLower: string;
  kind: 'procedure' | 'function';
  isAsync: boolean;
  isExport: boolean;
  directive: string;
  line: number;
  headerEndLine: number;
  endLine: number;
  params: { name: string; nameLower: string; hasDefault: boolean; byVal: boolean; line: number; col: number }[];
  minArgs: number;
  maxArgs: number;
  paramsRaw: string;
}

export interface NexoLintRegionInfo {
  name: string;
  line: number;
  endLine?: number;
}

export interface NexoLintResult {
  diagnostics: NexoLintDiagnostic[];
  methods: NexoLintMethodInfo[];
  regions: NexoLintRegionInfo[];
  moduleVars: { name: string; line: number; isExport: boolean; directive?: string }[];
  elapsedMs: number;
}

type TokenKind =
  | 'word'
  | 'number'
  | 'string'
  | 'date'
  | 'op'
  | 'punct'
  | 'directive'
  | 'preproc'
  | 'label';

interface Token {
  kind: TokenKind;
  text: string;
  lower: string;
  line: number; // 1-based
  col: number; // 1-based
  endCol: number; // 1-based exclusive
}

const VALID_DIRECTIVES = [
  '&НаКлиенте',
  '&НаСервере',
  '&НаСервереБезКонтекста',
  '&НаКлиентеНаСервереБезКонтекста',
  '&НаКлиентеНаСервере',
  '&AtClient',
  '&AtServer',
  '&AtServerNoContext',
  '&AtClientAtServerNoContext',
  '&AtClientAtServer',
];

const VALID_EXTENSION_ANNOTATIONS = new Set([
  'перед',
  'после',
  'вместо',
  'изменениеиконтроль',
  'before',
  'after',
  'instead',
  'changeandvalidate',
]);

const VALID_PREPROC = new Set([
  '#область',
  '#конецобласти',
  '#если',
  '#иначеесли',
  '#иначе',
  '#конецесли',
  '#вставка',
  '#конецвставки',
  '#удаление',
  '#конецудаления',
  '#использовать',
  '#region',
  '#endregion',
  '#if',
  '#elsif',
  '#else',
  '#endif',
  '#insert',
  '#endinsert',
  '#delete',
  '#enddelete',
  '#use',
]);

const ALL_BSL_KEYWORDS_CANONICAL = [
  'Процедура',
  'КонецПроцедуры',
  'Функция',
  'КонецФункции',
  'Если',
  'Тогда',
  'ИначеЕсли',
  'Иначе',
  'КонецЕсли',
  'Для',
  'Каждого',
  'Из',
  'По',
  'Пока',
  'Цикл',
  'КонецЦикла',
  'Попытка',
  'Исключение',
  'КонецПопытки',
  'Возврат',
  'Продолжить',
  'Прервать',
  'Перем',
  'Знач',
  'Экспорт',
  'Новый',
  'ВызватьИсключение',
  'Выполнить',
  'Перейти',
  'И',
  'Или',
  'Не',
  'Истина',
  'Ложь',
  'Неопределено',
  'Асинх',
  'Ждать',
  'ДобавитьОбработчик',
  'УдалитьОбработчик',
  'Procedure',
  'EndProcedure',
  'Function',
  'EndFunction',
  'If',
  'Then',
  'ElsIf',
  'Else',
  'EndIf',
  'For',
  'Each',
  'In',
  'To',
  'While',
  'Do',
  'EndDo',
  'Try',
  'Except',
  'EndTry',
  'Return',
  'Continue',
  'Break',
  'Var',
  'Val',
  'Export',
  'New',
  'Raise',
  'Execute',
  'Goto',
  'And',
  'Or',
  'Not',
  'True',
  'False',
  'Undefined',
  'Async',
  'Await',
  'AddHandler',
  'RemoveHandler',
];

const KEYWORD_SET = new Set(ALL_BSL_KEYWORDS_CANONICAL.map((k) => k.toLowerCase()));

const STANDALONE_VALID = new Set([
  'возврат',
  'return',
  'иначе',
  'else',
  'исключение',
  'except',
  'продолжить',
  'continue',
  'прервать',
  'break',
  'попытка',
  'try',
  'конецесли',
  'endif',
  'конеццикла',
  'enddo',
  'конецпопытки',
  'endtry',
  'конецпроцедуры',
  'endprocedure',
  'конецфункции',
  'endfunction',
  'вызватьисключение',
  'raise',
]);

// Common 1C constructor types frequently called without "Новый" by mistake
const CONSTRUCTOR_TYPES = new Set([
  'структура',
  'structure',
  'соответствие',
  'map',
  'массив',
  'array',
  'таблицазначений',
  'valuetable',
  'списокзначений',
  'valuelist',
  'деревозначений',
  'valuetree',
  'запрос',
  'query',
  'табличныйдокумент',
  'spreadsheetdocument',
  'файл',
  'file',
  'уникальныйидентификатор',
  'uuid',
  'описаниетипов',
  'typedescription',
  'чтениеxml',
  'xmlreader',
  'записьxml',
  'xmlwriter',
  'чтениеjson',
  'jsonreader',
  'записьjson',
  'jsonwriter',
  'чтениетекста',
  'textreader',
  'записьтекста',
  'textwriter',
  'httpзапрос',
  'httprequest',
  'httpсоединение',
  'httpconnection',
  'построительотчета',
  'построительзапроса',
  'компоновщикмакетакомпоновкиданных',
  'процессоркомпоновкиданных',
  'пакетзапросов',
  'временнаятаблица',
  'менеджервременныхтаблиц',
  'хранилищезначения',
  'фиксированныймассив',
  'фиксированнаяструктура',
  'фиксированноесоответствие',
]);

const KNOWN_1C_EVENT_HANDLERS = new Set([
  'присозданиинасервере',
  'приоткрытии',
  'призакрытии',
  'передзакрытием',
  'передзаписью',
  'призаписи',
  'передзаписьюнасервере',
  'призаписинасервере',
  'послезаписинасервере',
  'послезаписи',
  'обработкапроведения',
  'обработкаудаленияпроведения',
  'обработкапроверкизаполнения',
  'обработказаполнения',
  'прикопировании',
  'передудалением',
  'обработкаполученияданныхвыбора',
  'обработкаполученияпредставления',
  'обработкаполученияполейпредставления',
  'обработкавыбора',
  'причтениинасервере',
  'приобновленииотображения',
  'обработкаоповещения',
  'обработканавигационнойссылки',
  'обработкавнешнегособытия',
  'приизменении',
  'началовыбора',
  'началовыбораизсписка',
  'очистка',
  'автоподбор',
  'приактивизациистроки',
  'выбор',
  'передначаломдобавления',
  'передначаломизменения',
  'передудалением',
  'приначалередактирования',
  'приокончанииредактирования',
  'послеудаления',
  'приполученииданныхнасервере',
  'выборзначения',
]);

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

function findClosestCandidate(word: string, candidates: string[], maxDist = 2): string | null {
  const low = word.toLowerCase();
  const len = low.length;
  if (len < 3) return null;
  const c0 = low[0];
  const c1 = low[1];
  const cLast = low[len - 1];
  let best: string | null = null;
  let bestDist = maxDist + 1;
  for (let idx = 0; idx < candidates.length; idx++) {
    const c = candidates[idx];
    const cLen = c.length;
    if (Math.abs(len - cLen) > maxDist) continue;
    const cl = c.toLowerCase();
    if (len < 4 && Math.abs(len - cLen) > 1) continue;
    // Fast pigeonhole filter: for edit distance <= 2 on len >= 4, at least one boundary char must match
    if (len >= 4 && cl[0] !== c0 && cl[1] !== c0 && cl[0] !== c1 && cl[cLen - 1] !== cLast) continue;
    const d = levenshtein(low, cl);
    if (d < bestDist) {
      bestDist = d;
      best = c;
      if (bestDist === 1) break;
    }
  }
  return bestDist <= maxDist ? best : null;
}

function isIdentStart(ch: string): boolean {
  return /[A-Za-zА-Яа-яЁё_]/.test(ch);
}

function isIdentPart(ch: string): boolean {
  return /[A-Za-zА-Яа-яЁё0-9_]/.test(ch);
}

function validateDateLiteral(rawDigits: string): boolean {
  const digits = rawDigits.replace(/[^0-9]/g, '');
  if (digits.length !== 8 && digits.length !== 14) return false;
  if (digits === '00010101' || digits === '00010101000000') return true;
  const year = Number(digits.slice(0, 4));
  const month = Number(digits.slice(4, 6));
  const day = Number(digits.slice(6, 8));
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  if (digits.length === 14) {
    const h = Number(digits.slice(8, 10));
    const m = Number(digits.slice(10, 12));
    const s = Number(digits.slice(12, 14));
    if (h > 23 || m > 59 || s > 59) return false;
  }
  return true;
}

function tokenizeLineList(
  lines: string[],
  report: (d: NexoLintDiagnostic) => void
): { lineTokens: Token[][]; lineStartsInString: boolean[]; lineEndsInString: boolean[] } {
  const lineTokens: Token[][] = [];
  const lineStartsInString: boolean[] = [];
  const lineEndsInString: boolean[] = [];

  let openQuote: { line: number; col: number } | null = null;

  const closeUnclosedString = (prevLineIdx: number) => {
    if (!openQuote) return;
    const prevLen = (lines[prevLineIdx] ?? '').length;
    report({
      code: 'NL001',
      source: 'NexoLint',
      line: openQuote.line,
      column: openQuote.col,
      endLine: openQuote.line,
      endColumn: Math.max(openQuote.col + 1, prevLen + 1),
      severity: 'error',
      message: 'Незакрытый строковый литерал',
      fixes: [
        {
          title: 'Закрыть строковый литерал (добавить ")',
          isPreferred: true,
          edits: [
            {
              startLine: openQuote.line,
              startColumn: (lines[openQuote.line - 1] ?? '').length + 1,
              endLine: openQuote.line,
              endColumn: (lines[openQuote.line - 1] ?? '').length + 1,
              newText: '"',
            },
          ],
        },
      ],
    });
    openQuote = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const raw = lines[i];
    const tokens: Token[] = [];
    lineStartsInString.push(Boolean(openQuote));

    // Check multiline string continuation rule in 1C: must start with |, blank, or // comment
    if (openQuote) {
      if (!/^\s*(?:\||$|\/\/)/.test(raw)) {
        closeUnclosedString(i - 1);
      }
    }

    let j = 0;
    const len = raw.length;
    while (j < len) {
      const ch = raw[j];

      if (openQuote) {
        if (j === 0 || raw.slice(0, j).trim() === '') {
          // Skip leading whitespace before | or //
          if (/\s/.test(ch)) {
            j++;
            continue;
          }
          if (ch === '/' && raw[j + 1] === '/') {
            // Comment line inside multiline string is valid in 1C
            break;
          }
          if (ch === '|') {
            j++;
            continue;
          }
        }
        if (ch === '"') {
          if (raw[j + 1] === '"') {
            j += 2;
            continue;
          }
          // String ends here!
          tokens.push({
            kind: 'string',
            text: '""',
            lower: '""',
            line: lineNum,
            col: j + 1,
            endCol: j + 2,
          });
          openQuote = null;
          j++;
          continue;
        }
        j++;
        continue;
      }

      if (/\s/.test(ch)) {
        j++;
        continue;
      }

      // Line comment
      if (ch === '/' && raw[j + 1] === '/') {
        break;
      }

      // String literal start
      if (ch === '"') {
        const startCol = j + 1;
        j++;
        let closed = false;
        while (j < len) {
          if (raw[j] === '"') {
            if (raw[j + 1] === '"') {
              j += 2;
              continue;
            }
            j++;
            closed = true;
            break;
          }
          j++;
        }
        if (closed) {
          const text = raw.slice(startCol - 1, j);
          tokens.push({
            kind: 'string',
            text,
            lower: text.toLowerCase(),
            line: lineNum,
            col: startCol,
            endCol: j + 1,
          });
        } else {
          openQuote = { line: lineNum, col: startCol };
          tokens.push({
            kind: 'string',
            text: raw.slice(startCol - 1),
            lower: raw.slice(startCol - 1).toLowerCase(),
            line: lineNum,
            col: startCol,
            endCol: len + 1,
          });
        }
        continue;
      }

      // Date literal '...'
      if (ch === "'") {
        const startCol = j + 1;
        j++;
        while (j < len && raw[j] !== "'") j++;
        if (j >= len) {
          report({
            code: 'NL002',
            source: 'NexoLint',
            line: lineNum,
            column: startCol,
            endLine: lineNum,
            endColumn: len + 1,
            severity: 'error',
            message: 'Незакрытый литерал даты (отсутствует закрывающая \')',
            fixes: [
              {
                title: "Закрыть литерал даты (добавить ')",
                isPreferred: true,
                edits: [{ startLine: lineNum, startColumn: len + 1, endLine: lineNum, endColumn: len + 1, newText: "'" }],
              },
            ],
          });
        } else {
          const inner = raw.slice(startCol, j);
          j++;
          if (!validateDateLiteral(inner)) {
            report({
              code: 'NL002',
              source: 'NexoLint',
              line: lineNum,
              column: startCol,
              endLine: lineNum,
              endColumn: j + 1,
              severity: 'error',
              message: `Некорректный литерал даты '${inner}' (ожидается формат ГГГГММДД или ГГГГММДДЧЧММСС)`,
            });
          }
          tokens.push({
            kind: 'date',
            text: `'${inner}'`,
            lower: `'${inner}'`,
            line: lineNum,
            col: startCol,
            endCol: j + 1,
          });
        }
        continue;
      }

      // Preprocessor #...
      if (ch === '#' && tokens.length === 0) {
        const startCol = j + 1;
        j++;
        while (j < len && isIdentPart(raw[j])) j++;
        const text = raw.slice(startCol - 1, j);
        tokens.push({
          kind: 'preproc',
          text,
          lower: text.toLowerCase(),
          line: lineNum,
          col: startCol,
          endCol: j + 1,
        });
        continue;
      }

      // Compilation directive / annotation &...
      if (ch === '&' && tokens.length === 0) {
        const startCol = j + 1;
        j++;
        while (j < len && isIdentPart(raw[j])) j++;
        const text = raw.slice(startCol - 1, j);
        tokens.push({
          kind: 'directive',
          text,
          lower: text.toLowerCase(),
          line: lineNum,
          col: startCol,
          endCol: j + 1,
        });
        continue;
      }

      // Label ~Name
      if (ch === '~') {
        const startCol = j + 1;
        j++;
        while (j < len && isIdentPart(raw[j])) j++;
        const text = raw.slice(startCol - 1, j);
        tokens.push({
          kind: 'label',
          text,
          lower: text.toLowerCase(),
          line: lineNum,
          col: startCol,
          endCol: j + 1,
        });
        continue;
      }

      // Number
      if (/[0-9]/.test(ch)) {
        const startCol = j + 1;
        let dotCount = 0;
        while (j < len && (/[0-9]/.test(raw[j]) || raw[j] === '.')) {
          if (raw[j] === '.') dotCount++;
          j++;
        }
        const text = raw.slice(startCol - 1, j);
        if (dotCount > 1) {
          report({
            code: 'NL007',
            source: 'NexoLint',
            line: lineNum,
            column: startCol,
            endLine: lineNum,
            endColumn: j + 1,
            severity: 'error',
            message: `Некорректный числовой литерал «${text}»`,
          });
        }
        tokens.push({
          kind: 'number',
          text,
          lower: text,
          line: lineNum,
          col: startCol,
          endCol: j + 1,
        });
        continue;
      }

      // Identifier / Keyword
      if (isIdentStart(ch)) {
        const startCol = j + 1;
        j++;
        while (j < len && isIdentPart(raw[j])) j++;
        const text = raw.slice(startCol - 1, j);
        tokens.push({
          kind: 'word',
          text,
          lower: text.toLowerCase(),
          line: lineNum,
          col: startCol,
          endCol: j + 1,
        });
        continue;
      }

      // C/JS-style mistake operators (==, !=, &&, ||)
      const two = raw.slice(j, j + 2);
      if (two === '==' || two === '!=' || two === '&&' || two === '||') {
        const startCol = j + 1;
        const replacement = two === '==' ? '=' : two === '!=' ? '<>' : two === '&&' ? 'И' : 'Или';
        report({
          code: 'NL007',
          source: 'NexoLint',
          line: lineNum,
          column: startCol,
          endLine: lineNum,
          endColumn: startCol + 2,
          severity: 'error',
          message: `Оператор «${two}» не поддерживается в языке 1С (используйте «${replacement}»)`,
          fixes: [
            {
              title: `Заменить «${two}» на «${replacement}»`,
              isPreferred: true,
              edits: [
                {
                  startLine: lineNum,
                  startColumn: startCol,
                  endLine: lineNum,
                  endColumn: startCol + 2,
                  newText: replacement,
                },
              ],
            },
          ],
        });
        tokens.push({ kind: 'op', text: replacement, lower: replacement.toLowerCase(), line: lineNum, col: startCol, endCol: startCol + 2 });
        j += 2;
        continue;
      }

      // Two-char valid operators
      if (two === '<>' || two === '<=' || two === '>=') {
        tokens.push({ kind: 'op', text: two, lower: two, line: lineNum, col: j + 1, endCol: j + 3 });
        j += 2;
        continue;
      }

      // Single-char operators & punctuation
      if ('=<>+-*/%'.includes(ch)) {
        tokens.push({ kind: 'op', text: ch, lower: ch, line: lineNum, col: j + 1, endCol: j + 2 });
        j++;
        continue;
      }

      if ('()[],;.:?'.includes(ch)) {
        tokens.push({ kind: 'punct', text: ch, lower: ch, line: lineNum, col: j + 1, endCol: j + 2 });
        j++;
        continue;
      }

      // Stray illegal character (e.g. $, @, `, ! alone)
      if (ch === '!') {
        report({
          code: 'NL007',
          source: 'NexoLint',
          line: lineNum,
          column: j + 1,
          endLine: lineNum,
          endColumn: j + 2,
          severity: 'error',
          message: 'Оператор «!» не поддерживается в 1С (используйте «Не »)',
          fixes: [
            {
              title: 'Заменить «!» на «Не »',
              isPreferred: true,
              edits: [{ startLine: lineNum, startColumn: j + 1, endLine: lineNum, endColumn: j + 2, newText: 'Не ' }],
            },
          ],
        });
      }
      j++;
    }

    lineTokens.push(tokens);
    lineEndsInString.push(Boolean(openQuote));
  }

  if (openQuote) {
    closeUnclosedString(lines.length - 1);
  }

  return { lineTokens, lineStartsInString, lineEndsInString };
}

function parseParamList(
  tokens: Token[]
): { name: string; nameLower: string; hasDefault: boolean; byVal: boolean; line: number; col: number }[] {
  const params: { name: string; nameLower: string; hasDefault: boolean; byVal: boolean; line: number; col: number }[] = [];
  let i = 0;
  while (i < tokens.length) {
    if (tokens[i].text === ',') {
      i++;
      continue;
    }
    let byVal = false;
    if (tokens[i].kind === 'word' && (tokens[i].lower === 'знач' || tokens[i].lower === 'val')) {
      byVal = true;
      i++;
    }
    if (i < tokens.length && tokens[i].kind === 'word') {
      const pTok = tokens[i];
      i++;
      let hasDefault = false;
      if (i < tokens.length && tokens[i].text === '=') {
        hasDefault = true;
        i++;
        // Skip default value expression until top-level comma
        let depth = 0;
        while (i < tokens.length) {
          if (tokens[i].text === '(' || tokens[i].text === '[') depth++;
          else if (tokens[i].text === ')' || tokens[i].text === ']') depth = Math.max(0, depth - 1);
          else if (tokens[i].text === ',' && depth === 0) break;
          i++;
        }
      }
      params.push({
        name: pTok.text,
        nameLower: pTok.lower,
        hasDefault,
        byVal,
        line: pTok.line,
        col: pTok.col,
      });
    } else {
      i++;
    }
  }
  return params;
}

const CONTINUATION_END_WORDS = new Set([
  'и', 'and', 'или', 'or', 'не', 'not', 'тогда', 'then', 'иначе', 'else', 'цикл', 'do',
  'попытка', 'try', 'исключение', 'except', 'экспорт', 'export', 'новый', 'new',
  'из', 'in', 'по', 'to', 'каждого', 'each', 'ждать', 'await', 'перейти', 'goto',
]);

const CONTINUATION_START_WORDS = new Set([
  'и', 'and', 'или', 'or', 'тогда', 'then', 'цикл', 'do', 'по', 'to', 'из', 'in', 'экспорт', 'export',
]);

const BLOCK_CLOSER_START_WORDS = new Set([
  'конецесли', 'endif', 'иначе', 'else', 'иначеесли', 'elsif',
  'конеццикла', 'enddo', 'исключение', 'except', 'конецпопытки', 'endtry',
  'конецпроцедуры', 'endprocedure', 'конецфункции', 'endfunction',
]);

const STATEMENT_START_WORDS = new Set([
  'если', 'if', 'для', 'for', 'пока', 'while', 'попытка', 'try',
  'возврат', 'return', 'продолжить', 'continue', 'прервать', 'break',
  'перем', 'var', 'вызватьисключение', 'raise', 'выполнить', 'execute',
  'перейти', 'goto', 'добавитьобработчик', 'addhandler', 'удалитьобработчик', 'removehandler',
  'ждать', 'await',
]);

const GLOBAL_1C_BUILTINS_CANONICAL = [
  // Extension interceptor built-in
  'ПродолжитьВызов', 'ProceedWithCall',
  // UI & Dialogs
  'Сообщить', 'Message', 'Предупреждение', 'DoMessageBox', 'Вопрос', 'DoQueryBox',
  'ПоказатьПредупреждение', 'ShowMessageBox', 'ПоказатьВопрос', 'ShowQueryBox',
  'ПоказатьЗначение', 'ShowValue', 'ПоказатьВводЧисла', 'ShowInputNumber',
  'ПоказатьВводСтроки', 'ShowInputString', 'ПоказатьВводДаты', 'ShowInputDate',
  'ПоказатьВводЗначения', 'ShowInputValue', 'ВвестиЧисло', 'InputNumber',
  'ВвестиСтроку', 'InputString', 'ВвестиДату', 'InputDate', 'ВвестиЗначение', 'InputValue',
  'ОткрытьФорму', 'OpenForm', 'ОткрытьФормуМодально', 'OpenFormModal', 'ПолучитьФорму', 'GetForm',
  'ОткрытьЗначение', 'OpenValue', 'Оповестить', 'Notify', 'ОповеститьОбИзменении', 'NotifyChanged',
  'ОчиститьСообщения', 'ClearMessages', 'Состояние', 'Status', 'Сигнал', 'Beep',
  'ОбработкаПрерыванияПользователя', 'UserInterruptProcessing', 'ВыполнитьОбработкуОповещения', 'ExecuteNotifyProcessing',
  // Types, Conversions, Checks
  'ЗначениеЗаполнено', 'ValueIsFilled', 'ТипЗнч', 'TypeOf', 'Тип', 'Type',
  'ПустаяСтрока', 'IsBlankString', 'Число', 'Number', 'Строка', 'String',
  'Булево', 'Boolean', 'Дата', 'Date', 'Формат', 'Format', 'Представление', 'Presentation',
  'XMLСтрока', 'XMLString', 'XMLЗначение', 'XMLValue', 'XMLТип', 'XMLType', 'XMLТипЗнч', 'XMLTypeOf',
  'ИзXMLТипа', 'FromXMLType', 'Вычислить', 'Eval', 'Выполнить', 'Execute',
  'КодСимвола', 'CharCode', 'Символ', 'Char', 'Обещание',
  // Strings
  'СтрДлина', 'StrLen', 'СокрЛ', 'TrimL', 'СокрП', 'TrimR', 'СокрЛП', 'TrimAll',
  'Лев', 'Left', 'Прав', 'Right', 'Сред', 'Mid', 'Найти', 'Find', 'СтрНайти', 'StrFind',
  'СтрЗаменить', 'StrReplace', 'СтрЧислоСтрок', 'StrLineCount', 'СтрПолучитьСтроку', 'StrGetLine',
  'СтрЧислоВхождений', 'StrOccurrenceCount', 'СтрРазделить', 'StrSplit', 'СтрСоединить', 'StrConcat',
  'СтрНачинаетсяС', 'StrStartsWith', 'СтрЗаканчиваетсяНа', 'StrEndsWith', 'СтрСравнить', 'StrCompare',
  'СтрШаблон', 'StrTemplate', 'ВРег', 'Upper', 'НРег', 'Lower', 'ТРег', 'Title',
  'НСтр', 'NStr', 'ЧислоПрописью', 'NumberInWords', 'ПредставлениеПериода', 'PeriodPresentation',
  // Math
  'Цел', 'Int', 'Окр', 'Round', 'Мин', 'Min', 'Макс', 'Max',
  'Sin', 'Cos', 'Tan', 'ASin', 'ACos', 'ATan', 'Exp', 'Log', 'Log10', 'Pow', 'Sqrt',
  // Dates & Time
  'ТекущаяДата', 'CurrentDate', 'ТекущаяДатаСеанса', 'CurrentSessionDate',
  'ТекущаяУниверсальнаяДата', 'CurrentUniversalDate', 'ТекущаяУниверсальнаяДатаВМиллисекундах', 'CurrentUniversalDateInMilliseconds',
  'Год', 'Year', 'Месяц', 'Month', 'День', 'Day', 'Час', 'Hour', 'Минута', 'Minute', 'Секунда', 'Second',
  'ДеньГода', 'DayOfYear', 'ДеньНедели', 'WeekDay', 'НеделяГода', 'WeekOfYear',
  'НачалоГода', 'BegOfYear', 'НачалоКвартала', 'BegOfQuarter', 'НачалоМесяца', 'BegOfMonth',
  'НачалоНедели', 'BegOfWeek', 'НачалоДня', 'BegOfDay', 'НачалоЧаса', 'BegOfHour', 'НачалоМинуты', 'BegOfMinute',
  'КонецГода', 'EndOfYear', 'КонецКвартала', 'EndOfQuarter', 'КонецМесяца', 'EndOfMonth',
  'КонецНедели', 'EndOfWeek', 'КонецДня', 'EndOfDay', 'КонецЧаса', 'EndOfHour', 'КонецМинуты', 'EndOfMinute',
  'ДобавитьМесяц', 'AddMonth', 'МестноеВремя', 'ToLocalTime', 'УниверсальноеВремя', 'ToUniversalTime',
  'ЧасовойПояс', 'TimeZone', 'ЧасовойПоясСеанса', 'SessionTimeZone', 'ПредставлениеЧасовогоПояса',
  'СмещениеСтандартногоВремени', 'СмещениеЛетнегоВремени',
  // Transactions, Locks, Errors, Security, Logging
  'НачатьТранзакцию', 'BeginTransaction', 'ЗафиксироватьТранзакцию', 'CommitTransaction',
  'ОтменитьТранзакцию', 'RollbackTransaction', 'ТранзакцияАктивна', 'TransactionActive',
  'ЗаблокироватьДанныеДляРедактирования', 'LockDataForEdit', 'РазблокироватьДанныеДляРедактирования', 'UnlockDataForEdit',
  'ИнформацияОбОшибке', 'ErrorInfo', 'ОписаниеОшибки', 'ErrorDescription',
  'ПодробноеПредставлениеОшибки', 'DetailErrorDescription', 'КраткоеПредставлениеОшибки', 'BriefErrorDescription',
  'ЗаписьЖурналаРегистрации', 'WriteLogEvent',
  'УстановитьПривилегированныйРежим', 'SetPrivilegedMode', 'ПривилегированныйРежим', 'PrivilegedMode',
  'УстановитьБезопасныйРежим', 'SetSafeMode', 'БезопасныйРежим', 'SafeMode',
  'УстановитьОтключениеБезопасногоРежима', 'ПравоДоступа', 'AccessRight', 'РольДоступна', 'IsInRole',
  'ИмяПользователя', 'UserName', 'ПолноеИмяПользователя', 'UserFullName', 'ИмяКомпьютера', 'ComputerName',
  // Files, TempStorage, Binary, System
  'КаталогВременныхФайлов', 'TempFilesDir', 'КаталогПрограммы', 'BinDir', 'КаталогДокументов', 'DocumentsDir',
  'ПолучитьИмяВременногоФайла', 'GetTempFileName', 'СтрокаСоединенияИнформационнойБазы', 'InfoBaseConnectionString',
  'НомерСоединенияИнформационнойБазы', 'InfoBaseConnectionNumber', 'НомерСеансаИнформационнойБазы', 'InfoBaseSessionNumber',
  'ПараметрыЗапуска', 'LaunchParameter', 'ЗавершитьРаботуСистемы', 'Exit', 'ПрекратитьРаботуСистемы', 'Terminate',
  'ЗапуститьСистему', 'ЗапуститьПриложение', 'RunApp', 'КомандаСистемы', 'System',
  'ПерейтиПоНавигационнойСсылке', 'GotoURL', 'ПолучитьНавигационнуюСсылку', 'GetURL',
  'ОбновитьИнтерфейс', 'RefreshInterface', 'ОбновитьПовторноИспользуемыеЗначения', 'RefreshReusableValues',
  'ПодключитьОбработчикОжидания', 'AttachIdleHandler', 'ОтключитьОбработчикОжидания', 'DetachIdleHandler',
  'ПоместитьВоВременноеХранилище', 'PutToTempStorage', 'ПолучитьИзВременногоХранилища', 'GetFromTempStorage',
  'УдалитьИзВременногоХранилища', 'DeleteFromTempStorage', 'ЭтоАдресВременногоХранилища', 'IsTempStorageURL',
  'ПоместитьФайл', 'PutFile', 'НачатьПомещениеФайла', 'BeginPutFile', 'ПоместитьФайлы', 'НачатьПомещениеФайлов',
  'ПолучитьФайл', 'GetFile', 'НачатьПолучениеФайла', 'BeginGetFile', 'ПолучитьФайлы', 'НачатьПолучениеФайлов',
  'КопироватьФайл', 'CopyFile', 'ПереместитьФайл', 'MoveFile', 'УдалитьФайлы', 'DeleteFiles',
  'СоздатьКаталог', 'CreateDirectory', 'НайтиФайлы', 'FindFiles', 'ПолучитьМаскуВсеФайлы', 'ПолучитьРазделительПути',
  'ЗагрузитьВнешнююКомпоненту', 'AttachAddIn', 'ПодключитьВнешнююКомпоненту', 'УстановитьВнешнююКомпоненту',
  'ПодключитьРасширениеРаботыСФайлами', 'НачатьПодключениеРасширенияРаботыСФайлами',
  'ПодключитьРасширениеРаботыСКриптографией', 'НачатьПодключениеРасширенияРаботыСКриптографией',
  'ПолучитьФункциональнуюОпцию', 'GetFunctionalOption', 'ПолучитьФункциональнуюОпциюИнтерфейса',
  'УстановитьПараметрыФункциональныхОпцийИнтерфейса', 'ПолучитьОбщуюФорму', 'GetCommonForm',
  'ПолучитьОбщийМакет', 'GetCommonTemplate', 'ПолучитьМакет', 'GetTemplate',
  'ПолучитьДвоичныеДанныеИзСтрокиBase64', 'Base64Value', 'ПолучитьСтрокуBase64ИзДвоичныхДанных', 'Base64String',
  'ПолучитьHexСтрокуИзДвоичныхДанных', 'GetHexStringFromBinaryData', 'ПолучитьДвоичныеДанныеИзHexСтроки', 'GetBinaryDataFromHexString',
  'КодироватьСтроку', 'EncodeString', 'РаскодироватьСтроку', 'DecodeString',
  'УстановитьКраткийЗаголовокПриложения', 'ПолучитьКраткийЗаголовокПриложения',
  'УстановитьЗаголовокКлиентскогоПриложения', 'ПолучитьЗаголовокКлиентскогоПриложения',
  'УстановитьМонопольныйРежим', 'SetExclusiveMode', 'МонопольныйРежим', 'ExclusiveMode',
  'ПолучитьОперативнуюОтметкуВремени', 'ПолучитьОперативноеВремя',
  'УстановитьЧасовойПоясСеанса', 'УстановитьЧасовойПоясИнформационнойБазы', 'ПолучитьЧасовойПоясИнформационнойБазы',
  'ПолучитьИнформациюОЗапуске', 'ПолучитьИдентификаторКлиента', 'ЗаблокироватьРаботуПользователя',
  'ПолучитьСоединенияИнформационнойБазы', 'ПолучитьСеансыИнформационнойБазы', 'ПолучитьТекущийСеансИнформационнойБазы',
  'НайтиПоУникальномуИдентификатору', 'ЗначениеВСтрокуВнутр', 'ValueToStringInternal',
  'ЗначениеИзСтрокиВнутр', 'ValueFromStringInternal', 'ЗначениеВФайл', 'ValueToFile', 'ЗначениеИзФайла', 'ValueFromFile',
  'ПолучитьОкна', 'GetWindows', 'ОткрытьСправку', 'OpenHelp', 'СравнитьВерсии',
  'ПолучитьНастройкуПользователя', 'СохранитьНастройкуПользователя', 'ПолучитьОбщиеНастройки',
];

const CONTEXT_1C_METHODS_CANONICAL = [
  // Object / Form / Manager / RecordSet implicit context methods
  'Записать', 'Write', 'Провести', 'Post', 'Удалить', 'Delete',
  'УстановитьПометкуУдаления', 'SetDeletionMark', 'Заполнить', 'Fill', 'Скопировать', 'Copy',
  'ЭтоНовый', 'IsNew', 'ПроверитьЗаполнение', 'CheckFilling', 'Закрыть', 'Close',
  'Прочитать', 'Read', 'Перечитать', 'Reread', 'Открыть', 'Open', 'Показать', 'Show',
  'ОбновитьОтображениеДанных', 'RefreshDataRepresentation', 'Обновить', 'Refresh',
  'ОповеститьОЗаписи', 'NotifyWrite', 'ОповеститьОВыборе', 'NotifyChoice',
  'Модифицированность', 'Modified', 'УстановитьМодифицированность',
  'РеквизитФормыВЗначение', 'FormAttributeToValue', 'ЗначениеВРеквизитФормы', 'ValueToFormAttribute',
  'КопироватьДанныеФормы', 'CopyFormData', 'ИзменитьРеквизиты', 'ChangeAttributes', 'ПолучитьРеквизиты', 'GetAttributes',
  'ПолучитьОбъект', 'GetObject', 'ПолучитьСсылкуНового', 'GetNewObjectRef', 'УстановитьСсылкуНового', 'SetNewObjectRef',
  'СоздатьЭлемент', 'CreateItem', 'СоздатьГруппу', 'CreateFolder', 'СоздатьДокумент', 'CreateDocument',
  'СоздатьНаборЗаписей', 'CreateRecordSet', 'СоздатьМенеджерЗаписи', 'CreateRecordManager',
  'НайтиПоКоду', 'FindByCode', 'НайтиПоНаименованию', 'FindByDescription', 'НайтиПоРеквизиту', 'FindByAttribute',
  'НайтиПоНомеру', 'FindByNumber', 'Выбрать', 'Select', 'ВыбратьИерархически', 'SelectHierarchically',
  'ПустаяСсылка', 'EmptyRef', 'ПолучитьСсылку', 'GetRef', 'ПолучитьНавигационнуюСсылку',
  'СрезПоследних', 'SliceLast', 'СрезПервых', 'SliceFirst', 'Остатки', 'Balance', 'Обороты', 'Turnovers', 'ОстаткиИОбороты', 'BalanceAndTurnovers',
  'Выгрузить', 'Unload', 'Загрузить', 'Load', 'Очистить', 'Clear', 'Добавить', 'Add', 'Количество', 'Count',
  'Сформировать', 'Compose', 'Вывести', 'Put', 'Напечатать', 'Print', 'ВыполнитьКоманду', 'ExecuteCommand',
  'Активизировать', 'Activate', 'ПолучитьДополнительныеСвойства', 'УстановитьДополнительныеСвойства',
  'УстановитьЗаголовок', 'УстановитьДоступность', 'ПолучитьФормуВыбора', 'ПолучитьФормуСписка', 'ПолучитьФормуОбъекта',
  'ЗагрузитьНастройки', 'СохранитьНастройки', 'СкомпоноватьРезультат', 'ВывестиРезультат',
];

const GLOBAL_1C_BUILTINS_SET = new Set(GLOBAL_1C_BUILTINS_CANONICAL.map((s) => s.toLowerCase()));
const CONTEXT_1C_METHODS_SET = new Set(CONTEXT_1C_METHODS_CANONICAL.map((s) => s.toLowerCase()));
const ALL_KNOWN_CALL_CANDIDATES = [...GLOBAL_1C_BUILTINS_CANONICAL, ...CONTEXT_1C_METHODS_CANONICAL];

function isKnownPlatformCallable(lower: string): boolean {
  if (GLOBAL_1C_BUILTINS_SET.has(lower) || CONTEXT_1C_METHODS_SET.has(lower)) return true;
  // Support 1C 8.3.18+ async platform functions ending with Асинх / Async
  if (lower.endsWith('асинх') && lower.length > 5) {
    const base = lower.slice(0, -5);
    if (GLOBAL_1C_BUILTINS_SET.has(base) || CONTEXT_1C_METHODS_SET.has(base)) return true;
  }
  if (lower.endsWith('async') && lower.length > 5) {
    const base = lower.slice(0, -5);
    if (GLOBAL_1C_BUILTINS_SET.has(base) || CONTEXT_1C_METHODS_SET.has(base)) return true;
  }
  return false;
}

const GLOBAL_1C_PROPERTIES_SET = new Set(
  [
    // Implicit object / form / recordset / system context properties
    'этотобъект', 'thisobject', 'этаформа', 'thisform', 'объект', 'object',
    'элементы', 'items', 'параметры', 'parameters', 'команды', 'commands',
    'форма', 'form', 'владелецформы', 'formowner', 'модифицированность', 'modified',
    'толькопросмотр', 'readonly', 'дополнительныесвойства', 'additionalproperties',
    'обменданными', 'dataexchange', 'движения', 'registerrecords', 'ссылка', 'ref',
    'код', 'code', 'наименование', 'description', 'номер', 'number', 'дата', 'date',
    'пометкаудаления', 'deletionmark', 'проведен', 'posted', 'родитель', 'parent',
    'этогруппа', 'isfolder', 'владелец', 'owner', 'предопределенный', 'predefined',
    'имяпредопределенныхданных', 'predefineddataname', 'отбор', 'filter', 'порядок', 'order',
    'компоновщикнастроек', 'settingscomposer', 'схемакомпоновкиданных', 'datacompositionschema',
    'результат', 'макет', 'список', 'табличноеполе', 'текущийэлемент', 'currentitem',
    'уникальныйидентификатор', 'uuid', 'заголовок', 'title', 'доступность', 'enabled',
    'видимость', 'visible', 'автозаголовок', 'autotitle', 'имяформы', 'formname',
    'ключсохраненияположенияокна', 'режимоткрытияокна', 'имяобъекта',
    // Global metadata managers & platform singletons
    'справочники', 'catalogs', 'документы', 'documents', 'перечисления', 'enums',
    'регистрысведений', 'informationregisters', 'регистрынакопления', 'accumulationregisters',
    'регистрыбухгалтерии', 'accountingregisters', 'регистрырасчета', 'calculationregisters',
    'отчеты', 'reports', 'обработки', 'dataprocessors', 'планыобмена', 'exchangeplans',
    'планывидовхарактеристик', 'chartsofcharacteristictypes', 'планысчетов', 'chartsofaccounts',
    'планывидоврасчета', 'chartsofcalculationtypes', 'бизнеспроцессы', 'businessprocesses',
    'задачи', 'tasks', 'константы', 'constants', 'критерииотбора', 'filtercriteria',
    'журналыдокументов', 'documentjournals', 'хранилищанастроек', 'settingsstorages',
    'внешниеисточникиданных', 'externaldatasources', 'параметрысеанса', 'sessionparameters',
    'метаданные', 'metadata', 'webсервисы', 'webservices', 'wsссылки', 'wsreferences',
    'httpсервисы', 'httpservices', 'фабрикаxdto', 'xdtofactory', 'пакетыxdto', 'xdtopackages',
    'последовательности', 'sequences', 'регламентныезадания', 'scheduledjobs',
    'фоновыезадания', 'backgroundjobs', 'пользователиинформационнойбазы', 'infobaseusers',
    'хранилищесистемныхнастроек', 'systemsettingsstorage', 'хранилищенастроекотчетов', 'reportssettingsstorage',
    'хранилищевариантовотчетов', 'reportsvariantsstorage', 'хранилищенастроекданныхформ', 'formdatasettingsstorage',
    'хранилищеобщихнастроек', 'commonsettingsstorage', 'библиотекакартинок', 'picturelib',
    'цветастиля', 'stylecolors', 'шрифтыстиля', 'stylefonts', 'рамкистиля', 'styleborders',
    'webцвета', 'webcolors', 'windowsцвета', 'windowscolors', 'символы', 'chars', 'null',
    'главныйинтерфейс', 'стили', 'styles', 'библиотекастилей', 'файловыепотоки',
    'внешниеобработки', 'externaldataprocessors', 'внешниеотчеты', 'externalreports',
    'информацияобинтернетсоединении', 'механизмрасширений', 'расширенияконфигурации',
    'журналрегистрации', 'информационнаябаза', 'средствакриптографии', 'менеджеркриптографии',
    'менеджердоставкиуведомлений', 'системавзаимодействия', 'встроенныепокупки',
    // Common system enums
    'уровеньжурналарегистрации', 'eventloglevel', 'режимзаписидокумента', 'documentwritemode',
    'режимпроведениядокумента', 'documentpostingmode', 'режимдиалогавопрос', 'questiondialogmode',
    'кодвозвратадиалога', 'dialogreturncode', 'виддвижениянакопления', 'accumulationrecordtype',
    'видсравнения', 'comparisontype', 'видсравнениякомпоновкиданных', 'datacompositioncomparisontype',
    'направлениесортировки', 'sortdirection', 'статуссообщения', 'messagestatus',
    'режимоткрытияокнаформы', 'formwindowopeningmode', 'кодировкатекста', 'textencoding',
    'режимблокировкиданных', 'datalockmode', 'допустимаядлина', 'allowedlength',
    'допустимыйзнак', 'allowedsign', 'частидаты', 'datefractions', 'типфайлатабличногодокумента',
    'ориентациястраницы', 'горизонтальноеположение', 'вертикальноеположение', 'использованиевывода',
    'выборгруппиэлементов', 'режимиспользованиямодальности', 'видполяформы', 'видгруппыформы',
    'видкнопкиформы', 'положениезаголовка', 'способвыбора', 'типграницыэлементауправления',
  ]
);

export interface NexoLintOptions {
  knownSymbols?: Iterable<string>;
}

export function analyzeBsl(code: string, options?: NexoLintOptions): NexoLintResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const lines = code.split(/\r?\n/);
  const diagnostics: NexoLintDiagnostic[] = [];
  const seenDiag = new Set<string>();
  const MAX_DIAGNOSTICS = 250;

  const report = (d: NexoLintDiagnostic) => {
    if (diagnostics.length >= MAX_DIAGNOSTICS) return;
    const key = `${d.code}|${d.line}|${d.column}|${d.message}`;
    if (seenDiag.has(key)) return;
    seenDiag.add(key);
    diagnostics.push(d);
  };

  const extraKnownSet = new Set<string>();
  if (options?.knownSymbols) {
    for (const s of options.knownSymbols) extraKnownSet.add(s.toLowerCase());
  }
  const moduleVarSet = new Set<string>();

  const { lineTokens, lineStartsInString, lineEndsInString } = tokenizeLineList(lines, report);

  // --- PASS 1: Bracket balance, directives, preprocessor, regions, method collection ---
  const bracketStack: { char: '(' | '['; line: number; col: number }[] = [];
  const lineStartsInParens: boolean[] = new Array(lines.length).fill(false);
  const lineEndsInParens: boolean[] = new Array(lines.length).fill(false);
  const lineIsContinuation: boolean[] = new Array(lines.length).fill(false);
  let prevNonEmptyEndsCont = false;

  const regions: NexoLintRegionInfo[] = [];
  const regionStack: NexoLintRegionInfo[] = [];
  const preprocIfStack: { line: number; col: number; hasElse: boolean; branchId: number }[] = [];
  let preprocBranchSeq = 1;
  const currentPreprocKey = () => preprocIfStack.map((p) => p.branchId).join('/');
  const methods: NexoLintMethodInfo[] = [];
  const moduleVars: { name: string; line: number; isExport: boolean; directive?: string }[] = [];
  const seenMethodNames = new Map<string, NexoLintMethodInfo & { preprocKey: string }>();

  // Track block stacks inside methods & module body
  type BlockEntry = { kind: 'if' | 'loop' | 'try'; line: number; col: number; hasElse?: boolean; hasExcept?: boolean; exceptLine?: number; exceptHasBody?: boolean };
  let blockStack: BlockEntry[] = [];
  let currentMethod: NexoLintMethodInfo | null = null;
  let currentMethodHasReturn = false;
  let currentMethodHasExecutable = false;
  let currentMethodVars = new Map<string, { line: number; col: number; endCol: number; isDecl: boolean; used: boolean; isParam: boolean }>();
  let currentMethodIfConds = new Map<number, Set<string>>();
  let unreachableSinceLine: number | null = null;
  let unreachableBlockDepth = 0;

  let pendingDirective = '';
  let pendingDirectiveKind: '' | 'compile' | 'interceptor' = '';
  let pendingDirectiveLine = 0;

  // Map lineIdx -> method index for pass 2
  const methodByHeaderLine = new Map<number, NexoLintMethodInfo>();

  // Helper to finalize a method when closing or EOF
  const finishMethod = (endLine: number) => {
    if (!currentMethod) return;
    currentMethod.endLine = endLine;

    // Function without any Return statement
    if (currentMethod.kind === 'function' && !currentMethodHasReturn) {
      report({
        code: 'NL008',
        source: 'NexoLint',
        line: currentMethod.line,
        column: 1,
        endLine: currentMethod.line,
        endColumn: (lines[currentMethod.line - 1] ?? '').length + 1,
        severity: 'warning',
        message: `Функция «${currentMethod.name}» не содержит оператора Возврат`,
        fixes: [
          {
            title: 'Добавить «Возврат Неопределено;» перед КонецФункции',
            isPreferred: true,
            edits: [
              {
                startLine: endLine,
                startColumn: 1,
                endLine: endLine,
                endColumn: 1,
                newText: '\tВозврат Неопределено;\n',
              },
            ],
          },
        ],
      });
    }

    // Check unused local variables (declared via Перем)
    for (const [varLower, info] of currentMethodVars) {
      if (info.isDecl && !info.used && !varLower.startsWith('_')) {
        const lineText = lines[info.line - 1] ?? '';
        const isSingleVarLine = /^\s*(?:Перем|Var)\s+[A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё0-9_]*\s*;?\s*(?:\/\/.*)?$/i.test(lineText);
        report({
          code: 'NL103',
          source: 'NexoLint',
          line: info.line,
          column: info.col,
          endLine: info.line,
          endColumn: info.endCol,
          severity: 'warning',
          message: `Локальная переменная «${lineText.slice(info.col - 1, info.endCol - 1)}» объявлена, но нигде не используется`,
          fixes: isSingleVarLine
            ? [
                {
                  title: 'Удалить неиспользуемое объявление Перем',
                  isPreferred: true,
                  edits: [
                    {
                      startLine: info.line,
                      startColumn: 1,
                      endLine: info.line + 1,
                      endColumn: 1,
                      newText: '',
                    },
                  ],
                },
              ]
            : undefined,
        });
      }
    }

    // Check unclosed blocks inside this method
    for (const blk of blockStack) {
      if (blk.kind === 'if') {
        report({
          code: 'NL005',
          source: 'NexoLint',
          line: blk.line,
          column: blk.col,
          endLine: blk.line,
          endColumn: blk.col + 4,
          severity: 'error',
          message: 'Незакрытый блок Если ... КонецЕсли',
          fixes: [
            {
              title: 'Добавить КонецЕсли; перед закрытием метода',
              edits: [{ startLine: endLine, startColumn: 1, endLine: endLine, endColumn: 1, newText: '\tКонецЕсли;\n' }],
            },
          ],
        });
      } else if (blk.kind === 'loop') {
        report({
          code: 'NL005',
          source: 'NexoLint',
          line: blk.line,
          column: blk.col,
          endLine: blk.line,
          endColumn: blk.col + 4,
          severity: 'error',
          message: 'Незакрытый цикл Для/Пока ... КонецЦикла',
          fixes: [
            {
              title: 'Добавить КонецЦикла; перед закрытием метода',
              edits: [{ startLine: endLine, startColumn: 1, endLine: endLine, endColumn: 1, newText: '\tКонецЦикла;\n' }],
            },
          ],
        });
      } else if (blk.kind === 'try') {
        report({
          code: 'NL005',
          source: 'NexoLint',
          line: blk.line,
          column: blk.col,
          endLine: blk.line,
          endColumn: blk.col + 7,
          severity: 'error',
          message: 'Незакрытый блок Попытка ... КонецПопытки',
        });
      }
    }
    blockStack = [];
    currentMethod = null;
    currentMethodHasReturn = false;
    currentMethodHasExecutable = false;
    currentMethodVars.clear();
    currentMethodIfConds.clear();
    unreachableSinceLine = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const raw = lines[i];
    const toks = lineTokens[i];
    lineStartsInParens[i] = bracketStack.length > 0;
    lineIsContinuation[i] = prevNonEmptyEndsCont || lineStartsInParens[i] || lineStartsInString[i];

    // Bracket check on every non-preprocessor token
    if (!(toks[0]?.kind === 'preproc')) {
      for (const t of toks) {
        if (t.text === '(' || t.text === '[') {
          bracketStack.push({ char: t.text, line: t.line, col: t.col });
        } else if (t.text === ')' || t.text === ']') {
          const expected = t.text === ')' ? '(' : '[';
          const top = bracketStack[bracketStack.length - 1];
          if (!top || top.char !== expected) {
            if (top && top.char !== expected) bracketStack.pop();
            report({
              code: 'NL003',
              source: 'NexoLint',
              line: t.line,
              column: t.col,
              endLine: t.line,
              endColumn: t.endCol,
              severity: 'error',
              message: `Неожиданная закрывающая скобка «${t.text}»`,
              fixes: [
                {
                  title: `Удалить лишнюю скобку «${t.text}»`,
                  isPreferred: true,
                  edits: [{ startLine: t.line, startColumn: t.col, endLine: t.line, endColumn: t.endCol, newText: '' }],
                },
              ],
            });
          } else {
            bracketStack.pop();
          }
        }
      }
    }
    lineEndsInParens[i] = bracketStack.length > 0;

    if (toks.length === 0) continue;

    // Track whether this line leaves an expression open for the next line
    const lineLastTok = toks[toks.length - 1];
    const nextLineWillContinue =
      toks[0].kind !== 'preproc' &&
      toks[0].kind !== 'directive' &&
      (lineEndsInParens[i] ||
        lineEndsInString[i] ||
        lineLastTok.kind === 'op' ||
        lineLastTok.text === ',' ||
        lineLastTok.text === '.' ||
        lineLastTok.text === '(' ||
        lineLastTok.text === '[' ||
        lineLastTok.text === '?' ||
        (lineLastTok.kind === 'word' &&
          ['и', 'and', 'или', 'or', 'не', 'not', 'новый', 'new', 'ждать', 'await', 'из', 'in', 'по', 'to', 'возврат', 'return'].includes(lineLastTok.lower)));
    prevNonEmptyEndsCont = nextLineWillContinue;

    // --- Preprocessor directives (#Область, #Если, etc.) ---
    if (toks[0].kind === 'preproc') {
      const pLow = toks[0].lower;
      if (!VALID_PREPROC.has(pLow)) {
        const suggestion = findClosestCandidate(toks[0].text, Array.from(VALID_PREPROC), 2);
        report({
          code: 'NL006',
          source: 'NexoLint',
          line: lineNum,
          column: toks[0].col,
          endLine: lineNum,
          endColumn: toks[0].endCol,
          severity: 'error',
          message: suggestion
            ? `Неизвестная директива препроцессора «${toks[0].text}» (возможно, имелось в виду «${suggestion}»)`
            : `Неизвестная директива препроцессора «${toks[0].text}»`,
          fixes: suggestion
            ? [
                {
                  title: `Заменить на «${suggestion}»`,
                  isPreferred: true,
                  edits: [{ startLine: lineNum, startColumn: toks[0].col, endLine: lineNum, endColumn: toks[0].endCol, newText: suggestion }],
                },
              ]
            : undefined,
        });
        continue;
      }

      if (pLow === '#область' || pLow === '#region') {
        const rName = toks.slice(1).map((t) => t.text).join(' ').trim();
        if (!rName) {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: toks[0].col,
            endLine: lineNum,
            endColumn: raw.length + 1,
            severity: 'error',
            message: 'Не указано имя области после #Область',
          });
        }
        const reg: NexoLintRegionInfo = { name: rName || '(без имени)', line: lineNum };
        regions.push(reg);
        regionStack.push(reg);
        pendingDirective = '';
        pendingDirectiveKind = '';
      } else if (pLow === '#конецобласти' || pLow === '#endregion') {
        if (regionStack.length === 0) {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: toks[0].col,
            endLine: lineNum,
            endColumn: toks[0].endCol,
            severity: 'error',
            message: 'Лишняя директива #КонецОбласти без открывающей #Область',
            fixes: [
              {
                title: 'Удалить лишнюю директиву #КонецОбласти',
                edits: [{ startLine: lineNum, startColumn: 1, endLine: lineNum + 1, endColumn: 1, newText: '' }],
              },
            ],
          });
        } else {
          const popped = regionStack.pop()!;
          popped.endLine = lineNum;
        }
        pendingDirective = '';
        pendingDirectiveKind = '';
      } else if (pLow === '#если' || pLow === '#if') {
        const hasThen = toks.some((t) => t.lower === 'тогда' || t.lower === 'then');
        if (!hasThen) {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: toks[0].col,
            endLine: lineNum,
            endColumn: raw.length + 1,
            severity: 'error',
            message: 'Пропущено ключевое слово «Тогда» в директиве #Если',
            fixes: [
              {
                title: 'Добавить « Тогда» в конец директивы #Если',
                isPreferred: true,
                edits: [{ startLine: lineNum, startColumn: raw.trimEnd().length + 1, endLine: lineNum, endColumn: raw.trimEnd().length + 1, newText: ' Тогда' }],
              },
            ],
          });
        }
        preprocIfStack.push({ line: lineNum, col: toks[0].col, hasElse: false, branchId: preprocBranchSeq++ });
      } else if (pLow === '#иначеесли' || pLow === '#elsif') {
        if (preprocIfStack.length === 0) {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: toks[0].col,
            endLine: lineNum,
            endColumn: toks[0].endCol,
            severity: 'error',
            message: 'Директива #ИначеЕсли без открывающей #Если',
          });
        } else {
          preprocIfStack[preprocIfStack.length - 1].branchId = preprocBranchSeq++;
        }
        const hasThen = toks.some((t) => t.lower === 'тогда' || t.lower === 'then');
        if (!hasThen) {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: toks[0].col,
            endLine: lineNum,
            endColumn: raw.length + 1,
            severity: 'error',
            message: 'Пропущено ключевое слово «Тогда» в директиве #ИначеЕсли',
            fixes: [
              {
                title: 'Добавить « Тогда»',
                isPreferred: true,
                edits: [{ startLine: lineNum, startColumn: raw.trimEnd().length + 1, endLine: lineNum, endColumn: raw.trimEnd().length + 1, newText: ' Тогда' }],
              },
            ],
          });
        }
      } else if (pLow === '#иначе' || pLow === '#else') {
        const top = preprocIfStack[preprocIfStack.length - 1];
        if (!top) {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: toks[0].col,
            endLine: lineNum,
            endColumn: toks[0].endCol,
            severity: 'error',
            message: 'Директива #Иначе без открывающей #Если',
          });
        } else if (top.hasElse) {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: toks[0].col,
            endLine: lineNum,
            endColumn: toks[0].endCol,
            severity: 'error',
            message: 'Повторная директива #Иначе внутри одного блока #Если',
          });
        } else {
          top.hasElse = true;
          top.branchId = preprocBranchSeq++;
        }
      } else if (pLow === '#конецесли' || pLow === '#endif') {
        if (preprocIfStack.length === 0) {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: toks[0].col,
            endLine: lineNum,
            endColumn: toks[0].endCol,
            severity: 'error',
            message: 'Лишняя директива #КонецЕсли без открывающей #Если',
          });
        } else {
          preprocIfStack.pop();
        }
      }
      continue;
    }

    // --- Compilation & Extension directives (&НаСервере, &После(...), etc.) ---
    if (toks[0].kind === 'directive') {
      const dirText = toks[0].text;
      const dirNameLow = dirText.slice(1).toLowerCase();
      const isCompileDir = VALID_DIRECTIVES.some((d) => d.toLowerCase() === dirText.toLowerCase());
      const isExtAnn = VALID_EXTENSION_ANNOTATIONS.has(dirNameLow);

      if (isCompileDir) {
        if (pendingDirectiveKind === 'compile') {
          report({
            code: 'NL008',
            source: 'NexoLint',
            line: lineNum,
            column: toks[0].col,
            endLine: lineNum,
            endColumn: toks[0].endCol,
            severity: 'error',
            message: `Дублирующаяся директива компиляции «${dirText}» (уже указана «${pendingDirective}» на стр. ${pendingDirectiveLine})`,
            fixes: [
              {
                title: `Удалить дублирующуюся директиву «${dirText}»`,
                isPreferred: true,
                edits: [{ startLine: lineNum, startColumn: 1, endLine: lineNum + 1, endColumn: 1, newText: '' }],
              },
            ],
          });
        }
        pendingDirective = pendingDirective ? `${pendingDirective} ${dirText}` : dirText;
        pendingDirectiveKind = 'compile';
        pendingDirectiveLine = lineNum;
      } else if (isExtAnn) {
        if (pendingDirectiveKind === 'compile') {
          report({
            code: 'NL008',
            source: 'NexoLint',
            line: lineNum,
            column: toks[0].col,
            endLine: lineNum,
            endColumn: toks[0].endCol,
            severity: 'error',
            message: `Нельзя указывать директиву компиляции «${pendingDirective}» перед перехватчиком расширения «${dirText}»`,
          });
        }
        pendingDirective = pendingDirective ? `${pendingDirective} ${dirText}` : dirText;
        pendingDirectiveKind = 'interceptor';
        pendingDirectiveLine = lineNum;
      } else {
        const closest = findClosestCandidate(dirText, VALID_DIRECTIVES, 2);
        if (closest) {
          report({
            code: 'NL006',
            source: 'NexoLint',
            line: lineNum,
            column: toks[0].col,
            endLine: lineNum,
            endColumn: toks[0].endCol,
            severity: 'error',
            message: `Опечатка в директиве компиляции «${dirText}» — возможно, имелось в виду «${closest}»`,
            fixes: [
              {
                title: `Заменить «${dirText}» на «${closest}»`,
                isPreferred: true,
                edits: [{ startLine: lineNum, startColumn: toks[0].col, endLine: lineNum, endColumn: toks[0].endCol, newText: closest }],
              },
            ],
          });
        }
      }
      continue;
    }

    // --- Method declaration header (supports multiline parameter lists!) ---
    let headerIdx = 0;
    let isAsync = false;
    if (toks[0].kind === 'word' && (toks[0].lower === 'асинх' || toks[0].lower === 'async')) {
      isAsync = true;
      headerIdx = 1;
    }
    const maybeMethodKw = toks[headerIdx];
    if (
      maybeMethodKw?.kind === 'word' &&
      (maybeMethodKw.lower === 'процедура' ||
        maybeMethodKw.lower === 'procedure' ||
        maybeMethodKw.lower === 'функция' ||
        maybeMethodKw.lower === 'function')
    ) {
      const kind: 'procedure' | 'function' =
        maybeMethodKw.lower === 'функция' || maybeMethodKw.lower === 'function' ? 'function' : 'procedure';
      const nameTok = toks[headerIdx + 1];
      if (!nameTok || nameTok.kind !== 'word') {
        report({
          code: 'NL008',
          source: 'NexoLint',
          line: lineNum,
          column: maybeMethodKw.col,
          endLine: lineNum,
          endColumn: raw.length + 1,
          severity: 'error',
          message: `Ожидается имя метода после «${maybeMethodKw.text}»`,
        });
        pendingDirective = '';
        pendingDirectiveKind = '';
        continue;
      }

      // Collect full header tokens across multiline declarations until matching ')' + optional Экспорт
      let headerEndIdx = i;
      const headerTokens: Token[] = [...toks.slice(headerIdx + 2)];
      let openParenSeen = headerTokens.some((t) => t.text === '(');
      let closeParenSeen = headerTokens.some((t) => t.text === ')');

      if (!openParenSeen) {
        report({
          code: 'NL008',
          source: 'NexoLint',
          line: lineNum,
          column: nameTok.endCol,
          endLine: lineNum,
          endColumn: nameTok.endCol + 1,
          severity: 'error',
          message: `Отсутствуют скобки параметров «()» у метода «${nameTok.text}»`,
          fixes: [
            {
              title: 'Добавить скобки «()»',
              isPreferred: true,
              edits: [{ startLine: lineNum, startColumn: nameTok.endCol, endLine: lineNum, endColumn: nameTok.endCol, newText: '()' }],
            },
          ],
        });
      }

      while (openParenSeen && !closeParenSeen && headerEndIdx + 1 < lines.length) {
        const nextToks = lineTokens[headerEndIdx + 1];
        if (
          nextToks[0]?.kind === 'word' &&
          (nextToks[0].lower === 'конецпроцедуры' ||
            nextToks[0].lower === 'конецфункции' ||
            nextToks[0].lower === 'endprocedure' ||
            nextToks[0].lower === 'endfunction' ||
            nextToks[0].lower === 'процедура' ||
            nextToks[0].lower === 'функция')
        ) {
          break;
        }
        headerEndIdx++;
        // Also balance brackets on continuation lines
        lineStartsInParens[headerEndIdx] = bracketStack.length > 0;
        for (const t of nextToks) {
          if (t.text === '(' || t.text === '[') bracketStack.push({ char: t.text, line: t.line, col: t.col });
          else if (t.text === ')' || t.text === ']') {
            const top = bracketStack[bracketStack.length - 1];
            if (top && top.char === (t.text === ')' ? '(' : '[')) bracketStack.pop();
          }
        }
        lineEndsInParens[headerEndIdx] = bracketStack.length > 0;
        headerTokens.push(...nextToks);
        if (nextToks.some((t) => t.text === ')')) closeParenSeen = true;
      }

      // Extract params inside (...)
      const openIdx = headerTokens.findIndex((t) => t.text === '(');
      let closeIdx = -1;
      if (openIdx >= 0) {
        let depth = 0;
        for (let k = openIdx; k < headerTokens.length; k++) {
          if (headerTokens[k].text === '(') depth++;
          else if (headerTokens[k].text === ')') {
            depth--;
            if (depth === 0) {
              closeIdx = k;
              break;
            }
          }
        }
      }
      const paramTokens = openIdx >= 0 && closeIdx > openIdx ? headerTokens.slice(openIdx + 1, closeIdx) : [];
      const afterParenTokens = closeIdx >= 0 ? headerTokens.slice(closeIdx + 1) : [];
      const isExport = afterParenTokens.some((t) => t.lower === 'экспорт' || t.lower === 'export');

      // Check stray semicolon in method header
      const semiInHeader = afterParenTokens.find((t) => t.text === ';');
      if (semiInHeader) {
        report({
          code: 'NL109',
          source: 'NexoLint',
          line: semiInHeader.line,
          column: semiInHeader.col,
          endLine: semiInHeader.line,
          endColumn: semiInHeader.endCol,
          severity: 'error',
          message: 'Точка с запятой «;» не ставится в заголовке процедуры/функции',
          fixes: [
            {
              title: 'Удалить лишнюю «;»',
              isPreferred: true,
              edits: [{ startLine: semiInHeader.line, startColumn: semiInHeader.col, endLine: semiInHeader.line, endColumn: semiInHeader.endCol, newText: '' }],
            },
          ],
        });
      }

      const params = parseParamList(paramTokens);
      // Validate parameters: duplicates & required after optional
      const seenParams = new Set<string>();
      let seenOptional = false;
      for (const p of params) {
        if (seenParams.has(p.nameLower)) {
          report({
            code: 'NL008',
            source: 'NexoLint',
            line: p.line,
            column: p.col,
            endLine: p.line,
            endColumn: p.col + p.name.length,
            severity: 'error',
            message: `Дублирующийся параметр «${p.name}» в объявлении метода «${nameTok.text}»`,
          });
        }
        seenParams.add(p.nameLower);
        if (p.hasDefault) {
          seenOptional = true;
        } else if (seenOptional) {
          report({
            code: 'NL008',
            source: 'NexoLint',
            line: p.line,
            column: p.col,
            endLine: p.line,
            endColumn: p.col + p.name.length,
            severity: 'error',
            message: `Обязательный параметр «${p.name}» не может идти после необязательного параметра`,
            fixes: [
              {
                title: `Сделать параметр «${p.name}» необязательным (= Неопределено)`,
                isPreferred: true,
                edits: [
                  {
                    startLine: p.line,
                    startColumn: p.col + p.name.length,
                    endLine: p.line,
                    endColumn: p.col + p.name.length,
                    newText: ' = Неопределено',
                  },
                ],
              },
            ],
          });
        }
      }

      if (currentMethod) {
        report({
          code: 'NL005',
          source: 'NexoLint',
          line: lineNum,
          column: maybeMethodKw.col,
          endLine: lineNum,
          endColumn: nameTok.endCol,
          severity: 'error',
          message: `Вложенное объявление «${nameTok.text}» внутри незакрытого метода «${currentMethod.name}»`,
        });
        finishMethod(lineNum - 1);
      }

      // Check duplicate method name in module (only if in same preprocessor branch)
      const pKey = currentPreprocKey();
      const prevMethod = seenMethodNames.get(nameTok.lower);
      if (prevMethod && prevMethod.preprocKey === pKey) {
        report({
          code: 'NL008',
          source: 'NexoLint',
          line: lineNum,
          column: nameTok.col,
          endLine: lineNum,
          endColumn: nameTok.endCol,
          severity: 'error',
          message: `Метод с именем «${nameTok.text}» уже объявлен в этом модуле на строке ${prevMethod.line}`,
        });
      }

      // Method outside #Region
      if (regionStack.length === 0) {
        report({
          code: 'NL106',
          source: 'NexoLint',
          line: lineNum,
          column: 1,
          endLine: lineNum,
          endColumn: nameTok.endCol,
          severity: 'warning',
          message: `${kind === 'function' ? 'Функция' : 'Процедура'} «${nameTok.text}» объявлена вне #Область ... #КонецОбласти`,
        });
      }

      const methodInfo: NexoLintMethodInfo = {
        name: nameTok.text,
        nameLower: nameTok.lower,
        kind,
        isAsync,
        isExport,
        directive: pendingDirective,
        line: lineNum,
        headerEndLine: headerEndIdx + 1,
        endLine: headerEndIdx + 1,
        params,
        minArgs: params.filter((p) => !p.hasDefault).length,
        maxArgs: params.length,
        paramsRaw: paramTokens.map((t) => t.text).join(' ').replace(/\s+,/g, ','),
      };
      methods.push(methodInfo);
      if (!prevMethod) seenMethodNames.set(nameTok.lower, { ...methodInfo, preprocKey: pKey });
      methodByHeaderLine.set(lineNum, methodInfo);

      currentMethod = methodInfo;
      currentMethodHasReturn = false;
      currentMethodHasExecutable = false;
      currentMethodVars.clear();
      for (const p of params) {
        currentMethodVars.set(p.nameLower, {
          line: p.line,
          col: p.col,
          endCol: p.col + p.name.length,
          isDecl: false,
          used: false,
          isParam: true,
        });
      }
      currentMethodIfConds.clear();
      unreachableSinceLine = null;
      pendingDirective = '';
      pendingDirectiveKind = '';

      i = headerEndIdx;
      continue;
    }

    // --- Method closer (КонецПроцедуры / КонецФункции) ---
    if (
      toks[0].kind === 'word' &&
      (toks[0].lower === 'конецпроцедуры' ||
        toks[0].lower === 'endprocedure' ||
        toks[0].lower === 'конецфункции' ||
        toks[0].lower === 'endfunction')
    ) {
      const closesFunc = toks[0].lower === 'конецфункции' || toks[0].lower === 'endfunction';
      if (toks[1]?.text === ';') {
        report({
          code: 'NL109',
          source: 'NexoLint',
          line: lineNum,
          column: toks[1].col,
          endLine: lineNum,
          endColumn: toks[1].endCol,
          severity: 'warning',
          message: `Лишняя «;» после «${toks[0].text}»`,
          fixes: [
            {
              title: 'Удалить лишнюю «;»',
              isPreferred: true,
              edits: [{ startLine: lineNum, startColumn: toks[1].col, endLine: lineNum, endColumn: toks[1].endCol, newText: '' }],
            },
          ],
        });
      }
      if (!currentMethod) {
        report({
          code: 'NL005',
          source: 'NexoLint',
          line: lineNum,
          column: toks[0].col,
          endLine: lineNum,
          endColumn: toks[0].endCol,
          severity: 'error',
          message: `Лишний «${toks[0].text}» без объявления процедуры/функции`,
        });
      } else {
        if (closesFunc && currentMethod.kind === 'procedure') {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: toks[0].col,
            endLine: lineNum,
            endColumn: toks[0].endCol,
            severity: 'error',
            message: `Процедура «${currentMethod.name}» закрыта «${toks[0].text}» вместо «КонецПроцедуры»`,
            fixes: [
              {
                title: 'Заменить на «КонецПроцедуры»',
                isPreferred: true,
                edits: [{ startLine: lineNum, startColumn: toks[0].col, endLine: lineNum, endColumn: toks[0].endCol, newText: 'КонецПроцедуры' }],
              },
            ],
          });
        } else if (!closesFunc && currentMethod.kind === 'function') {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: toks[0].col,
            endLine: lineNum,
            endColumn: toks[0].endCol,
            severity: 'error',
            message: `Функция «${currentMethod.name}» закрыта «${toks[0].text}» вместо «КонецФункции»`,
            fixes: [
              {
                title: 'Заменить на «КонецФункции»',
                isPreferred: true,
                edits: [{ startLine: lineNum, startColumn: toks[0].col, endLine: lineNum, endColumn: toks[0].endCol, newText: 'КонецФункции' }],
              },
            ],
          });
        }
        finishMethod(lineNum);
      }
      pendingDirective = '';
      pendingDirectiveKind = '';
      continue;
    }

    // --- Перем / Var declarations ---
    if (toks[0].kind === 'word' && (toks[0].lower === 'перем' || toks[0].lower === 'var')) {
      if (currentMethod && currentMethodHasExecutable) {
        report({
          code: 'NL009',
          source: 'NexoLint',
          line: lineNum,
          column: toks[0].col,
          endLine: lineNum,
          endColumn: toks[0].endCol,
          severity: 'error',
          message: 'Объявление «Перем» внутри метода должно располагаться до первого исполняемого оператора',
        });
      }
      const isExportVar = toks.some((t) => t.lower === 'экспорт' || t.lower === 'export');
      if (currentMethod && isExportVar) {
        report({
          code: 'NL009',
          source: 'NexoLint',
          line: lineNum,
          column: toks[0].col,
          endLine: lineNum,
          endColumn: raw.length + 1,
          severity: 'error',
          message: 'Локальная переменная метода не может быть объявлена с ключевым словом «Экспорт»',
        });
      }
      // Extract variable names (separated by commas before ';')
      let k = 1;
      while (k < toks.length) {
        if (toks[k].text === ';' || toks[k].lower === 'экспорт' || toks[k].lower === 'export') break;
        if (toks[k].kind === 'word') {
          const vt = toks[k];
          if (!currentMethod) {
            moduleVars.push({
              name: vt.text,
              line: lineNum,
              isExport: isExportVar,
              directive: pendingDirective || undefined,
            });
            moduleVarSet.add(vt.lower);
          } else {
            const existing = currentMethodVars.get(vt.lower);
            if (existing && existing.isDecl) {
              report({
                code: 'NL009',
                source: 'NexoLint',
                line: lineNum,
                column: vt.col,
                endLine: lineNum,
                endColumn: vt.endCol,
                severity: 'error',
                message: `Переменная «${vt.text}» уже объявлена в этом методе на строке ${existing.line}`,
              });
            } else {
              currentMethodVars.set(vt.lower, {
                line: lineNum,
                col: vt.col,
                endCol: vt.endCol,
                isDecl: true,
                used: false,
                isParam: false,
              });
            }
          }
        }
        k++;
      }
      pendingDirective = '';
      pendingDirectiveKind = '';
      continue;
    }

    pendingDirective = '';
    pendingDirectiveKind = '';

    // Check unreachable code inside current method (ignore labels & block closers)
    const firstTok = toks[0];
    const isCloserOrBranch =
      firstTok.kind === 'word' && BLOCK_CLOSER_START_WORDS.has(firstTok.lower);
    const isLabel = firstTok.kind === 'label';

    if (unreachableSinceLine !== null && blockStack.length === unreachableBlockDepth) {
      if (isCloserOrBranch || isLabel) {
        unreachableSinceLine = null;
      } else {
        report({
          code: 'NL101',
          source: 'NexoLint',
          line: lineNum,
          column: firstTok.col,
          endLine: lineNum,
          endColumn: raw.length + 1,
          severity: 'warning',
          message: `Недостижимый код после оператора выхода на строке ${unreachableSinceLine}`,
          fixes: [
            {
              title: 'Удалить недостижимую строку',
              edits: [{ startLine: lineNum, startColumn: 1, endLine: lineNum + 1, endColumn: 1, newText: '' }],
            },
          ],
        });
        unreachableSinceLine = null; // report once per dead block
      }
    }

    // Track whether an Except block has any statements
    if (blockStack.length > 0 && !isCloserOrBranch) {
      const topBlk = blockStack[blockStack.length - 1];
      if (topBlk.kind === 'try' && topBlk.hasExcept) {
        topBlk.exceptHasBody = true;
      }
    }

    if (currentMethod && !isLabel && !isCloserOrBranch) {
      currentMethodHasExecutable = true;
    }

    // --- Check empty/broken expressions & double operators on this line ---
    for (let tIdx = 0; tIdx < toks.length; tIdx++) {
      const cur = toks[tIdx];
      const next = toks[tIdx + 1];

      // "= ;"
      if (cur.text === '=' && next?.text === ';') {
        report({
          code: 'NL007',
          source: 'NexoLint',
          line: lineNum,
          column: cur.col,
          endLine: lineNum,
          endColumn: next.endCol,
          severity: 'error',
          message: 'После «=» ожидается выражение',
        });
      }

      // Empty ";;" double semicolon
      if (cur.text === ';' && next?.text === ';') {
        report({
          code: 'NL109',
          source: 'NexoLint',
          line: lineNum,
          column: next.col,
          endLine: lineNum,
          endColumn: next.endCol,
          severity: 'warning',
          message: 'Лишняя точка с запятой «;;»',
          fixes: [
            {
              title: 'Удалить лишнюю «;»',
              isPreferred: true,
              edits: [{ startLine: lineNum, startColumn: next.col, endLine: lineNum, endColumn: next.endCol, newText: '' }],
            },
          ],
        });
      }

      // Double binary operators: "+ *", "* /", "= *", etc. (allowing unary + and - after =, (, [, ,, <, >, <=, >=, <>)
      if (cur.kind === 'op' && next?.kind === 'op') {
        const unaryOk = (next.text === '+' || next.text === '-') && ['=', '<>', '<', '>', '<=', '>=', '+', '-', '*', '/', '%'].includes(cur.text);
        if (!unaryOk) {
          report({
            code: 'NL007',
            source: 'NexoLint',
            line: lineNum,
            column: cur.col,
            endLine: lineNum,
            endColumn: next.endCol,
            severity: 'error',
            message: `Некорректное сочетание операторов «${cur.text} ${next.text}»`,
          });
        }
      }

      // Trailing dot before ';' or ')'
      if (cur.text === '.' && (!next || next.text === ';' || next.text === ')' || next.text === ',')) {
        report({
          code: 'NL007',
          source: 'NexoLint',
          line: lineNum,
          column: cur.col,
          endLine: lineNum,
          endColumn: cur.endCol,
          severity: 'error',
          message: 'После точки «.» ожидается имя свойства или метода',
        });
      }

      // Missing "Новый" before known 1C constructor type: e.g. "= Структура()" or "= Массив()"
      if (
        cur.kind === 'word' &&
        CONSTRUCTOR_TYPES.has(cur.lower) &&
        next?.text === '(' &&
        tIdx > 0 &&
        toks[tIdx - 1].text !== '.' &&
        toks[tIdx - 1].lower !== 'новый' &&
        toks[tIdx - 1].lower !== 'new' &&
        !seenMethodNames.has(cur.lower)
      ) {
        report({
          code: 'NL110',
          source: 'NexoLint',
          line: lineNum,
          column: cur.col,
          endLine: lineNum,
          endColumn: cur.endCol,
          severity: 'error',
          message: `Пропущено ключевое слово «Новый» перед конструктором «${cur.text}()»`,
          fixes: [
            {
              title: `Добавить «Новый » перед «${cur.text}»`,
              isPreferred: true,
              edits: [{ startLine: lineNum, startColumn: cur.col, endLine: lineNum, endColumn: cur.col, newText: 'Новый ' }],
            },
          ],
        });
      }

      // Await (Ждать) outside Async method
      if (cur.kind === 'word' && (cur.lower === 'ждать' || cur.lower === 'await') && currentMethod && !currentMethod.isAsync) {
        report({
          code: 'NL008',
          source: 'NexoLint',
          line: lineNum,
          column: cur.col,
          endLine: lineNum,
          endColumn: cur.endCol,
          severity: 'error',
          message: `Оператор «${cur.text}» можно использовать только внутри Асинх процедуры/функции`,
          fixes: [
            {
              title: `Добавить модификатор «Асинх » к методу «${currentMethod.name}»`,
              isPreferred: true,
              edits: [
                {
                  startLine: currentMethod.line,
                  startColumn: 1,
                  endLine: currentMethod.line,
                  endColumn: 1,
                  newText: 'Асинх ',
                },
              ],
            },
          ],
        });
      }

      // Security warning: Выполнить / Вычислить
      if (
        cur.kind === 'word' &&
        (cur.lower === 'выполнить' || cur.lower === 'execute' || cur.lower === 'вычислить' || cur.lower === 'eval') &&
        next?.text === '(' &&
        (tIdx === 0 || toks[tIdx - 1].text !== '.')
      ) {
        report({
          code: 'NL108',
          source: 'NexoLint',
          line: lineNum,
          column: cur.col,
          endLine: lineNum,
          endColumn: cur.endCol,
          severity: 'warning',
          message: `Использование «${cur.text}()» потенциально небезопасно — по возможности замените явной логикой`,
        });
      }

      // Mark return anywhere on line (e.g. single-line "Если А Тогда Возврат Истина; КонецЕсли;")
      if (currentMethod && cur.kind === 'word' && (cur.lower === 'возврат' || cur.lower === 'return') && (tIdx === 0 || toks[tIdx - 1].text !== '.')) {
        currentMethodHasReturn = true;
      }

      // Check variable reads & undefined variables (NL012) inside current method
      const meaningfulCount = toks.filter((t) => t.text !== ';').length;
      const isBareTypoLine = meaningfulCount === 1 && toks[0].kind === 'word' && !STANDALONE_VALID.has(toks[0].lower);
      const isTwoWordTypoStart = tIdx === 0 && meaningfulCount >= 2 && toks[0].kind === 'word' && !KEYWORD_SET.has(toks[0].lower) && toks[1]?.kind === 'word';
      if (currentMethod && cur.kind === 'word' && !KEYWORD_SET.has(cur.lower) && !isBareTypoLine && !isTwoWordTypoStart) {
        const isMemberAccess = tIdx > 0 && toks[tIdx - 1].text === '.';
        const isCallTarget = next?.text === '(';
        const isDotReceiver = next?.text === '.';
        const prevTok = tIdx > 0 ? toks[tIdx - 1] : undefined;
        const isNewType = prevTok && (prevTok.lower === 'новый' || prevTok.lower === 'new');
        const isLoopVarDecl =
          (prevTok && (prevTok.lower === 'для' || prevTok.lower === 'for' || prevTok.lower === 'каждого' || prevTok.lower === 'each'));
        const isLhsAssignment =
          (tIdx === 0 || prevTok?.text === ';' || prevTok?.lower === 'тогда' || prevTok?.lower === 'then' || prevTok?.lower === 'иначе' || prevTok?.lower === 'else' || prevTok?.lower === 'цикл' || prevTok?.lower === 'do') &&
          next?.text === '=';

        if (isLoopVarDecl || isLhsAssignment) {
          if (!currentMethodVars.has(cur.lower)) {
            currentMethodVars.set(cur.lower, {
              line: lineNum,
              col: cur.col,
              endCol: cur.endCol,
              isDecl: false,
              used: false,
              isParam: false,
            });
          }
        } else if (!isMemberAccess && !isCallTarget && !isNewType && diagnostics.length < MAX_DIAGNOSTICS) {
          const v = currentMethodVars.get(cur.lower);
          if (v) {
            v.used = true;
          } else {
            const isModuleVar = moduleVarSet.has(cur.lower);
            const isKnownGlobal = GLOBAL_1C_PROPERTIES_SET.has(cur.lower);
            const isExtraKnown = extraKnownSet.has(cur.lower);

            if (!isModuleVar && !isKnownGlobal && !isExtraKnown) {
              // Build candidate names from local vars/params + module vars for typo suggestions
              const localNames: string[] = [];
              for (const p of currentMethod.params) localNames.push(p.name);
              for (const mv of moduleVars) localNames.push(mv.name);
              for (const [k, info] of currentMethodVars) {
                if (!info.isParam) {
                  const origName = (lines[info.line - 1] ?? '').slice(info.col - 1, info.endCol - 1);
                  if (origName) localNames.push(origName);
                  else localNames.push(k);
                }
              }
              const closestLocal = findClosestCandidate(cur.text, localNames, 2);
              const closestGlobal = !closestLocal
                ? findClosestCandidate(cur.text, ['ЭтотОбъект', 'ЭтаФорма', 'Истина', 'Ложь', 'Неопределено'], 2)
                : null;
              const suggestion = closestLocal || closestGlobal;

              if (isDotReceiver) {
                // For "Объект.Свойство", only flag if it's a clear typo of a local variable (never flag CommonModules!)
                if (closestLocal) {
                  report({
                    code: 'NL012',
                    source: 'NexoLint',
                    line: lineNum,
                    column: cur.col,
                    endLine: lineNum,
                    endColumn: cur.endCol,
                    severity: 'error',
                    message: `Переменная «${cur.text}» не определена. Возможно, имелось в виду «${closestLocal}»`,
                    fixes: [
                      {
                        title: `Заменить «${cur.text}» на «${closestLocal}»`,
                        isPreferred: true,
                        edits: [{ startLine: lineNum, startColumn: cur.col, endLine: lineNum, endColumn: cur.endCol, newText: closestLocal }],
                      },
                    ],
                  });
                }
              } else {
                // Standalone variable read (e.g. "Сообщить(цв);", "ПродолжитьВызов(Откаыз);")
                report({
                  code: 'NL012',
                  source: 'NexoLint',
                  line: lineNum,
                  column: cur.col,
                  endLine: lineNum,
                  endColumn: cur.endCol,
                  severity: 'error',
                  message: suggestion
                    ? `Переменная «${cur.text}» не определена. Возможно, имелось в виду «${suggestion}»`
                    : `Переменная «${cur.text}» не определена`,
                  fixes: suggestion
                    ? [
                        {
                          title: `Заменить «${cur.text}» на «${suggestion}»`,
                          isPreferred: true,
                          edits: [{ startLine: lineNum, startColumn: cur.col, endLine: lineNum, endColumn: cur.endCol, newText: suggestion }],
                        },
                      ]
                    : [
                        {
                          title: `Объявить локальную переменную «Перем ${cur.text};»`,
                          edits: [
                            {
                              startLine: currentMethod.headerEndLine + 1,
                              startColumn: 1,
                              endLine: currentMethod.headerEndLine + 1,
                              endColumn: 1,
                              newText: `\tПерем ${cur.text};\n`,
                            },
                          ],
                        },
                      ],
                });
              }
            }
          }
        }
      }
    }

    // --- Self-assignment check: "А = А;" ---
    if (
      toks.length >= 3 &&
      toks[0].kind === 'word' &&
      !KEYWORD_SET.has(toks[0].lower) &&
      toks[1].text === '=' &&
      toks[2].kind === 'word' &&
      toks[2].lower === toks[0].lower &&
      (toks.length === 3 || (toks.length === 4 && toks[3].text === ';'))
    ) {
      report({
        code: 'NL104',
        source: 'NexoLint',
        line: lineNum,
        column: toks[0].col,
        endLine: lineNum,
        endColumn: toks[2].endCol,
        severity: 'warning',
        message: `Переменной «${toks[0].text}» присваивается её собственное значение`,
        fixes: [
          {
            title: 'Удалить бессмысленное присваивание',
            edits: [{ startLine: lineNum, startColumn: 1, endLine: lineNum + 1, endColumn: 1, newText: '' }],
          },
        ],
      });
    }

    // --- Check Return (Возврат) semantics ---
    if (firstTok.kind === 'word' && (firstTok.lower === 'возврат' || firstTok.lower === 'return')) {
      const hasValue = toks.length > 1 && toks[1].text !== ';';
      if (currentMethod) {
        currentMethodHasReturn = true;
        if (currentMethod.kind === 'procedure' && hasValue) {
          report({
            code: 'NL008',
            source: 'NexoLint',
            line: lineNum,
            column: firstTok.col,
            endLine: lineNum,
            endColumn: raw.length + 1,
            severity: 'error',
            message: `Процедура «${currentMethod.name}» не может возвращать значение`,
            fixes: [
              {
                title: 'Убрать возвращаемое значение (оставить «Возврат;»)',
                isPreferred: true,
                edits: [
                  {
                    startLine: lineNum,
                    startColumn: firstTok.col,
                    endLine: lineNum,
                    endColumn: raw.trimEnd().length + 1,
                    newText: 'Возврат;',
                  },
                ],
              },
            ],
          });
        } else if (currentMethod.kind === 'function' && !hasValue) {
          report({
            code: 'NL008',
            source: 'NexoLint',
            line: lineNum,
            column: firstTok.col,
            endLine: lineNum,
            endColumn: raw.length + 1,
            severity: 'error',
            message: `Функция «${currentMethod.name}» должна возвращать значение в операторе Возврат`,
            fixes: [
              {
                title: 'Заменить на «Возврат Неопределено;»',
                isPreferred: true,
                edits: [
                  {
                    startLine: lineNum,
                    startColumn: firstTok.col,
                    endLine: lineNum,
                    endColumn: raw.trimEnd().length + 1,
                    newText: 'Возврат Неопределено;',
                  },
                ],
              },
            ],
          });
        }
      }
      unreachableSinceLine = lineNum;
      unreachableBlockDepth = blockStack.length;
    }

    // --- Check Break / Continue outside loop ---
    if (
      firstTok.kind === 'word' &&
      (firstTok.lower === 'прервать' ||
        firstTok.lower === 'break' ||
        firstTok.lower === 'продолжить' ||
        firstTok.lower === 'continue')
    ) {
      if (!blockStack.some((b) => b.kind === 'loop')) {
        report({
          code: 'NL005',
          source: 'NexoLint',
          line: lineNum,
          column: firstTok.col,
          endLine: lineNum,
          endColumn: firstTok.endCol,
          severity: 'error',
          message: `Оператор «${firstTok.text}» допустим только внутри цикла Для/Пока`,
        });
      } else {
        unreachableSinceLine = lineNum;
        unreachableBlockDepth = blockStack.length;
      }
    }

    // --- Check Raise marks unreachable ---
    if (firstTok.kind === 'word' && (firstTok.lower === 'вызватьисключение' || firstTok.lower === 'raise')) {
      unreachableSinceLine = lineNum;
      unreachableBlockDepth = blockStack.length;
    }

    // --- Check standalone unknown identifier / keyword typo (when not inside parens, multiline string, or continuation) ---
    if (!lineIsContinuation[i]) {
      const meaningful = toks.filter((t) => t.text !== ';');
      if (meaningful.length === 1 && meaningful[0].kind === 'word') {
        const w = meaningful[0];
        if (!STANDALONE_VALID.has(w.lower)) {
          const closest = findClosestCandidate(w.text, ALL_BSL_KEYWORDS_CANONICAL, 2);
          report({
            code: 'NL006',
            source: 'NexoLint',
            line: lineNum,
            column: w.col,
            endLine: lineNum,
            endColumn: w.endCol,
            severity: 'error',
            message: closest
              ? `Синтаксическая ошибка: неизвестный оператор «${w.text}» (возможно, «${closest}»?)`
              : `Синтаксическая ошибка: неизвестный оператор «${w.text}»`,
            fixes: closest
              ? [
                  {
                    title: `Заменить «${w.text}» на «${closest}»`,
                    isPreferred: true,
                    edits: [{ startLine: lineNum, startColumn: w.col, endLine: lineNum, endColumn: w.endCol, newText: closest }],
                  },
                ]
              : undefined,
          });
          continue;
        }
      }

      // Two-word starter typo (e.g., "Процедувра Имя()", "Елси А = 1 Тогда", "Возрат 1;")
      if (
        meaningful.length >= 2 &&
        meaningful[0].kind === 'word' &&
        !KEYWORD_SET.has(meaningful[0].lower) &&
        meaningful[1].kind === 'word'
      ) {
        const w = meaningful[0];
        const closest = findClosestCandidate(w.text, ALL_BSL_KEYWORDS_CANONICAL, 2);
        report({
          code: 'NL006',
          source: 'NexoLint',
          line: lineNum,
          column: w.col,
          endLine: lineNum,
          endColumn: w.endCol,
          severity: 'error',
          message: closest
            ? `Синтаксическая ошибка: неизвестное ключевое слово «${w.text}» (возможно, «${closest}»?)`
            : `Синтаксическая ошибка: неожиданное слово «${w.text}» перед «${meaningful[1].text}»`,
          fixes: closest
            ? [
                {
                  title: `Заменить «${w.text}» на «${closest}»`,
                  isPreferred: true,
                  edits: [{ startLine: lineNum, startColumn: w.col, endLine: lineNum, endColumn: w.endCol, newText: closest }],
                },
              ]
            : undefined,
        });
        continue;
      }
    }

    // --- Block structure analysis (If/ElsIf/Else/EndIf, For/While/EndDo, Try/Except/EndTry) ---
    for (let tIdx = 0; tIdx < toks.length; tIdx++) {
      const tok = toks[tIdx];
      if (tok.kind !== 'word') continue;
      // Ignore member access like "Объект.Если" or "Параметры.Для"
      if (tIdx > 0 && toks[tIdx - 1].text === '.') continue;
      const tl = tok.lower;

      if (tl === 'если' || tl === 'if') {
        // Check empty condition "Если Тогда"
        const nextTok = toks[tIdx + 1];
        if (nextTok && (nextTok.lower === 'тогда' || nextTok.lower === 'then')) {
          report({
            code: 'NL007',
            source: 'NexoLint',
            line: lineNum,
            column: tok.col,
            endLine: lineNum,
            endColumn: nextTok.endCol,
            severity: 'error',
            message: 'Пропущено условие между «Если» и «Тогда»',
          });
        }
        // Check missing Тогда (on single-line Если or scan ahead until next statement/closer)
        let hasThen = toks.slice(tIdx + 1).some((t) => t.lower === 'тогда' || t.lower === 'then');
        if (!hasThen) {
          for (let look = i + 1; look < Math.min(lines.length, i + 12); look++) {
            const lt = lineTokens[look];
            if (lt.length === 0) continue;
            if (lt.some((t) => t.lower === 'тогда' || t.lower === 'then')) {
              hasThen = true;
              break;
            }
            if (lt[0].kind === 'word' && (STATEMENT_START_WORDS.has(lt[0].lower) || BLOCK_CLOSER_START_WORDS.has(lt[0].lower))) {
              break;
            }
            if (lt.some((t) => t.text === ';')) break;
          }
        }
        if (!hasThen) {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: tok.col,
            endLine: lineNum,
            endColumn: raw.length + 1,
            severity: 'error',
            message: 'Отсутствует ключевое слово «Тогда» в операторе Если',
            fixes: [
              {
                title: 'Добавить « Тогда» в конец строки',
                isPreferred: true,
                edits: [{ startLine: lineNum, startColumn: raw.trimEnd().length + 1, endLine: lineNum, endColumn: raw.trimEnd().length + 1, newText: ' Тогда' }],
              },
            ],
          });
        }
        // Check identical comparison like "Если А = А Тогда"
        const thenPos = toks.findIndex((t, idx2) => idx2 > tIdx && (t.lower === 'тогда' || t.lower === 'then'));
        const condSlice = thenPos > tIdx ? toks.slice(tIdx + 1, thenPos) : [];
        if (condSlice.length === 3 && (condSlice[1].text === '=' || condSlice[1].text === '<>') && condSlice[0].lower === condSlice[2].lower && condSlice[0].kind === 'word') {
          report({
            code: 'NL105',
            source: 'NexoLint',
            line: lineNum,
            column: condSlice[0].col,
            endLine: lineNum,
            endColumn: condSlice[2].endCol,
            severity: 'warning',
            message: `Сравнение «${condSlice[0].text} ${condSlice[1].text} ${condSlice[2].text}» всегда даёт один и тот же результат`,
          });
        }
        const condKey = condSlice.map((t) => t.lower).join(' ');
        blockStack.push({ kind: 'if', line: lineNum, col: tok.col, hasElse: false });
        if (condKey) {
          currentMethodIfConds.set(blockStack.length, new Set([condKey]));
        }
      } else if (tl === 'иначеесли' || tl === 'elsif') {
        const top = blockStack[blockStack.length - 1];
        if (!top || top.kind !== 'if') {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: tok.col,
            endLine: lineNum,
            endColumn: tok.endCol,
            severity: 'error',
            message: `«${tok.text}» без открывающего «Если»`,
          });
        } else if (top.hasElse) {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: tok.col,
            endLine: lineNum,
            endColumn: tok.endCol,
            severity: 'error',
            message: `«${tok.text}» не может располагаться после «Иначе»`,
          });
        }
        const nextTok = toks[tIdx + 1];
        if (nextTok && (nextTok.lower === 'тогда' || nextTok.lower === 'then')) {
          report({
            code: 'NL007',
            source: 'NexoLint',
            line: lineNum,
            column: tok.col,
            endLine: lineNum,
            endColumn: nextTok.endCol,
            severity: 'error',
            message: 'Пропущено условие между «ИначеЕсли» и «Тогда»',
          });
        }
        const thenPos = toks.findIndex((t, idx2) => idx2 > tIdx && (t.lower === 'тогда' || t.lower === 'then'));
        const condSlice = thenPos > tIdx ? toks.slice(tIdx + 1, thenPos) : [];
        const condKey = condSlice.map((t) => t.lower).join(' ');
        const condSet = currentMethodIfConds.get(blockStack.length);
        if (condKey && condSet) {
          if (condSet.has(condKey)) {
            report({
              code: 'NL105',
              source: 'NexoLint',
              line: lineNum,
              column: tok.col,
              endLine: lineNum,
              endColumn: raw.length + 1,
              severity: 'warning',
              message: 'Дублирующееся условие в ветке ИначеЕсли — эта ветка никогда не выполнится',
            });
          } else {
            condSet.add(condKey);
          }
        }
      } else if (tl === 'иначе' || tl === 'else') {
        const top = blockStack[blockStack.length - 1];
        if (!top || top.kind !== 'if') {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: tok.col,
            endLine: lineNum,
            endColumn: tok.endCol,
            severity: 'error',
            message: `«${tok.text}» без открывающего «Если»`,
          });
        } else if (top.hasElse) {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: tok.col,
            endLine: lineNum,
            endColumn: tok.endCol,
            severity: 'error',
            message: 'Повторная ветка «Иначе» внутри одного блока Если',
          });
        } else {
          top.hasElse = true;
        }
      } else if (tl === 'конецесли' || tl === 'endif') {
        const idxIf = [...blockStack].reverse().findIndex((b) => b.kind === 'if');
        if (idxIf === -1) {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: tok.col,
            endLine: lineNum,
            endColumn: tok.endCol,
            severity: 'error',
            message: `Лишний «${tok.text}» без открывающего «Если»`,
          });
        } else {
          currentMethodIfConds.delete(blockStack.length);
          blockStack.splice(blockStack.length - 1 - idxIf, 1);
        }
      } else if (tl === 'для' || tl === 'for' || tl === 'пока' || tl === 'while') {
        // Check missing Цикл
        let hasDo = toks.slice(tIdx + 1).some((t) => t.lower === 'цикл' || t.lower === 'do');
        if (!hasDo) {
          for (let look = i + 1; look < Math.min(lines.length, i + 8); look++) {
            const lt = lineTokens[look];
            if (lt.length === 0) continue;
            if (lt.some((t) => t.lower === 'цикл' || t.lower === 'do')) {
              hasDo = true;
              break;
            }
            if (lt[0].kind === 'word' && (STATEMENT_START_WORDS.has(lt[0].lower) || BLOCK_CLOSER_START_WORDS.has(lt[0].lower))) {
              break;
            }
            if (lt.some((t) => t.text === ';')) break;
          }
        }
        if (!hasDo) {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: tok.col,
            endLine: lineNum,
            endColumn: raw.length + 1,
            severity: 'error',
            message: `Отсутствует ключевое слово «Цикл» в операторе ${tok.text}`,
            fixes: [
              {
                title: 'Добавить « Цикл» в конец строки',
                isPreferred: true,
                edits: [{ startLine: lineNum, startColumn: raw.trimEnd().length + 1, endLine: lineNum, endColumn: raw.trimEnd().length + 1, newText: ' Цикл' }],
              },
            ],
          });
        }
        // Check Для Каждого ... Из vs Для И = ... По
        if (tl === 'для' || tl === 'for') {
          const rest = toks.slice(tIdx + 1);
          const isEach = rest[0] && (rest[0].lower === 'каждого' || rest[0].lower === 'each');
          if (isEach) {
            if (!rest.some((t) => t.lower === 'из' || t.lower === 'in') && hasDo) {
              report({
                code: 'NL007',
                source: 'NexoLint',
                line: lineNum,
                column: tok.col,
                endLine: lineNum,
                endColumn: raw.length + 1,
                severity: 'error',
                message: 'В цикле «Для Каждого» отсутствует ключевое слово «Из»',
              });
            }
          } else {
            if (!rest.some((t) => t.lower === 'по' || t.lower === 'to') && hasDo) {
              report({
                code: 'NL007',
                source: 'NexoLint',
                line: lineNum,
                column: tok.col,
                endLine: lineNum,
                endColumn: raw.length + 1,
                severity: 'error',
                message: 'В счётном цикле «Для» отсутствует ключевое слово «По»',
              });
            }
          }
        }
        blockStack.push({ kind: 'loop', line: lineNum, col: tok.col });
      } else if (tl === 'конеццикла' || tl === 'enddo') {
        const idxLoop = [...blockStack].reverse().findIndex((b) => b.kind === 'loop');
        if (idxLoop === -1) {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: tok.col,
            endLine: lineNum,
            endColumn: tok.endCol,
            severity: 'error',
            message: `Лишний «${tok.text}» без открывающего цикла Для/Пока`,
          });
        } else {
          blockStack.splice(blockStack.length - 1 - idxLoop, 1);
        }
      } else if (tl === 'попытка' || tl === 'try') {
        blockStack.push({ kind: 'try', line: lineNum, col: tok.col, hasExcept: false, exceptHasBody: false });
      } else if (tl === 'исключение' || tl === 'except') {
        const top = blockStack[blockStack.length - 1];
        if (!top || top.kind !== 'try') {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: tok.col,
            endLine: lineNum,
            endColumn: tok.endCol,
            severity: 'error',
            message: `«${tok.text}» без открывающей «Попытка»`,
          });
        } else if (top.hasExcept) {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: tok.col,
            endLine: lineNum,
            endColumn: tok.endCol,
            severity: 'error',
            message: 'Повторный блок «Исключение» внутри одной Попытки',
          });
        } else {
          top.hasExcept = true;
          top.exceptLine = lineNum;
        }
      } else if (tl === 'конецпопытки' || tl === 'endtry') {
        const idxTry = [...blockStack].reverse().findIndex((b) => b.kind === 'try');
        if (idxTry === -1) {
          report({
            code: 'NL005',
            source: 'NexoLint',
            line: lineNum,
            column: tok.col,
            endLine: lineNum,
            endColumn: tok.endCol,
            severity: 'error',
            message: `Лишний «${tok.text}» без открывающей «Попытка»`,
          });
        } else {
          const blk = blockStack[blockStack.length - 1 - idxTry];
          blockStack.splice(blockStack.length - 1 - idxTry, 1);
          if (!blk.hasExcept) {
            report({
              code: 'NL005',
              source: 'NexoLint',
              line: lineNum,
              column: tok.col,
              endLine: lineNum,
              endColumn: tok.endCol,
              severity: 'error',
              message: 'В блоке Попытка ... КонецПопытки отсутствует секция «Исключение»',
              fixes: [
                {
                  title: 'Вставить секцию «Исключение» перед КонецПопытки',
                  isPreferred: true,
                  edits: [
                    {
                      startLine: lineNum,
                      startColumn: 1,
                      endLine: lineNum,
                      endColumn: 1,
                      newText: '\tИсключение\n\t\tВызватьИсключение;\n',
                    },
                  ],
                },
              ],
            });
          } else if (!blk.exceptHasBody && blk.exceptLine) {
            // Check if there is at least a comment explaining why the catch is empty
            let hasComment = false;
            for (let cl = blk.exceptLine; cl < lineNum - 1; cl++) {
              if (/^\s*\/\//.test(lines[cl] ?? '')) {
                hasComment = true;
                break;
              }
            }
            if (!hasComment) {
              report({
                code: 'NL102',
                source: 'NexoLint',
                line: blk.exceptLine,
                column: 1,
                endLine: lineNum,
                endColumn: tok.endCol,
                severity: 'warning',
                message: 'Пустой блок «Исключение» — ошибки молча проглатываются без логирования или комментария',
                fixes: [
                  {
                    title: 'Добавить «ЗаписьЖурналаРегистрации(...)»',
                    isPreferred: true,
                    edits: [
                      {
                        startLine: lineNum,
                        startColumn: 1,
                        endLine: lineNum,
                        endColumn: 1,
                        newText: '\t\tЗаписьЖурналаРегистрации("Ошибка", УровеньЖурналаРегистрации.Ошибка, , , ПодробноеПредставлениеОшибки(ИнформацияОбОшибке()));\n',
                      },
                    ],
                  },
                  {
                    title: 'Пробросить исключение (ВызватьИсключение;)',
                    edits: [
                      {
                        startLine: lineNum,
                        startColumn: 1,
                        endLine: lineNum,
                        endColumn: 1,
                        newText: '\t\tВызватьИсключение;\n',
                      },
                    ],
                  },
                ],
              });
            }
          }
        }
      }
    }

    // --- Missing semicolon check (NL004) ---
    // If current line looks like a complete statement NOT ending in ';' (and not inside parens/open string),
    // and the next non-empty code line starts a NEW statement (not a continuation operator and not a block closer), report NL004!
    if (!lineEndsInParens[i] && !lineEndsInString[i] && toks.length > 0) {
      const lastTok = toks[toks.length - 1];
      const endsWithSemicolon = lastTok.text === ';';
      const endsWithColon = lastTok.text === ':'; // Label definition "~Метка:"
      const endsWithOpen = lastTok.text === '(' || lastTok.text === '[' || lastTok.text === ',' || lastTok.text === '.' || lastTok.text === '?' || lastTok.kind === 'op';
      const endsWithContWord = lastTok.kind === 'word' && CONTINUATION_END_WORDS.has(lastTok.lower);
      const isMethodCloser = firstTok.kind === 'word' && (firstTok.lower === 'конецпроцедуры' || firstTok.lower === 'конецфункции' || firstTok.lower === 'endprocedure' || firstTok.lower === 'endfunction');

      if (!endsWithSemicolon && !endsWithColon && !endsWithOpen && !endsWithContWord && !isMethodCloser) {
        // Look ahead to the next non-empty, non-preproc, non-directive line
        let nextIdx = i + 1;
        while (nextIdx < lines.length && lineTokens[nextIdx].length === 0) nextIdx++;
        if (nextIdx < lines.length && !lineStartsInString[nextIdx]) {
          const nextToks = lineTokens[nextIdx];
          const nf = nextToks[0];
          const isNextPreprocOrDir = nf.kind === 'preproc' || nf.kind === 'directive';
          const isNextContPunct = nf.kind === 'op' || nf.text === ')' || nf.text === ']' || nf.text === ',' || nf.text === '.' || nf.text === ';';
          const isNextContWord = nf.kind === 'word' && CONTINUATION_START_WORDS.has(nf.lower);
          const isNextCloser = nf.kind === 'word' && BLOCK_CLOSER_START_WORDS.has(nf.lower);

          if (!isNextPreprocOrDir && !isNextContPunct && !isNextContWord && !isNextCloser) {
            // Check if next line clearly starts a new statement (keyword, assignment "X = ...", or call "Foo(...)")
            const nextStartsNewStmt =
              (nf.kind === 'word' && STATEMENT_START_WORDS.has(nf.lower)) ||
              (nf.kind === 'word' && nextToks[1]?.text === '=') ||
              (nf.kind === 'word' && nextToks[1]?.text === '(') ||
              (nf.kind === 'word' && nextToks[1]?.text === '.') ||
              nf.kind === 'label';

            if (nextStartsNewStmt) {
              const trimmedEndCol = raw.replace(/\s*(?:\/\/.*)?$/, '').length + 1;
              report({
                code: 'NL004',
                source: 'NexoLint',
                line: lineNum,
                column: lastTok.col,
                endLine: lineNum,
                endColumn: lastTok.endCol,
                severity: 'error',
                message: 'Пропущена точка с запятой «;» в конце оператора',
                fixes: [
                  {
                    title: 'Добавить «;» в конец строки',
                    isPreferred: true,
                    edits: [
                      {
                        startLine: lineNum,
                        startColumn: trimmedEndCol,
                        endLine: lineNum,
                        endColumn: trimmedEndCol,
                        newText: ';',
                      },
                    ],
                  },
                ],
              });
            }
          }
        }
      }
    }
  }

  // Finalize unclosed method at EOF
  if (currentMethod) {
    report({
      code: 'NL005',
      source: 'NexoLint',
      line: currentMethod.line,
      column: 1,
      endLine: currentMethod.line,
      endColumn: (lines[currentMethod.line - 1] ?? '').length + 1,
      severity: 'error',
      message: `Незакрытый метод «${currentMethod.name}» (отсутствует ${currentMethod.kind === 'function' ? 'КонецФункции' : 'КонецПроцедуры'})`,
      fixes: [
        {
          title: `Добавить «${currentMethod.kind === 'function' ? 'КонецФункции' : 'КонецПроцедуры'}» в конец файла`,
          isPreferred: true,
          edits: [
            {
              startLine: lines.length + 1,
              startColumn: 1,
              endLine: lines.length + 1,
              endColumn: 1,
              newText: `\n${currentMethod.kind === 'function' ? 'КонецФункции' : 'КонецПроцедуры'}\n`,
            },
          ],
        },
      ],
    });
    finishMethod(lines.length);
  }

  // Remaining unclosed brackets
  for (const br of bracketStack) {
    const closeChar = br.char === '(' ? ')' : ']';
    report({
      code: 'NL003',
      source: 'NexoLint',
      line: br.line,
      column: br.col,
      endLine: br.line,
      endColumn: br.col + 1,
      severity: 'error',
      message: `Не закрыта скобка «${br.char}»`,
      fixes: [
        {
          title: `Закрыть скобку «${closeChar}» в конце строки`,
          edits: [
            {
              startLine: br.line,
              startColumn: (lines[br.line - 1] ?? '').trimEnd().length + 1,
              endLine: br.line,
              endColumn: (lines[br.line - 1] ?? '').trimEnd().length + 1,
              newText: closeChar,
            },
          ],
        },
      ],
    });
  }

  // Unclosed regions & preprocessor #Если
  for (const reg of regionStack) {
    report({
      code: 'NL005',
      source: 'NexoLint',
      line: reg.line,
      column: 1,
      endLine: reg.line,
      endColumn: (lines[reg.line - 1] ?? '').length + 1,
      severity: 'error',
      message: `Незакрытая #Область ${reg.name}`,
      fixes: [
        {
          title: 'Добавить #КонецОбласти в конец файла',
          isPreferred: true,
          edits: [{ startLine: lines.length + 1, startColumn: 1, endLine: lines.length + 1, endColumn: 1, newText: '\n#КонецОбласти\n' }],
        },
      ],
    });
  }
  for (const pif of preprocIfStack) {
    report({
      code: 'NL005',
      source: 'NexoLint',
      line: pif.line,
      column: pif.col,
      endLine: pif.line,
      endColumn: pif.col + 5,
      severity: 'error',
      message: 'Незакрытая директива препроцессора #Если ... #КонецЕсли',
      fixes: [
        {
          title: 'Добавить #КонецЕсли в конец файла',
          edits: [{ startLine: lines.length + 1, startColumn: 1, endLine: lines.length + 1, endColumn: 1, newText: '\n#КонецЕсли\n' }],
        },
      ],
    });
  }

  // --- PASS 2: Local method call validation + Undefined procedure/function call detection (NL009, NL010, NL011) ---
  const allCandidateNames = [
    ...methods.map((m) => m.name),
    ...ALL_KNOWN_CALL_CANDIDATES,
  ];
  const callFuzzyCache = new Map<string, string | null>();
  const findMethodForLine = (line: number): NexoLintMethodInfo | undefined =>
    methods.find((m) => line >= m.line && line <= m.endLine);

  if (diagnostics.length < MAX_DIAGNOSTICS) {
    const allTokens: Token[] = [];
    for (let i = 0; i < lineTokens.length; i++) {
      if (lineTokens[i][0]?.kind === 'preproc' || lineTokens[i][0]?.kind === 'directive') continue;
      for (const t of lineTokens[i]) allTokens.push(t);
    }

    for (let k = 0; k < allTokens.length; k++) {
      if (diagnostics.length >= MAX_DIAGNOSTICS) break;
      const tok = allTokens[k];
      if (tok.kind !== 'word') continue;
      const prev = k > 0 ? allTokens[k - 1] : undefined;
      const next = allTokens[k + 1];
      if (!next || next.text !== '(') continue;
      // Skip method declarations & member calls ("Объект.Метод()") & constructors ("Новый Тип()")
      if (
        prev &&
        (prev.text === '.' ||
          prev.lower === 'процедура' ||
          prev.lower === 'функция' ||
          prev.lower === 'procedure' ||
          prev.lower === 'function' ||
          prev.lower === 'новый' ||
          prev.lower === 'new')
      ) {
        continue;
      }
      // Skip keywords followed by '(' like "Если (А)", "Возврат (1)", "Не (Флаг)", "Пока (Истина)", "ВызватьИсключение(...)"
      if (KEYWORD_SET.has(tok.lower)) continue;

      // NL011: Check ПродолжитьВызов / ProceedWithCall outside &Вместо / &ИзменениеИКонтроль
      if (tok.lower === 'продолжитьвызов' || tok.lower === 'proceedwithcall') {
        const enclosing = findMethodForLine(tok.line);
        if (
          enclosing &&
          !/&(вместо|instead|изменениеиконтроль|changeandvalidate)/i.test(enclosing.directive)
        ) {
          report({
            code: 'NL011',
            source: 'NexoLint',
            line: tok.line,
            column: tok.col,
            endLine: tok.line,
            endColumn: tok.endCol,
            severity: 'error',
            message: `«${tok.text}» можно вызывать только внутри метода расширения с аннотацией &Вместо или &ИзменениеИКонтроль`,
          });
        }
        continue;
      }

      const target = seenMethodNames.get(tok.lower);
      if (!target) {
        // Skip known 1C constructor types (already handled by NL110) and known platform/context/global methods
        if (
          CONSTRUCTOR_TYPES.has(tok.lower) ||
          isKnownPlatformCallable(tok.lower) ||
          extraKnownSet.has(tok.lower)
        ) {
          continue;
        }

        // NL010: Undefined standalone procedure/function call!
        let closest = callFuzzyCache.get(tok.lower);
        if (closest === undefined) {
          closest = findClosestCandidate(tok.text, allCandidateNames, 2);
          callFuzzyCache.set(tok.lower, closest);
        }
        if (closest) {
          report({
            code: 'NL010',
            source: 'NexoLint',
            line: tok.line,
            column: tok.col,
            endLine: tok.line,
            endColumn: tok.endCol,
            severity: 'error',
            message: `Процедура или функция с указанным именем не определена («${tok.text}»). Возможно, имелось в виду «${closest}»`,
            fixes: [
              {
                title: `Заменить «${tok.text}» на «${closest}»`,
                isPreferred: true,
                edits: [
                  {
                    startLine: tok.line,
                    startColumn: tok.col,
                    endLine: tok.line,
                    endColumn: tok.endCol,
                    newText: closest,
                  },
                ],
              },
            ],
          });
        } else {
          // Completely unknown standalone call — offer to generate stub procedure/function
          const isUsedAsExpr =
            Boolean(prev) &&
            (prev!.text === '=' ||
              prev!.text === '(' ||
              prev!.text === ',' ||
              prev!.kind === 'op' ||
              prev!.lower === 'возврат' ||
              prev!.lower === 'return' ||
              prev!.lower === 'если' ||
              prev!.lower === 'if');
          const stubKind = isUsedAsExpr ? 'Функция' : 'Процедура';
          const stubEnd = isUsedAsExpr ? 'КонецФункции' : 'КонецПроцедуры';
          const stubBody = isUsedAsExpr ? '\tВозврат Неопределено;\n' : '\t\n';
          report({
            code: 'NL010',
            source: 'NexoLint',
            line: tok.line,
            column: tok.col,
            endLine: tok.line,
            endColumn: tok.endCol,
            severity: 'error',
            message: `Процедура или функция с указанным именем не определена («${tok.text}»)`,
            fixes: [
              {
                title: `Создать ${isUsedAsExpr ? 'функцию' : 'процедуру'} «${tok.text}» в конце модуля`,
                edits: [
                  {
                    startLine: lines.length + 1,
                    startColumn: 1,
                    endLine: lines.length + 1,
                    endColumn: 1,
                    newText: `\n${stubKind} ${tok.text}()\n${stubBody}${stubEnd}\n`,
                  },
                ],
              },
            ],
          });
        }
        continue;
      }

      // Count arguments inside (...) for local method target
      let depth = 1;
      let j = k + 2;
      let argCount = 0;
      let hasTokensInArg = false;
      let commas = 0;
      let closed = false;
      while (j < allTokens.length && depth > 0) {
        const ct = allTokens[j];
        if (ct.text === '(' || ct.text === '[') {
          depth++;
          hasTokensInArg = true;
        } else if (ct.text === ')' || ct.text === ']') {
          depth--;
          if (depth === 0) {
            closed = true;
            break;
          }
        } else if (ct.text === ',' && depth === 1) {
          commas++;
        } else if (depth === 1) {
          hasTokensInArg = true;
        }
        j++;
      }
      if (!closed) continue;
      argCount = commas > 0 ? commas + 1 : hasTokensInArg ? 1 : 0;

      if (argCount < target.minArgs || argCount > target.maxArgs) {
        const expected =
          target.minArgs === target.maxArgs
            ? `${target.minArgs}`
            : `от ${target.minArgs} до ${target.maxArgs}`;
        report({
          code: 'NL009',
          source: 'NexoLint',
          line: tok.line,
          column: tok.col,
          endLine: tok.line,
          endColumn: tok.endCol,
          severity: 'error',
          message: `Неверное число аргументов при вызове «${target.name}»: передано ${argCount}, ожидается ${expected}`,
        });
      }

      // Check calling a Procedure where a value is expected (e.g. "Х = МояПроцедура();", "Возврат МояПроцедура();", "Если МояПроцедура() Тогда")
      if (
        target.kind === 'procedure' &&
        prev &&
        (prev.text === '=' ||
          prev.text === '(' ||
          prev.text === ',' ||
          prev.kind === 'op' ||
          prev.lower === 'возврат' ||
          prev.lower === 'return' ||
          prev.lower === 'если' ||
          prev.lower === 'if' ||
          prev.lower === 'иначеесли' ||
          prev.lower === 'elsif' ||
          prev.lower === 'не' ||
          prev.lower === 'not' ||
          prev.lower === 'и' ||
          prev.lower === 'and' ||
          prev.lower === 'или' ||
          prev.lower === 'or')
      ) {
        report({
          code: 'NL009',
          source: 'NexoLint',
          line: tok.line,
          column: tok.col,
          endLine: tok.line,
          endColumn: tok.endCol,
          severity: 'error',
          message: `Процедура «${target.name}» не возвращает значение и не может использоваться в выражении`,
          fixes: [
            {
              title: `Преобразовать «${target.name}» в Функцию`,
              edits: [
                {
                  startLine: target.line,
                  startColumn: 1,
                  endLine: target.line,
                  endColumn: (lines[target.line - 1] ?? '').length + 1,
                  newText: (lines[target.line - 1] ?? '').replace(/Процедура/i, 'Функция').replace(/Procedure/i, 'Function'),
                },
                ...(target.endLine > target.line
                  ? [
                      {
                        startLine: target.endLine,
                        startColumn: 1,
                        endLine: target.endLine,
                        endColumn: (lines[target.endLine - 1] ?? '').length + 1,
                        newText: (lines[target.endLine - 1] ?? '').replace(/КонецПроцедуры/i, 'КонецФункции').replace(/EndProcedure/i, 'EndFunction'),
                      },
                    ]
                  : []),
              ],
            },
          ],
        });
      }
    }
  }

  // Sort diagnostics by line then column
  diagnostics.sort((a, b) => a.line - b.line || a.column - b.column);

  const elapsedMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
  return { diagnostics, methods, regions, moduleVars, elapsedMs };
}

// Helper to apply a NexoLintFix cleanly to a text buffer (supports multi-edit fixes)
export function applyNexoLintFix(code: string, fix: NexoLintFix): string {
  const eol = code.includes('\r\n') ? '\r\n' : '\n';
  const lines = code.split(/\r?\n/);
  // Apply edits from bottom-right to top-left so line/col offsets remain valid
  const sorted = [...fix.edits].sort(
    (a, b) => b.startLine - a.startLine || b.startColumn - a.startColumn
  );

  for (const edit of sorted) {
    const sLine = Math.max(0, edit.startLine - 1);
    const eLine = Math.max(0, edit.endLine - 1);
    if (sLine >= lines.length) {
      lines.push(...edit.newText.replace(/^\n/, '').replace(/\n$/, '').split(/\r?\n/));
      continue;
    }
    const before = (lines[sLine] ?? '').slice(0, Math.max(0, edit.startColumn - 1));
    const after = eLine < lines.length ? (lines[eLine] ?? '').slice(Math.max(0, edit.endColumn - 1)) : '';
    const replacementText = `${before}${edit.newText}${after}`;
    const replacementLines = replacementText.split(/\r?\n/);
    const deleteCount = Math.min(lines.length - sLine, eLine - sLine + 1);
    // If edit removed whole line (startCol=1, endLine=startLine+1, endCol=1, newText='')
    if (edit.newText === '' && edit.startColumn === 1 && edit.endColumn === 1 && edit.endLine === edit.startLine + 1) {
      lines.splice(sLine, 1);
    } else {
      lines.splice(sLine, deleteCount, ...replacementLines);
    }
  }
  return lines.join(eol);
}

// Unused parameter check helper (exported for optional strict checks)
export function isKnownEventHandler(name: string): boolean {
  return KNOWN_1C_EVENT_HANDLERS.has(name.toLowerCase());
}
