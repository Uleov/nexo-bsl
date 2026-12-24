import { execFile, spawn } from 'child_process';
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
  branches?: string[];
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
  commitHash?: string;
}

async function clearStaleIndexLock(cwd: string): Promise<void> {
  try {
    const lockPath = path.join(cwd, '.git', 'index.lock');
    const st = await fsp.stat(lockPath);
    if (Date.now() - st.mtimeMs > 15000) {
      await fsp.rm(lockPath, { force: true });
    }
  } catch {
    // no lock file
  }
}

function runGitSpawn(cwd: string, args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(
      'git',
      ['-c', 'core.longpaths=true', '-c', 'core.quotepath=false', '-c', 'core.safecrlf=false', '-c', 'gc.auto=0', ...args],
      { cwd, windowsHide: true }
    );
    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = (code: number) => {
      if (settled) return;
      settled = true;
      resolve({ code, stdout, stderr });
    };
    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < 256 * 1024) stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 256 * 1024) stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      stderr = err.message;
      finish(1);
    });
    child.on('close', (code) => finish(code ?? 1));
    // Fallback on 'exit' so detached child processes (e.g. git gc) never hang the promise
    child.on('exit', (code) => {
      setTimeout(() => finish(code ?? 1), 150);
    });
  });
}

async function runGit(
  cwd: string,
  args: string[],
  timeoutMs = 15000,
  maxBuffer = 64 * 1024 * 1024
): Promise<string> {
  const { stdout } = await execFileAsync(
    'git',
    ['-c', 'core.longpaths=true', '-c', 'core.quotepath=false', '-c', 'core.safecrlf=false', ...args],
    {
      cwd,
      maxBuffer,
      timeout: timeoutMs,
      windowsHide: true,
    }
  );
  return stdout;
}

function translateGitError(raw: string): string {
  const cleaned = raw
    .split(/\r?\n/)
    .filter((line) => !/^warning:\s+in the working copy of/i.test(line.trim()))
    .join('\n')
    .trim();

  const text = cleaned || raw.trim();
  const low = text.toLowerCase();

  if (low.includes('filename too long')) {
    return 'Слишком длинный путь к файлу (>260 символов). Выполните в консоли: git config --global core.longpaths true или перенесите проект ближе к корню диска (например, C:\\Projects\\ERP).';
  }
  if (low.includes('index.lock') && (low.includes('file exists') || low.includes('unable to create'))) {
    return 'Репозиторий занят другим процессом Git (обнаружен файл блокировки .git/index.lock). Подождите пару секунд и повторите.';
  }
  if (low.includes('nothing to commit') || low.includes('nothing added to commit')) {
    return 'Нет изменений для коммита — все файлы уже зафиксированы.';
  }
  if (low.includes('author identity unknown') || low.includes('please tell me who you are')) {
    return 'Не заданы имя и email автора Git (user.name / user.email).';
  }
  if (low.includes('not a git repository')) {
    return 'В этой папке не инициализирован Git-репозиторий.';
  }
  if (low.includes('did not match any file') || low.includes('pathspec')) {
    return 'Указанный файл не найден в истории или индексе Git.';
  }
  if (low.includes('permission denied') || low.includes('unable to unlink') || low.includes('access is denied')) {
    return 'Нет доступа к файлу: возможно, он открыт или заблокирован другой программой.';
  }
  if (low.includes('enoent') || low.includes('not recognized')) {
    return 'Git не найден на компьютере. Установите Git for Windows и перезапустите редактор.';
  }
  if (low.includes('etimedout') || low.includes('timed out') || /^command failed:\s*git/i.test(text)) {
    return 'Операция Git прервана (слишком много файлов или превышено время ожидания). Проверьте .gitignore.';
  }
  if (low.includes('cannot lock ref') || low.includes('bad revision')) {
    return 'Не удалось прочитать указанный коммит или ветку Git.';
  }
  if (low.includes('merge conflict') || low.includes('unmerged')) {
    return 'В репозитории есть неразрешённые конфликты слияния.';
  }

  return text ? `Ошибка Git: ${text}` : 'Неизвестная ошибка Git.';
}

function formatGitErr(err: unknown): string {
  if (err && typeof err === 'object') {
    const e = err as { stderr?: string; stdout?: string; message?: string };
    const raw = (e.stderr && e.stderr.trim()) || (e.stdout && e.stdout.trim()) || e.message || String(err);
    return translateGitError(raw);
  }
  return translateGitError(String(err));
}

function mapStatusChar(ch: string): GitChangedFile['status'] {
  if (ch === 'A') return 'A';
  if (ch === 'D') return 'D';
  if (ch === 'R') return 'R';
  if (ch === '?') return 'U';
  return 'M';
}

