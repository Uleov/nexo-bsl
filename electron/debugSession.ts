import fs from 'fs';
import net from 'net';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { ChildProcess, execFile, spawn } from 'child_process';
import {
  DebugBreakOnErrorSettings,
  DebugBreakpoint,
  DebugCalcPathStep,
  DebugEvalResponse,
  DebugLogEvent,
  DebugSessionState,
  DebugStackFrame,
  DebugTargetInfo,
  DebugVariable,
  OneCSettings,
  SourceSetInfo,
} from './types';
import {
  RdbgClient,
  RdbgModuleBreakpoints,
  RdbgParsedEval,
  RdbgPingEvent,
  RdbgStepAction,
  translateTargetType,
} from './debugClient';
import { DebugModuleResolver } from './debugModuleResolver';
import { writeAppLog } from './logger';

export const DEFAULT_AUTO_ATTACH_TYPES = [
  'Client',
  'ManagedClient',
  'WEBClient',
  'Server',
  'ServerEmulation',
  'HTTPService',
  'WEBService',
];

export interface DebugSessionCallbacks {
  onStateChange: (state: DebugSessionState) => void;
  onLog: (entry: DebugLogEvent) => void;
  onStopped: (payload: {
    targetId: string;
    frame: DebugStackFrame;
    reason: 'breakpoint' | 'step' | 'exception' | 'pause';
    exceptionText?: string;
  }) => void;
}

function findFreePort(startPort = 15880, endPort = 15980): Promise<number> {
  return new Promise((resolve, reject) => {
    const tryPort = (port: number) => {
      if (port > endPort) {
        // Fallback to OS-assigned ephemeral port
        const s = net.createServer();
        s.listen(0, '127.0.0.1', () => {
          const addr = s.address();
          const chosen = typeof addr === 'object' && addr ? addr.port : 15889;
          s.close(() => resolve(chosen));
        });
        s.on('error', reject);
        return;
      }
      const srv = net.createServer();
      srv.once('error', () => tryPort(port + 1));
      srv.once('listening', () => {
        srv.close(() => resolve(port));
      });
      srv.listen(port, '127.0.0.1');
    };
    tryPort(startPort);
  });
}

const LAST_DEBUG_UI_FILE = path.join(os.tmpdir(), 'nexo-bsl-debug-ui.json');

interface SavedDebugUiSession {
  debuggerUrl: string;
  alias: string;
  uiId: string;
}

function saveLastDebugUi(info: SavedDebugUiSession): void {
  try {
    fs.writeFileSync(LAST_DEBUG_UI_FILE, JSON.stringify(info), 'utf8');
  } catch {
    // ignore
  }
}

function loadLastDebugUi(): SavedDebugUiSession | null {
  try {
    if (!fs.existsSync(LAST_DEBUG_UI_FILE)) return null;
    const parsed = JSON.parse(fs.readFileSync(LAST_DEBUG_UI_FILE, 'utf8')) as Partial<SavedDebugUiSession>;
    if (parsed && typeof parsed.debuggerUrl === 'string' && typeof parsed.alias === 'string' && typeof parsed.uiId === 'string') {
      return { debuggerUrl: parsed.debuggerUrl, alias: parsed.alias, uiId: parsed.uiId };
    }
  } catch {
    // ignore
  }
  return null;
}

function clearLastDebugUi(uiId?: string): void {
  try {
    if (!fs.existsSync(LAST_DEBUG_UI_FILE)) return;
    if (uiId) {
      const cur = loadLastDebugUi();
      if (cur && cur.uiId !== uiId) return;
    }
    fs.unlinkSync(LAST_DEBUG_UI_FILE);
  } catch {
    // ignore
  }
}

function killLocalDbgsOnPort(port: number): Promise<void> {
  if (process.platform !== 'win32') return Promise.resolve();
  const psScript =
    `Get-CimInstance Win32_Process -Filter "Name='dbgs.exe'" | Where-Object { $_.CommandLine -match '--port=${port}(?:\\s|$)' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      { timeout: 3000, windowsHide: true },
      () => resolve()
    );
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function normalizeUrlKey(url: string): string {
  return url.trim().replace(/\/+$/, '').toLowerCase();
}

async function findRunningLocalDbgs(preferredPort: number, scanRange: boolean): Promise<string | null> {
  const firstUrl = `http://127.0.0.1:${preferredPort}`;
  if (await new RdbgClient(firstUrl).test()) {
    return firstUrl;
  }
  if (!scanRange) return null;
  const extraPorts: number[] = [];
  for (let p = 15880; p <= 15890; p++) {
    if (p !== preferredPort) extraPorts.push(p);
  }
  const checks = await Promise.all(
    extraPorts.map(async (p) => {
      const url = `http://127.0.0.1:${p}`;
      return (await new RdbgClient(url).test()) ? url : null;
    })
  );
  return checks.find((u): u is string => Boolean(u)) ?? null;
}

function detectRunningOneCDebugEndpoints(): Promise<{ hasDebug: boolean; debuggerUrl: string }[]> {
  if (process.platform !== 'win32') return Promise.resolve([]);
  const psScript =
    'Get-CimInstance Win32_Process -Filter "Name=\'1cv8c.exe\' OR Name=\'1cv8.exe\'" | ForEach-Object { ' +
    '$c = $_.CommandLine; if (-not $c) { return }; ' +
    '$d = ($c -match \'(?i)(?:^|\\s)/Debug(?:\\s|$)\'); ' +
    '$u = \'\'; if ($c -match \'(?i)/DebuggerURL\\s+"?([^"\\s]+)"?\') { $u = $Matches[1] }; ' +
    'Write-Output "$d|$u" }';
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      { timeout: 3000, windowsHide: true },
      (err, stdout) => {
        if (err || !stdout) {
          resolve([]);
          return;
        }
        const result: { hasDebug: boolean; debuggerUrl: string }[] = [];
        for (const line of String(stdout).split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.includes('|')) continue;
          const [flag, url] = trimmed.split('|', 2);
          result.push({ hasDebug: flag.toLowerCase() === 'true', debuggerUrl: (url || '').trim() });
        }
        resolve(result);
      }
    );
  });
}

function resolveInfoBaseAlias(settings: OneCSettings): string {
  if (settings.debugInfoBaseAlias?.trim()) {
    return settings.debugInfoBaseAlias.trim();
  }
  if (settings.connectionType === 'server' && settings.refName.trim()) {
    return settings.refName.trim();
  }
  return 'DefAlias';
}

