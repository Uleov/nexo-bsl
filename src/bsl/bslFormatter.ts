// BSL Code Formatter (1C:Enterprise v8std-compatible)

const CANONICAL_KEYWORDS: Record<string, string> = {
  'процедура': 'Процедура',
  'конецпроцедуры': 'КонецПроцедуры',
  'функция': 'Функция',
  'конецфункции': 'КонецФункции',
  'если': 'Если',
  'тогда': 'Тогда',
  'иначеесли': 'ИначеЕсли',
  'иначе': 'Иначе',
  'конецесли': 'КонецЕсли',
  'для': 'Для',
  'каждого': 'Каждого',
  'из': 'Из',
  'по': 'По',
  'цикл': 'Цикл',
  'конеццикла': 'КонецЦикла',
  'пока': 'Пока',
  'прервать': 'Прервать',
  'продолжить': 'Продолжить',
  'возврат': 'Возврат',
  'попытка': 'Попытка',
  'исключение': 'Исключение',
  'конецпопытки': 'КонецПопытки',
  'вызватьисключение': 'ВызватьИсключение',
  'перем': 'Перем',
  'экспорт': 'Экспорт',
  'знач': 'Знач',
  'новый': 'Новый',
  'выполнить': 'Выполнить',
  'перейти': 'Перейти',
  'асинх': 'Асинх',
  'ждать': 'Ждать',
  'и': 'И',
  'или': 'Или',
  'не': 'Не',
  'истина': 'Истина',
  'ложь': 'Ложь',
  'неопределено': 'Неопределено',
  'procedure': 'Procedure',
  'endprocedure': 'EndProcedure',
  'function': 'Function',
  'endfunction': 'EndFunction',
  'if': 'If',
  'then': 'Then',
  'elsif': 'ElsIf',
  'else': 'Else',
  'endif': 'EndIf',
  'for': 'For',
  'each': 'Each',
  'in': 'In',
  'to': 'To',
  'do': 'Do',
  'enddo': 'EndDo',
  'while': 'While',
  'break': 'Break',
  'continue': 'Continue',
  'return': 'Return',
  'try': 'Try',
  'except': 'Except',
  'endtry': 'EndTry',
  'raise': 'Raise',
  'var': 'Var',
  'export': 'Export',
  'val': 'Val',
  'new': 'New',
  'true': 'True',
  'false': 'False',
  'undefined': 'Undefined',
  'and': 'And',
  'or': 'Or',
  'not': 'Not',
};

function normalizeKeywordsOutsideStringsAndComments(line: string, inMultilineString: boolean): {
  result: string;
  endsInString: boolean;
} {
  let out = '';
  let i = 0;
  let inStr = inMultilineString;

  // If continuing multiline string (`|...`), skip until closing quote
  if (inStr) {
    const pipeIdx = line.indexOf('|');
    if (pipeIdx !== -1) {
      out += line.slice(0, pipeIdx + 1);
      i = pipeIdx + 1;
    }
  }

  while (i < line.length) {
    const ch = line[i];

    if (inStr) {
      out += ch;
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          out += '"';
          i += 2;
          continue;
        }
        inStr = false;
      }
      i++;
      continue;
    }

    // Comment — copy rest of line verbatim
    if (ch === '/' && line[i + 1] === '/') {
      out += line.slice(i);
      break;
    }

    // String start
    if (ch === '"') {
      inStr = true;
      out += ch;
      i++;
      continue;
    }

    // Date literal
    if (ch === "'") {
      const end = line.indexOf("'", i + 1);
      if (end !== -1) {
        out += line.slice(i, end + 1);
        i = end + 1;
        continue;
      }
      out += line.slice(i);
      break;
    }

    // Identifier / keyword (skip if preceded by dot, e.g. `Объект.И` or `Структура.По`)
    if (/[А-Яа-яЁёA-Za-z_]/.test(ch)) {
      const prevNonSpace = out.trimEnd().slice(-1);
      let j = i + 1;
      while (j < line.length && /[А-Яа-яЁёA-Za-z0-9_]/.test(line[j])) j++;
      const word = line.slice(i, j);
      const canon = prevNonSpace !== '.' ? CANONICAL_KEYWORDS[word.toLowerCase()] : undefined;
      out += canon ?? word;
      i = j;
      continue;
    }

    out += ch;
    i++;
  }

  return { result: out, endsInString: inStr };
}

function stripCommentsAndStrings(line: string): string {
  let out = '';
  let inStr = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inStr) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          i++;
          continue;
        }
        inStr = false;
      }
      continue;
    }
    if (ch === '/' && line[i + 1] === '/') break;
    if (ch === '"') {
      inStr = true;
      out += '""';
      continue;
    }
    out += ch;
  }
  return out.trim();
}

