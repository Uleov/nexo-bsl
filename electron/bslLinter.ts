import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { SyntaxDiagnostic } from './types';

function stripCommentsAndStrings(rawLine: string): { code: string; trimmed: string } {
  let inString = false;
  let code = '';
  for (let i = 0; i < rawLine.length; i++) {
    const ch = rawLine[i];
    if (ch === '"') {
      if (inString && rawLine[i + 1] === '"') {
        i++;
        continue;
      }
      inString = !inString;
      code += ' ';
      continue;
    }
    if (!inString && ch === '/' && rawLine[i + 1] === '/') {
      break;
    }
    code += inString ? ' ' : ch;
  }
  return { code, trimmed: code.trim() };
}

export function checkBslContent(
  filePath: string,
  relativePath: string,
  text: string,
  hasBom: boolean
): SyntaxDiagnostic[] {
  const diags: SyntaxDiagnostic[] = [];

  if (!hasBom) {
    diags.push({
      filePath,
      relativePath,
      line: 1,
      column: 1,
      severity: 'warning',
      message: 'Отсутствует сигнатура UTF-8 BOM (требуется платформой 1С)',
    });
  }

  const lines = text.split(/\r?\n/);
  const regionStack: { line: number; name: string }[] = [];
  const procStack: { line: number; name: string; kind: string }[] = [];
  const ifStack: number[] = [];
  const loopStack: number[] = [];
  const tryStack: number[] = [];
  let currentDirective = '';
  let parenDepth = 0;

  const tokenRx =
    /(?<![а-яА-ЯёЁa-zA-Z0-9_])(Процедура|Procedure|Функция|Function|КонецПроцедуры|EndProcedure|КонецФункции|EndFunction|Если|If|КонецЕсли|EndIf|Для|For|Пока|While|КонецЦикла|EndDo|Попытка|Try|КонецПопытки|EndTry)(?![а-яА-ЯёЁa-zA-Z0-9_])/gi;

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const raw = lines[i];
    const { code, trimmed } = stripCommentsAndStrings(raw);
    if (!trimmed) continue;

    const lineStartsInParens = parenDepth > 0;
    for (let k = 0; k < code.length; k++) {
      const ch = code[k];
      if (ch === '(') parenDepth++;
      else if (ch === ')' && parenDepth > 0) parenDepth--;
    }

    // Region checks
    const regMatch = trimmed.match(/^#(?:Область|Region)\s+(.+)$/i);
    if (regMatch) {
      regionStack.push({ line: lineNum, name: regMatch[1].trim() });
      currentDirective = '';
      continue;
    }
    if (/^#(?:КонецОбласти|EndRegion)(?:\s|$)/i.test(trimmed)) {
      if (regionStack.length === 0) {
        diags.push({
          filePath,
          relativePath,
          line: lineNum,
          column: 1,
          severity: 'error',
          message: 'Лишняя директива #КонецОбласти без открывающей #Область',
        });
      } else {
        regionStack.pop();
      }
      currentDirective = '';
      continue;
    }

    // Compilation & extension interceptor directives
    if (/^&(НаКлиентеНаСервереБезКонтекста|НаСервереБезКонтекста|НаСервере|НаКлиенте|AtClient|AtServer|AtServerNoContext|AtClientAtServerNoContext)(?:\s|$)/i.test(trimmed)) {
      if (currentDirective && currentDirective !== 'Interceptor') {
        diags.push({
          filePath,
          relativePath,
          line: lineNum,
          column: 1,
          severity: 'error',
          message: `Дублирующаяся директива компиляции перед ${trimmed}`,
        });
      }
      currentDirective = trimmed;
      continue;
    }

    if (/^&(После|Перед|Вместо|ИзменениеИКонтроль|After|Before|Instead)\s*\(/i.test(trimmed)) {
      if (currentDirective && currentDirective !== 'Interceptor') {
        diags.push({
          filePath,
          relativePath,
          line: lineNum,
          column: 1,
          severity: 'error',
          message: `Нельзя указывать директиву компиляции «${currentDirective}» перед перехватчиком расширения «${trimmed}»`,
        });
      }
      currentDirective = 'Interceptor';
      continue;
    }

    // Method header
    const procHeader = trimmed.match(
      /^(?:Асинх\s+|Async\s+)?(Процедура|Procedure|Функция|Function)\s+([A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё0-9_]*)/i
    );
    if (procHeader) {
      if (regionStack.length === 0) {
        diags.push({
          filePath,
          relativePath,
          line: lineNum,
          column: 1,
          severity: 'warning',
          message: `${procHeader[1]} «${procHeader[2]}» объявлена вне #Область ... #КонецОбласти`,
        });
      }
      if (procStack.length > 0) {
        diags.push({
          filePath,
          relativePath,
          line: lineNum,
          column: 1,
          severity: 'error',
          message: `Вложенное объявление «${procHeader[2]}» внутри незакрытого метода «${procStack[procStack.length - 1].name}»`,
        });
      }
      procStack.push({ line: lineNum, name: procHeader[2], kind: procHeader[1] });
      currentDirective = '';
    } else if (!trimmed.startsWith('#')) {
      currentDirective = '';
    }

    // Check bare standalone identifier / typo (e.g. "КонецПроцедурыЫ")
    if (!lineStartsInParens) {
      const bareId = trimmed.match(/^([A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё0-9_]*)\s*;?$/);
      if (bareId) {
        const word = bareId[1];
        const low = word.toLowerCase();
        const validStandalone = new Set([
          'возврат', 'return', 'иначе', 'else', 'исключение', 'except',
          'продолжить', 'continue', 'прервать', 'break', 'попытка', 'try',
          'конецесли', 'endif', 'конеццикла', 'enddo', 'конецпопытки', 'endtry',
          'конецпроцедуры', 'endprocedure', 'конецфункции', 'endfunction',
          'вызватьисключение', 'raise',
        ]);
        if (!validStandalone.has(low)) {
          diags.push({
            filePath,
            relativePath,
            line: lineNum,
            column: Math.max(1, raw.indexOf(word) + 1),
            severity: 'error',
            message: `Синтаксическая ошибка: неизвестный оператор «${word}»`,
          });
          continue;
        }
      }

      // Check typo in method header (e.g. "Процедувра Имя()")
      if (!procHeader) {
        const badHeader = trimmed.match(
          /^([A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё0-9_]*)\s+[A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё0-9_]*\s*\(/
        );
        if (badHeader) {
          const kw = badHeader[1].toLowerCase();
          const validStarters = new Set([
            'если', 'if', 'иначеесли', 'elsif', 'пока', 'while', 'возврат', 'return',
            'вызватьисключение', 'raise', 'новый', 'new', 'ждать', 'await', 'не', 'not',
            'и', 'and', 'или', 'or', 'тогда', 'then', 'по', 'to', 'из', 'in',
            'выполнить', 'execute', 'добавитьобработчик', 'addhandler', 'удалитьобработчик', 'removehandler',
            'перейти', 'goto',
          ]);
          if (!validStarters.has(kw)) {
            diags.push({
              filePath,
              relativePath,
              line: lineNum,
              column: Math.max(1, raw.indexOf(badHeader[1]) + 1),
              severity: 'error',
              message: `Синтаксическая ошибка: неизвестное ключевое слово «${badHeader[1]}»`,
            });
            continue;
          }
        }
      }
    }

    // Block token balance
    const tokens = code.match(tokenRx) ?? [];
    for (const tok of tokens) {
      const tl = tok.toLowerCase();
      if (tl === 'конецпроцедуры' || tl === 'endprocedure' || tl === 'конецфункции' || tl === 'endfunction') {
        if (procStack.length === 0) {
          diags.push({
            filePath,
            relativePath,
            line: lineNum,
            column: 1,
            severity: 'error',
            message: `Лишний ${tok} без объявления процедуры/функции`,
          });
        } else {
          procStack.pop();
        }
      } else if (tl === 'если' || tl === 'if') {
        ifStack.push(lineNum);
      } else if (tl === 'конецесли' || tl === 'endif') {
        if (ifStack.length === 0) {
          diags.push({
            filePath,
            relativePath,
            line: lineNum,
            column: 1,
            severity: 'error',
            message: `Лишний ${tok} без открывающего Если`,
          });
        } else {
          ifStack.pop();
        }
      } else if (tl === 'для' || tl === 'for' || tl === 'пока' || tl === 'while') {
        loopStack.push(lineNum);
      } else if (tl === 'конеццикла' || tl === 'enddo') {
        if (loopStack.length === 0) {
          diags.push({
            filePath,
            relativePath,
            line: lineNum,
            column: 1,
            severity: 'error',
            message: `Лишний ${tok} без открывающего цикла Для/Пока`,
          });
        } else {
          loopStack.pop();
        }
      } else if (tl === 'попытка' || tl === 'try') {
        tryStack.push(lineNum);
      } else if (tl === 'конецпопытки' || tl === 'endtry') {
        if (tryStack.length === 0) {
          diags.push({
            filePath,
            relativePath,
            line: lineNum,
            column: 1,
            severity: 'error',
            message: `Лишний ${tok} без открывающей Попытки`,
          });
        } else {
          tryStack.pop();
        }
      }
    }
  }

  for (const r of regionStack) {
    diags.push({
      filePath,
      relativePath,
      line: r.line,
      column: 1,
      severity: 'error',
      message: `Незакрытая #Область ${r.name}`,
    });
  }
  for (const p of procStack) {
    diags.push({
      filePath,
      relativePath,
      line: p.line,
      column: 1,
      severity: 'error',
      message: `Незакрытый метод «${p.name}»`,
    });
  }
  for (const l of ifStack) {
    diags.push({
      filePath,
      relativePath,
      line: l,
      column: 1,
      severity: 'error',
      message: 'Незакрытый блок Если ... КонецЕсли',
    });
  }
  for (const l of loopStack) {
    diags.push({
      filePath,
      relativePath,
      line: l,
      column: 1,
      severity: 'error',
      message: 'Незакрытый цикл Для/Пока ... КонецЦикла',
    });
  }
  for (const l of tryStack) {
    diags.push({
      filePath,
      relativePath,
      line: l,
      column: 1,
      severity: 'error',
      message: 'Незакрытый блок Попытка ... КонецПопытки',
    });
  }

  return diags;
}

export async function lintBslFolder(rootPath: string, maxFiles = 1500): Promise<{
  checkedFiles: number;
  diagnostics: SyntaxDiagnostic[];
}> {
  const diagnostics: SyntaxDiagnostic[] = [];
  const queue = [rootPath];
  const skip = new Set(['.git', 'node_modules', 'build', 'dist']);
  let checkedFiles = 0;

  while (queue.length > 0 && checkedFiles < maxFiles) {
    const dir = queue.shift()!;
    let entries: fs.Dirent[];
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const e of entries) {
      if (e.isDirectory()) {
        if (!skip.has(e.name)) queue.push(path.join(dir, e.name));
      } else if (e.isFile() && e.name.endsWith('.bsl')) {
        checkedFiles++;
        const full = path.join(dir, e.name);
        try {
          const buf = await fsp.readFile(full);
          const hasBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
          const text = hasBom ? buf.subarray(3).toString('utf8') : buf.toString('utf8');
          const rel = path.relative(rootPath, full);
          diagnostics.push(...checkBslContent(full, rel, text, hasBom));
        } catch {
          // ignore unreadable
        }
      }
    }
  }

  return { checkedFiles, diagnostics };
}
