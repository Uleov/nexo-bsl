import fs from 'fs';
import fsp from 'fs/promises';
import os from 'os';
import path from 'path';
import { execFile, spawn } from 'child_process';
import {
  DirtyLoadTarget,
  ExtensionListEntry,
  OneCSettings,
  PartialLoadPlanItem,
  RunnerResult,
  SourceSetInfo,
} from './types';
import { gitGetStatus } from './gitService';
import { maskSensitiveArgs, writeAppLog } from './logger';

export interface PlatformVersion {
  major: number;
  minor: number;
  release: number;
  build: number;
}

export function detectPlatformVersionFromPath(exePath: string): PlatformVersion | null {
  const m = exePath.match(/(?:^|[\\/])(\d+)\.(\d+)\.(\d+)\.(\d+)(?:[\\/]|$)/);
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    release: Number(m[3]),
    build: Number(m[4]),
  };
}

export function supportsJobsCount(exePath: string): boolean {
  const ver = detectPlatformVersionFromPath(exePath);
  if (!ver) return true;
  if (ver.major !== 8) return ver.major > 8;
  if (ver.minor !== 5) return ver.minor > 5;
  return ver.release >= 5;
}

export function compare1CVersions(a: string, b: string): number {
  const pa = String(a || '')
    .trim()
    .split('.')
    .map((x) => Number.parseInt(x, 10));
  const pb = String(b || '')
    .trim()
    .split('.')
    .map((x) => Number.parseInt(x, 10));
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const na = Number.isFinite(pa[i]) ? pa[i] : 0;
    const nb = Number.isFinite(pb[i]) ? pb[i] : 0;
    if (na !== nb) return na - nb;
  }
  return 0;
}

export function buildLoadConfigFromFilesArgs(opts: {
  exePath: string;
  connArgs: string[];
  dir: string;
  extensionName?: string;
  listFilePath?: string;
  settings: OneCSettings;
  updateDbCfg?: boolean;
}): string[] {
  const { exePath, connArgs, dir, extensionName, listFilePath, settings, updateDbCfg } = opts;
  // -Extension applies to both /LoadConfigFromFiles and /UpdateDBCfg. Repeating it causes a CLI error.
  const args: string[] = ['DESIGNER', ...connArgs, '/LoadConfigFromFiles', dir];
  if (extensionName && extensionName.trim()) {
    args.push('-Extension', extensionName.trim());
  }
  if (listFilePath) {
    args.push('-listFile', listFilePath);
  }
  if (settings.loadFormat === 'Hierarchical' || settings.loadFormat === 'Plain') {
    args.push('-Format', settings.loadFormat);
  }
  if (listFilePath ? settings.loadUpdateConfigDumpInfo !== false : Boolean(settings.loadUpdateConfigDumpInfo)) {
    args.push('-updateConfigDumpInfo');
  }
  if (settings.loadNoCheck) {
    args.push('-NoCheck');
  }
  const jobs = Number(settings.loadJobsCount ?? 0);
  if (Number.isFinite(jobs) && jobs > 0 && supportsJobsCount(exePath)) {
    args.push('-JobsCount', String(Math.floor(jobs)));
  }
  if (updateDbCfg) {
    args.push('/UpdateDBCfg');
  }
  return args;
}

function buildConnectionArgs(settings: OneCSettings): string[] {
  const args: string[] = [];
  if (settings.connectionType === 'file') {
    if (!settings.infobasePath.trim()) {
      throw new Error('Не указан путь к файловой информационной базе.');
    }
    args.push('/F', settings.infobasePath.trim());
  } else if (settings.connectionType === 'server') {
    if (!settings.serverName.trim() || !settings.refName.trim()) {
      throw new Error('Не указаны сервер и имя информационной базы.');
    }
    args.push('/S', `${settings.serverName.trim()}\\${settings.refName.trim()}`);
  } else {
    if (!settings.customConnString.trim()) {
      throw new Error('Не указана строка подключения к информационной базе.');
    }
    args.push('/IBConnectionString', settings.customConnString.trim());
  }

  if (settings.userName.trim()) {
    args.push('/N', settings.userName.trim());
  }
  if (settings.password) {
    args.push('/P', settings.password);
  }
  return args;
}

function validatePlatformExe(settings: OneCSettings, requireDesigner = true): string {
  const exe = settings.platformExePath.trim();
  if (!exe) {
    throw new Error('Не указан путь к 1cv8.exe в настройках 1С.');
  }
  if (!fs.existsSync(exe)) {
    throw new Error(`Файл платформы 1С не найден: ${exe}`);
  }
  if (requireDesigner && /1cv8c\.exe$/i.test(exe)) {
    const sibling = path.join(path.dirname(exe), '1cv8.exe');
    if (fs.existsSync(sibling)) {
      writeAppLog('WARN', '1C', `Указан тонкий клиент (${exe}), для режима DESIGNER автоматически выбран ${sibling}`);
      return sibling;
    }
    throw new Error(
      `Указан тонкий клиент (${path.basename(exe)}), который не поддерживает режим Конфигуратора (DESIGNER). Укажите путь к 1cv8.exe в «Настройках 1С».`
    );
  }
  return exe;
}

function decode1CLogBuffer(buf: Buffer): string {
  if (buf.length === 0) return '';
  // UTF-16 LE BOM
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return buf.subarray(2).toString('utf16le').trim();
  }
  // UTF-8 BOM
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return buf.subarray(3).toString('utf8').trim();
  }
  const utf8 = buf.toString('utf8');
  if (!utf8.includes('\uFFFD')) {
    return utf8.replace(/^\uFEFF/, '').trim();
  }
  try {
    return new TextDecoder('windows-1251').decode(buf).trim();
  } catch {
    return utf8.replace(/^\uFEFF/, '').trim();
  }
}

