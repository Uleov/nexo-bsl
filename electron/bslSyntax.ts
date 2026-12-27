type Point = { line: number; column: number };
type Issue = Point & { severity: 'error'; message: string };

// Shared by live editor diagnostics and the project-wide checker.
export function createSyntaxScanner(report: (issue: Issue) => void) {
  const stack: (Point & { char: string })[] = [];
  let quote: Point | undefined;
  function error({line, column}: Point, message: string) {
    report({ line, column, message, severity: 'error' });
  }
  function endString() {
    if (quote) error(quote, 'Незакрытый строковый литерал');
    quote = undefined;
  }
  function scan(raw: string, lineNum: number) {
    if (quote && !/^\s*(?:\||$|\/\/)/.test(raw)) endString();
    const lineStartsInParens = stack.length > 0;
    let code = '';
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (!quote && ch === '/' && raw[i + 1] === '/') break;
      if (ch === '"') {
        if (quote && raw[i + 1] === '"') {
          code += '  ';
          i++;
        } else {
          code += quote ? ' ' : '"';
          quote = quote ? undefined : { line: lineNum, column: i + 1 };
        }
        continue;
      }
      if (quote) { code += ' '; continue; }
      code += ch;
      if (ch === '(' || ch === '[') stack.push({ line: lineNum, column: i + 1, char: ch });
      if (ch === ')' || ch === ']') {
        const open = stack.pop();
        if (!open || open.char !== (ch === ')' ? '(' : '['))
          error({ line: lineNum, column: i + 1 }, `Неожиданная скобка «${ch}»`);
      }
    }
    const trimmed = code.trim();
    if (!trimmed.startsWith('#')) {
      for (const m of code.matchAll(/=\s*;/g))
        error({ line: lineNum, column: m.index! + 1 }, 'После «=» ожидается выражение');
      const empty = code.match(/^\s*(?:если|иначеесли|if|elsif)\s+(?:тогда|then)(?![а-яёa-z0-9_])/i);
      if (empty) error({ line: lineNum, column: code.search(/\S/) + 1 }, 'Пропущено условие перед Тогда');
    }
    const tail = trimmed.match(/(?:^|\s)(?:тогда|then|иначе|else|цикл|do)\s+([a-zа-яё_][a-zа-яё_0-9]*)\s*;?$/i);
    if (!trimmed.startsWith('#') && tail && !/^(?:возврат|return|продолжить|continue|прервать|break|попытка|try|вызватьисключение|raise|конецесли|endif|конеццикла|enddo|если|if|для|for|пока|while|выполнить|execute|ждать|await)$/i.test(tail[1])) {
      const word = tail[1];
      report({
        line: lineNum, column: raw.search(/\S/) + trimmed.lastIndexOf(word) + 1,
        severity: 'error', message: `Синтаксическая ошибка: неизвестный оператор «${word}»`,
      });
    }

    return { code, trimmed, lineStartsInParens };
  }
  function finish() {
    endString();
    for (const open of stack) error(open, `Не закрыта скобка «${open.char}»`);
  }
  return { scan, finish };
}