export function formatBslCode(code: string): string {
  const eol = code.includes('\r\n') ? '\r\n' : '\n';
  const rawLines = code.split(/\r?\n/);
  const result: string[] = [];

  let indent = 0;
  let inMultilineString = false;
  let stringBaseIndent = 0;
  let consecutiveBlanks = 0;

  for (let idx = 0; idx < rawLines.length; idx++) {
    const raw = rawLines[idx];
    const trimmed = raw.trim();

    if (trimmed === '') {
      if (!inMultilineString) {
        consecutiveBlanks++;
        if (consecutiveBlanks <= 2) {
          result.push('');
        }
      } else {
        result.push('');
      }
      continue;
    }
    consecutiveBlanks = 0;

    // Multiline string continuation (`|...`)
    if (inMultilineString && trimmed.startsWith('|')) {
      const { result: norm, endsInString } = normalizeKeywordsOutsideStringsAndComments(trimmed, true);
      result.push('\t'.repeat(stringBaseIndent + 1) + norm);
      inMultilineString = endsInString;
      continue;
    }

    const { result: normLine, endsInString } = normalizeKeywordsOutsideStringsAndComments(trimmed, false);
    const codeOnly = stripCommentsAndStrings(normLine);

    // Regions & annotations at top level (when outside procedure or at indent 0)
    if (/^#(?:Область|КонецОбласти|Region|EndRegion)(?:\s|$)/i.test(trimmed)) {
      result.push(normLine);
      inMultilineString = endsInString;
      continue;
    }

    if (/^&[А-Яа-яЁёA-Za-z_]/i.test(trimmed) && indent === 0) {
      result.push(normLine);
      inMultilineString = endsInString;
      continue;
    }

    // Preprocessor conditionals (#Если / #ИначеЕсли / #Иначе / #КонецЕсли)
    const isPreClose = /^#(?:КонецЕсли|EndIf)(?![А-Яа-яЁёA-Za-z0-9_])/i.test(trimmed);
    const isPreMid = /^#(?:ИначеЕсли|Иначе|ElsIf|Else)(?![А-Яа-яЁёA-Za-z0-9_])/i.test(trimmed);
    const isPreOpen = /^#(?:Если|If)(?![А-Яа-яЁёA-Za-z0-9_])/i.test(trimmed);

    // Dedent before line
    const isBlockEnd =
      /^(?:КонецПроцедуры|EndProcedure|КонецФункции|EndFunction|КонецЕсли|EndIf|КонецЦикла|EndDo|КонецПопытки|EndTry)(?![А-Яа-яЁёA-Za-z0-9_])/i.test(
        codeOnly
      );
    const isBlockMid = /^(?:ИначеЕсли|ElsIf|Иначе|Else|Исключение|Except)(?![А-Яа-яЁёA-Za-z0-9_])/i.test(codeOnly);

    if (isBlockEnd || isBlockMid || isPreClose || isPreMid) {
      indent = Math.max(0, indent - 1);
    }

    // Method header always resets to 0
    const isMethodStart =
      /^(?:Асинх\s+|Async\s+)?(?:Процедура|Procedure|Функция|Function)(?![А-Яа-яЁёA-Za-z0-9_])/i.test(codeOnly);
    if (isMethodStart) {
      indent = 0;
    }

    result.push('\t'.repeat(indent) + normLine);

    if (endsInString && !inMultilineString) {
      inMultilineString = true;
      stringBaseIndent = indent;
    } else if (!endsInString) {
      inMultilineString = false;
    }

    // Indent after line
    const opensSingleLineIf =
      /^(?:Если|If|ИначеЕсли|ElsIf)(?![А-Яа-яЁёA-Za-z0-9_]).*(?<![А-Яа-яЁёA-Za-z0-9_])(?:Тогда|Then)(?![А-Яа-яЁёA-Za-z0-9_]).*(?<![А-Яа-яЁёA-Za-z0-9_])(?:КонецЕсли|EndIf)(?![А-Яа-яЁёA-Za-z0-9_])/i.test(
        codeOnly
      );
    const opensBlock =
      isMethodStart ||
      isPreOpen ||
      isPreMid ||
      isBlockMid ||
      (!opensSingleLineIf &&
        /^(?:Если|If)(?![А-Яа-яЁёA-Za-z0-9_])/i.test(codeOnly) &&
        /(?<![А-Яа-яЁёA-Za-z0-9_])(?:Тогда|Then)\s*$/i.test(codeOnly)) ||
      (/^(?:Для|For|Пока|While)(?![А-Яа-яЁёA-Za-z0-9_])/i.test(codeOnly) &&
        /(?<![А-Яа-яЁёA-Za-z0-9_])(?:Цикл|Do)\s*$/i.test(codeOnly)) ||
      /^(?:Попытка|Try)\s*$/i.test(codeOnly);

    if (opensBlock) {
      indent++;
    }
  }

  return result.join(eol);
}