function formatCmdLine(exe: string, args: string[]): string {
  const masked = maskSensitiveArgs(args).map((a) => (/\s/.test(a) ? `"${a}"` : a));
  return `"${path.basename(exe)}" ${masked.join(' ')}`;
}

function run1Cv8Batch(exe: string, args: string[], timeoutMs = 300000): Promise<{ code: number; logText: string }> {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const logFile = path.join(os.tmpdir(), `1c_ide_log_${Date.now()}_${Math.random().toString(36).slice(2)}.txt`);
    const fullArgs = [...args, '/DisableStartupDialogs', '/DisableStartupMessages', '/Out', logFile];
    const cmdDisplay = formatCmdLine(exe, args);
    const maskedFullArgs = maskSensitiveArgs(fullArgs);
    writeAppLog(
      'INFO',
      '1C:EXEC',
      `exe=${exe}\nargs=${JSON.stringify(maskedFullArgs)}\ntimeoutMs=${timeoutMs > 0 ? timeoutMs : 'unlimited'}`
    );

    execFile(
      exe,
      fullArgs,
      {
        ...(timeoutMs > 0 ? { timeout: timeoutMs } : {}),
        windowsHide: true,
        maxBuffer: 10 * 1024 * 1024,
      },
      async (err, stdout, stderr) => {
      let outLog = '';
      let outFileExists = false;
      let outFileBytes = 0;
      try {
        const buf = await fsp.readFile(logFile);
        outFileExists = true;
        outFileBytes = buf.length;
        outLog = decode1CLogBuffer(buf);
        await fsp.unlink(logFile).catch(() => {});
      } catch {
        // ignore missing log
      }

      const errObj = err as (NodeJS.ErrnoException & { killed?: boolean; signal?: string }) | null;
      const rawCode = errObj && typeof errObj.code === 'number'
        ? Number(errObj.code)
        : errObj
          ? 1
          : 0;
      const killed = Boolean(errObj?.killed);
      const signal = errObj?.signal || '';
      const elapsedMs = Date.now() - t0;
      const elapsedSec = (elapsedMs / 1000).toFixed(1);

      const parts: string[] = [];
      if (outLog) parts.push(outLog);
      const cleanStderr = String(stderr || '').trim();
      const cleanStdout = String(stdout || '').trim();
      if (cleanStderr && cleanStderr !== outLog) parts.push(`stderr: ${cleanStderr}`);
      if (cleanStdout && cleanStdout !== outLog) parts.push(`stdout: ${cleanStdout}`);

      if (rawCode !== 0) {
        if (killed) {
          parts.push(
            `Превышено время ожидания (${Math.round(timeoutMs / 60000)} мин) — процесс 1cv8.exe был принудительно остановлен.`
          );
        } else if (!outLog && !cleanStderr && !cleanStdout) {
          parts.push(
            '1С завершилась с ошибкой без вывода в лог (/Out пуст). Возможные причины: база занята открытым Конфигуратором 1С, неверный логин/пароль, нет прав записи в целевую папку или неверные параметры подключения.'
          );
        }
        parts.push(`Код возврата: ${rawCode} (${elapsedSec} с)\nКоманда: ${cmdDisplay}`);
      }

      const logText = parts.join('\n').trim();
      writeAppLog(
        rawCode === 0 ? 'INFO' : 'ERROR',
        '1C:RESULT',
        [
          `exitCode=${rawCode} durationMs=${elapsedMs} killed=${killed} signal=${signal || 'none'} outFileExists=${outFileExists} outFileBytes=${outFileBytes}`,
          errObj ? `errCode=${String(errObj.code ?? '')} errMessage=${errObj.message}` : '',
          outLog ? `--- /Out ---\n${outLog}` : '--- /Out --- (empty)',
          cleanStderr ? `--- stderr ---\n${cleanStderr}` : '',
          cleanStdout ? `--- stdout ---\n${cleanStdout}` : '',
        ]
          .filter(Boolean)
          .join('\n')
      );
      resolve({ code: rawCode, logText });
    });
  });
}

export async function exportExtensionToCfe(settings: OneCSettings): Promise<RunnerResult> {
  const t0 = Date.now();
  try {
    const exe = validatePlatformExe(settings);
    const connArgs = buildConnectionArgs(settings);
    const extName = settings.extensionName.trim();
    const extSrc = settings.extensionSourcePath.trim();
    const cfeOut = settings.cfeOutputPath.trim();

    if (!extName) throw new Error('Не указано имя расширения в настройках 1С.');
    if (!extSrc || !fs.existsSync(extSrc)) {
      throw new Error(`Не найдена папка исходников расширения: ${extSrc}`);
    }
    if (!cfeOut) throw new Error('Не указан путь выходного файла .cfe.');

    await fsp.mkdir(path.dirname(cfeOut), { recursive: true });

    // 1. Load extension XML files into infobase
    const loadRes = await run1Cv8Batch(
      exe,
      buildLoadConfigFromFilesArgs({
        exePath: exe,
        connArgs,
        dir: extSrc,
        extensionName: extName,
        settings,
      })
    );

    if (loadRes.code !== 0) {
      return {
        ok: false,
        message: `Ошибка загрузки расширения «${extName}» из XML в базу`,
        log: loadRes.logText,
        durationMs: Date.now() - t0,
      };
    }

    // 2. Dump extension to .cfe file
    const dumpRes = await run1Cv8Batch(exe, [
      'DESIGNER',
      ...connArgs,
      '/DumpCfg',
      cfeOut,
      '-Extension',
      extName,
    ]);

    if (dumpRes.code !== 0) {
      return {
        ok: false,
        message: `Ошибка выгрузки расширения «${extName}» в файл ${cfeOut}`,
        log: dumpRes.logText || loadRes.logText,
        durationMs: Date.now() - t0,
      };
    }

    return {
      ok: true,
      message: `Расширение «${extName}» загружено в базу и выгружено в ${cfeOut}`,
      log: [loadRes.logText, dumpRes.logText].filter(Boolean).join('\n'),
      durationMs: Date.now() - t0,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - t0,
    };
  }
}