function buildEnterpriseDebugArgs(settings: OneCSettings, debuggerUrl: string, useThinClient: boolean): { exe: string; args: string[] } {
  const rawExe = settings.platformExePath.trim();
  if (!rawExe || !fs.existsSync(rawExe)) {
    throw new Error('Не указан или не найден путь к платформе 1С (1cv8.exe) в Настройках 1С.');
  }
  const binDir = path.dirname(rawExe);
  const thinExe = path.join(binDir, '1cv8c.exe');
  const thickExe = path.join(binDir, '1cv8.exe');

  let exe = rawExe;
  let isThin = /1cv8c\.exe$/i.test(rawExe);
  if (useThinClient && fs.existsSync(thinExe)) {
    exe = thinExe;
    isThin = true;
  } else if (!useThinClient && fs.existsSync(thickExe)) {
    exe = thickExe;
    isThin = false;
  }

  const args: string[] = [];
  if (!isThin) {
    args.push('ENTERPRISE');
  }
  if (settings.connectionType === 'file') {
    if (!settings.infobasePath.trim()) throw new Error('Не указан путь к файловой базе в Настройках 1С.');
    args.push('/F', settings.infobasePath.trim());
  } else if (settings.connectionType === 'server') {
    if (!settings.serverName.trim() || !settings.refName.trim()) {
      throw new Error('Не указаны сервер и имя информационной базы в Настройках 1С.');
    }
    args.push('/S', `${settings.serverName.trim()}\\${settings.refName.trim()}`);
  } else {
    if (!settings.customConnString.trim()) {
      throw new Error('Не указана строка подключения к базе в Настройках 1С.');
    }
    args.push('/IBConnectionString', settings.customConnString.trim());
  }

  if (settings.userName.trim()) args.push('/N', settings.userName.trim());
  if (settings.password) args.push('/P', settings.password);

  args.push('/Debug', '-http', '/DebuggerURL', debuggerUrl);
  if (settings.extraArgs.trim()) {
    const extra = settings.extraArgs
      .trim()
      .split(/\s+/)
      .filter((a) => a && !/^\/Debug$/i.test(a) && !/^\/DebuggerURL$/i.test(a) && !/^-http$/i.test(a));
    args.push(...extra);
  }
  return { exe, args };
}

export class DebugSessionManager {
  private resolver = new DebugModuleResolver();
  private client: RdbgClient | null = null;
  private dbgsProc: ChildProcess | null = null;
  private clientProc: ChildProcess | null = null;
  private uiId = '';
  private alias = 'DefAlias';
  private pollTimer: NodeJS.Timeout | null = null;
  private pollInFlight = false;
  private targetSyncCounter = 0;
  private stopping = false;
  private stepTransitionTimer: NodeJS.Timeout | null = null;
  private pendingStepTargetId: string | null = null;
  private reusedDbgs = false;
  private startedAtMs = 0;
  private waitingHintChecked = false;
  private launchedClientThisSession = false;

  private breakpoints: DebugBreakpoint[] = [];
  private tempBreakpoint: DebugBreakpoint | null = null;
  private pendingEvals = new Map<string, { resolve: (r: RdbgParsedEval | null) => void; timer: NodeJS.Timeout }>();
  private evalChain: Promise<unknown> = Promise.resolve();
  private targetIdStrToId = new Map<string, string>();
  private lastExceptionText: string | undefined = undefined;

  private state: DebugSessionState = {
    status: 'idle',
    debuggerUrl: null,
    infoBaseAlias: 'DefAlias',
    managedDbgsPid: null,
    targets: [],
    activeTargetId: null,
    activeFrameLevel: 0,
    breakOnError: {
      stopOnErrors: false,
      analyzeErrorStr: false,
      patterns: [],
    },
    autoAttachTypes: [...DEFAULT_AUTO_ATTACH_TYPES],
  };

  constructor(private callbacks: DebugSessionCallbacks) {}

  setSourceSets(sourceSets: SourceSetInfo[]): void {
    this.resolver.setSourceSets(sourceSets);
    if (this.client && (this.state.status === 'running' || this.state.status === 'paused')) {
      void this.syncBreakpointsToServer().catch(() => {});
    }
  }

  getState(): DebugSessionState {
    return {
      ...this.state,
      targets: this.state.targets.map((t) => ({ ...t, callStack: [...t.callStack] })),
      breakOnError: {
        ...this.state.breakOnError,
        patterns: [...this.state.breakOnError.patterns],
      },
      autoAttachTypes: [...this.state.autoAttachTypes],
    };
  }

  private emitState(): void {
    this.callbacks.onStateChange(this.getState());
  }

  private emitLog(level: DebugLogEvent['level'], message: string): void {
    const time = new Date().toLocaleTimeString('ru-RU');
    writeAppLog(level === 'error' ? 'ERROR' : level === 'warn' ? 'WARN' : 'INFO', 'DEBUG', message);
    this.callbacks.onLog({ time, level, message });
  }

