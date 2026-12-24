import { BslProblem, BslStructureNode } from '../types';

const STANDALONE_BSL_KEYWORDS = new Set([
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

function stripLineCommentsAndStrings(
  rawLine: string,
  inMultilineStr: boolean
): { code: string; trimmed: string; nextInMultilineStr: boolean } {
  let inStr = inMultilineStr;
  let code = '';
  for (let i = 0; i < rawLine.length; i++) {
    const ch = rawLine[i];
    if (inStr) {
      if (ch === '"') {
        if (rawLine[i + 1] === '"') {
          i++;
          continue;
        }
        inStr = false;
        code += ' ';
        continue;
      }
      code += ' ';
      continue;
    }
    if (ch === '"') {
      inStr = true;
      code += ' ';
      continue;
    }
    if (ch === '/' && rawLine[i + 1] === '/') {
      break;
    }
    code += ch;
  }
  return { code, trimmed: code.trim(), nextInMultilineStr: inStr };
}

export function parseBslStructure(code: string): {
  nodes: BslStructureNode[];
  problems: BslProblem[];
} {
  const lines = code.split(/\r?\n/);
  const rootNodes: BslStructureNode[] = [];
  const regionStack: BslStructureNode[] = [];
  const problems: BslProblem[] = [];

  const ifStack: number[] = [];
  const loopStack: number[] = [];
  const tryStack: number[] = [];

  let pendingDirective = '';
  let currentMethod: BslStructureNode | null = null;
  let inMultilineStr = false;
  let parenDepth = 0;

  const pushNode = (node: BslStructureNode) => {
    if (regionStack.length > 0) {
      regionStack[regionStack.length - 1].children.push(node);
    } else {
      rootNodes.push(node);
    }
  };

  const blockTokenRx =
    /(?<![а-яА-ЯёЁa-zA-Z0-9_])(Если|If|КонецЕсли|EndIf|Для|For|Пока|While|КонецЦикла|EndDo|Попытка|Try|КонецПопытки|EndTry)(?![а-яА-ЯёЁa-zA-Z0-9_])/gi;

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const raw = lines[i];
    const rawTrimmed = raw.trim();

    // Multiline string continuation lines in 1C start with `|`
    const wasInStr = inMultilineStr;
    if (wasInStr && !rawTrimmed.startsWith('|') && rawTrimmed !== '') {
      // Previous line had an unclosed string literal
      problems.push({
        line: Math.max(1, lineNum - 1),
        column: 1,
        severity: 'error',
        message: 'Незакрытый строковый литерал (отсутствует закрывающая кавычка ")',
      });
      inMultilineStr = false;
    }

    const stripped = stripLineCommentsAndStrings(raw, inMultilineStr);
    inMultilineStr = stripped.nextInMultilineStr;
    const trimmed = stripped.trimmed;

    if (!trimmed) {
      continue;
    }

    const lineStartsInParens = parenDepth > 0;
    for (let k = 0; k < stripped.code.length; k++) {
      const ch = stripped.code[k];
      if (ch === '(') parenDepth++;
      else if (ch === ')' && parenDepth > 0) parenDepth--;
    }

    const regionStart = trimmed.match(/^#(?:Область|Region)\s+(.+)$/i);
    if (regionStart) {
      const regionNode: BslStructureNode = {
        id: `reg_${lineNum}_${regionStart[1]}`,
        kind: 'region',
        name: regionStart[1].trim(),
        line: lineNum,
        children: [],
      };
      pushNode(regionNode);
      regionStack.push(regionNode);
      pendingDirective = '';
      continue;
    }

    if (/^#(?:КонецОбласти|EndRegion)(?:\s|$)/i.test(trimmed)) {
      const popped = regionStack.pop();
      if (popped) {
        popped.endLine = lineNum;
      } else {
        problems.push({
          line: lineNum,
          column: 1,
          severity: 'error',
          message: 'Лишний #КонецОбласти без открывающей #Область',
        });
      }
      pendingDirective = '';
      continue;
    }

    if (trimmed.startsWith('#')) {
      continue;
    }

    if (trimmed.startsWith('&')) {
      pendingDirective = pendingDirective ? `${pendingDirective} ${trimmed}` : trimmed;
      continue;
    }

    const procMatch = trimmed.match(
      /^(?:Асинх\s+|Async\s+)?(?:Процедура|Procedure|Функция|Function)\s+([A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё0-9_]*)\s*\(([^)]*)\)\s*(Экспорт|Export)?/i
    );
    if (procMatch) {
      const isFunc = /^(?:Асинх\s+|Async\s+)?(?:Функция|Function)/i.test(trimmed);
      if (currentMethod) {
        problems.push({
          line: lineNum,
          column: 1,
          severity: 'error',
          message: `Вложенное объявление «${procMatch[1]}» внутри незакрытого метода «${currentMethod.name}»`,
        });
      }
      const methodNode: BslStructureNode = {
        id: `m_${lineNum}_${procMatch[1]}`,
        kind: isFunc ? 'function' : 'procedure',
        name: procMatch[1],
        params: procMatch[2].trim(),
        isExport: Boolean(procMatch[3]),
        directive: pendingDirective || undefined,
        line: lineNum,
        children: [],
      };
      if (regionStack.length === 0) {
        problems.push({
          line: lineNum,
          column: 1,
          severity: 'warning',
          message: `Метод «${procMatch[1]}» объявлен вне #Область`,
        });
      }
      pushNode(methodNode);
      currentMethod = methodNode;
      pendingDirective = '';
      continue;
    }

    const endMethodMatch = trimmed.match(
      /^(КонецПроцедуры|EndProcedure|КонецФункции|EndFunction)\s*;?$/i
    );
    if (endMethodMatch) {
      const endKw = endMethodMatch[1].toLowerCase();
      const closesFunc = endKw === 'конецфункции' || endKw === 'endfunction';
      if (currentMethod) {
        if (closesFunc && currentMethod.kind === 'procedure') {
          problems.push({
            line: lineNum,
            column: 1,
            severity: 'error',
            message: `Процедура «${currentMethod.name}» закрыта оператором «${endMethodMatch[1]}» вместо КонецПроцедуры`,
          });
        } else if (!closesFunc && currentMethod.kind === 'function') {
          problems.push({
            line: lineNum,
            column: 1,
            severity: 'error',
            message: `Функция «${currentMethod.name}» закрыта оператором «${endMethodMatch[1]}» вместо КонецФункции`,
          });
        }
        currentMethod.endLine = lineNum;
        currentMethod = null;
      } else {
        problems.push({
          line: lineNum,
          column: 1,
          severity: 'error',
          message: `Лишний ${endMethodMatch[1]} без объявления метода`,
        });
      }
      pendingDirective = '';
      continue;
    }

    if (!currentMethod) {
      const varMatch = trimmed.match(/^(?:Перем|Var)\s+([A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё0-9_]*)/i);
      if (varMatch) {
        pushNode({
          id: `var_${lineNum}_${varMatch[1]}`,
          kind: 'var',
          name: varMatch[1],
          directive: pendingDirective || undefined,
          isExport: /(?:^|\s)(?:Экспорт|Export)(?:\s|;|$)/i.test(trimmed),
          line: lineNum,
          children: [],
        });
        pendingDirective = '';
        continue;
      }
    }

    // Check bare standalone identifier / typo (e.g. "КонецПроцедурыЫ", "КонецЕслии")
    if (!lineStartsInParens) {
      const bareIdMatch = trimmed.match(/^([A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё0-9_]*)\s*;?$/);
      if (bareIdMatch) {
        const word = bareIdMatch[1];
        const low = word.toLowerCase();
        if (!STANDALONE_BSL_KEYWORDS.has(low)) {
          const col = Math.max(1, raw.indexOf(word) + 1);
          problems.push({
            line: lineNum,
            column: col,
            severity: 'error',
            message: `Синтаксическая ошибка: неизвестный оператор «${word}»`,
          });
          pendingDirective = '';
          continue;
        }
      }

      // Check typo in method declaration header (e.g. "Процедувра Имя()" or "Функцция Имя()")
      const badHeaderMatch = trimmed.match(
        /^([A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё0-9_]*)\s+[A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё0-9_]*\s*\(/
      );
      if (badHeaderMatch) {
        const kw = badHeaderMatch[1].toLowerCase();
        const validTwoWordStarters = new Set([
          'если', 'if', 'иначеесли', 'elsif', 'пока', 'while', 'возврат', 'return',
          'вызватьисключение', 'raise', 'новый', 'new', 'ждать', 'await', 'не', 'not',
          'и', 'and', 'или', 'or', 'тогда', 'then', 'по', 'to', 'из', 'in',
          'выполнить', 'execute', 'добавитьобработчик', 'addhandler', 'удалитьобработчик', 'removehandler',
          'перейти', 'goto',
        ]);
        if (!validTwoWordStarters.has(kw)) {
          const col = Math.max(1, raw.indexOf(badHeaderMatch[1]) + 1);
          problems.push({
            line: lineNum,
            column: col,
            severity: 'error',
            message: `Синтаксическая ошибка: неизвестное ключевое слово «${badHeaderMatch[1]}»`,
          });
          pendingDirective = '';
          continue;
        }
      }
    }

    // Check block tokens (If/EndIf, For/While/EndDo, Try/EndTry)
    const tokens = stripped.code.match(blockTokenRx) ?? [];
    for (const tok of tokens) {
      const tl = tok.toLowerCase();
      if (tl === 'если' || tl === 'if') {
        ifStack.push(lineNum);
      } else if (tl === 'конецесли' || tl === 'endif') {
        if (ifStack.length === 0) {
          problems.push({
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
          problems.push({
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
          problems.push({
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

    pendingDirective = '';
  }

  for (const unclosed of regionStack) {
    problems.push({
      line: unclosed.line,
      column: 1,
      severity: 'error',
      message: `Незакрытая #Область ${unclosed.name}`,
    });
  }

  if (currentMethod) {
    problems.push({
      line: currentMethod.line,
      column: 1,
      severity: 'error',
      message: `Незакрытый метод «${currentMethod.name}» (отсутствует КонецПроцедуры/КонецФункции)`,
    });
  }

  for (const l of ifStack) {
    problems.push({
      line: l,
      column: 1,
      severity: 'error',
      message: 'Незакрытый блок Если ... КонецЕсли',
    });
  }
  for (const l of loopStack) {
    problems.push({
      line: l,
      column: 1,
      severity: 'error',
      message: 'Незакрытый цикл Для/Пока ... КонецЦикла',
    });
  }
  for (const l of tryStack) {
    problems.push({
      line: l,
      column: 1,
      severity: 'error',
      message: 'Незакрытый блок Попытка ... КонецПопытки',
    });
  }

  return { nodes: rootNodes, problems };
}