async function readLocalConfigVersion(dir: string): Promise<string> {
  try {
    const cfgPath = path.join(dir, 'Configuration.xml');
    const fd = await fsp.open(cfgPath, 'r');
    try {
      const buf = Buffer.alloc(8192);
      const { bytesRead } = await fd.read(buf, 0, buf.length, 0);
      const head = buf.subarray(0, bytesRead).toString('utf8');
      const m = head.match(/<Version>([^<]*)<\/Version>/i);
      return m ? m[1].trim() : '';
    } finally {
      await fd.close();
    }
  } catch {
    return '';
  }
}

export async function collectPartialLoadPlan(
  rootPath: string,
  sourceSets: SourceSetInfo[],
  trackedFilesBySource?: Record<string, string[]>
): Promise<PartialLoadPlanItem[]> {
  const eligibleSets = sourceSets
    .filter((s) => (s.type === 'CONFIGURATION' || s.type === 'EXTENSION') && s.absPath)
    .sort((a, b) => b.absPath.length - a.absPath.length);

  if (eligibleSets.length === 0) return [];

  const normDir = (p: string) => path.resolve(p).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  const filesBySet = new Map<string, { ss: SourceSetInfo; files: Set<string> }>();

  const registerAbsFile = (absFile: string) => {
    const resolved = path.resolve(absFile);
    if (!fs.existsSync(resolved)) return;
    try {
      if (!fs.statSync(resolved).isFile()) return;
    } catch {
      return;
    }
    const baseName = path.basename(resolved).toLowerCase();
    if (baseName === 'configdumpinfo.xml') return;

    const normFile = resolved.replace(/\\/g, '/').toLowerCase();
    for (const ss of eligibleSets) {
      const base = normDir(ss.absPath);
      if (normFile.startsWith(`${base}/`)) {
        const rel = path.relative(ss.absPath, resolved).replace(/\\/g, '/');
        if (!rel || rel.startsWith('..')) continue;
        let bucket = filesBySet.get(base);
        if (!bucket) {
          bucket = { ss, files: new Set<string>() };
          filesBySet.set(base, bucket);
        }
        bucket.files.add(rel);
        break;
      }
    }
  };

  // 1. Collect from Git status (tracked/staged/new files inside repo)
  try {
    const gitStatus = await gitGetStatus(rootPath);
    if (gitStatus.isRepo) {
      for (const ch of gitStatus.changes) {
        if (ch.status === 'D') continue;
        registerAbsFile(ch.absPath || path.resolve(rootPath, ch.relPath));
      }
    }
  } catch {
    // non-git project or git unavailable
  }

  // 2. Merge files explicitly tracked by IDE saves (works even without Git)
  if (trackedFilesBySource) {
    for (const [srcDir, rels] of Object.entries(trackedFilesBySource)) {
      if (!Array.isArray(rels)) continue;
      for (const rel of rels) {
        const abs = path.isAbsolute(rel) ? rel : path.resolve(srcDir, rel);
        registerAbsFile(abs);
      }
    }
  }

  const plan: PartialLoadPlanItem[] = [];
  for (const { ss, files } of filesBySet.values()) {
    if (files.size === 0) continue;
    const sortedFiles = Array.from(files).sort((a, b) => a.localeCompare(b, 'ru'));
    const hasConfigDumpInfo = fs.existsSync(path.join(ss.absPath, 'ConfigDumpInfo.xml'));
    const localVersion = await readLocalConfigVersion(ss.absPath);
    plan.push({
      name: ss.configName || ss.name,
      sourcePath: ss.absPath,
      isExtension: ss.type === 'EXTENSION',
      files: sortedFiles,
      hasConfigDumpInfo,
      localVersion: localVersion || undefined,
    });
  }

  plan.sort((a, b) => Number(a.isExtension) - Number(b.isExtension) || a.name.localeCompare(b.name, 'ru'));
  return plan;
}

// Use Designer with the exact same connection as the load (including /S and
// /IBConnectionString). ibcmd is optional and its DB credentials can differ.
async function extensionExists(exe: string, connArgs: string[], name: string): Promise<boolean> {
  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'nexo-ext-check-'));
  const snapshot = path.join(tempDir, 'check.cfe');
  try {
    const result = await run1Cv8Batch(exe, ['DESIGNER', ...connArgs, '/DumpCfg', snapshot, '-Extension', name]);
    if (result.code === 0 && (await fsp.stat(snapshot)).size > 0) return true;
    // Only this specific Designer diagnostic means a first installation.
    const missing = result.logText.match(
      /^(?:Операция не может быть выполнена, так как расширение конфигурации с указанным именем не найдено|Cannot perform the operation because the following configuration extension is not found):[ \t]*(.+)$/im
    );
    if (result.code === 1 && missing?.[1].trim().toLowerCase() === name.toLowerCase()) return false;
    throw new Error(`Не удалось проверить наличие расширения «${name}» в базе. Загрузка остановлена.\n${result.logText}`);
  } finally {
    await fsp.rm(tempDir, { recursive: true, force: true });
  }
}

