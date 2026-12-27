import { analyzeBsl, applyNexoLintFix } from '../../electron/nexoLint';
import { BslProblem, BslStructureNode } from '../types';

export { applyNexoLintFix };

export function parseBslStructure(code: string): {
  nodes: BslStructureNode[];
  problems: BslProblem[];
  elapsedMs: number;
} {
  const result = analyzeBsl(code);

  // Build hierarchical tree: regions -> nested regions / methods / moduleVars
  const rootNodes: BslStructureNode[] = [];
  const regionNodes: BslStructureNode[] = result.regions.map((r) => ({
    id: `reg_${r.line}_${r.name}`,
    kind: 'region',
    name: r.name,
    line: r.line,
    endLine: r.endLine,
    children: [],
  }));

  const findEnclosingRegion = (line: number, excludeNode?: BslStructureNode): BslStructureNode | null => {
    let best: BslStructureNode | null = null;
    for (const rn of regionNodes) {
      if (rn === excludeNode) continue;
      const end = rn.endLine ?? Number.MAX_SAFE_INTEGER;
      if (rn.line < line && line <= end) {
        if (!best || rn.line > best.line) best = rn;
      }
    }
    return best;
  };

  for (const rn of regionNodes) {
    const parent = findEnclosingRegion(rn.line, rn);
    if (parent) parent.children.push(rn);
    else rootNodes.push(rn);
  }

  for (const m of result.methods) {
    const mNode: BslStructureNode = {
      id: `m_${m.line}_${m.name}`,
      kind: m.kind,
      name: m.name,
      params: m.paramsRaw,
      isExport: m.isExport,
      directive: m.directive || undefined,
      line: m.line,
      endLine: m.endLine,
      children: [],
    };
    const parent = findEnclosingRegion(m.line);
    if (parent) parent.children.push(mNode);
    else rootNodes.push(mNode);
  }

  for (const v of result.moduleVars) {
    const vNode: BslStructureNode = {
      id: `var_${v.line}_${v.name}`,
      kind: 'var',
      name: v.name,
      directive: v.directive,
      isExport: v.isExport,
      line: v.line,
      children: [],
    };
    const parent = findEnclosingRegion(v.line);
    if (parent) parent.children.push(vNode);
    else rootNodes.push(vNode);
  }

  const sortRecursive = (list: BslStructureNode[]) => {
    list.sort((a, b) => a.line - b.line);
    for (const n of list) {
      if (n.children.length > 0) sortRecursive(n.children);
    }
  };
  sortRecursive(rootNodes);

  const problems: BslProblem[] = result.diagnostics.map((d) => ({
    code: d.code,
    source: d.source,
    line: d.line,
    column: d.column,
    endLine: d.endLine,
    endColumn: d.endColumn,
    severity: d.severity,
    message: d.message,
    fixes: d.fixes,
  }));

  return { nodes: rootNodes, problems, elapsedMs: result.elapsedMs };
}