async function resolveGitRoot(cwd: string): Promise<string> {
  try {
    const top = (await runGit(cwd, ['rev-parse', '--show-toplevel'])).trim();
    if (top) return path.resolve(top);
  } catch {
    // fallback to cwd
  }
  return cwd;
}

export async function gitGetStatus(rootPath: string): Promise<GitStatusResult> {
  let repoRoot: string;
  try {
    await runGit(rootPath, ['rev-parse', '--is-inside-work-tree']);
    repoRoot = await resolveGitRoot(rootPath);
  } catch {
    return { isRepo: false, branch: '', changes: [], commits: [] };
  }

  const branch = (await runGit(repoRoot, ['symbolic-ref', '--quiet', '--short', 'HEAD'])
    .catch(() => 'HEAD')).trim();
  const branches = (await runGit(repoRoot, ['for-each-ref', '--format=%(refname:strip=2)', 'refs/heads/']))
    .split(/\r?\n/).filter(Boolean);

  const changes: GitChangedFile[] = [];
  const MAX_CHANGES = 300;
  try {
    const porcelain = await runGit(repoRoot, ['status', '--porcelain=v1', '-unormal']);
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
      const absPath = path.resolve(repoRoot, rel);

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

  return { isRepo: true, branch, branches, changes, commits };
}

export async function gitInitRepo(rootPath: string): Promise<{ ok: boolean; message: string }> {
  try {
    await runGit(rootPath, ['init']);
    await runGit(rootPath, ['config', 'core.longpaths', 'true']).catch(() => {});
    await runGit(rootPath, ['config', 'core.quotepath', 'false']).catch(() => {});
    return { ok: true, message: 'Git-репозиторий инициализирован.' };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitStageFile(rootPath: string, relPath: string): Promise<{ ok: boolean; message?: string }> {
  try {
    const repoRoot = await resolveGitRoot(rootPath);
    await clearStaleIndexLock(repoRoot);
    await runGit(repoRoot, ['add', '--', relPath], 30000);
    return { ok: true };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitUnstageFile(rootPath: string, relPath: string): Promise<{ ok: boolean; message?: string }> {
  try {
    const repoRoot = await resolveGitRoot(rootPath);
    await clearStaleIndexLock(repoRoot);
    try {
      await runGit(repoRoot, ['reset', 'HEAD', '--', relPath], 15000);
    } catch {
      await runGit(repoRoot, ['rm', '--cached', '-r', '--', relPath], 15000);
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitDiscardFile(
  rootPath: string,
  relPath: string,
  isUntracked: boolean,
  isStaged = false
): Promise<{ ok: boolean; message?: string }> {
  try {
    const repoRoot = await resolveGitRoot(rootPath);
    await clearStaleIndexLock(repoRoot);
    if (isUntracked) {
      const abs = path.resolve(repoRoot, relPath);
      await fsp.rm(abs, { recursive: true, force: true });
    } else if (isStaged) {
      try {
        await runGit(repoRoot, ['reset', 'HEAD', '--', relPath], 15000);
      } catch {
        await runGit(repoRoot, ['rm', '--cached', '-r', '--', relPath], 15000).catch(() => {});
      }
      try {
        await runGit(repoRoot, ['checkout', '--', relPath], 15000);
      } catch {
        // Newly added file that doesn't exist in HEAD yet
        const abs = path.resolve(repoRoot, relPath);
        await fsp.rm(abs, { recursive: true, force: true });
      }
    } else {
      await runGit(repoRoot, ['checkout', '--', relPath], 15000);
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitDiscardAll(rootPath: string): Promise<{ ok: boolean; message: string }> {
  try {
    const repoRoot = await resolveGitRoot(rootPath);
    await clearStaleIndexLock(repoRoot);
    await runGit(repoRoot, ['reset', 'HEAD'], 30000).catch(() => {});
    await runGit(repoRoot, ['checkout', '--', '.'], 30000).catch(() => {});
    await runGit(repoRoot, ['clean', '-fd'], 30000).catch(() => {});
    return { ok: true, message: 'Все незафиксированные изменения сброшены.' };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export function openGitConsole(rootPath: string): { ok: boolean; message?: string } {
  try {
    if (process.platform === 'win32') {
      const child = spawn('cmd.exe', ['/c', 'start', '""', '/D', rootPath, 'powershell.exe', '-NoExit'], {
        cwd: rootPath,
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
      child.unref();
    } else if (process.platform === 'darwin') {
      const child = spawn('open', ['-a', 'Terminal', rootPath], { detached: true, stdio: 'ignore' });
      child.unref();
    } else {
      const child = spawn('x-terminal-emulator', [], { cwd: rootPath, detached: true, stdio: 'ignore' });
      child.unref();
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}

export async function gitCommitChanges(
  rootPath: string,
  message: string,
  stageAll = false
): Promise<{ ok: boolean; message: string }> {
  const cleanMsg = message.trim();
  if (!cleanMsg) return { ok: false, message: 'Введите сообщение коммита.' };
  try {
    await clearStaleIndexLock(rootPath);
    if (stageAll) {
      const addRes = await runGitSpawn(rootPath, ['add', '-A']);
      if (addRes.code !== 0) {
        return { ok: false, message: translateGitError(addRes.stderr || addRes.stdout || 'Ошибка индексации файлов') };
      }
    } else {
      const stagedCheck = await runGit(rootPath, ['diff', '--cached', '--name-only'], 15000);
      if (!stagedCheck.trim()) {
        const addRes = await runGitSpawn(rootPath, ['add', '-A']);
        if (addRes.code !== 0) {
          return { ok: false, message: translateGitError(addRes.stderr || addRes.stdout || 'Ошибка индексации файлов') };
        }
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

    const commitRes = await runGitSpawn(rootPath, [...identityArgs, 'commit', '-m', cleanMsg]);
    if (commitRes.code !== 0) {
      return {
        ok: false,
        message: translateGitError(commitRes.stderr || commitRes.stdout || 'Ошибка создания коммита'),
      };
    }
    return { ok: true, message: `Коммит «${cleanMsg}» успешно создан.` };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitGetWorkingDiff(rootPath: string, relPath: string): Promise<GitDiffResult> {
  const repoRoot = await resolveGitRoot(rootPath);
  const gitRel = relPath.replace(/\\/g, '/');
  let original = '';
  try {
    original = await runGit(repoRoot, ['show', `HEAD:${gitRel}`]);
  } catch {
    original = '';
  }

  let modified = '';
  try {
    const buf = await fsp.readFile(path.resolve(repoRoot, relPath));
    const hasBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
    modified = hasBom ? buf.subarray(3).toString('utf8') : buf.toString('utf8');
  } catch {
    modified = '';
  }

  return {
    relPath: gitRel,
    original: original.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'),
    modified: modified.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'),
    originalLabel: `HEAD: ${gitRel}`,
    modifiedLabel: `Рабочая копия: ${gitRel}`,
  };
}

export async function gitGetCommitFiles(rootPath: string, hash: string): Promise<{ relPath: string; status: string }[]> {
  try {
    const out = await runGit(rootPath, ['diff-tree', '--root', '--no-commit-id', '--name-status', '-r', hash], 30000);
    return out
      .split(/\r?\n/)
      .filter(Boolean)
      .slice(0, 500)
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
    original: original.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'),
    modified: modified.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'),
    originalLabel: `${hash.slice(0, 7)}~1: ${gitRel}`,
    modifiedLabel: `${hash.slice(0, 7)}: ${gitRel}`,
    commitHash: hash,
  };
}

export async function gitRestoreFileFromCommit(
  rootPath: string,
  hash: string,
  relPath: string
): Promise<{ ok: boolean; message: string }> {
  try {
    const repoRoot = await resolveGitRoot(rootPath);
    const gitRel = relPath.replace(/\\/g, '/');
    await runGit(repoRoot, ['checkout', hash, '--', gitRel], 20000);
    return { ok: true, message: `Восстановлен файл «${gitRel}» из коммита ${hash.slice(0, 7)}` };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitSwitchBranch(root: string, name: string, create: boolean) {
  if (!name || name.startsWith('-') || name.includes('\0') || name.startsWith('@{')) {
    return { ok: false, message: 'Недопустимое имя ветки.' };
  }
  try {
    if (create) {
      await runGit(root, ['check-ref-format', '--branch', name]);
    } else {
      await runGit(root, ['show-ref', '--verify', '--quiet', 'refs/heads/' + name]);
    }
  } catch {
    return { ok: false, message: create ? 'Недопустимое имя ветки.' : 'Локальная ветка не найдена. Обновите список.' };
  }
  try {
    await runGit(root, ['switch', '--no-guess', '--no-overwrite-ignore', ...(create ? ['-c'] : []), name], 120000);
    return { ok: true, message: create ? `Создана ветка «${name}»` : `Текущая ветка — ${name}` };
  } catch (err) {
    const text = (err as { stderr?: string }).stderr || String(err);
    if (/already exists/i.test(text)) return { ok: false, message: 'Ветка с таким именем уже существует.' };
    if (/would be overwritten/i.test(text)) {
      return { ok: false, message: 'Переход отменён. Сначала сохраните конфликтующие изменения в коммите или переместите файлы.\n' + text };
    }
    return { ok: false, message: translateGitError(text) };
  }
}