type LoadProgress = (label: string) => void;

async function loadTargetFromFiles(
  exe: string,
  connArgs: string[],
  settings: OneCSettings,
  target: DirtyLoadTarget,
  position: string,
  report?: LoadProgress,
  forcePartial = false
): Promise<{ code: number; logText: string; usedPartial: boolean; fileCount: number }> {
  const dir = target.sourcePath.trim();
  const isExt = target.isExtension !== false;
  const extName = isExt ? target.name.trim() : undefined;
  const cleanFiles = (target.files ?? [])
    .map((f) => f.replace(/\\/g, '/').replace(/^\/+/, '').trim())
    .filter((f) => Boolean(f) && f.toLowerCase() !== 'configdumpinfo.xml' && fs.existsSync(path.join(dir, f)));
  const wantsPartial = (forcePartial || settings.loadFilesMode !== 'full') && cleanFiles.length > 0;
  if (isExt && !extName) throw new Error('Не указано имя расширения.');
  const subject = extName ? `расширения «${extName}»` : `конфигурации «${target.name}»`;
  if (wantsPartial && extName) report?.(`${position} Проверка наличия ${subject} в базе…`);
  const usePartial = wantsPartial && (!extName || await extensionExists(exe, connArgs, extName));

  let listFilePath: string | undefined;
  try {
    if (usePartial) {
      listFilePath = path.join(
        os.tmpdir(),
        `nexo_listfile_${Date.now()}_${Math.random().toString(36).slice(2)}.txt`
      );
      // UTF-8 BOM guarantees 1C Designer reads Cyrillic paths reliably on Windows
      await fsp.writeFile(listFilePath, '\uFEFF' + cleanFiles.join('\r\n') + '\r\n', 'utf8');
    }
    const args = buildLoadConfigFromFilesArgs({
      exePath: exe,
      connArgs,
      dir,
      extensionName: extName,
      listFilePath,
      settings,
      updateDbCfg: true,
    });
    report?.(usePartial
      ? `${position} Частичная загрузка ${subject} (${cleanFiles.length} ф.)…`
      : `${position} Полная загрузка ${subject}…`);
    const res = await run1Cv8Batch(exe, args, 0);
    return { ...res, usedPartial: usePartial, fileCount: cleanFiles.length };
  } finally {
    if (listFilePath) {
      await fsp.unlink(listFilePath).catch(() => {});
    }
  }
}

export async function loadPartialFilesToDb(
  settings: OneCSettings,
  targets: DirtyLoadTarget[],
  report?: LoadProgress
): Promise<RunnerResult> {
  const t0 = Date.now();
  try {
    const exe = validatePlatformExe(settings);
    const connArgs = buildConnectionArgs(settings);
    const validTargets = targets.filter(
      (t) => t.sourcePath.trim() && fs.existsSync(t.sourcePath.trim()) && Array.isArray(t.files) && t.files.length > 0
    );
    if (validTargets.length === 0) {
      return { ok: false, message: 'Нет изменённых файлов для частичной загрузки.', durationMs: Date.now() - t0 };
    }

    const loadedLabels: string[] = [];
    const logs: string[] = [];
    for (const [index, target] of validTargets.entries()) {
      const label = target.isExtension === false ? `Конфигурация (${target.name})` : `Расширение «${target.name}»`;
      const res = await loadTargetFromFiles(exe, connArgs, settings, target, `${index + 1}/${validTargets.length}`, report, true);
      const mode = res.usedPartial ? `частичная загрузка (${res.fileCount} ф.)` : 'полная загрузка XML';
      logs.push(`[${label} — ${mode} и /UpdateDBCfg]\n${res.logText}`);
      if (res.code !== 0) {
        return {
          ok: false,
          message: res.usedPartial
            ? `Ошибка частичной загрузки для ${label} (полная загрузка не выполнялась)`
            : `Ошибка полной загрузки для ${label}`,
          log: logs.join('\n\n'),
          durationMs: Date.now() - t0,
        };
      }
      loadedLabels.push(`${label} — ${mode}`);
    }

    return {
      ok: true,
      message: `Загрузка завершена (${loadedLabels.join('; ')})`,
      log: logs.join('\n\n') || undefined,
      durationMs: Date.now() - t0,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - t0,
    };
  }
}

function loadAndUpdateExtension(
  exe: string,
  connArgs: string[],
  dir: string,
  name: string,
  settings: OneCSettings
) {
  return run1Cv8Batch(
    exe,
    buildLoadConfigFromFilesArgs({
      exePath: exe,
      connArgs,
      dir,
      extensionName: name,
      settings,
      updateDbCfg: true,
    })
  );
}

