// Fast line-level diff for inline green/red editor decorations and agent change stats

export interface DeletedLineAnchor {
  /** 1-based line number in modified file after which lines were deleted (0 = before line 1) */
  afterLine: number;
  deletedLines: string[];
}

export interface LineDiffResult {
  addedLines: number[]; // 1-based line numbers in modified text
  modifiedLines: number[]; // 1-based line numbers in modified text
  deletedAnchors: DeletedLineAnchor[];
  addedCount: number;
  deletedCount: number;
}

/**
 * Computes line-level additions, modifications, and deletions between `original` and `modified`.
 * Uses prefix/suffix trimming + Myers-style LCS DP on the changed middle window so even large BSL modules stay instant.
 */
export function computeLineDiff(original: string, modified: string): LineDiffResult {
  if (original === modified) {
    return { addedLines: [], modifiedLines: [], deletedAnchors: [], addedCount: 0, deletedCount: 0 };
  }

  const a = original.length === 0 ? [] : original.split(/\r?\n/);
  const b = modified.length === 0 ? [] : modified.split(/\r?\n/);

  // 1. Trim common prefix
  let prefix = 0;
  const minLen = Math.min(a.length, b.length);
  while (prefix < minLen && a[prefix] === b[prefix]) {
    prefix++;
  }

  // 2. Trim common suffix
  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix++;
  }

  const aMid = a.slice(prefix, a.length - suffix);
  const bMid = b.slice(prefix, b.length - suffix);

  const addedLines: number[] = [];
  const modifiedLines: number[] = [];
  const deletedAnchors: DeletedLineAnchor[] = [];
  let addedCount = 0;
  let deletedCount = 0;

  // Guard against huge diff windows (e.g. completely replaced 10,000-line file)
  if (aMid.length * bMid.length > 900_000) {
    for (let i = 0; i < bMid.length; i++) {
      if (i < aMid.length) modifiedLines.push(prefix + i + 1);
      else addedLines.push(prefix + i + 1);
    }
    addedCount = bMid.length;
    deletedCount = aMid.length;
    if (aMid.length > 0 && bMid.length === 0) {
      deletedAnchors.push({ afterLine: prefix, deletedLines: aMid.slice(0, 20) });
    }
    return { addedLines, modifiedLines, deletedAnchors, addedCount, deletedCount };
  }

  // 3. Standard LCS DP on middle slice
  const m = aMid.length;
  const n = bMid.length;
  const dp: Int32Array[] = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    const row = dp[i];
    const nextRow = dp[i + 1];
    for (let j = n - 1; j >= 0; j--) {
      if (aMid[i] === bMid[j]) {
        row[j] = nextRow[j + 1] + 1;
      } else {
        row[j] = nextRow[j] >= row[j + 1] ? nextRow[j] : row[j + 1];
      }
    }
  }

  // 4. Backtrack into edit ops ('eq' | 'del' | 'ins')
  type Op = { kind: 'eq' | 'del' | 'ins'; text: string; bLine: number };
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (aMid[i] === bMid[j]) {
      ops.push({ kind: 'eq', text: bMid[j], bLine: prefix + j + 1 });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ kind: 'del', text: aMid[i], bLine: prefix + j });
      i++;
    } else {
      ops.push({ kind: 'ins', text: bMid[j], bLine: prefix + j + 1 });
      j++;
    }
  }
  while (i < m) {
    ops.push({ kind: 'del', text: aMid[i], bLine: prefix + j });
    i++;
  }
  while (j < n) {
    ops.push({ kind: 'ins', text: bMid[j], bLine: prefix + j + 1 });
    j++;
  }

  // 5. Group consecutive del/ins hunks so replacements are distinguished from pure additions/deletions
  let k = 0;
  while (k < ops.length) {
    if (ops[k].kind === 'eq') {
      k++;
      continue;
    }
    const dels: Op[] = [];
    const ins: Op[] = [];
    const anchorLine = ops[k].kind === 'del' ? ops[k].bLine : Math.max(0, ops[k].bLine - 1);
    while (k < ops.length && ops[k].kind !== 'eq') {
      if (ops[k].kind === 'del') dels.push(ops[k]);
      else ins.push(ops[k]);
      k++;
    }
    deletedCount += dels.length;
    addedCount += ins.length;

    if (dels.length > 0 && ins.length > 0) {
      // Replacement hunk: mark replaced lines as modified (green+blue) and extra inserted lines as added
      const modCount = Math.min(dels.length, ins.length);
      for (let x = 0; x < modCount; x++) {
        modifiedLines.push(ins[x].bLine);
      }
      for (let x = modCount; x < ins.length; x++) {
        addedLines.push(ins[x].bLine);
      }
      if (dels.length > ins.length) {
        deletedAnchors.push({
          afterLine: ins[ins.length - 1].bLine,
          deletedLines: dels.slice(ins.length).map((d) => d.text),
        });
      }
    } else if (ins.length > 0) {
      for (const op of ins) addedLines.push(op.bLine);
    } else if (dels.length > 0) {
      deletedAnchors.push({
        afterLine: anchorLine,
        deletedLines: dels.map((d) => d.text),
      });
    }
  }

  return { addedLines, modifiedLines, deletedAnchors, addedCount, deletedCount };
}
