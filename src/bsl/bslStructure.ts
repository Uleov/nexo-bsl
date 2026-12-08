import { BslProblem, BslStructureNode } from '../types';

export function parseBslStructure(code: string): {
  nodes: BslStructureNode[];
  problems: BslProblem[];
} {
  const lines = code.split(/\r?\n/);
  const rootNodes: BslStructureNode[] = [];
  const regionStack: BslStructureNode[] = [];
  const problems: BslProblem[] = [];

  let pendingDirective = '';
  let currentMethod: BslStructureNode | null = null;

  const pushNode = (node: BslStructureNode) => {
    if (regionStack.length > 0) {
      regionStack[regionStack.length - 1].children.push(node);
    } else {
      rootNodes.push(node);
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed || trimmed.startsWith('//')) {
      continue;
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

    if (trimmed.startsWith('&')) {
      pendingDirective = pendingDirective ? `${pendingDirective} ${trimmed}` : trimmed;
      continue;
    }

    const procMatch = trimmed.match(
      /^(?:Асинх\s+|Async\s+)?(?:Процедура|Procedure|Функция|Function)\s+([A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё0-9_]*)\s*\(([^)]*)\)\s*(Экспорт|Export)?/i
    );
    if (procMatch) {
      const isFunc = /^(?:Асинх\s+|Async\s+)?(?:Функция|Function)/i.test(trimmed);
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

    if (/^(?:КонецПроцедуры|EndProcedure|КонецФункции|EndFunction)(?:\s*;?|$)/i.test(trimmed)) {
      if (currentMethod) {
        currentMethod.endLine = lineNum;
        currentMethod = null;
      } else {
        problems.push({
          line: lineNum,
          column: 1,
          severity: 'error',
          message: 'Лишний КонецПроцедуры/КонецФункции без объявления метода',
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

    if (!trimmed.startsWith('#')) {
      pendingDirective = '';
    }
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
      message: `Незакрытый метод «${currentMethod.name}»`,
    });
  }

  return { nodes: rootNodes, problems };
}