export async function loadDirtyExtensionsBeforeDebug(
  settings: OneCSettings,
  changedExtensions?: DirtyLoadTarget[],
  report?: LoadProgress
): Promise<{ ok: boolean; loadedNames: string[]; message: string; log?: string }> {
  if (!settings.autoLoadToDbBeforeRun) {
    return { ok: true, loadedNames: [], message: '' };
  }
  const targets: DirtyLoadTarget[] =
    changedExtensions !== undefined
      ? changedExtensions.filter((e) => e.name.trim() && e.sourcePath.trim() && fs.existsSync(e.sourcePath.trim()))
      : settings.extensionName.trim() &&
          settings.extensionSourcePath.trim() &&
          fs.existsSync(settings.extensionSourcePath.trim())
        ? [{ name: settings.extensionName.trim(), sourcePath: settings.extensionSourcePath.trim(), isExtension: true }]
        : [];
  if (targets.length === 0) {
    return { ok: true, loadedNames: [], message: '' };
  }
  try {
    const exe = validatePlatformExe(settings);
    const connArgs = buildConnectionArgs(settings);
    const loadedNames: string[] = [];
    const logs: string[] = [];
    for (const [index, ext] of targets.entries()) {
      const extName = ext.name.trim();
      const res = await loadTargetFromFiles(exe, connArgs, settings, ext, `${index + 1}/${targets.length}`, report);
      const modeTag = res.usedPartial ? `частичная загрузка ${res.fileCount} ф.` : 'полная загрузка XML';
      logs.push(`[${extName} — ${modeTag} и обновление БД]\n${res.logText}`.trim());
      if (res.code !== 0) {
        return {
          ok: false,
          loadedNames,
          message: res.usedPartial
            ? `Ошибка частичной загрузки для «${extName}» (полная загрузка не выполнялась, чтобы не перезаписать базу)`
            : `Ошибка загрузки XML или обновления БД для расширения «${extName}»`,
          log: logs.join('\n\n'),
        };
      }
      loadedNames.push(extName);
    }
    return {
      ok: true,
      loadedNames,
      message: `Обновлены расширения: ${loadedNames.join(', ')}`,
      log: logs.join('\n\n') || undefined,
    };
  } catch (err) {
    return {
      ok: false,
      loadedNames: [],
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function launchOneCEnterprise(
  settings: OneCSettings,
  mode: 'enterprise' | 'debug' | 'designer',
  changedExtensions?: DirtyLoadTarget[],
  report?: LoadProgress
): Promise<RunnerResult> {
  const t0 = Date.now();
  try {
    const exe = validatePlatformExe(settings);
    const connArgs = buildConnectionArgs(settings);

    const load = mode === 'designer'
      ? { ok: true, loadedNames: [], message: '', log: undefined }
      : await loadDirtyExtensionsBeforeDebug(settings, changedExtensions, report);
    if (!load.ok) {
      return { ok: false, message: load.message, log: load.log, durationMs: Date.now() - t0 };
    }
    const { loadedNames } = load;
    if (loadedNames.length) report?.(mode === 'debug' ? 'Запуск отладки…' : 'Запуск 1С:Предприятия…');

    const launchMode = mode === 'designer' ? 'DESIGNER' : 'ENTERPRISE';
    const launchArgs = [launchMode, ...connArgs];
    if (mode === 'debug') {
      launchArgs.push('/Debug');
    }
    if (settings.extraArgs.trim()) {
      const extra = settings.extraArgs.trim().split(/\s+/).filter(Boolean);
      launchArgs.push(...extra);
    }

    const child = spawn(exe, launchArgs, {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();

    const modeLabel =
      mode === 'debug' ? 'Отладка 1С' : mode === 'designer' ? 'Конфигуратор 1С' : '1С:Предприятие';
    const extSuffix =
      loadedNames.length > 0
        ? ` (обновлены расширения: ${loadedNames.join(', ')})`
        : (mode === 'enterprise' || mode === 'debug') && settings.autoLoadToDbBeforeRun
          ? ' (изменений в расширениях нет)'
          : '';
    return {
      ok: true,
      message: `${modeLabel} запущено${extSuffix}`,
      log: load.log,
      durationMs: Date.now() - t0,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - t0,
    };
  }
}

export async function listInfobaseExtensions(settings: OneCSettings): Promise<{
  ok: boolean;
  message: string;
  extensions: ExtensionListEntry[];
}> {
  try {
    const exe = validatePlatformExe(settings);
    const ibcmd = path.join(path.dirname(exe), 'ibcmd.exe');
    if (!fs.existsSync(ibcmd)) {
      return {
        ok: false,
        message: `Не найден ibcmd.exe рядом с ${exe}`,
        extensions: [],
      };
    }

    const args = ['infobase', 'config', 'extension', 'list'];
    if (settings.connectionType === 'file') {
      if (!settings.infobasePath.trim()) {
        return { ok: false, message: 'Не указан путь к файловой базе', extensions: [] };
      }
      args.push(`--db-path=${settings.infobasePath.trim()}`);
    } else if (settings.connectionType === 'server') {
      args.push(`--db-server=${settings.serverName.trim()}`, `--db-name=${settings.refName.trim()}`);
    } else {
      return {
        ok: false,
        message: 'Чтение списка расширений через ibcmd поддерживается для файловой или серверной базы.',
        extensions: [],
      };
    }

    if (settings.userName.trim()) args.push(`--user=${settings.userName.trim()}`);
    if (settings.password) args.push(`--password=${settings.password}`);

    const stdout = await new Promise<string>((resolve, reject) => {
      execFile(ibcmd, args, { timeout: 30000, windowsHide: true }, (err, out, errOut) => {
        if (err) {
          reject(new Error((errOut || out || err.message).trim()));
        } else {
          resolve(out);
        }
      });
    });

    // Parse ibcmd extension list blocks (key: value lines separated by blank lines or "name:")
    const blocks = stdout.trim().split(/\r?\n\s*\r?\n/);
    const extensions: ExtensionListEntry[] = [];
    for (const block of blocks) {
      const lines = block.split(/\r?\n/);
      const map: Record<string, string> = {};
      for (const l of lines) {
        const idx = l.indexOf(':');
        if (idx > 0) {
          map[l.slice(0, idx).trim().toLowerCase()] = l.slice(idx + 1).trim();
        }
      }
      const name = map['name'] || map['имя'] || lines[0]?.trim();
      if (!name) continue;
      const purposeRaw = map['purpose'] || map['назначение'] || '';
      const purpose =
        purposeRaw === 'Customization'
          ? 'Адаптация'
          : purposeRaw === 'Patch'
            ? 'Исправление'
            : purposeRaw === 'AddOn' || !purposeRaw
              ? 'Дополнение'
              : purposeRaw;
      extensions.push({
        id: `db:${name}`,
        name,
        synonym: map['synonym'] || map['синоним'] || name,
        version: map['version'] || map['версия'] || '',
        purpose,
        namePrefix: map['name-prefix'] || map['префикс'] || '',
        xmlPath: '',
        relPath: '',
        inDatabase: true,
        active: (map['active'] ?? map['активно'] ?? 'yes') !== 'no' && map['active'] !== 'false',
        safeMode: map['safe-mode'] === 'yes' || map['safe-mode'] === 'true',
        unsafeActionProtection: map['unsafe-action-protection'] === 'yes',
        scope: 'Информационная база',
      });
    }

    return {
      ok: true,
      message: `Прочитано расширений из базы: ${extensions.length}`,
      extensions,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
      extensions: [],
    };
  }
}

export type MainConfigActionKind = 'update-db-cfg' | 'dump-xml' | 'load-xml' | 'check-config';

export async function runMainConfigAction(
  settings: OneCSettings,
  action: MainConfigActionKind,
  dirPath?: string
): Promise<RunnerResult> {
  const t0 = Date.now();
  try {
    const exe = validatePlatformExe(settings);
    const connArgs = buildConnectionArgs(settings);

    if (action === 'update-db-cfg') {
      const extName = settings.extensionName.trim();
      const args = extName
        ? ['DESIGNER', ...connArgs, '/UpdateDBCfg', '-Extension', extName]
        : ['DESIGNER', ...connArgs, '/UpdateDBCfg'];
      const res = await run1Cv8Batch(exe, args);
      return {
        ok: res.code === 0,
        message:
          res.code === 0
            ? extName
              ? `Конфигурация БД обновлена для расширения «${extName}» (F7)`
              : 'Конфигурация базы данных обновлена (F7)'
            : 'Ошибка обновления конфигурации базы данных',
        log: res.logText,
        durationMs: Date.now() - t0,
      };
    }

    if (action === 'dump-xml') {
      if (!dirPath) throw new Error('Не выбрана папка для выгрузки конфигурации в файлы.');
      await fsp.mkdir(dirPath, { recursive: true });
      const res = await run1Cv8Batch(exe, ['DESIGNER', ...connArgs, '/DumpConfigToFiles', dirPath], 0);
      return {
        ok: res.code === 0,
        message:
          res.code === 0
            ? `Конфигурация выгружена в файлы: ${dirPath}`
            : 'Ошибка выгрузки конфигурации в файлы',
        log: res.logText,
        durationMs: Date.now() - t0,
      };
    }

    if (action === 'load-xml') {
      if (!dirPath || !fs.existsSync(dirPath)) throw new Error('Папка с XML-файлами конфигурации не найдена.');
      const res = await run1Cv8Batch(
        exe,
        buildLoadConfigFromFilesArgs({
          exePath: exe,
          connArgs,
          dir: dirPath,
          settings,
        }),
        0
      );
      return {
        ok: res.code === 0,
        message:
          res.code === 0
            ? `Конфигурация загружена из файлов: ${dirPath}`
            : 'Ошибка загрузки конфигурации из файлов',
        log: res.logText,
        durationMs: Date.now() - t0,
      };
    }

    if (action === 'check-config') {
      const res = await run1Cv8Batch(
        exe,
        ['DESIGNER', ...connArgs, '/CheckConfig', '-ThinClient', '-Server'],
        0
      );
      return {
        ok: res.code === 0,
        message:
          res.code === 0
            ? 'Проверка конфигурации завершена без ошибок'
            : 'Проверка конфигурации выявила замечания',
        log: res.logText,
        durationMs: Date.now() - t0,
      };
    }

    return { ok: false, message: `Неизвестное действие: ${action}` };
  } catch (err) {
    return {
      ok: false,
      message: `Ошибка операции: ${String(err)}`,
      durationMs: Date.now() - t0,
    };
  }
}

export type ExtensionActionKind =
  | 'dump-cfe'
  | 'load-and-dump-cfe'
  | 'load-cfe'
  | 'dump-xml'
  | 'load-xml'
  | 'check-config'
  | 'delete-ext';

export async function runExtensionAction(
  settings: OneCSettings,
  action: ExtensionActionKind,
  payload: { extensionName: string; filePath?: string; dirPath?: string }
): Promise<RunnerResult> {
  const t0 = Date.now();
  try {
    const exe = validatePlatformExe(settings);
    const connArgs = buildConnectionArgs(settings);
    const extName = payload.extensionName.trim();
    if (!extName) throw new Error('Не указано имя расширения.');

    if (action === 'load-and-dump-cfe') {
      if (!payload.dirPath || !fs.existsSync(payload.dirPath)) {
        throw new Error('Не найдена папка XML исходников расширения.');
      }
      if (!payload.filePath) throw new Error('Не указан выходной файл .cfe.');
      await fsp.mkdir(path.dirname(payload.filePath), { recursive: true });
      const loadRes = await run1Cv8Batch(
        exe,
        buildLoadConfigFromFilesArgs({
          exePath: exe,
          connArgs,
          dir: payload.dirPath,
          extensionName: extName,
          settings,
        })
      );
      if (loadRes.code !== 0) {
        return { ok: false, message: `Ошибка загрузки XML для «${extName}»`, log: loadRes.logText, durationMs: Date.now() - t0 };
      }
      const dumpRes = await run1Cv8Batch(exe, [
        'DESIGNER',
        ...connArgs,
        '/DumpCfg',
        payload.filePath,
        '-Extension',
        extName,
      ]);
      return {
        ok: dumpRes.code === 0,
        message: dumpRes.code === 0 ? `Расширение «${extName}» выгружено в ${payload.filePath}` : `Ошибка выгрузки «${extName}»`,
        log: [loadRes.logText, dumpRes.logText].filter(Boolean).join('\n'),
        durationMs: Date.now() - t0,
      };
    }

    if (action === 'dump-cfe') {
      if (!payload.filePath) throw new Error('Не указан путь для сохранения .cfe.');
      await fsp.mkdir(path.dirname(payload.filePath), { recursive: true });
      const res = await run1Cv8Batch(exe, ['DESIGNER', ...connArgs, '/DumpCfg', payload.filePath, '-Extension', extName]);
      return {
        ok: res.code === 0,
        message: res.code === 0 ? `Сохранено расширение «${extName}» в ${payload.filePath}` : `Ошибка сохранения «${extName}» в .cfe`,
        log: res.logText,
        durationMs: Date.now() - t0,
      };
    }

    if (action === 'load-cfe') {
      if (!payload.filePath || !fs.existsSync(payload.filePath)) throw new Error('Файл .cfe не найден.');
      const res = await run1Cv8Batch(exe, ['DESIGNER', ...connArgs, '/LoadCfg', payload.filePath, '-Extension', extName]);
      return {
        ok: res.code === 0,
        message: res.code === 0 ? `Расширение «${extName}» загружено из ${payload.filePath}` : `Ошибка загрузки .cfe в «${extName}»`,
        log: res.logText,
        durationMs: Date.now() - t0,
      };
    }

    if (action === 'dump-xml') {
      if (!payload.dirPath) throw new Error('Не выбрана папка для выгрузки XML.');
      await fsp.mkdir(payload.dirPath, { recursive: true });
      const res = await run1Cv8Batch(exe, ['DESIGNER', ...connArgs, '/DumpConfigToFiles', payload.dirPath, '-Extension', extName]);
      return {
        ok: res.code === 0,
        message: res.code === 0 ? `XML расширения «${extName}» выгружены в ${payload.dirPath}` : `Ошибка выгрузки XML «${extName}»`,
        log: res.logText,
        durationMs: Date.now() - t0,
      };
    }

    if (action === 'load-xml') {
      if (!payload.dirPath || !fs.existsSync(payload.dirPath)) throw new Error('Папка XML исходников не найдена.');
      const res = await loadAndUpdateExtension(exe, connArgs, payload.dirPath, extName, settings);
      return {
        ok: res.code === 0,
        message: res.code === 0
          ? `XML загружены и конфигурация БД обновлена для «${extName}»`
          : `Ошибка загрузки XML или обновления БД для «${extName}»`,
        log: res.logText,
        durationMs: Date.now() - t0,
      };
    }

    if (action === 'check-config') {
      const res = await run1Cv8Batch(exe, ['DESIGNER', ...connArgs, '/CheckConfig', '-Extension', extName]);
      return {
        ok: res.code === 0,
        message: res.code === 0 ? `Проверка конфигурации «${extName}» завершена без ошибок` : `Проверка «${extName}» выявила ошибки`,
        log: res.logText,
        durationMs: Date.now() - t0,
      };
    }

    if (action === 'delete-ext') {
      const res = await run1Cv8Batch(exe, ['DESIGNER', ...connArgs, '/DeleteCfg', '-Extension', extName]);
      return {
        ok: res.code === 0,
        message: res.code === 0 ? `Расширение «${extName}» удалено из базы` : `Ошибка удаления «${extName}»`,
        log: res.logText,
        durationMs: Date.now() - t0,
      };
    }

    return { ok: false, message: 'Неизвестная операция' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - t0,
    };
  }
}

export async function importCfeToProject(
  settings: OneCSettings,
  cfeFilePath: string,
  targetParentDir: string
): Promise<RunnerResult & { targetDir?: string; extensionName?: string }> {
  const t0 = Date.now();
  try {
    const exe = validatePlatformExe(settings);
    const connArgs = buildConnectionArgs(settings);
    if (!cfeFilePath || !fs.existsSync(cfeFilePath)) {
      throw new Error('Файл .cfe не найден.');
    }
    if (!targetParentDir) {
      throw new Error('Не указана папка проекта для распаковки расширения.');
    }

    const rawBase = path.basename(cfeFilePath, path.extname(cfeFilePath));
    let extName = rawBase.replace(/[^А-Яа-яЁёA-Za-z0-9_]/g, '_').replace(/^_+/, '');
    if (!extName || /^[0-9]/.test(extName)) extName = `Расш_${extName || '1'}`;

    let targetDir = path.join(targetParentDir, extName);
    let suffix = 2;
    while (fs.existsSync(targetDir)) {
      targetDir = path.join(targetParentDir, `${extName}_${suffix++}`);
    }
    await fsp.mkdir(targetDir, { recursive: true });

    // 1. Load .cfe into infobase
    const loadRes = await run1Cv8Batch(exe, [
      'DESIGNER',
      ...connArgs,
      '/LoadCfg',
      cfeFilePath,
      '-Extension',
      extName,
    ]);
    if (loadRes.code !== 0) {
      await fsp.rm(targetDir, { recursive: true, force: true }).catch(() => {});
      return {
        ok: false,
        message: `Ошибка загрузки файла ${path.basename(cfeFilePath)} в базу для распаковки`,
        log: loadRes.logText,
        durationMs: Date.now() - t0,
      };
    }

    // 2. Dump extension to XML folder inside the project
    const dumpRes = await run1Cv8Batch(exe, [
      'DESIGNER',
      ...connArgs,
      '/DumpConfigToFiles',
      targetDir,
      '-Extension',
      extName,
    ]);
    if (dumpRes.code !== 0) {
      return {
        ok: false,
        message: `Расширение «${extName}» загружено, но ошибка распаковки в XML (${targetDir})`,
        log: [loadRes.logText, dumpRes.logText].filter(Boolean).join('\n'),
        durationMs: Date.now() - t0,
      };
    }

    return {
      ok: true,
      message: `Расширение «${extName}» импортировано в проект: ${targetDir}`,
      log: [loadRes.logText, dumpRes.logText].filter(Boolean).join('\n'),
      durationMs: Date.now() - t0,
      targetDir,
      extensionName: extName,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - t0,
    };
  }
}

export async function unpackExternalEpfErf(
  settings: OneCSettings,
  binaryFilePath: string,
  targetParentDir?: string
): Promise<
  RunnerResult & {
    targetDir?: string;
    rootXmlPath?: string;
    kind?: 'epf' | 'erf';
    objectName?: string;
    binaryPath?: string;
  }
> {
  const t0 = Date.now();
  try {
    const exe = validatePlatformExe(settings);
    const connArgs = buildConnectionArgs(settings);
    if (!binaryFilePath || !fs.existsSync(binaryFilePath)) {
      throw new Error('Файл внешней обработки или отчёта (.epf / .erf) не найден.');
    }
    const ext = path.extname(binaryFilePath).toLowerCase();
    const kind: 'epf' | 'erf' = ext === '.erf' ? 'erf' : 'epf';
    const rawBase = path.basename(binaryFilePath, ext);
    const parent = targetParentDir || path.dirname(binaryFilePath);
    let targetDir = path.join(parent, `${rawBase}_src`);
    let suffix = 2;
    while (fs.existsSync(targetDir)) {
      targetDir = path.join(parent, `${rawBase}_src_${suffix++}`);
    }
    await fsp.mkdir(targetDir, { recursive: true });

    const rootXmlPath = path.join(targetDir, `${rawBase}.xml`);
    const res = await run1Cv8Batch(exe, [
      'DESIGNER',
      ...connArgs,
      '/DumpExternalDataProcessorOrReportToFiles',
      rootXmlPath,
      binaryFilePath,
    ]);

    if (res.code !== 0) {
      await fsp.rm(targetDir, { recursive: true, force: true }).catch(() => {});
      return {
        ok: false,
        message: `Ошибка распаковки «${path.basename(binaryFilePath)}» в XML`,
        log: res.logText,
        durationMs: Date.now() - t0,
      };
    }

    // Find actual created root XML file inside targetDir
    let actualXmlPath = rootXmlPath;
    if (!fs.existsSync(actualXmlPath)) {
      const files = await fsp.readdir(targetDir);
      const foundXml = files.find((f) => f.toLowerCase().endsWith('.xml'));
      if (foundXml) actualXmlPath = path.join(targetDir, foundXml);
    }
    const objectName = path.basename(actualXmlPath, '.xml');

    return {
      ok: true,
      message: `${kind === 'erf' ? 'Внешний отчёт' : 'Внешняя обработка'} «${objectName}» распакован(а) в XML: ${targetDir}`,
      log: res.logText,
      durationMs: Date.now() - t0,
      targetDir,
      rootXmlPath: actualXmlPath,
      kind,
      objectName,
      binaryPath: binaryFilePath,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - t0,
    };
  }
}

export async function packExternalEpfErf(
  settings: OneCSettings,
  sourceXmlPath: string,
  targetBinaryPath: string
): Promise<RunnerResult & { outputPath?: string }> {
  const t0 = Date.now();
  try {
    const exe = validatePlatformExe(settings);
    const connArgs = buildConnectionArgs(settings);
    if (!sourceXmlPath || !fs.existsSync(sourceXmlPath)) {
      throw new Error(`Не найден корневой XML-файл обработки/отчёта: ${sourceXmlPath}`);
    }
    if (!targetBinaryPath) {
      throw new Error('Не указан путь для сохранения файла .epf / .erf.');
    }

    const res = await run1Cv8Batch(exe, [
      'DESIGNER',
      ...connArgs,
      '/LoadExternalDataProcessorOrReportFromFiles',
      sourceXmlPath,
      targetBinaryPath,
    ]);

    if (res.code !== 0) {
      return {
        ok: false,
        message: `Ошибка сборки «${path.basename(targetBinaryPath)}» из XML`,
        log: res.logText,
        durationMs: Date.now() - t0,
      };
    }

    return {
      ok: true,
      message: `Файл успешно собран: ${targetBinaryPath}`,
      log: res.logText,
      durationMs: Date.now() - t0,
      outputPath: targetBinaryPath,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - t0,
    };
  }
}
