import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { analyzeBsl } from './nexoLint';
import { SyntaxDiagnostic } from './types';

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
      code: 'NL000',
      line: 1,
      column: 1,
      severity: 'warning',
      message: 'Отсутствует сигнатура UTF-8 BOM (требуется платформой 1С)',
    });
  }

  const res = analyzeBsl(text);
  for (const d of res.diagnostics) {
    diags.push({
      filePath,
      relativePath,
      code: d.code,
      line: d.line,
      column: d.column,
      endLine: d.endLine,
      endColumn: d.endColumn,
      severity: d.severity === 'error' ? 'error' : 'warning',
      message: d.message,
    });
  }

  return diags;
}

export async function lintBslFolder(
  rootPath: string,
  maxFiles = 1500
): Promise<{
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
