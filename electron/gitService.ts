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

export interface GitStashEntry {
  index: number;
  ref: string;
  date: string;
  message: string;
}

export interface GitStatusResult {
  branches?: string[];
  isRepo: boolean;
  branch: string;
  changes: GitChangedFile[];
  commits: GitCommitInfo[];
  stashes?: GitStashEntry[];
  hasRemote?: boolean;
  remoteUrl?: string;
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
      { cwd, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }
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
  if (low.includes('merge conflict') || low.includes('unmerged') || low.includes('conflict (')) {
    return 'В репозитории есть неразрешённые конфликты слияния.';
  }
  if (low.includes('no configured push destination') || low.includes('does not appear to be a git repository') || low.includes('no remote')) {
    return 'Удалённый репозиторий (remote) не настроен.';
  }
  if (low.includes('has no upstream branch') || low.includes('no tracking information')) {
    return 'Для текущей ветки не задана связанная удалённая ветка (upstream). Выполните git push -u origin <ветка>.';
  }
  if (low.includes('authentication failed') || low.includes('could not read username') || low.includes('terminal prompts disabled')) {
    return 'Ошибка авторизации на удалённом сервере Git. Настройте учетные данные (Git Credential Manager или SSH-ключ).';
  }
  if (low.includes('non-fast-forward') || low.includes('fetch first') || low.includes('rejected')) {
    return 'Отправка отклонена удалённым сервером (ветка отстаёт). Выполните Pull или используйте Force Push.';
  }
  if (low.includes('stale info')) {
    return 'Force Push (--force-with-lease) отклонён: на сервере появились новые коммиты. Сначала выполните Fetch.';
  }
  if (low.includes('could not resolve host') || low.includes('unable to access')) {
    return `Нет соединения с удалённым сервером Git: ${text}`;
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

  const stashes: GitStashEntry[] = [];
  try {
    const stashOut = await runGit(repoRoot, [
      'stash',
      'list',
      '--pretty=format:%ad%x1f%gs',
      '--date=format:%d.%m.%Y %H:%M',
    ]);
    let idx = 0;
    for (const row of stashOut.split(/\r?\n/).filter(Boolean)) {
      const [date, message] = row.split('\x1f');
      const ref = `stash@{${idx}}`;
      stashes.push({
        index: idx,
        ref,
        date: date || '',
        message: message || ref,
      });
      idx++;
    }
  } catch {
    // no stashes
  }

  let hasRemote = false;
  let remoteUrl = '';
  try {
    const remotes = (await runGit(repoRoot, ['remote'])).trim().split(/\r?\n/).filter(Boolean);
    hasRemote = remotes.length > 0;
    if (hasRemote) {
      const targetRemote = remotes.includes('origin') ? 'origin' : remotes[0];
      remoteUrl = (await runGit(repoRoot, ['remote', 'get-url', targetRemote]).catch(() => '')).trim();
    }
  } catch {
    hasRemote = false;
  }

  return { isRepo: true, branch, branches, changes, commits, stashes, hasRemote, remoteUrl };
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

export async function openGitConsole(folder: string, shell = 'powershell'): Promise<{ ok: boolean; message?: string }> {
  try {
    const rootPath = await resolveGitRoot(folder);
    if (process.platform === 'win32') {
      const system = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
      let exe = path.join(system, 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      if (shell === 'cmd') exe = path.join(system, 'cmd.exe');
      const args: string[] = [];
      if (shell === 'bash') {
        const paths = await execFileAsync(path.join(system, 'where.exe'), ['git.exe'], { windowsHide: true });
        const gitRoots = paths.stdout.trim().split(/\r?\n/).map(git => path.resolve(path.dirname(git), '..'));
        // MinGit ships Bash as usr/bin/sh.exe, without the standalone Git Bash launcher.
        let found = false;
        for (const root of gitRoots) {
          for (const candidate of ['git-bash.exe', 'bin/bash.exe', 'usr/bin/bash.exe', 'usr/bin/sh.exe']) {
            exe = path.join(root, candidate);
            try { await fsp.access(exe); } catch { continue; }
            if (candidate === 'git-bash.exe') args.push('--cd=' + rootPath);
            else args.push('--login', '-i');
            found = true;
            break;
          }
          if (found) break;
        }
        if (!found) return { ok: false, message: 'Не удалось найти Git Bash. Установите Git для Windows.' };
      }
      await new Promise<void>((resolve, reject) => {
        const child = spawn(exe, args, {
          cwd: rootPath, detached: true, stdio: 'ignore', windowsHide: false,
          env: shell === 'bash' ? { ...process.env, CHERE_INVOKING: '1' } : process.env,
        });
        child.once('error', reject);
        child.once('spawn', () => { child.unref(); resolve(); });
      });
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

export async function gitGetWorkingDiff(
  rootPath: string, relPath: string, mode: 'staged' | 'unstaged' | 'project' = 'project'
): Promise<GitDiffResult> {
  const repoRoot = await resolveGitRoot(rootPath);
  // Watcher events use project-relative paths. Git status uses repository-relative paths.
  const absolute = path.resolve(mode === 'project' ? rootPath : repoRoot, relPath);
  const gitRel = path.relative(repoRoot, absolute).replace(/\\/g, '/');
  const normalize = (text: string) => text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const readRevision = async (prefix: string) => {
    try { return normalize(await runGit(repoRoot, ['show', prefix + ':' + gitRel])); }
    catch { return ''; } // New or deleted path.
  };
  const original = await readRevision(mode === 'unstaged' ? '' : 'HEAD');
  const modified = mode === 'staged'
    ? await readRevision('')
    : await fsp.readFile(absolute, 'utf8').then(normalize, () => '');
  return {
    relPath: gitRel, original, modified,
    originalLabel: (mode === 'unstaged' ? 'Индекс: ' : 'HEAD: ') + gitRel,
    modifiedLabel: (mode === 'staged' ? 'Индекс: ' : 'Рабочая копия: ') + gitRel,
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

export function formatDefaultStashName(branch: string, now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const d = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}`;
  const t = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const b = (branch || 'HEAD').trim();
  return `${b} ${d} ${t}`;
}

export async function gitSwitchBranch(root: string, name: string, create: boolean) {
  if (!name || name.startsWith('-') || name.includes('\0') || name.startsWith('@{')) {
    return { ok: false, message: 'Недопустимое имя ветки.' };
  }
  const repoRoot = await resolveGitRoot(root);
  try {
    if (create) {
      await runGit(repoRoot, ['check-ref-format', '--branch', name]);
    } else {
      await runGit(repoRoot, ['show-ref', '--verify', '--quiet', 'refs/heads/' + name]);
    }
  } catch {
    return { ok: false, message: create ? 'Недопустимое имя ветки.' : 'Локальная ветка не найдена. Обновите список.' };
  }
  await clearStaleIndexLock(repoRoot);
  const res = await runGitSpawn(repoRoot, ['switch', '--no-guess', '--no-overwrite-ignore', ...(create ? ['-c'] : []), name]);
  if (res.code === 0) {
    return { ok: true, message: create ? `Создана ветка «${name}»` : `Текущая ветка — ${name}` };
  }
  const text = (res.stderr || res.stdout || '').trim();
  if (/already exists/i.test(text)) return { ok: false, message: 'Ветка с таким именем уже существует.' };
  if (/would be overwritten/i.test(text)) {
    return { ok: false, message: 'Переход отменён. Сначала сохраните конфликтующие изменения в коммите или Stash.\n' + text };
  }
  return { ok: false, message: translateGitError(text) };
}

export async function gitStashPush(
  rootPath: string,
  customName?: string
): Promise<{ ok: boolean; message: string }> {
  try {
    const repoRoot = await resolveGitRoot(rootPath);
    await clearStaleIndexLock(repoRoot);
    const branch = (await runGit(repoRoot, ['symbolic-ref', '--quiet', '--short', 'HEAD']).catch(() => 'HEAD')).trim();
    const stashLabel = (customName ?? '').trim() || formatDefaultStashName(branch);
    const res = await runGitSpawn(repoRoot, ['stash', 'push', '-u', '-m', stashLabel]);
    if (res.code !== 0) {
      return { ok: false, message: translateGitError(res.stderr || res.stdout || 'Не удалось сохранить в Stash') };
    }
    if (/no local changes to save/i.test(res.stdout + res.stderr)) {
      return { ok: false, message: 'Нет локальных изменений для сохранения в Stash.' };
    }
    return { ok: true, message: `Изменения сохранены в Stash: «${stashLabel}».` };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitStashApply(
  rootPath: string,
  stashRef: string,
  pop = false
): Promise<{ ok: boolean; message: string }> {
  if (!/^stash@\{\d+\}$/.test(stashRef)) {
    return { ok: false, message: 'Некорректная ссылка на Stash.' };
  }
  try {
    const repoRoot = await resolveGitRoot(rootPath);
    await clearStaleIndexLock(repoRoot);
    const res = await runGitSpawn(repoRoot, ['stash', pop ? 'pop' : 'apply', stashRef]);
    if (res.code !== 0) {
      return { ok: false, message: translateGitError(res.stderr || res.stdout || 'Ошибка применения Stash') };
    }
    return {
      ok: true,
      message: pop ? `Stash ${stashRef} применён и удалён.` : `Stash ${stashRef} применён.`,
    };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitStashDrop(
  rootPath: string,
  stashRef: string
): Promise<{ ok: boolean; message: string }> {
  if (!/^stash@\{\d+\}$/.test(stashRef)) {
    return { ok: false, message: 'Некорректная ссылка на Stash.' };
  }
  try {
    const repoRoot = await resolveGitRoot(rootPath);
    await clearStaleIndexLock(repoRoot);
    const res = await runGitSpawn(repoRoot, ['stash', 'drop', stashRef]);
    if (res.code !== 0) {
      return { ok: false, message: translateGitError(res.stderr || res.stdout || 'Ошибка удаления Stash') };
    }
    return { ok: true, message: `Stash ${stashRef} удалён.` };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitFetch(
  rootPath: string,
  prune = false
): Promise<{ ok: boolean; message: string }> {
  try {
    const repoRoot = await resolveGitRoot(rootPath);
    const args = prune ? ['fetch', '--all', '--prune'] : ['fetch', '--all'];
    const res = await runGitSpawn(repoRoot, args);
    if (res.code !== 0) {
      return { ok: false, message: translateGitError(res.stderr || res.stdout || 'Ошибка git fetch') };
    }
    return {
      ok: true,
      message: prune ? 'Fetch with prune выполнен успешно.' : 'Fetch выполнен успешно.',
    };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitPull(
  rootPath: string,
  rebase = false
): Promise<{ ok: boolean; message: string }> {
  try {
    const repoRoot = await resolveGitRoot(rootPath);
    await clearStaleIndexLock(repoRoot);
    const args = rebase ? ['pull', '--rebase'] : ['pull'];
    const res = await runGitSpawn(repoRoot, args);
    if (res.code !== 0) {
      return { ok: false, message: translateGitError(res.stderr || res.stdout || 'Ошибка git pull') };
    }
    const summary = (res.stdout || '').trim().split(/\r?\n/)[0] || '';
    return {
      ok: true,
      message: rebase
        ? `Pull with rebase выполнен${summary ? `: ${summary}` : '.'}`
        : `Pull выполнен${summary ? `: ${summary}` : '.'}`,
    };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitSetRemote(
  rootPath: string,
  url: string,
  remoteName = 'origin'
): Promise<{ ok: boolean; message: string }> {
  const cleanUrl = url.trim();
  if (!cleanUrl) {
    return { ok: false, message: 'Укажите URL удалённого репозитория (например, https://github.com/user/repo.git).' };
  }
  try {
    const repoRoot = await resolveGitRoot(rootPath);
    const remotes = (await runGit(repoRoot, ['remote']).catch(() => ''))
      .trim()
      .split(/\r?\n/)
      .filter(Boolean);
    if (remotes.includes(remoteName)) {
      await runGit(repoRoot, ['remote', 'set-url', remoteName, cleanUrl]);
      return { ok: true, message: `Адрес удалённого репозитория ${remoteName} обновлён.` };
    }
    await runGit(repoRoot, ['remote', 'add', remoteName, cleanUrl]);
    return { ok: true, message: `Удалённый репозиторий ${remoteName} добавлен.` };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitPush(
  rootPath: string,
  forceMode: 'none' | 'force' | 'force-with-lease' = 'none'
): Promise<{ ok: boolean; message: string }> {
  try {
    const repoRoot = await resolveGitRoot(rootPath);
    const args = ['push'];
    if (forceMode === 'force') args.push('-f');
    else if (forceMode === 'force-with-lease') args.push('--force-with-lease');

    let res = await runGitSpawn(repoRoot, args);
    // If branch has no upstream yet, automatically push with -u origin <branch>
    if (res.code !== 0 && /has no upstream branch/i.test(res.stderr + res.stdout)) {
      const branch = (await runGit(repoRoot, ['symbolic-ref', '--quiet', '--short', 'HEAD']).catch(() => '')).trim();
      const remotes = (await runGit(repoRoot, ['remote']).catch(() => ''))
        .trim()
        .split(/\r?\n/)
        .filter(Boolean);
      const remoteName = remotes.includes('origin') ? 'origin' : remotes[0];
      if (branch && remoteName) {
        const upArgs = ['push', '-u'];
        if (forceMode === 'force') upArgs.push('-f');
        else if (forceMode === 'force-with-lease') upArgs.push('--force-with-lease');
        upArgs.push(remoteName, branch);
        res = await runGitSpawn(repoRoot, upArgs);
      }
    }
    if (res.code !== 0) {
      return { ok: false, message: translateGitError(res.stderr || res.stdout || 'Ошибка git push') };
    }
    const label =
      forceMode === 'force'
        ? 'Force push (-f)'
        : forceMode === 'force-with-lease'
          ? 'Force push (--force-with-lease)'
          : 'Push';
    return { ok: true, message: `${label} выполнен успешно.` };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

function parseHttpGitRemote(rawUrl: string): { protocol: string; host: string } | { error: string } {
  const clean = rawUrl.trim();
  if (!clean) {
    return { error: 'Сначала укажите HTTPS-адрес удалённого репозитория (origin).' };
  }
  if (/^(git@|ssh:\/\/)/i.test(clean)) {
    return { error: 'Для SSH-адресов авторизация идёт по SSH-ключам (%USERPROFILE%\\.ssh), логин и токен не требуются.' };
  }
  try {
    const u = new URL(clean);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') {
      return { error: `Неподдерживаемый протокол: ${u.protocol}. Укажите http:// или https://.` };
    }
    return { protocol: u.protocol.replace(/:$/, ''), host: u.host };
  } catch {
    return { error: 'Некорректный URL удалённого репозитория (ожидается https://host/user/repo.git).' };
  }
}

function runGitCredentialCommand(
  cwd: string,
  action: 'approve' | 'reject',
  stdinPayload: string
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn('git', ['credential', action], {
      cwd,
      windowsHide: true,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = (code: number) => {
      if (settled) return;
      settled = true;
      resolve({ code, stdout, stderr });
    };
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      stderr = err.message;
      finish(1);
    });
    child.on('close', (code) => finish(code ?? 1));
    child.stdin.write(stdinPayload, 'utf8');
    child.stdin.end();
  });
}

export async function gitSaveCredentials(
  rootPath: string,
  remoteUrl: string,
  username: string,
  password: string
): Promise<{ ok: boolean; message: string }> {
  const parsed = parseHttpGitRemote(remoteUrl);
  if ('error' in parsed) return { ok: false, message: parsed.error };
  const cleanUser = username.trim();
  const cleanPass = password.trim();
  if (!cleanUser || !cleanPass) {
    return { ok: false, message: 'Укажите логин и пароль или токен (PAT).' };
  }
  try {
    const repoRoot = await resolveGitRoot(rootPath).catch(() => rootPath);
    // Reject stale entry for this host first, then approve new credentials
    const baseBlock = `protocol=${parsed.protocol}\nhost=${parsed.host}\n\n`;
    await runGitCredentialCommand(repoRoot, 'reject', baseBlock).catch(() => undefined);
    const approveBlock = `protocol=${parsed.protocol}\nhost=${parsed.host}\nusername=${cleanUser}\npassword=${cleanPass}\n\n`;
    const res = await runGitCredentialCommand(repoRoot, 'approve', approveBlock);
    if (res.code !== 0) {
      return { ok: false, message: translateGitError(res.stderr || res.stdout || 'Не удалось сохранить учётные данные Git.') };
    }
    return {
      ok: true,
      message: `Учётные данные для ${parsed.host} сохранены в системном хранилище Windows.`,
    };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitEraseCredentials(
  rootPath: string,
  remoteUrl: string
): Promise<{ ok: boolean; message: string }> {
  const parsed = parseHttpGitRemote(remoteUrl);
  if ('error' in parsed) return { ok: false, message: parsed.error };
  try {
    const repoRoot = await resolveGitRoot(rootPath).catch(() => rootPath);
    const existing = await runGitCredentialFill(repoRoot, parsed.protocol, parsed.host);
    if (existing?.username) {
      const withUserBlock = `protocol=${parsed.protocol}\nhost=${parsed.host}\nusername=${existing.username}\n\n`;
      await runGitCredentialCommand(repoRoot, 'reject', withUserBlock).catch(() => undefined);
    }
    const baseBlock = `protocol=${parsed.protocol}\nhost=${parsed.host}\n\n`;
    const res = await runGitCredentialCommand(repoRoot, 'reject', baseBlock);
    if (res.code !== 0) {
      return { ok: false, message: translateGitError(res.stderr || res.stdout || 'Не удалось сбросить учётные данные Git.') };
    }

    // Verify whether credentials were actually removed or are supplied by an external read-only helper (e.g. GitHub CLI)
    const stillPresent = await runGitCredentialFill(repoRoot, parsed.protocol, parsed.host);
    if (stillPresent) {
      const helpers = (
        await runGit(repoRoot, ['config', '--get-regexp', '^credential\\..*helper$']).catch(() => '')
      );
      if (/gh(\.exe)?['"]?\s+auth\s+git-credential/i.test(helpers)) {
        return {
          ok: false,
          message: `Вход для ${parsed.host} управляется внешним GitHub CLI (gh). Чтобы выйти полностью, выполните в терминале: gh auth logout`,
        };
      }
      return {
        ok: false,
        message: `Учётные данные для ${parsed.host} предоставляются внешним помощником Git и не могут быть удалены из IDE.`,
      };
    }

    return {
      ok: true,
      message: `Выход из ${parsed.host} выполнен, сохранённые учётные данные удалены.`,
    };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export interface GitAccountInfo {
  userName: string;
  userEmail: string;
  host: string;
  authenticated: boolean;
  login: string;
  avatarUrl?: string;
}

const ghProfileCache = new Map<string, { login: string; name?: string; avatarUrl?: string; ts: number }>();

async function fetchGitHubProfile(
  token: string
): Promise<{ login: string; name?: string; avatarUrl?: string } | null> {
  const cached = ghProfileCache.get(token);
  if (cached && Date.now() - cached.ts < 5 * 60 * 1000) {
    return { login: cached.login, name: cached.name, avatarUrl: cached.avatarUrl };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Nexo-BSL',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { login?: string; name?: string; avatar_url?: string };
    if (!data?.login) return null;
    const rawAvatar = data.avatar_url || undefined;
    const avatarUrl = rawAvatar
      ? `${rawAvatar}${rawAvatar.includes('?') ? '&' : '?'}s=96`
      : undefined;
    const prof = { login: data.login, name: data.name || undefined, avatarUrl };
    ghProfileCache.set(token, { ...prof, ts: Date.now() });
    return prof;
  } catch {
    return null;
  }
}

function runGitCredentialFill(
  cwd: string,
  protocol: string,
  host: string
): Promise<{ username: string; password: string } | null> {
  return new Promise((resolve) => {
    const child = spawn('git', ['credential', 'fill'], {
      cwd,
      windowsHide: true,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
    });
    let stdout = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try { child.kill(); } catch {}
        resolve(null);
      }
    }, 3500);
    const finish = (code: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        resolve(null);
        return;
      }
      let username = '';
      let password = '';
      for (const line of stdout.split(/\r?\n/)) {
        const idx = line.indexOf('=');
        if (idx <= 0) continue;
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        if (k === 'username') username = v;
        else if (k === 'password') password = v;
      }
      resolve(username && password ? { username, password } : null);
    };
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.on('error', () => finish(1));
    child.on('close', (code) => finish(code ?? 1));
    child.stdin.write(`protocol=${protocol}\nhost=${host}\n\n`, 'utf8');
    child.stdin.end();
  });
}

export async function gitGetAccount(
  rootPath?: string | null,
  preferredHost?: string
): Promise<GitAccountInfo> {
  const cwd = rootPath || os.homedir();
  const readCfg = async (key: string): Promise<string> => {
    if (rootPath) {
      const localVal = (await runGit(rootPath, ['config', '--get', key]).catch(() => '')).trim();
      if (localVal) return localVal;
    }
    return (await runGit(os.homedir(), ['config', '--global', '--get', key]).catch(() => '')).trim();
  };

  let [userName, userEmail] = await Promise.all([readCfg('user.name'), readCfg('user.email')]);

  let host = (preferredHost || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  if (!host && rootPath) {
    const remoteUrl = (await runGit(rootPath, ['remote', 'get-url', 'origin']).catch(() => '')).trim();
    const parsed = remoteUrl ? parseHttpGitRemote(remoteUrl) : null;
    if (parsed && !('error' in parsed)) host = parsed.host;
  }
  if (!host) host = 'github.com';

  const cred = await runGitCredentialFill(cwd, 'https', host);
  let authenticated = Boolean(cred);
  let login = cred?.username || '';
  let avatarUrl: string | undefined;

  if (cred && host.toLowerCase() === 'github.com') {
    const gh = await fetchGitHubProfile(cred.password);
    if (gh) {
      login = gh.login || login;
      if (!userName && gh.name) userName = gh.name;
      avatarUrl = gh.avatarUrl;
    }
  }

  return {
    userName,
    userEmail,
    host,
    authenticated,
    login,
    avatarUrl,
  };
}

export async function gitSaveAccount(
  rootPath: string | null,
  payload: {
    userName?: string;
    userEmail?: string;
    host?: string;
    login?: string;
    token?: string;
  }
): Promise<{ ok: boolean; message: string; account?: GitAccountInfo }> {
  try {
    const name = (payload.userName ?? '').trim();
    const email = (payload.userEmail ?? '').trim();
    const host = (payload.host ?? 'github.com').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '') || 'github.com';
    const login = (payload.login ?? '').trim();
    const token = (payload.token ?? '').trim();

    if (name) {
      await runGit(os.homedir(), ['config', '--global', 'user.name', name]);
    }
    if (email) {
      await runGit(os.homedir(), ['config', '--global', 'user.email', email]);
    }
    if (login && token) {
      const saveRes = await gitSaveCredentials(rootPath || os.homedir(), `https://${host}`, login, token);
      if (!saveRes.ok) {
        return { ok: false, message: saveRes.message };
      }
    } else if (token && !login) {
      return { ok: false, message: 'Укажите логин (username) вместе с токеном.' };
    }

    const account = await gitGetAccount(rootPath, host);
    return {
      ok: true,
      message: login && token
        ? `Аккаунт Git сохранён и подключён к ${host}.`
        : 'Профиль автора Git (user.name / user.email) обновлён.',
      account,
    };
  } catch (err) {
    return { ok: false, message: formatGitErr(err) };
  }
}

export async function gitSignOutAccount(
  rootPath: string | null,
  host: string
): Promise<{ ok: boolean; message: string; account?: GitAccountInfo }> {
  const cleanHost = (host || 'github.com').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '') || 'github.com';
  ghProfileCache.clear();
  const res = await gitEraseCredentials(rootPath || os.homedir(), `https://${cleanHost}`);
  const account = await gitGetAccount(rootPath, cleanHost);
  return { ok: res.ok, message: res.message, account };
}

export interface MetadataXmlChildDiff {
  attributes: Record<string, 'A' | 'M' | 'U'>;
  dimensions: Record<string, 'A' | 'M' | 'U'>;
  resources: Record<string, 'A' | 'M' | 'U'>;
  enumValues: Record<string, 'A' | 'M' | 'U'>;
  tabularSections: Record<string, 'A' | 'M' | 'U'>;
  tabularAttrs: Record<string, 'A' | 'M' | 'U'>;
}

function normalizeXmlForDiff(xml: string): string {
  return xml.replace(/\r\n/g, '\n').replace(/>\s+</g, '><').trim();
}

/** Extract direct child XML blocks of <ChildObjects>...</ChildObjects> by tag name */
function extractChildBlocksByTag(xml: string, tagName: string): { name: string; raw: string }[] {
  const results: { name: string; raw: string }[] = [];
  if (!xml) return results;
  const openRe = new RegExp(`<${tagName}\\b[^>]*>`, 'g');
  const closeToken = `</${tagName}>`;
  let m: RegExpExecArray | null;
  while ((m = openRe.exec(xml)) !== null) {
    const start = m.index;
    const openTag = m[0];
    if (openTag.endsWith('/>')) continue;
    // Find matching closing tag (handle nested same tags if any)
    let depth = 1;
    let pos = start + openTag.length;
    while (depth > 0 && pos < xml.length) {
      const nextOpen = xml.indexOf(`<${tagName}`, pos);
      const nextClose = xml.indexOf(closeToken, pos);
      if (nextClose === -1) break;
      if (nextOpen !== -1 && nextOpen < nextClose) {
        const ch = xml[nextOpen + tagName.length + 1];
        if (ch === '>' || ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
          depth++;
        }
        pos = nextOpen + tagName.length + 1;
      } else {
        depth--;
        pos = nextClose + closeToken.length;
      }
    }
    if (depth === 0) {
      const raw = xml.slice(start, pos);
      const nameMatch = raw.match(/<Properties>[\s\S]*?<Name>([^<]+)<\/Name>/);
      if (nameMatch?.[1]) {
        results.push({ name: nameMatch[1].trim(), raw });
      }
      openRe.lastIndex = pos;
    }
  }
  return results;
}

function extractObjectTopChildObjects(xml: string): string {
  if (!xml) return '';
  // Remove TabularSection blocks before scanning top-level Attribute blocks?
  // Better: locate the first <ChildObjects> after the root object's <Properties>...</Properties>
  const idx = xml.indexOf('<ChildObjects>');
  if (idx === -1) return '';
  const lastClose = xml.lastIndexOf('</ChildObjects>');
  if (lastClose <= idx) return '';
  return xml.slice(idx + '<ChildObjects>'.length, lastClose);
}

function stripTagBlocks(xml: string, tagName: string): string {
  const blocks = extractChildBlocksByTag(xml, tagName);
  let out = xml;
  for (const b of blocks) {
    out = out.replace(b.raw, '');
  }
  return out;
}

function parseMetadataXmlChildren(xml: string) {
  const topChildren = extractObjectTopChildObjects(xml);
  const tsBlocks = extractChildBlocksByTag(topChildren, 'TabularSection');
  const withoutTs = stripTagBlocks(topChildren, 'TabularSection');

  const toMap = (arr: { name: string; raw: string }[]) => {
    const m = new Map<string, string>();
    for (const item of arr) m.set(item.name, normalizeXmlForDiff(item.raw));
    return m;
  };

  const attributes = toMap(extractChildBlocksByTag(withoutTs, 'Attribute'));
  const dimensions = toMap(extractChildBlocksByTag(withoutTs, 'Dimension'));
  const resources = toMap(extractChildBlocksByTag(withoutTs, 'Resource'));
  const enumValues = toMap(extractChildBlocksByTag(withoutTs, 'EnumValue'));
  const tabularSections = new Map<string, string>();
  const tabularAttrs = new Map<string, string>();

  for (const ts of tsBlocks) {
    tabularSections.set(ts.name, normalizeXmlForDiff(ts.raw));
    const tsChildIdx = ts.raw.indexOf('<ChildObjects>');
    const tsChildEnd = ts.raw.lastIndexOf('</ChildObjects>');
    if (tsChildIdx !== -1 && tsChildEnd > tsChildIdx) {
      const inner = ts.raw.slice(tsChildIdx, tsChildEnd + '</ChildObjects>'.length);
      for (const ta of extractChildBlocksByTag(inner, 'Attribute')) {
        tabularAttrs.set(`${ts.name}::${ta.name}`, normalizeXmlForDiff(ta.raw));
      }
    }
  }

  return { attributes, dimensions, resources, enumValues, tabularSections, tabularAttrs };
}

function runGitShowFile(cwd: string, gitRef: string): Promise<{ code: number; stdout: string }> {
  return new Promise((resolve) => {
    const child = spawn(
      'git',
      ['-c', 'core.longpaths=true', '-c', 'core.quotepath=false', 'show', gitRef],
      { cwd, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }
    );
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    const MAX_BYTES = 16 * 1024 * 1024;
    let settled = false;
    const finish = (code: number) => {
      if (settled) return;
      settled = true;
      resolve({ code, stdout: Buffer.concat(chunks).toString('utf8') });
    };
    child.stdout.on('data', (chunk: Buffer) => {
      if (totalBytes < MAX_BYTES) {
        chunks.push(chunk);
        totalBytes += chunk.length;
      }
    });
    child.on('error', () => finish(1));
    child.on('close', (code) => finish(code ?? 1));
  });
}

export async function gitGetMetadataXmlChildDiff(
  rootPath: string,
  xmlAbsPath: string
): Promise<MetadataXmlChildDiff> {
  const empty: MetadataXmlChildDiff = {
    attributes: {},
    dimensions: {},
    resources: {},
    enumValues: {},
    tabularSections: {},
    tabularAttrs: {},
  };
  try {
    const curXml = await fsp.readFile(xmlAbsPath, 'utf8').catch(() => '');
    if (!curXml) return empty;
    const repoRoot = await resolveGitRoot(rootPath);
    const rel = path.relative(repoRoot, xmlAbsPath).replace(/\\/g, '/');
    const headRes = await runGitShowFile(repoRoot, `HEAD:${rel}`);
    const isUntracked = headRes.code !== 0;
    const headXml = isUntracked ? '' : headRes.stdout;

    const cur = parseMetadataXmlChildren(curXml);
    const head = parseMetadataXmlChildren(headXml);
    const newStatus: 'A' | 'U' = isUntracked ? 'U' : 'A';

    const diffMaps = (
      curMap: Map<string, string>,
      headMap: Map<string, string>
    ): Record<string, 'A' | 'M' | 'U'> => {
      const out: Record<string, 'A' | 'M' | 'U'> = {};
      for (const [k, v] of curMap.entries()) {
        const hv = headMap.get(k);
        if (hv === undefined) out[k] = newStatus;
        else if (hv !== v) out[k] = 'M';
      }
      return out;
    };

    return {
      attributes: diffMaps(cur.attributes, head.attributes),
      dimensions: diffMaps(cur.dimensions, head.dimensions),
      resources: diffMaps(cur.resources, head.resources),
      enumValues: diffMaps(cur.enumValues, head.enumValues),
      tabularSections: diffMaps(cur.tabularSections, head.tabularSections),
      tabularAttrs: diffMaps(cur.tabularAttrs, head.tabularAttrs),
    };
  } catch {
    return empty;
  }
}
