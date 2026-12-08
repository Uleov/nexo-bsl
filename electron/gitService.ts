import { execFile } from 'child_process';
import { promisify } from 'util';
import fsp from 'fs/promises';
import os from 'os';
import path from 'path';

const execFileAsync = promisify(execFile);

export interface GitChangedFile {
  relPath: string;
  absPath: string;
  status: 'M' | 'A' | 'D' | 'R' | 'U';
  staged: boolean;
}

export interface GitCommitInfo {
  hash: string;
  shortHash: string;
  date: string;
  author: string;
  message: string;
}

export interface GitStatusResult {
  isRepo: boolean;
  branch: string;
  changes: GitChangedFile[];
  commits: GitCommitInfo[];
  error?: string;
}

export interface GitDiffResult {
  relPath: string;
  original: string;
  modified: string;
  originalLabel: string;
  modifiedLabel: string;
}

async function runGit(
  cwd: string,
  args: string[],
  timeoutMs = 15000,
  maxBuffer = 16 * 1024 * 1024
): Promise<string> {
  const { stdout } = await execFileAsync('git', ['-c', 'core.quotepath=false', ...args], {
    cwd,
    maxBuffer,
    timeout: timeoutMs,
    windowsHide: true,
  });
  return stdout;
}

function formatGitErr(err: unknown): string {
  if (err && typeof err === 'object') {
    const e = err as { stderr?: string; message?: string };
    if (e.stderr && e.stderr.trim()) return e.stderr.trim();
    if (e.message) return e.message;
  }
  return String(err);
}

function mapStatusChar(ch: string): GitChangedFile['status'] {
  if (ch === 'A') return 'A';
  if (ch === 'D') return 'D';
  if (ch === 'R') return 'R';
  if (ch === '?') return 'U';
  return 'M';
}

export async function gitGetStatus(rootPath: string): Promise<GitStatusResult> {
  try {
    await runGit(rootPath, ['rev-parse', '--is-inside-work-tree']);
  } catch {
    return { isRepo: false, branch: '', changes: [], commits: [] };
  }

  let branch = 'HEAD';
  try {
    branch = (await runGit(rootPath, ['rev-parse', '--abbrev-ref', 'HEAD'])).trim() || 'HEAD';
  } catch {
    branch = 'main';
  }

  const changes: GitChangedFile[] = [];
  const MAX_CHANGES = 300;
  try {
    const porcelain = await runGit(rootPath, ['status', '--porcelain=v1', '-unormal']);
    const lines = porcelain.split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      if (changes.length >= MAX_CHANGES) break;
      if (line.length < 4) continue;
      const x = line[0];
      const y = line[1];
      let rel = line.slice(3).trim();
      if (rel.startsWith('"') && rel.endsWith('"')) {
        rel = rel.slice(1, -1);
      }
      if (rel.includes(' -> ')) {
        rel = rel.split(' -> ').pop()!.trim();
      }
      const absPath = path.resolve(rootPath, rel);

      if (x === '?' && y === '?') {
        changes.push({ relPath: rel, absPath, status: 'U', staged: false });
      } else {
        if (x !== ' ' && x !== '?') {
          changes.push({ relPath: rel, absPath, status: mapStatusChar(x), staged: true });
        }
        if (y !== ' ' && y !== '?') {
          changes.push({ relPath: rel, absPath, status: mapStatusChar(y), staged: false });
        }
      }
    }
  } catch {
    // ignore
  }

  const commits: GitCommitInfo[] = [];
  try {
    const logOut = await runGit(rootPath, [
      'log',
      '-n',
      '25',
      '--pretty=format:%H%x1f%h%x1f%ad%x1f%an%x1f%s',
      '--date=format:%d.%m.%Y %H:%M',
    ]);
    for (const row of logOut.split(/\r?\n/).filter(Boolean)) {
      const [hash, shortHash, date, author, message] = row.split('\x1f');
      if (hash) {
        commits.push({
          hash,
          shortHash: shortHash || hash.slice(0, 7),
          date: date || '',
          author: author || '',
          message: message || '',
        });
      }
    }
  } catch {
    // empty repo without commits yet
  }

  return { isRepo: true, branch, changes, commits };
}

export async function gitInitRepo(rootPath: string): Promise<{ ok: boolean; message: string }> {
  try {
    await runGit(rootPath, ['init']);
    return { ok: true, message: 'Git-репозиторий инициализирован.' };
  } catch (err) {
    return { ok: false, message: String(err) };
  }
}