  async startSession(params: {
    settings: OneCSettings;
    breakpoints: DebugBreakpoint[];
    launchClient: boolean;
    breakOnError?: DebugBreakOnErrorSettings;
  }): Promise<{ ok: boolean; message: string; debuggerUrl?: string }> {
    if (this.state.status === 'running' || this.state.status === 'paused' || this.state.status === 'starting') {
      await this.stopSession();
    }

    this.stopping = false;
    this.reusedDbgs = false;
    this.startedAtMs = Date.now();
    this.waitingHintChecked = false;
    this.launchedClientThisSession = params.launchClient;
    this.breakpoints = params.breakpoints;
    this.tempBreakpoint = null;
    this.lastExceptionText = undefined;
    this.targetIdStrToId.clear();

    if (params.breakOnError) {
      this.state.breakOnError = params.breakOnError;
    }
    const autoAttach =
      params.settings.debugAutoAttachTypes && params.settings.debugAutoAttachTypes.length > 0
        ? params.settings.debugAutoAttachTypes
        : DEFAULT_AUTO_ATTACH_TYPES;
    this.state.autoAttachTypes = [...autoAttach];

    const alias = resolveInfoBaseAlias(params.settings);
    this.alias = alias;
    this.uiId = crypto.randomUUID();

    this.state = {
      ...this.state,
      status: 'starting',
      debuggerUrl: null,
      infoBaseAlias: alias,
      managedDbgsPid: null,
      targets: [],
      activeTargetId: null,
      activeFrameLevel: 0,
      errorMessage: undefined,
      waitingHint: undefined,
      lastStopReason: null,
      lastExceptionText: undefined,
    };
    this.emitState();

    try {
      const mode = params.settings.debugMode ?? 'auto';
      let debuggerUrl = (params.settings.debuggerUrl || '').trim();

      if (mode === 'auto' || !debuggerUrl) {
        const hasExplicitPort = Boolean(params.settings.debugPort && params.settings.debugPort > 0);
        const preferredPort = hasExplicitPort ? params.settings.debugPort! : 15880;
        const existingUrl = await findRunningLocalDbgs(preferredPort, !params.launchClient && !hasExplicitPort);
        if (existingUrl) {
          // Verify a real local 1C process is actually attached to this dbgs.exe (dbgs can cache ghost targets after 1C closes!)
          const runningOneC = await detectRunningOneCDebugEndpoints();
          const hasLiveClientOnExisting = runningOneC.some(
            (p) => p.hasDebug && p.debuggerUrl && normalizeUrlKey(p.debuggerUrl) === normalizeUrlKey(existingUrl)
          );
          if (hasLiveClientOnExisting) {
            debuggerUrl = existingUrl;
            this.reusedDbgs = true;
            this.emitLog('info', `Подключение к уже запущенному серверу отладки: ${debuggerUrl}`);
          } else {
            const stalePort = Number(new URL(existingUrl).port) || preferredPort;
            this.emitLog('info', `Обнаружен зависший dbgs.exe на порту ${stalePort} без запущенной 1С — очистка...`);
            await killLocalDbgsOnPort(stalePort);
            await sleep(250);
          }
        }
        if (!this.reusedDbgs) {
          if (!params.launchClient) {
            throw new Error('Запущенное 1С:Предприятие в режиме отладки не найдено. Нажмите «Запустить отладку» (F5).');
          }
          const exe = params.settings.platformExePath.trim();
          if (!exe || !fs.existsSync(exe)) {
            throw new Error('Не указан путь к 1cv8.exe в Настройках 1С — невозможно найти dbgs.exe.');
          }
          const dbgsExe = path.join(path.dirname(exe), 'dbgs.exe');
          if (!fs.existsSync(dbgsExe)) {
            throw new Error(`Не найден сервер отладки dbgs.exe рядом с ${exe}`);
          }
          const port =
            params.settings.debugPort && params.settings.debugPort > 0
              ? params.settings.debugPort
              : await findFreePort(15880, 15980);
          debuggerUrl = `http://127.0.0.1:${port}`;
          const dbgsArgs = ['--addr=127.0.0.1', `--port=${port}`];
          if (params.settings.debugPassword?.trim()) {
            dbgsArgs.push(`--password=${params.settings.debugPassword.trim()}`);
          }
          this.emitLog('info', `Запуск сервера отладки dbgs.exe на ${debuggerUrl}...`);
          // Keep dbgs.exe alive independently of the IDE process so running 1C clients stay registered across reconnects/restarts.
          this.dbgsProc = spawn(dbgsExe, dbgsArgs, {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
          });
          this.dbgsProc.unref();
          this.state.managedDbgsPid = this.dbgsProc.pid ?? null;

          const testClient = new RdbgClient(debuggerUrl);
          let ready = false;
          for (let i = 0; i < 35; i++) {
            if (await testClient.test()) {
              ready = true;
              break;
            }
            await sleep(200);
          }
          if (!ready) {
            throw new Error(`Сервер отладки dbgs.exe не ответил на ${debuggerUrl}`);
          }
          this.emitLog('info', `Сервер отладки запущен: ${debuggerUrl}`);
        }
      } else {
        this.reusedDbgs = true;
        if (!/^https?:\/\//i.test(debuggerUrl)) {
          debuggerUrl = `http://${debuggerUrl}`;
        }
        this.emitLog('info', `Подключение к внешнему серверу отладки ${debuggerUrl}...`);
        const testClient = new RdbgClient(debuggerUrl);
        if (!(await testClient.test())) {
          throw new Error(`Сервер отладки недоступен по адресу ${debuggerUrl}`);
        }
      }

      this.client = new RdbgClient(debuggerUrl);
      this.state.debuggerUrl = debuggerUrl;

      // 1. Attach Debug UI (recover stale session from previous Nexo BSL instance if needed)
      let attached = false;
      let lastRes = '';
      let triedSavedDetach = false;
      let triedRestartOrphanDbgs = false;

      const spawnFreshLocalDbgs = async (targetPort: number): Promise<string> => {
        const exe = params.settings.platformExePath.trim();
        if (!exe || !fs.existsSync(exe)) {
          throw new Error('Не указан путь к 1cv8.exe в Настройках 1С — невозможно найти dbgs.exe.');
        }
        const dbgsExe = path.join(path.dirname(exe), 'dbgs.exe');
        if (!fs.existsSync(dbgsExe)) {
          throw new Error(`Не найден сервер отладки dbgs.exe рядом с ${exe}`);
        }
        const nextUrl = `http://127.0.0.1:${targetPort}`;
        const dbgsArgs = ['--addr=127.0.0.1', `--port=${targetPort}`];
        if (params.settings.debugPassword?.trim()) {
          dbgsArgs.push(`--password=${params.settings.debugPassword.trim()}`);
        }
        this.emitLog('info', `Запуск сервера отладки dbgs.exe на ${nextUrl}...`);
        this.dbgsProc = spawn(dbgsExe, dbgsArgs, {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        });
        this.dbgsProc.unref();
        this.state.managedDbgsPid = this.dbgsProc.pid ?? null;

        const tc = new RdbgClient(nextUrl);
        let ready = false;
        for (let i = 0; i < 35; i++) {
          if (await tc.test()) {
            ready = true;
            break;
          }
          await sleep(200);
        }
        if (!ready) {
          throw new Error(`Сервер отладки dbgs.exe не ответил на ${nextUrl}`);
        }
        this.emitLog('info', `Сервер отладки запущен: ${nextUrl}`);
        return nextUrl;
      };

      for (let attempt = 1; attempt <= 4; attempt++) {
        const res = await this.client.attachDebugUI(this.alias, this.uiId, params.settings.debugPassword?.trim() || undefined);
        lastRes = res.result;
        if (res.ok) {
          attached = true;
          saveLastDebugUi({ debuggerUrl, alias: this.alias, uiId: this.uiId });
          break;
        }
        if (res.result.includes('ibInDebug')) {
          // 1a. If we reused a local dbgs.exe holding a stale UI id from our own previous process, detach it!
          if (!triedSavedDetach) {
            triedSavedDetach = true;
            const prevUi = loadLastDebugUi();
            if (
              prevUi &&
              normalizeUrlKey(prevUi.debuggerUrl) === normalizeUrlKey(debuggerUrl) &&
              prevUi.alias === this.alias &&
              prevUi.uiId !== this.uiId
            ) {
              this.emitLog('info', 'Отключение зависшего сеанса отладки от предыдущего запуска Nexo BSL...');
              await this.client.detachDebugUI(this.alias, prevUi.uiId);
              clearLastDebugUi(prevUi.uiId);
              await sleep(150);
              continue;
            }
          }
          // 1b. If in auto mode and the local dbgs.exe has no attached 1C clients, restart it cleanly.
          if (mode === 'auto' && this.reusedDbgs && !triedRestartOrphanDbgs) {
            triedRestartOrphanDbgs = true;
            const urlObj = new URL(debuggerUrl);
            const busyPort = Number(urlObj.port) || 15880;
            const procs = await detectRunningOneCDebugEndpoints();
            const hasClientOnPort = procs.some(
              (p) => p.hasDebug && p.debuggerUrl && normalizeUrlKey(p.debuggerUrl) === normalizeUrlKey(debuggerUrl)
            );
            if (!hasClientOnPort) {
              this.emitLog('warn', `Сервер отладки на порту ${busyPort} остался занят без запущенной 1С — перезапуск dbgs.exe...`);
              await killLocalDbgsOnPort(busyPort);
              await sleep(300);
              debuggerUrl = await spawnFreshLocalDbgs(busyPort);
              this.client = new RdbgClient(debuggerUrl);
              this.state.debuggerUrl = debuggerUrl;
              this.reusedDbgs = false;
              continue;
            } else if (params.launchClient && !(params.settings.debugPort && params.settings.debugPort > 0)) {
              const altPort = await findFreePort(busyPort + 1, 15980);
              this.emitLog('warn', `База на порту ${busyPort} занята другим отладчиком — запуск нового dbgs.exe на порту ${altPort}...`);
              debuggerUrl = await spawnFreshLocalDbgs(altPort);
              this.client = new RdbgClient(debuggerUrl);
              this.state.debuggerUrl = debuggerUrl;
              this.reusedDbgs = false;
              continue;
            }
          }
          if (attempt < 4) {
            this.emitLog('warn', `База «${this.alias}» уже отлаживается другим отладчиком, повторная попытка (${attempt}/3)...`);
            await sleep(600);
            continue;
          }
        }
        break;
      }
      if (!attached) {
        if (lastRes.includes('ibInDebug')) {
          throw new Error(
            `Информационная база «${this.alias}» уже занята другим отладчиком (например, открытым Конфигуратором 1С). Закройте отладку в Конфигураторе и повторите.`
          );
        }
        if (lastRes.includes('credentialsRequired')) {
          throw new Error('Сервер отладки требует пароль. Укажите пароль сервера отладки в Настройках 1С.');
        }
        throw new Error(`Не удалось подключиться к серверу отладки: ${lastRes}`);
      }

      await this.client.initSettings(this.alias, this.uiId);
      await this.client.setAutoAttachSettings(this.alias, this.uiId, this.state.autoAttachTypes);
      await this.client.setBreakOnRTE(this.alias, this.uiId, this.state.breakOnError);

      this.state.status = 'running';
      this.emitState();

      // When attaching to already-running targets, attach them FIRST and THEN sync breakpoints so dbgs pushes them to active targets!
      if (!params.launchClient) {
        await this.refreshTargets(true);
      }
      await this.syncBreakpointsToServer();

      // Start polling before launching client so we catch startup breakpoints immediately!
      this.schedulePoll(100);

      if (params.launchClient) {
        const useThin = params.settings.debugUseThinClient !== false;
        const { exe, args } = buildEnterpriseDebugArgs(params.settings, debuggerUrl, useThin);
        this.emitLog('info', `Запуск 1С:Предприятие для отладки (${path.basename(exe)})...`);
        this.clientProc = spawn(exe, args, {
          detached: true,
          stdio: 'ignore',
        });
        this.clientProc.unref();
      }

      return {
        ok: true,
        message: params.launchClient
          ? `Отладка запущена (${debuggerUrl})`
          : `Подключено к серверу отладки (${debuggerUrl})`,
        debuggerUrl,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.emitLog('error', `Ошибка запуска отладки: ${msg}`);
      await this.cleanupProcesses(true);
      this.state = {
        ...this.state,
        status: 'error',
        errorMessage: msg,
        managedDbgsPid: null,
      };
      this.emitState();
      return { ok: false, message: msg };
    }
  }

  async stopSession(): Promise<void> {
    this.stopping = true;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    this.clearStepTransition();
    for (const [, p] of this.pendingEvals) {
      clearTimeout(p.timer);
      p.resolve(null);
    }
    this.pendingEvals.clear();

    const wasActive = this.state.status !== 'idle';
    if (wasActive) {
      this.state.status = 'stopping';
      this.emitState();
    }

    if (this.client && this.uiId) {
      try {
        // Clear breakpoints & resume paused targets before detaching so 1C doesn't stay frozen
        await this.client.setBreakpoints(this.alias, this.uiId, []).catch(() => {});
        for (const t of this.state.targets) {
          if (t.state === 'stopped') {
            await this.client.step(this.alias, this.uiId, t.id, 'Continue').catch(() => {});
          }
        }
        await this.client.detachDebugUI(this.alias, this.uiId);
        clearLastDebugUi(this.uiId);
      } catch {
        // ignore
      }
    }

    // Keep local dbgs.exe alive ONLY if a real local 1C client process is still connected to it.
    let shouldKeepDbgs = false;
    if (this.state.debuggerUrl && this.dbgsProc) {
      const procs = await detectRunningOneCDebugEndpoints();
      const curNorm = normalizeUrlKey(this.state.debuggerUrl);
      shouldKeepDbgs = procs.some((p) => p.hasDebug && p.debuggerUrl && normalizeUrlKey(p.debuggerUrl) === curNorm);
    }
    await this.cleanupProcesses(!shouldKeepDbgs);

    this.client?.destroy();
    this.client = null;
    this.uiId = '';
    this.tempBreakpoint = null;
    this.targetIdStrToId.clear();
    this.state = {
      ...this.state,
      status: 'idle',
      debuggerUrl: null,
      managedDbgsPid: null,
      targets: [],
      activeTargetId: null,
      activeFrameLevel: 0,
      errorMessage: undefined,
      waitingHint: undefined,
      lastStopReason: null,
      lastExceptionText: undefined,
    };
    this.emitState();
    if (wasActive) {
      this.emitLog('info', 'Сеанс отладки завершён.');
    }
  }

  private async cleanupProcesses(killDbgs = false): Promise<void> {
    if (killDbgs && this.dbgsProc) {
      try {
        this.dbgsProc.kill();
      } catch {
        // ignore
      }
    }
    this.dbgsProc = null;
    this.clientProc = null;
  }

  async updateBreakpoints(breakpoints: DebugBreakpoint[]): Promise<{ ok: boolean; syncedCount: number; skippedCount: number }> {
    this.breakpoints = breakpoints;
    if (!this.client || (this.state.status !== 'running' && this.state.status !== 'paused')) {
      return { ok: true, syncedCount: 0, skippedCount: 0 };
    }
    return this.syncBreakpointsToServer();
  }

  private async syncBreakpointsToServer(): Promise<{ ok: boolean; syncedCount: number; skippedCount: number }> {
    if (!this.client) return { ok: false, syncedCount: 0, skippedCount: 0 };

    const allBps = [...this.breakpoints];
    if (this.tempBreakpoint) allBps.push(this.tempBreakpoint);

    const grouped = new Map<string, RdbgModuleBreakpoints>();
    let syncedCount = 0;
    let skippedCount = 0;

    for (const bp of allBps) {
      const resolved = await this.resolver.resolveFromFile(bp.filePath);
      if (!resolved) {
        skippedCount++;
        continue;
      }
      const key = `${resolved.objectId}|${resolved.propertyId}|${resolved.extensionName}`;
      let mod = grouped.get(key);
      if (!mod) {
        mod = {
          objectId: resolved.objectId,
          propertyId: resolved.propertyId,
          version: resolved.version,
          moduleType: resolved.moduleType,
          extensionName: resolved.extensionName,
          url: resolved.url,
          extId: resolved.extId,
          breakpoints: [],
        };
        grouped.set(key, mod);
      }
      // Avoid duplicate line entries in the same module
      if (!mod.breakpoints.some((b) => b.line === bp.line)) {
        mod.breakpoints.push({
          line: bp.line,
          isActive: bp.enabled,
          condition: bp.condition,
          hitCount: bp.hitCount,
          hitCountVariant: bp.hitCountVariant,
          temp: bp.temp,
        });
        syncedCount++;
      }
    }

    try {
      await this.client.setBreakpoints(this.alias, this.uiId, Array.from(grouped.values()));
      this.emitLog(
        'proto',
        `Синхронизировано точек останова: ${syncedCount} (модулей: ${grouped.size})${skippedCount ? `, пропущено: ${skippedCount}` : ''}`
      );
      return { ok: true, syncedCount, skippedCount };
    } catch (err) {
      this.emitLog('error', `Ошибка установки точек останова: ${String(err)}`);
      return { ok: false, syncedCount: 0, skippedCount };
    }
  }

  async setBreakOnError(settings: DebugBreakOnErrorSettings): Promise<boolean> {
    this.state.breakOnError = {
      stopOnErrors: settings.stopOnErrors,
      analyzeErrorStr: settings.analyzeErrorStr,
      patterns: [...(settings.patterns || [])],
    };
    this.emitState();
    if (!this.client || (this.state.status !== 'running' && this.state.status !== 'paused')) {
      return true;
    }
    try {
      await this.client.setBreakOnRTE(this.alias, this.uiId, this.state.breakOnError);
      this.emitLog('info', `Остановка по ошибке: ${settings.stopOnErrors ? 'ВКЛ' : 'ВЫКЛ'}`);
      return true;
    } catch (err) {
      this.emitLog('error', `Ошибка setBreakOnRTE: ${String(err)}`);
      return false;
    }
  }

  async setAutoAttachTypes(types: string[]): Promise<boolean> {
    this.state.autoAttachTypes = [...types];
    this.emitState();
    if (!this.client || (this.state.status !== 'running' && this.state.status !== 'paused')) {
      return true;
    }
    try {
      await this.client.setAutoAttachSettings(this.alias, this.uiId, types);
      this.emitLog('info', `Автоподключение обновлено: ${types.map(translateTargetType).join(', ') || 'нет'}`);
      return true;
    } catch (err) {
      this.emitLog('error', `Ошибка setAutoAttachSettings: ${String(err)}`);
      return false;
    }
  }

  async pause(): Promise<void> {
    if (!this.client) return;
    try {
      await this.client.setBreakOnNextStatement(this.alias, this.uiId);
      this.emitLog('info', 'Ожидание остановки на следующем операторе...');
    } catch (err) {
      this.emitLog('error', `Ошибка паузы: ${String(err)}`);
    }
  }

  private clearStepTransition(): void {
    if (this.stepTransitionTimer) {
      clearTimeout(this.stepTransitionTimer);
      this.stepTransitionTimer = null;
    }
    this.pendingStepTargetId = null;
  }

  private commitTargetRunning(tid: string): void {
    const target = this.state.targets.find((t) => t.id === tid);
    if (target) {
      target.state = 'running';
      target.callStack = [];
    }
    this.state.activeFrameLevel = 0;
    this.state.lastExceptionText = undefined;
    const anyStillStopped = this.state.targets.some((t) => t.state === 'stopped');
    this.state.status = anyStillStopped ? 'paused' : 'running';
    if (!anyStillStopped) {
      this.state.lastStopReason = null;
    }
    this.emitState();
  }

  async step(action: RdbgStepAction, targetId?: string): Promise<void> {
    if (!this.client) return;
    const tid = targetId || this.state.activeTargetId || this.state.targets.find((t) => t.state === 'stopped')?.id;
    if (!tid) return;

    try {
      this.clearStepTransition();

      // Clear temporary Run-to-Cursor breakpoint once we resume
      if (this.tempBreakpoint) {
        this.tempBreakpoint = null;
        await this.syncBreakpointsToServer();
      }

      if (action === 'Continue') {
        this.commitTargetRunning(tid);
      } else {
        // Keep previous Variables/CallStack visible for a short grace period during F10/F11/Shift+F11
        // so the sidebar doesn't collapse and flash on fast single steps.
        this.pendingStepTargetId = tid;
        this.stepTransitionTimer = setTimeout(() => {
          this.stepTransitionTimer = null;
          if (this.pendingStepTargetId === tid && !this.stopping) {
            this.pendingStepTargetId = null;
            this.commitTargetRunning(tid);
          }
        }, 350);
      }

      // Clear any pending global BreakOnNextStatement before stepping a specific target
      // so newly spawned background/other sessions don't unexpectedly pause in МодульСеанса.
      await this.client.clearBreakOnNextStatement(this.alias, this.uiId).catch(() => {});
      await this.client.step(this.alias, this.uiId, tid, action);
      // Poll immediately after step so the next line highlights without delay
      this.schedulePoll(0);
    } catch (err) {
      this.clearStepTransition();
      this.commitTargetRunning(tid);
      this.emitLog('error', `Ошибка выполнения шага (${action}): ${String(err)}`);
    }
  }

  async runToCursor(filePath: string, line: number, targetId?: string): Promise<void> {
    if (!this.client) return;
    this.tempBreakpoint = {
      id: '__run_to_cursor__',
      filePath,
      moduleTitle: path.basename(filePath),
      line,
      enabled: true,
      temp: true,
    };
    await this.syncBreakpointsToServer();
    await this.step('Continue', targetId);
  }

  async attachTarget(targetId: string, attach: boolean): Promise<void> {
    if (!this.client) return;
    try {
      await this.client.attachDetachTargets(this.alias, this.uiId, [targetId], attach);
      const t = this.state.targets.find((x) => x.id === targetId);
      if (t) t.attached = attach;
      this.emitState();
    } catch (err) {
      this.emitLog('error', `Ошибка ${attach ? 'подключения' : 'отключения'} предмета отладки: ${String(err)}`);
    }
  }

  async terminateTarget(targetId: string): Promise<void> {
    if (!this.client) return;
    await this.client.terminateTarget(this.alias, this.uiId, targetId);
    this.state.targets = this.state.targets.filter((t) => t.id !== targetId);
    if (this.state.activeTargetId === targetId) {
      this.state.activeTargetId = this.state.targets.find((t) => t.state === 'stopped')?.id ?? null;
    }
    this.state.status = this.state.targets.some((t) => t.state === 'stopped') ? 'paused' : 'running';
    this.emitState();
  }

  selectFrame(targetId: string, frameLevel: number): void {
    this.state.activeTargetId = targetId;
    this.state.activeFrameLevel = Math.max(0, frameLevel);
    this.emitState();
  }

  private enqueueEval<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.evalChain.then(fn, fn);
    this.evalChain = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  private waitForAsyncEval(resultId: string, timeoutMs = 5000): Promise<RdbgParsedEval | null> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pendingEvals.delete(resultId);
        resolve(null);
      }, timeoutMs);
      this.pendingEvals.set(resultId, { resolve, timer });
    });
  }

  async evalLocalVariables(targetId?: string, stackLevel?: number): Promise<{ ok: boolean; variables: DebugVariable[]; error?: string }> {
    if (!this.client) return { ok: false, variables: [], error: 'Отладка не запущена' };
    const tid = targetId || this.state.activeTargetId || this.state.targets.find((t) => t.state === 'stopped')?.id;
    const lvl = stackLevel ?? this.state.activeFrameLevel ?? 0;
    if (!tid) return { ok: false, variables: [], error: 'Нет приостановленного предмета отладки' };

    const runOnce = async (): Promise<RdbgParsedEval | null> => {
      const { syncResult, expressionResultId } = await this.client!.evalLocalVariables(this.alias, this.uiId, tid, lvl);
      if (syncResult) return syncResult;
      const waitP = this.waitForAsyncEval(expressionResultId, 4500);
      this.schedulePoll(0);
      return waitP;
    };

    try {
      let res = await runOnce();
      // 1C quirk: immediately after stop, first evalLocalVariables can return empty list; retry quickly
      for (let retryIdx = 0; retryIdx < 2 && res && res.state === 'correctly' && res.children.length === 0; retryIdx++) {
        await sleep(60);
        const retry = await runOnce();
        if (retry && retry.children.length > 0) {
          res = retry;
          break;
        }
      }
      if (!res) return { ok: false, variables: [], error: 'Нет ответа от сервера отладки' };
      if (res.error) return { ok: false, variables: [], error: res.error };
      return { ok: true, variables: res.children };
    } catch (err) {
      return { ok: false, variables: [], error: String(err) };
    }
  }

  async evalExpression(params: {
    pathSteps: DebugCalcPathStep[];
    targetId?: string;
    stackLevel?: number;
    interfaces?: ('context' | 'collection' | 'enum')[];
  }): Promise<DebugEvalResponse> {
    const t0 = Date.now();
    if (!this.client) {
      return { ok: false, error: 'Отладка не запущена', durationMs: Date.now() - t0 };
    }
    const tid =
      params.targetId || this.state.activeTargetId || this.state.targets.find((t) => t.state === 'stopped')?.id;
    const lvl = params.stackLevel ?? this.state.activeFrameLevel ?? 0;
    if (!tid) {
      return { ok: false, error: 'Вычисление доступно только при остановке выполнения', durationMs: Date.now() - t0 };
    }

    const runEvalIface = async (iface: 'context' | 'collection' | 'enum'): Promise<RdbgParsedEval | null> => {
      const { syncResult, expressionResultId } = await this.client!.evalExpr(
        this.alias,
        this.uiId,
        tid,
        params.pathSteps,
        lvl,
        [iface]
      );
      if (syncResult) return syncResult;
      const waitP = this.waitForAsyncEval(expressionResultId, 5000);
      this.schedulePoll(0);
      return waitP;
    };

    try {
      const requestedIfaces = params.interfaces && params.interfaces.length > 0
        ? params.interfaces
        : (['context', 'collection', 'enum'] as ('context' | 'collection' | 'enum')[]);
      let res = await runEvalIface(requestedIfaces[0]);
      // If object doesn't support context (e.g. Массив, ТаблицаЗначений, Соответствие), automatically fetch collection/enum items
      if (
        res &&
        res.state === 'correctly' &&
        res.children.length === 0 &&
        res.rootValue?.expandable
      ) {
        const fallbackIface: 'collection' | 'enum' | null = res.rootValue.isCollection
          ? 'collection'
          : res.rootValue.isEnum
            ? 'enum'
            : null;
        if (fallbackIface && fallbackIface !== requestedIfaces[0]) {
          const collRes = await runEvalIface(fallbackIface);
          if (collRes && collRes.state === 'correctly' && collRes.children.length > 0) {
            res = {
              ...res,
              children: collRes.children,
            };
          }
        }
      }
      const durationMs = Date.now() - t0;
      if (!res) {
        return { ok: false, error: 'Таймаут вычисления выражения', durationMs };
      }
      if (res.state !== 'correctly' && res.error) {
        return { ok: false, error: res.error, durationMs };
      }
      return {
        ok: true,
        variable: res.rootValue,
        children: res.children,
        durationMs,
      };
    } catch (err) {
      return { ok: false, error: String(err), durationMs: Date.now() - t0 };
    }
  }

  async modifyVariable(params: {
    pathSteps: DebugCalcPathStep[];
    valueExpression: string;
    targetId?: string;
    stackLevel?: number;
  }): Promise<{ ok: boolean; variable?: DebugVariable; error?: string }> {
    return this.enqueueEval(async () => {
      if (!this.client) return { ok: false, error: 'Отладка не запущена' };
      const tid =
        params.targetId || this.state.activeTargetId || this.state.targets.find((t) => t.state === 'stopped')?.id;
      const lvl = params.stackLevel ?? this.state.activeFrameLevel ?? 0;
      if (!tid) return { ok: false, error: 'Нет приостановленного предмета отладки' };
      try {
        const res = await this.client.modifyValue(
          this.alias,
          this.uiId,
          tid,
          params.pathSteps,
          params.valueExpression,
          lvl
        );
        if (!res) return { ok: false, error: 'Не удалось изменить значение' };
        if (res.state !== 'correctly' && res.error) {
          return { ok: false, error: res.error };
        }
        return { ok: true, variable: res.rootValue };
    } catch (err) {
        return { ok: false, error: String(err) };
      }
    });
  }

  private schedulePoll(delayMs: number): void {
    if (this.stopping || !this.client) return;
    if (this.pollTimer) clearTimeout(this.pollTimer);
    this.pollTimer = setTimeout(() => {
      void this.pollTick();
    }, delayMs);
  }

  private async pollTick(): Promise<void> {
    if (this.stopping || !this.client || this.pollInFlight) return;
    this.pollInFlight = true;
    let hadEvents = false;
    let needsTargetRefresh = false;

    try {
      const events = await this.client.ping(this.alias, this.uiId);
      if (events.length > 0) {
        hadEvents = true;
        for (const ev of events) {
          if (ev.cmdId !== 'exprEvaluated' && ev.kind !== 'DBGUIExtCmdInfoExprEvaluated') {
            needsTargetRefresh = true;
          }
          await this.handlePingEvent(ev);
        }
      }

      // Refresh targets only on lifecycle events or periodically (skip extra round-trips during paused eval bursts)
      this.targetSyncCounter++;
      const syncEvery = this.state.status === 'paused' ? 15 : 5;
      if (needsTargetRefresh || (this.pendingEvals.size === 0 && this.targetSyncCounter >= syncEvery)) {
        this.targetSyncCounter = 0;
        await this.refreshTargets();
      }
      // If still waiting with 0 targets after 3.5s, diagnose already-running 1C client state once.
      if (
        !this.waitingHintChecked &&
        this.state.targets.length === 0 &&
        this.state.debuggerUrl &&
        Date.now() - this.startedAtMs >= (this.launchedClientThisSession ? 12000 : 3500)
      ) {
        this.waitingHintChecked = true;
        void this.checkWaitingHint();
      }
    } catch (err) {
      if (!this.stopping) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('ECONNREFUSED') || msg.includes('ECONNRESET')) {
          this.emitLog('warn', `Потеряна связь с сервером отладки (${msg})`);
        }
      }
    } finally {
      this.pollInFlight = false;
      if (!this.stopping && this.client) {
        const nextDelay = hadEvents
          ? 0
          : this.pendingEvals.size > 0
            ? 15
            : this.state.status === 'paused'
              ? 120
              : 200;
        this.schedulePoll(nextDelay);
      }
    }
  }

  private async refreshTargets(skipBpResync = false): Promise<void> {
    if (!this.client || this.stopping) return;
    try {
      let raw = await this.client.getDbgAllTargetStates(this.alias, this.uiId);
      if (raw.length === 0) {
        raw = await this.client.getDbgTargets(this.alias, this.uiId);
      }

      const prevById = new Map(this.state.targets.map((t) => [t.id, t]));
      const nextTargets: DebugTargetInfo[] = [];
      const toAutoAttach: string[] = [];

      for (const rt of raw) {
        if (rt.targetIDStr) {
          this.targetIdStrToId.set(rt.targetIDStr, rt.id);
        }
        const prev = prevById.get(rt.id);
        const mappedState: DebugTargetInfo['state'] =
          rt.state === 'WaitDebugger' || rt.state === 'StopOnNextLine'
            ? 'stopped'
            : rt.state === 'Terminating'
              ? 'terminated'
              : rt.state === 'Worked' || rt.state === 'Registered' || rt.state === 'Evaluating'
                ? 'running'
                : prev?.state ?? 'running';

        const attached = prev?.attached ?? this.state.autoAttachTypes.includes(rt.targetType);
        if (!prev && this.state.autoAttachTypes.includes(rt.targetType)) {
          toAutoAttach.push(rt.id);
        }

        nextTargets.push({
          id: rt.id,
          seanceId: rt.seanceId,
          seanceNo: rt.seanceNo,
          infoBaseAlias: rt.infoBaseAlias,
          userName: rt.userName,
          targetType: rt.targetType,
          targetTypeLabel: translateTargetType(rt.targetType),
          attached,
          state: prev?.state === 'stopped' && mappedState !== 'terminated' ? 'stopped' : mappedState,
          callStack: prev?.callStack ?? [],
        });
      }

      if (toAutoAttach.length > 0) {
        let attachOk = true;
        try {
          await this.client.attachDetachTargets(this.alias, this.uiId, toAutoAttach, true);
        } catch (err) {
          attachOk = false;
          this.emitLog('warn', `Не удалось подключить предметы отладки: ${String(err)}`);
        }
        if (attachOk) {
          for (const t of nextTargets) {
            if (toAutoAttach.includes(t.id)) {
              t.attached = true;
              this.emitLog('info', `Подключён предмет отладки: ${t.targetTypeLabel} (сеанс ${t.seanceNo || '?'})`);
            }
          }
          // Re-push breakpoints after attaching new/existing targets so 1C never misses them on reconnect.
          if (!skipBpResync && (this.breakpoints.length > 0 || this.tempBreakpoint)) {
            await this.syncBreakpointsToServer();
          }
        }
      }

      const changed =
        nextTargets.length !== this.state.targets.length ||
        nextTargets.some((t, i) => {
          const old = this.state.targets[i];
          return !old || old.id !== t.id || old.state !== t.state || old.attached !== t.attached;
        });

      if (changed || (nextTargets.length > 0 && this.state.waitingHint)) {
        this.state.targets = nextTargets;
        if (nextTargets.length > 0) {
          this.state.waitingHint = undefined;
        }
        if (this.state.activeTargetId && !nextTargets.some((t) => t.id === this.state.activeTargetId)) {
          this.state.activeTargetId = nextTargets.find((t) => t.state === 'stopped')?.id ?? null;
        }
        this.emitState();
      }
    } catch {
      // ignore transient errors
    }
  }

  private async checkWaitingHint(): Promise<void> {
    if (this.stopping || !this.state.debuggerUrl || this.state.targets.length > 0) return;
    const procs = await detectRunningOneCDebugEndpoints();
    if (this.stopping || this.state.targets.length > 0 || procs.length === 0) return;

    const currentUrlNorm = normalizeUrlKey(this.state.debuggerUrl);
    const matchingDbg = procs.find((p) => p.hasDebug && p.debuggerUrl && normalizeUrlKey(p.debuggerUrl) === currentUrlNorm);
    const otherDbg = procs.find((p) => p.hasDebug && p.debuggerUrl && normalizeUrlKey(p.debuggerUrl) !== currentUrlNorm);
    const withoutDbg = procs.find((p) => !p.hasDebug);

    let hint: string | undefined;
    if (matchingDbg && !this.reusedDbgs) {
      hint =
        'Запущенное окно 1С было привязано к предыдущему экземпляру dbgs.exe и не переподключается автоматически. Закройте 1С и нажмите «Запустить отладку» (F5).';
    } else if (otherDbg) {
      hint = `Запущенное окно 1С подключено к другому адресу отладки (${otherDbg.debuggerUrl}). Укажите его в настройках или запустите отладку (F5).`;
    } else if (withoutDbg) {
      hint = 'Открытый клиент 1С запущен без режима отладки (/Debug). Закройте его или нажмите «Запустить отладку» (F5).';
    }

    if (hint && !this.stopping && this.state.targets.length === 0) {
      this.state.waitingHint = hint;
      this.emitLog('warn', hint);
      this.emitState();
    }
  }

  private async handlePingEvent(ev: RdbgPingEvent): Promise<void> {
    // 1. Async expression evaluation result
    if ((ev.cmdId === 'exprEvaluated' || ev.kind === 'DBGUIExtCmdInfoExprEvaluated') && ev.evalResult) {
      const rid = ev.evalResult.expressionResultId;
      const pending = this.pendingEvals.get(rid);
      if (pending) {
        clearTimeout(pending.timer);
        this.pendingEvals.delete(rid);
        pending.resolve(ev.evalResult);
      }
      return;
    }

    // 2. Runtime exception notification (usually arrives right before callStackFormed)
    if (ev.exceptionText) {
      this.lastExceptionText = ev.exceptionText;
      this.emitLog('warn', `Исключение 1С: ${ev.exceptionText}`);
    }

    // 3. Target started
    if (ev.cmdId === 'targetStarted' || ev.kind === 'DBGUIExtCmdInfoStarted') {
      await this.refreshTargets();
      return;
    }

    // 4. Target quit
    if (ev.cmdId === 'targetQuit' || ev.kind === 'DBGUIExtCmdInfoQuit') {
      const resolvedId = ev.targetId || (ev.targetIDStr ? this.targetIdStrToId.get(ev.targetIDStr) : undefined);
      if (resolvedId && resolvedId === this.pendingStepTargetId) {
        this.clearStepTransition();
      }
      if (resolvedId) {
        this.state.targets = this.state.targets.filter((t) => t.id !== resolvedId);
        if (this.state.activeTargetId === resolvedId) {
          this.state.activeTargetId = this.state.targets.find((t) => t.state === 'stopped')?.id ?? null;
        }
        if (!this.state.targets.some((t) => t.state === 'stopped') && this.state.status === 'paused') {
          this.state.status = 'running';
        }
        this.emitState();
      } else {
        await this.refreshTargets();
      }
      return;
    }

    // 5. Execution stopped (breakpoint / step / exception / pause)
    if ((ev.cmdId === 'callStackFormed' || ev.kind === 'DBGUIExtCmdInfoCallStackFormed') && ev.callStack) {
      this.clearStepTransition();
      // Ensure we know the target UUID
      let targetId = ev.targetId || (ev.targetIDStr ? this.targetIdStrToId.get(ev.targetIDStr) : undefined);
      if (!targetId) {
        await this.refreshTargets();
        targetId =
          (ev.targetIDStr ? this.targetIdStrToId.get(ev.targetIDStr) : undefined) ||
          this.state.targets.find((t) => t.state === 'stopped')?.id ||
          this.state.targets[0]?.id;
      }

      // Resolve file paths & cache live module versions for all stack frames
      const resolvedFrames: DebugStackFrame[] = [];
      for (const frame of ev.callStack) {
        if (frame.objectId && frame.propertyId && (frame.version || frame.url || frame.extId)) {
          this.resolver.recordLiveVersion(
            frame.objectId,
            frame.propertyId,
            frame.extensionName || '',
            frame.version || '',
            frame.url,
            frame.extId
          );
        }
        const filePath = await this.resolver.resolveFromStackFrame(
          frame.objectId,
          frame.propertyId,
          frame.extensionName || '',
          frame.presentation,
          frame.moduleType
        );
        resolvedFrames.push({ ...frame, filePath });
      }

      // Clear one-shot Run-to-Cursor breakpoint if hit
      if (this.tempBreakpoint) {
        this.tempBreakpoint = null;
        void this.syncBreakpointsToServer();
      }

      const prevActiveTarget = this.state.activeTargetId
        ? this.state.targets.find((t) => t.id === this.state.activeTargetId)
        : undefined;
      const shouldKeepCurrentActive = Boolean(
        prevActiveTarget &&
          prevActiveTarget.state === 'stopped' &&
          targetId &&
          prevActiveTarget.id !== targetId
      );

      if (targetId) {
        let target = this.state.targets.find((t) => t.id === targetId);
        if (!target) {
          target = {
            id: targetId,
            seanceId: '',
            seanceNo: ev.seanceNo ?? 1,
            infoBaseAlias: this.alias,
            userName: ev.userName ?? '',
            targetType: ev.targetType || 'Server',
            targetTypeLabel: translateTargetType(ev.targetType || 'Server'),
            attached: true,
            state: 'stopped',
            callStack: resolvedFrames,
          };
          this.state.targets.push(target);
        } else {
          target.state = 'stopped';
          target.callStack = resolvedFrames;
        }
        if (!shouldKeepCurrentActive) {
          this.state.activeTargetId = targetId;
        }
      }

      const reason: 'breakpoint' | 'step' | 'exception' | 'pause' = this.lastExceptionText
        ? 'exception'
        : ev.stopByBP
          ? 'breakpoint'
          : 'step';

      this.state.status = 'paused';
      if (!shouldKeepCurrentActive) {
        this.state.activeFrameLevel = 0;
        this.state.lastStopReason = reason;
        this.state.lastExceptionText = this.lastExceptionText;
      }
      const excCopy = this.lastExceptionText;
      this.lastExceptionText = undefined;
      this.emitState();

      const topFrame = resolvedFrames[0];
      if (topFrame) {
        this.emitLog(
          'info',
          `Останов (${reason === 'breakpoint' ? 'точка останова' : reason === 'exception' ? 'исключение' : 'шаг'}): ${topFrame.moduleName} · стр. ${topFrame.line}${shouldKeepCurrentActive ? ' (фоновый поток — не переключено)' : ''}`
        );
        if (!shouldKeepCurrentActive) {
          this.callbacks.onStopped({
            targetId: targetId || '',
            frame: topFrame,
            reason,
            exceptionText: excCopy,
          });
        }
      }
    }
  }
}