export async function gitStageFile(rootPath: string, relPath: string): Promise<{ ok: boolean; message?: string }> {
  try {
    await runGit(rootPath, ['add', '--', relPath], 30000);
    return { ok: true };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitUnstageFile(rootPath: string, relPath: string): Promise<{ ok: boolean; message?: string }> {
  try {
    try {
      await runGit(rootPath, ['reset', 'HEAD', '--', relPath], 15000);
    } catch {
      await runGit(rootPath, ['rm', '--cached', '-r', '--', relPath], 15000);
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitDiscardFile(
  rootPath: string,
  relPath: string,
  isUntracked: boolean
): Promise<{ ok: boolean; message?: string }> {
  try {
    if (isUntracked) {
      const abs = path.resolve(rootPath, relPath);
      await fsp.rm(abs, { recursive: true, force: true });
    } else {
      await runGit(rootPath, ['checkout', '--', relPath], 15000);
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitCommitChanges(
  rootPath: string,
  message: string,
  stageAllIfEmpty = true
): Promise<{ ok: boolean; message: string }> {
  const cleanMsg = message.trim();
  if (!cleanMsg) return { ok: false, message: 'Введите сообщение коммита.' };
  try {
    if (stageAllIfEmpty) {
      const stagedCheck = await runGit(rootPath, ['diff', '--cached', '--name-only'], 10000);
      if (!stagedCheck.trim()) {
        await runGit(rootPath, ['add', '-A'], 30000);
      }
    }

    // Ensure author identity exists so commits work even if git config user.name/email isn't set globally
    let hasName = false;
    let hasEmail = false;
    try {
      hasName = Boolean((await runGit(rootPath, ['config', 'user.name'], 5000)).trim());
    } catch {
      hasName = false;
    }
    try {
      hasEmail = Boolean((await runGit(rootPath, ['config', 'user.email'], 5000)).trim());
    } catch {
      hasEmail = false;
    }

    const identityArgs: string[] = [];
    const fallbackUser = os.userInfo().username || 'Developer';
    if (!hasName) identityArgs.push('-c', `user.name=${fallbackUser}`);
    if (!hasEmail) identityArgs.push('-c', `user.email=${fallbackUser}@local`);

    const out = await runGit(rootPath, [...identityArgs, 'commit', '-m', cleanMsg], 30000);
    return { ok: true, message: out.trim() || 'Коммит создан.' };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitGetWorkingDiff(rootPath: string, relPath: string): Promise<GitDiffResult> {
  const gitRel = relPath.replace(/\\/g, '/');
  let original = '';
  try {
    original = await runGit(rootPath, ['show', `HEAD:${gitRel}`]);
  } catch {
    original = '';
  }

  let modified = '';
  try {
    const buf = await fsp.readFile(path.resolve(rootPath, relPath));
    const hasBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
    modified = hasBom ? buf.subarray(3).toString('utf8') : buf.toString('utf8');
  } catch {
    modified = '';
  }

  return {
    relPath: gitRel,
    original: original.replace(/^\uFEFF/, ''),
    modified,
    originalLabel: `HEAD: ${gitRel}`,
    modifiedLabel: `Рабочая копия: ${gitRel}`,
  };
}

export async function gitGetCommitFiles(rootPath: string, hash: string): Promise<{ relPath: string; status: string }[]> {
  try {
    const out = await runGit(rootPath, ['diff-tree', '--no-commit-id', '--name-status', '-r', hash]);
    return out
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const parts = line.split('\t');
        return {
          status: (parts[0] || 'M').slice(0, 1),
          relPath: parts[parts.length - 1] || '',
        };
      })
      .filter((x) => Boolean(x.relPath));
  } catch {
    return [];
  }
}

export async function gitGetCommitFileDiff(
  rootPath: string,
  hash: string,
  relPath: string
): Promise<GitDiffResult> {
  const gitRel = relPath.replace(/\\/g, '/');
  let original = '';
  try {
    original = await runGit(rootPath, ['show', `${hash}~1:${gitRel}`]);
  } catch {
    original = '';
  }
  let modified = '';
  try {
    modified = await runGit(rootPath, ['show', `${hash}:${gitRel}`]);
  } catch {
    modified = '';
  }
  return {
    relPath: gitRel,
    original: original.replace(/^\uFEFF/, ''),
    modified: modified.replace(/^\uFEFF/, ''),
    originalLabel: `${hash.slice(0, 7)}~1: ${gitRel}`,
    modifiedLabel: `${hash.slice(0, 7)}: ${gitRel}`,
  };
}
