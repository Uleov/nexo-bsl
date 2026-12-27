import { app, BrowserWindow, dialog, ipcMain, nativeImage, screen, shell } from 'electron';
import path from 'path';
import fs from 'fs';
import {
  discoverLocalExtensions,
  indexSourceSet,
  invalidateSymbolCache,
  loadObjectDetails,
  openProject,
  readTextFile,
  searchCodeInFolder,
  searchProjectSymbols,
  setSymbolCacheDir,
  updateSymbolCacheForFile,
  writeTextFile,
} from './oneCParser';
import {
  addMetadataChild,
  borrowObjectToExtension,
  BorrowObjectParams,
  createExtension,
  CreateExtensionParams,
  createMetadataObject,
  deleteMetadataChild,
  deleteMetadataObject,
  loadMetadataFormProps,
  loadMetadataObjectModel,
  saveMetadataAttributePropsFull,
  saveMetadataFormProps,
  saveMetadataObjectModel,
  saveMetadataTabularSectionProps,
} from './metadataEditor';
import { loadFormModel, saveFormModel, serializeFormModel } from './formXml';
import { resolveFormPreviewContext } from './formPreviewContext';
import {
  collectPartialLoadPlan,
  exportExtensionToCfe,
  ExtensionActionKind,
  importCfeToProject,
  launchOneCEnterprise,
  listInfobaseExtensions,
  loadDirtyExtensionsBeforeDebug,
  loadPartialFilesToDb,
  MainConfigActionKind,
  packExternalEpfErf,
  runExtensionAction,
  runMainConfigAction,
  unpackExternalEpfErf,
} from './oneCRunner';
import { DebugSessionManager } from './debugSession';
import { RdbgStepAction } from './debugClient';
import { NexoMcpServer } from './mcpServer';
import { checkBslContent, lintBslFolder } from './bslLinter';
import { buildDiagnosticHeader, getLogFilePath, writeAppLog } from './logger';
import {
  applyProxySettings,
  checkForAppUpdate,
  downloadAndInstallUpdate,
  getActiveProxyAuth,
  getAppVersion,
  listAppReleases,
  loadAndApplySavedProxySettings,
  openExternalUrl,
  testProxyConnection,
} from './updater';
import {
  gitCommitChanges,
  gitDiscardAll,
  gitDiscardFile,
  gitFetch,
  gitGetCommitFileDiff,
  gitGetCommitFiles,
  gitGetStatus,
  gitPull,
  gitPush,
  gitSetRemote,
  gitSaveCredentials,
  gitEraseCredentials,
  gitGetAccount,
  gitSaveAccount,
  gitSignOutAccount,
  gitGetMetadataXmlChildDiff,
  gitStashApply,
  gitStashDrop,
  gitStashPush,
  gitSwitchBranch,
  gitGetWorkingDiff,
  gitInitRepo,
  gitRestoreFileFromCommit,
  gitStageFile,
  gitUnstageFile,
  openGitConsole,
} from './gitService';
import {
  DebugBreakOnErrorSettings,
  DebugBreakpoint,
  DebugCalcPathStep,
  DirtyLoadTarget,
  FormModel,
  IndexedObject,
  McpSettings,
  McpUiCommand,
  McpUiCommandResult,
  McpUiSnapshot,
  MetadataAttributeProps,
  MetadataCategoryKey,
  MetadataObjectModel,
  MetadataTabularSectionProps,
  OneCSettings,
  ProxySettings,
  SourceSetInfo,
} from './types';

let mainWindow: BrowserWindow | null = null;
let latestMcpUiSnapshot: McpUiSnapshot = {
  projectRoot: null,
  sourceSets: [],
  openTabs: [],
  activeTabId: null,
  dirtyExtensions: [],
};
const pendingMcpUiRequests = new Map<
  string,
  { resolve: (res: McpUiCommandResult) => void; timer: NodeJS.Timeout }
>();

function dispatchMcpUiCommand(
  type: McpUiCommand['type'],
  payload: Record<string, unknown>,
  timeoutMs = 15000
): Promise<McpUiCommandResult> {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return Promise.resolve({
      requestId: '',
      ok: false,
      error: 'Окно Nexo BSL не открыто',
    });
  }
  const requestId = `mcp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return new Promise<McpUiCommandResult>((resolve) => {
    const timer = setTimeout(() => {
      pendingMcpUiRequests.delete(requestId);
      resolve({
        requestId,
        ok: false,
        error: `Истекло время ожидания ответа UI на команду ${type}`,
      });
    }, timeoutMs);
    pendingMcpUiRequests.set(requestId, { resolve, timer });
    mainWindow!.webContents.send('ide:mcpUiCommand', {
      requestId,
      type,
      payload,
    } satisfies McpUiCommand);
  });
}

const debugSession = new DebugSessionManager({
  onStateChange: (state) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('ide:debugState', state);
    }
  },
  onLog: (entry) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('ide:debugLog', entry);
    }
  },
  onStopped: (payload) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('ide:debugStopped', payload);
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  },
});

const mcpServer = new NexoMcpServer({
  getAppVersion: () => getAppVersion(),
  getUserDataDir: () => app.getPath('userData'),
  getUiSnapshot: () => latestMcpUiSnapshot,
  runUiCommand: (type, payload, timeoutMs) => dispatchMcpUiCommand(type, payload, timeoutMs),
  captureWindowPng: async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return null;
    try {
      const img = await mainWindow.webContents.capturePage();
      if (img.isEmpty()) return null;
      const size = img.getSize();
      return {
        base64: img.toPNG().toString('base64'),
        width: size.width,
        height: size.height,
      };
    } catch {
      return null;
    }
  },
  uiSnapshot: async (opts) => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { ok: false, error: 'Окно Nexo BSL не открыто' };
    }
    const filterJson = JSON.stringify((opts.filter ?? '').trim().toLowerCase());
    const limitNum = Number(opts.limit ?? 120);
    return mainWindow.webContents.executeJavaScript(`(() => {
      const filter = ${filterJson};
      const limit = ${limitNum};
      const isVisible = (el) => {
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1 && r.bottom >= 0 && r.right >= 0 && r.top <= window.innerHeight && r.left <= window.innerWidth;
      };
      const buildSelector = (el) => {
        if (el.id) return '#' + CSS.escape(el.id);
        const tag = el.tagName.toLowerCase();
        const cls = typeof el.className === 'string'
          ? el.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2).map((c) => '.' + CSS.escape(c)).join('')
          : '';
        return tag + cls;
      };
      const modals = [...document.querySelectorAll('.modal-backdrop, [role="dialog"]')]
        .filter(isVisible)
        .map((m) => (m.querySelector('.settings-head, h2, h3, .modal-head')?.textContent || '').trim())
        .filter(Boolean);
      const candidates = [...document.querySelectorAll('button, a, input, select, textarea, [role="button"], [role="tab"], [role="menuitem"], .tree-row, .editor-tab')];
      const elements = [];
      for (const el of candidates) {
        if (!isVisible(el)) continue;
        const r = el.getBoundingClientRect();
        const text = (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 120);
        const title = (el.getAttribute('title') || '').trim();
        const ariaLabel = (el.getAttribute('aria-label') || '').trim();
        const placeholder = (el.getAttribute('placeholder') || '').trim();
        const selector = buildSelector(el);
        if (filter) {
          const hay = (text + ' ' + title + ' ' + ariaLabel + ' ' + placeholder + ' ' + selector).toLowerCase();
          if (!hay.includes(filter)) continue;
        }
        const entry = {
          tag: el.tagName.toLowerCase(),
          selector,
          ...(text ? { text } : {}),
          ...(title ? { title } : {}),
          ...(ariaLabel ? { ariaLabel } : {}),
          ...(placeholder ? { placeholder } : {}),
          x: Math.round(r.left + r.width / 2),
          y: Math.round(r.top + r.height / 2),
          width: Math.round(r.width),
          height: Math.round(r.height),
        };
        if (el.tagName === 'INPUT') {
          entry.inputType = el.type;
          if (el.type === 'checkbox' || el.type === 'radio') entry.checked = el.checked;
          else if (el.type !== 'password') entry.value = el.value;
        } else if (el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') {
          entry.value = el.value;
        }
        if (el.disabled) entry.disabled = true;
        elements.push(entry);
        if (elements.length >= limit) break;
      }
      return {
        windowTitle: document.title,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        openModals: modals,
        count: elements.length,
        elements,
      };
    })()`);
  },
  uiClick: async (opts) => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { ok: false, error: 'Окно Nexo BSL не открыто' };
    }
    if (typeof opts.x === 'number' && typeof opts.y === 'number') {
      const x = Math.round(opts.x);
      const y = Math.round(opts.y);
      const button = opts.rightClick ? 'right' : 'left';
      const clickCount = opts.doubleClick ? 2 : 1;
      mainWindow.webContents.sendInputEvent({ type: 'mouseMove', x, y });
      mainWindow.webContents.sendInputEvent({ type: 'mouseDown', x, y, button, clickCount });
      mainWindow.webContents.sendInputEvent({ type: 'mouseUp', x, y, button, clickCount });
      return { ok: true, clicked: { x, y, button, clickCount } };
    }

    const argsJson = JSON.stringify({
      text: opts.text ?? '',
      selector: opts.selector ?? '',
      index: opts.index ?? 0,
      doubleClick: Boolean(opts.doubleClick),
      rightClick: Boolean(opts.rightClick),
    });

    return mainWindow.webContents.executeJavaScript(`(() => {
      const opts = ${argsJson};
      const isVisible = (el) => {
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1;
      };
      let matches = [];
      if (opts.selector) {
        matches = [...document.querySelectorAll(opts.selector)].filter(isVisible);
      } else if (opts.text) {
        const q = opts.text.trim().toLowerCase();
        const pool = [...document.querySelectorAll('button, a, label, [role="button"], [role="tab"], [role="menuitem"], .editor-tab, .tree-row, .dropdown-item, .menu-item, .ctx-item')].filter(isVisible);
        const exact = pool.filter((el) => {
          const t = (el.textContent || '').replace(/\\s+/g, ' ').trim().toLowerCase();
          const ti = (el.getAttribute('title') || '').trim().toLowerCase();
          const ar = (el.getAttribute('aria-label') || '').trim().toLowerCase();
          return t === q || ti === q || ar === q;
        });
        const partial = pool.filter((el) => {
          const t = (el.textContent || '').replace(/\\s+/g, ' ').trim().toLowerCase();
          const ti = (el.getAttribute('title') || '').trim().toLowerCase();
          const ar = (el.getAttribute('aria-label') || '').trim().toLowerCase();
          return t.includes(q) || ti.includes(q) || ar.includes(q);
        });
        // Prefer elements inside an open modal when one is visible
        const modalRoot = [...document.querySelectorAll('.modal-backdrop')].filter(isVisible).pop();
        const sortModalFirst = (arr) => modalRoot
          ? [...arr.filter((el) => modalRoot.contains(el)), ...arr.filter((el) => !modalRoot.contains(el))]
          : arr;
        matches = sortModalFirst(exact.length > 0 ? exact : partial);
      } else {
        return { ok: false, error: 'Укажите text, selector или координаты x и y' };
      }

      const target = matches[opts.index] || matches[0];
      if (!target) {
        return { ok: false, error: 'Элемент интерфейса не найден: ' + (opts.selector || opts.text) };
      }
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = target.getBoundingClientRect();
      const cx = Math.round(r.left + r.width / 2);
      const cy = Math.round(r.top + r.height / 2);
      if (opts.rightClick) {
        target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: cx, clientY: cy, button: 2 }));
      } else if (opts.doubleClick) {
        target.click();
        target.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: cx, clientY: cy }));
      } else {
        target.click();
      }
      return {
        ok: true,
        clicked: {
          tag: target.tagName.toLowerCase(),
          text: (target.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 120),
          title: target.getAttribute('title') || undefined,
          x: cx,
          y: cy,
          matchedCount: matches.length,
        },
      };
    })()`);
  },
  uiType: async (opts) => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { ok: false, error: 'Окно Nexo BSL не открыто' };
    }
    let targetInfo: unknown = null;
    if (opts.text !== undefined || opts.selector || opts.label || opts.placeholder) {
      const argsJson = JSON.stringify({
        text: opts.text,
        selector: opts.selector ?? '',
        label: opts.label ?? '',
        placeholder: opts.placeholder ?? '',
        clear: opts.clear !== false,
      });
      const res = (await mainWindow.webContents.executeJavaScript(`(() => {
        const opts = ${argsJson};
        const isVisible = (el) => {
          const st = getComputedStyle(el);
          if (st.display === 'none' || st.visibility === 'hidden') return false;
          const r = el.getBoundingClientRect();
          return r.width > 1 && r.height > 1;
        };
        let target = null;
        if (opts.selector) {
          target = [...document.querySelectorAll(opts.selector)].find(isVisible) || null;
        } else if (opts.placeholder) {
          const q = opts.placeholder.toLowerCase();
          target = [...document.querySelectorAll('input, textarea')].find(
            (el) => isVisible(el) && (el.getAttribute('placeholder') || '').toLowerCase().includes(q)
          ) || null;
        } else if (opts.label) {
          const q = opts.label.toLowerCase();
          const labels = [...document.querySelectorAll('label')].filter((l) => isVisible(l) && (l.textContent || '').toLowerCase().includes(q));
          for (const lbl of labels) {
            const inside = lbl.querySelector('input, textarea, select');
            if (inside && isVisible(inside)) { target = inside; break; }
            const sib = lbl.parentElement?.querySelector('input, textarea, select');
            if (sib && isVisible(sib)) { target = sib; break; }
          }
        } else {
          target = document.activeElement;
        }
        if (!target || !(target instanceof HTMLElement)) {
          return { ok: false, error: 'Поле ввода не найдено' };
        }
        target.focus();
        if (opts.text !== undefined) {
          if (target instanceof HTMLSelectElement) {
            const q = String(opts.text).toLowerCase();
            const opt = [...target.options].find((o) => o.value.toLowerCase() === q || o.text.toLowerCase().includes(q));
            if (opt) target.value = opt.value;
            else target.value = String(opts.text);
            target.dispatchEvent(new Event('change', { bubbles: true }));
          } else if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
            const proto = target instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
            const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
            const nextVal = opts.clear ? String(opts.text) : target.value + String(opts.text);
            if (setter) setter.call(target, nextVal);
            else target.value = nextVal;
            target.dispatchEvent(new Event('input', { bubbles: true }));
            target.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }
        return {
          ok: true,
          target: {
            tag: target.tagName.toLowerCase(),
            placeholder: target.getAttribute('placeholder') || undefined,
            value: 'value' in target ? (target.type === 'password' ? '***' : target.value) : undefined,
          },
        };
      })()`)) as { ok: boolean; target?: unknown; error?: string };
      if (!res.ok) return res;
      targetInfo = res.target;
    }

    if (opts.key) {
      const parts = opts.key.split('+').map((p) => p.trim()).filter(Boolean);
      const modifiers: ('control' | 'shift' | 'alt' | 'meta')[] = [];
      let keyCode = parts[parts.length - 1] || opts.key;
      for (const mod of parts.slice(0, -1)) {
        const low = mod.toLowerCase();
        if (low === 'ctrl' || low === 'control') modifiers.push('control');
        else if (low === 'shift') modifiers.push('shift');
        else if (low === 'alt') modifiers.push('alt');
        else if (low === 'meta' || low === 'cmd') modifiers.push('meta');
      }
      mainWindow.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
      mainWindow.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
    }
    return { ok: true, target: targetInfo ?? { key: opts.key } };
  },
  getDebugSession: () => debugSession,
  onStatusChange: (status) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('ide:mcpStatus', status);
    }
  },
  onLog: (level, message) => {
    writeAppLog(level, 'MCP', message);
  },
});
const activeWatchers = new Map<string, fs.FSWatcher>();
const watchDebounceTimers = new Map<string, NodeJS.Timeout>();
const watchFileSignatures = new Map<string, string>();
let activeGitMutations = 0;
let suppressWatchUntil = 0;

async function withSuppressedWatcher<T>(fn: () => Promise<T>): Promise<T> {
  activeGitMutations++;
  try {
    return await fn();
  } finally {
    activeGitMutations = Math.max(0, activeGitMutations - 1);
    suppressWatchUntil = Math.max(suppressWatchUntil, Date.now() + 1400);
    // Clear any pending debounced events queued during git checkout/pull/stash
    for (const t of watchDebounceTimers.values()) clearTimeout(t);
    watchDebounceTimers.clear();
  }
}

function attachDirWatcher(dirPath: string): void {
  const key = path.resolve(dirPath).toLowerCase();
  if (activeWatchers.has(key)) return;
  try {
    const watcher = fs.watch(dirPath, { recursive: true }, (eventType, filename) => {
      if (!filename || !mainWindow || mainWindow.isDestroyed()) return;
      const rel = String(filename);
      const relLow = rel.toLowerCase();
      if (
        relLow.startsWith('.git') ||
        relLow.includes('\\build\\') ||
        relLow.startsWith('build\\') ||
        relLow.includes('\\node_modules\\') ||
        relLow.startsWith('node_modules\\')
      ) return;
      if (
        !relLow.endsWith('.bsl') &&
        !relLow.endsWith('.xml') &&
        !relLow.endsWith('.yaml') &&
        !relLow.endsWith('.txt') &&
        !relLow.endsWith('.html') &&
        !relLow.endsWith('.mxl') &&
        !relLow.endsWith('.bin')
      ) return;

      const fullPath = path.join(dirPath, rel);
      if (activeGitMutations > 0 || Date.now() < suppressWatchUntil) {
        try {
          const st = fs.statSync(fullPath);
          watchFileSignatures.set(fullPath.toLowerCase(), `${Math.floor(st.mtimeMs)}:${st.size}`);
        } catch {
          watchFileSignatures.delete(fullPath.toLowerCase());
        }
        return;
      }
      const prevTimer = watchDebounceTimers.get(fullPath);
      if (prevTimer) clearTimeout(prevTimer);

      const timer = setTimeout(() => {
        watchDebounceTimers.delete(fullPath);
        if (!mainWindow || mainWindow.isDestroyed()) return;

        // Ignore spurious Windows NTFS change events triggered by file reads (atime / Defender)
        if (eventType === 'change') {
          try {
            const st = fs.statSync(fullPath);
            const sig = `${Math.floor(st.mtimeMs)}:${st.size}`;
            const prevSig = watchFileSignatures.get(fullPath.toLowerCase());
            watchFileSignatures.set(fullPath.toLowerCase(), sig);
            if (prevSig === sig) return;
            if (!prevSig && Date.now() - st.mtimeMs > 15000) return;
          } catch {
            // file may have been removed; fall through
          }
        } else {
          watchFileSignatures.delete(fullPath.toLowerCase());
        }

        if (fullPath.toLowerCase().endsWith('.bsl')) {
          void updateSymbolCacheForFile(fullPath).catch(() => undefined);
        }
        mainWindow.webContents.send('ide:fileChanged', { filePath: fullPath, eventType });
      }, 220);
      watchDebounceTimers.set(fullPath, timer);
    });
    activeWatchers.set(key, watcher);
  } catch {
    // ignore watch error
  }
}

function startProjectWatcher(rootPath: string): void {
  for (const w of activeWatchers.values()) {
    try {
      w.close();
    } catch {
      // ignore
    }
  }
  activeWatchers.clear();
  for (const t of watchDebounceTimers.values()) clearTimeout(t);
  watchDebounceTimers.clear();
  watchFileSignatures.clear();

  attachDirWatcher(rootPath);
}

function resolveAppIcon(): Electron.NativeImage | undefined {
  const candidates = [
    path.join(process.resourcesPath || '', 'build-assets', 'icon.ico'),
    path.join(process.resourcesPath || '', 'build-assets', 'icon.png'),
    path.join(__dirname, '..', 'build-assets', 'icon.ico'),
    path.join(__dirname, '..', 'build-assets', 'icon.png'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) {
      const img = nativeImage.createFromPath(p);
      if (!img.isEmpty()) return img;
    }
  }
  return undefined;
}

function createWindow(): void {
  const appIcon = resolveAppIcon();
  mainWindow = new BrowserWindow({
    title: 'Nexo BSL',
    icon: appIcon,
    width: 680,
    height: 480,
    minWidth: 560,
    minHeight: 380,
    center: true,
    backgroundColor: '#eae8e0',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#f0efe9',
      symbolColor: '#1f1f1f',
      height: 30,
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const isDev = !app.isPackaged && process.env.NODE_ENV !== 'production';
  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else if (isDev && fs.existsSync(path.join(__dirname, '..', 'dist', 'index.html')) === false) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.webContents.on('did-fail-load', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html')).catch(() => {});
    }
  });

  if (process.argv.includes('--smoke-test')) {
    mainWindow.webContents.on('did-finish-load', async () => {
      try {
        await new Promise((r) => setTimeout(r, 2500));
        const len = await mainWindow!.webContents.executeJavaScript(
          'document.getElementById("root")?.innerHTML?.length || 0'
        );
        console.log('[SMOKE] root innerHTML length:', len);
        app.exit(len > 0 ? 0 : 1);
      } catch (err) {
        console.error('[SMOKE ERROR]', err);
        app.exit(1);
      }
    });
  }
}

process.on('uncaughtException', (err) => {
  writeAppLog('ERROR', 'MAIN', `uncaughtException: ${err?.stack || err?.message || String(err)}`);
});

process.on('unhandledRejection', (reason) => {
  const msg = reason instanceof Error ? reason.stack || reason.message : String(reason);
  writeAppLog('ERROR', 'MAIN', `unhandledRejection: ${msg}`);
});

app.on('login', (event, _webContents, _details, authInfo, callback) => {
  if (!authInfo.isProxy) return;
  const creds = getActiveProxyAuth();
  if (!creds) return;
  event.preventDefault();
  callback(creds.username, creds.password);
});

app.whenReady().then(async () => {
  setSymbolCacheDir(path.join(app.getPath('userData'), 'symbol-cache'));
  await loadAndApplySavedProxySettings();
  mcpServer.loadSavedSettings();
  await mcpServer.start();
  writeAppLog('INFO', 'APP', `Nexo BSL v${getAppVersion()} запущен (Electron ${process.versions.electron}, ${process.platform} ${process.arch})`);
  registerIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

let debugQuitCleanupDone = false;
app.on('before-quit', (event) => {
  if (!debugQuitCleanupDone) {
    event.preventDefault();
    debugQuitCleanupDone = true;
    const forceQuitTimer = setTimeout(() => app.quit(), 1500);
    void Promise.allSettled([debugSession.stopSession(), mcpServer.stop()]).finally(() => {
      clearTimeout(forceQuitTimer);
      app.quit();
    });
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

function loadProgressFor({ sender }: Electron.IpcMainInvokeEvent) {
  return (label: string) => {
    if (!sender.isDestroyed()) sender.send('ide:loadProgress', label);
  };
}

function registerIpc(): void {
  // Wrap ipcMain.handle so every backend exception is captured with full stack trace in nexo-bsl.log
  const origHandle = ipcMain.handle.bind(ipcMain);
  const trackedHandle: typeof ipcMain.handle = (channel, listener) => {
    return origHandle(channel, async (event, ...args) => {
      const t0 = Date.now();
      try {
        return await listener(event, ...args);
      } catch (err) {
        const dur = Date.now() - t0;
        const stack = err instanceof Error ? err.stack || err.message : String(err);
        writeAppLog('ERROR', `IPC:${channel}`, `Failed in ${dur}ms\n${stack}`);
        throw err;
      }
    });
  };
  ipcMain.handle = trackedHandle;
  ipcMain.handle('ide:pickProjectFolder', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Открыть папку проекта (XML/BSL)',
      properties: ['openDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  ipcMain.handle('ide:getDefaultProjectPath', async () => {
    // Allow passing a project folder via CLI arg; no hardcoded personal paths
    const cliDir = process.argv.slice(1).find((a) => !a.startsWith('-') && a !== '.' && fs.existsSync(a) && fs.statSync(a).isDirectory());
    return cliDir ?? null;
  });

  ipcMain.handle('ide:openProject', async (_e, rootPath: string, excludedDirs?: string[]) => {
    const info = await openProject(rootPath, excludedDirs);
    latestMcpUiSnapshot = {
      ...latestMcpUiSnapshot,
      projectRoot: info.rootPath,
      projectName: info.sourceSets[0]?.configSynonym || info.sourceSets[0]?.configName || path.basename(info.rootPath),
      sourceSets: info.sourceSets,
      gitBranch: info.gitBranch ?? latestMcpUiSnapshot.gitBranch,
    };
    debugSession.setSourceSets(info.sourceSets);
    startProjectWatcher(rootPath);
    // Warm up BSL symbol index in background so Ctrl+T opens instantly
    setTimeout(() => {
      void searchProjectSymbols(rootPath, '').catch(() => undefined);
    }, 1500);
    return info;
  });

  ipcMain.handle('ide:indexSourceSet', async (_e, sourceSet: SourceSetInfo) => {
    if (sourceSet?.absPath) {
      attachDirWatcher(sourceSet.absPath);
    }
    return indexSourceSet(sourceSet);
  });

  ipcMain.handle('ide:loadObjectDetails', async (_e, obj: IndexedObject) => {
    return loadObjectDetails(obj);
  });

  ipcMain.handle('ide:readFile', async (_e, filePath: string) => {
    return readTextFile(filePath);
  });

  ipcMain.handle('ide:writeFile', async (_e, filePath: string, content: string, addBom = true) => {
    await writeTextFile(filePath, content, addBom);
    if (filePath.toLowerCase().endsWith('.bsl')) {
      void updateSymbolCacheForFile(filePath).catch(() => undefined);
    }
    return true;
  });

  ipcMain.handle('ide:searchCode', async (_e, rootPath: string, query: string) => {
    return searchCodeInFolder(rootPath, query);
  });

  ipcMain.handle('ide:searchProjectSymbols', async (_e, rootPath: string, query: string) => {
    return searchProjectSymbols(rootPath, query);
  });

  ipcMain.handle('ide:loadForm', async (_e, formXmlPath: string, modulePath: string, baseSourcePath?: string) => {
    return loadFormModel(formXmlPath, modulePath, baseSourcePath);
  });

  ipcMain.handle('ide:saveForm', async (_e, model: FormModel) => {
    return saveFormModel(model);
  });

  ipcMain.handle('ide:serializeForm', async (_e, model: FormModel) => {
    return serializeFormModel(model);
  });

  ipcMain.handle(
    'ide:loadFormPreviewContext',
    async (_e, formXmlPath: string, baseSourcePath?: string) => {
      return resolveFormPreviewContext(formXmlPath, baseSourcePath);
    }
  );

  ipcMain.handle('ide:saveMetadataAttribute', async (_e, attr: MetadataAttributeProps) => {
    await saveMetadataAttributePropsFull(attr);
    return true;
  });

  ipcMain.handle('ide:saveMetadataTabularSection', async (_e, ts: MetadataTabularSectionProps) => {
    await saveMetadataTabularSectionProps(ts);
    return true;
  });

  ipcMain.handle(
    'ide:loadMetadataFormProps',
    async (
      _e,
      objectXmlPath: string,
      formName: string,
      objectName: string,
      categoryLabel: string,
      isLocked: boolean
    ) => {
      return loadMetadataFormProps(objectXmlPath, formName, objectName, categoryLabel, isLocked);
    }
  );

  ipcMain.handle('ide:saveMetadataFormProps', async (_e, props) => {
    return saveMetadataFormProps(props);
  });

  ipcMain.handle(
    'ide:createMetadataObject',
    async (_e, sourceSet: SourceSetInfo, category: MetadataCategoryKey, customName?: string) => {
      return createMetadataObject(sourceSet, category, customName);
    }
  );

  ipcMain.handle('ide:loadMetadataObjectModel', async (_e, obj: IndexedObject, sourceSet: SourceSetInfo) => {
    return loadMetadataObjectModel(obj, sourceSet);
  });

  ipcMain.handle('ide:saveMetadataObjectModel', async (_e, model: MetadataObjectModel) => {
    return saveMetadataObjectModel(model);
  });

  ipcMain.handle(
    'ide:addMetadataChild',
    async (
      _e,
      objectXmlPath: string,
      kind:
        | 'Attribute'
        | 'Dimension'
        | 'Resource'
        | 'TabularSection'
        | 'EnumValue'
        | 'Form'
        | 'Module'
        | 'Command'
        | 'Template'
        | 'AddressingAttribute',
      options?: {
        tabularSectionName?: string;
        name?: string;
        synonym?: string;
        comment?: string;
        moduleKind?: string;
        formPurpose?: 'object' | 'list' | 'choice' | 'folder' | 'folderChoice' | 'record' | 'arbitrary';
        setAsDefault?: boolean;
        selectedAttributes?: string[];
        selectedTabularSections?: { name: string; columns: string[] }[];
        templateType?: string;
      }
    ) => {
      return addMetadataChild(objectXmlPath, kind, options);
    }
  );

  ipcMain.handle(
    'ide:deleteMetadataChild',
    async (
      _e,
      objectXmlPath: string,
      kind: 'Attribute' | 'Dimension' | 'Resource' | 'TabularSection' | 'EnumValue' | 'Form',
      uuid: string,
      tabularSectionName?: string
    ) => {
      await deleteMetadataChild(objectXmlPath, kind, uuid, tabularSectionName);
      return true;
    }
  );

  ipcMain.handle('ide:deleteMetadataObject', async (_e, sourceSet: SourceSetInfo, obj: IndexedObject) => {
    await deleteMetadataObject(sourceSet, obj);
    return true;
  });

  ipcMain.handle('ide:createExtension', async (_e, params: CreateExtensionParams) => {
    return createExtension(params);
  });

  ipcMain.handle('ide:borrowObjectToExtension', async (_e, params: BorrowObjectParams) => {
    return borrowObjectToExtension(params);
  });

  ipcMain.handle('ide:hasExtensionXml', async (_e, dir: string) => {
    try {
      return (await fs.promises.stat(path.join(dir, 'Configuration.xml'))).isFile();
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw err;
    }
  });
  ipcMain.handle('ide:getLatestMtimeMs', async (_e, dirPath: string): Promise<number> => {
    if (!dirPath || !fs.existsSync(dirPath)) return 0;
    let maxMs = 0;
    const walk = async (cur: string) => {
      let entries: fs.Dirent[];
      try {
        entries = await fs.promises.readdir(cur, { withFileTypes: true });
      } catch {
        return;
      }
      for (const ent of entries) {
        if (ent.name === '.git' || ent.name === 'node_modules') continue;
        if (ent.name.toLowerCase() === 'configdumpinfo.xml') continue;
        const full = path.join(cur, ent.name);
        if (ent.isDirectory()) {
          await walk(full);
        } else if (/\.(bsl|xml)$/i.test(ent.name)) {
          try {
            const st = await fs.promises.stat(full);
            if (st.mtimeMs > maxMs) maxMs = st.mtimeMs;
          } catch {
            // ignore
          }
        }
      }
    };
    await walk(dirPath);
    return maxMs;
  });

  ipcMain.handle('ide:pickExeFile', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Укажите исполняемый файл платформы 1С (1cv8.exe)',
      filters: [{ name: 'Исполняемый файл 1С', extensions: ['exe'] }],
      properties: ['openFile'],
    });
    return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
  });

  ipcMain.handle('ide:pickInfobaseFolder', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Выберите папку файловой информационной базы 1С',
      properties: ['openDirectory'],
    });
    return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
  });

  ipcMain.handle('ide:pickSaveCfeFile', async (_e, defaultName?: string) => {
    const res = await dialog.showSaveDialog({
      title: 'Куда выгружать файл расширения (.cfe)',
      defaultPath: defaultName ? `${defaultName}.cfe` : 'extension.cfe',
      filters: [{ name: 'Расширение 1С (.cfe)', extensions: ['cfe'] }],
    });
    return res.canceled || !res.filePath ? null : res.filePath;
  });

  ipcMain.handle('ide:exportCfe', async (_e, settings: OneCSettings) => {
    return exportExtensionToCfe(settings);
  });

  ipcMain.handle(
    'ide:launchOneC',
    async (
      _e,
      settings: OneCSettings,
      mode: 'enterprise' | 'debug' | 'designer',
      changedExtensions?: DirtyLoadTarget[]
    ) => {
      return launchOneCEnterprise(settings, mode, changedExtensions, loadProgressFor(_e));
    }
  );

  ipcMain.handle(
    'ide:collectPartialLoadPlan',
    async (
      _e,
      rootPath: string,
      sourceSets: SourceSetInfo[],
      trackedFilesBySource?: Record<string, string[]>
    ) => {
      return collectPartialLoadPlan(rootPath, sourceSets, trackedFilesBySource);
    }
  );

  ipcMain.handle(
    'ide:loadPartialFilesToDb',
    async (_e, settings: OneCSettings, targets: DirtyLoadTarget[]) => {
      return loadPartialFilesToDb(settings, targets, loadProgressFor(_e));
    }
  );

  ipcMain.handle('ide:lintBslFolder', async (_e, folderPath: string) => {
    return lintBslFolder(folderPath);
  });

  ipcMain.handle('ide:checkBslContent', async (_e, filePath: string, relativePath: string, content: string, hasBom: boolean) => {
    return checkBslContent(filePath, relativePath, content, hasBom);
  });

  ipcMain.handle('ide:discoverLocalExtensions', async (_e, rootPath: string, excludedDirs?: string[]) => {
    return discoverLocalExtensions(rootPath, excludedDirs);
  });

  ipcMain.handle('ide:listInfobaseExtensions', async (_e, settings: OneCSettings) => {
    return listInfobaseExtensions(settings);
  });

  ipcMain.handle(
    'ide:runMainConfigAction',
    async (_e, settings: OneCSettings, action: MainConfigActionKind, dirPath?: string) => {
      return runMainConfigAction(settings, action, dirPath);
    }
  );

  ipcMain.handle(
    'ide:runExtensionAction',
    async (
      _e,
      settings: OneCSettings,
      action: ExtensionActionKind,
      payload: { extensionName: string; filePath?: string; dirPath?: string }
    ) => {
      return runExtensionAction(settings, action, payload);
    }
  );

  ipcMain.handle(
    'ide:importCfeToProject',
    async (_e, settings: OneCSettings, cfeFilePath: string, targetParentDir: string) => {
      return importCfeToProject(settings, cfeFilePath, targetParentDir);
    }
  );

  ipcMain.handle('ide:pickExternalFile', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Выберите внешнюю обработку или отчёт 1С (.epf / .erf)',
      filters: [
        { name: 'Внешние обработки и отчёты 1С', extensions: ['epf', 'erf'] },
        { name: 'Внешняя обработка (*.epf)', extensions: ['epf'] },
        { name: 'Внешний отчёт (*.erf)', extensions: ['erf'] },
      ],
      properties: ['openFile'],
    });
    return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
  });

  ipcMain.handle('ide:pickExternalSavePath', async (_e, defaultPath?: string, kind?: 'epf' | 'erf') => {
    const ext = kind === 'erf' ? 'erf' : 'epf';
    const res = await dialog.showSaveDialog({
      title: ext === 'erf' ? 'Сохранить внешний отчёт (.erf)' : 'Сохранить внешнюю обработку (.epf)',
      defaultPath: defaultPath || `Обработка.${ext}`,
      filters: [
        ext === 'erf'
          ? { name: 'Внешний отчёт 1С (*.erf)', extensions: ['erf'] }
          : { name: 'Внешняя обработка 1С (*.epf)', extensions: ['epf'] },
      ],
    });
    return res.canceled || !res.filePath ? null : res.filePath;
  });

  ipcMain.handle(
    'ide:unpackExternalEpfErf',
    async (_e, settings: OneCSettings, binaryFilePath: string, targetParentDir?: string) => {
      return unpackExternalEpfErf(settings, binaryFilePath, targetParentDir);
    }
  );

  ipcMain.handle(
    'ide:packExternalEpfErf',
    async (_e, settings: OneCSettings, sourceXmlPath: string, targetBinaryPath: string) => {
      return packExternalEpfErf(settings, sourceXmlPath, targetBinaryPath);
    }
  );

  ipcMain.handle('ide:pickOpenCfeFile', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Выберите файл расширения (.cfe)',
      filters: [{ name: 'Расширение 1С (.cfe)', extensions: ['cfe'] }],
      properties: ['openFile'],
    });
    return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
  });

  ipcMain.handle('ide:pickDirectory', async (_e, title?: string) => {
    const res = await dialog.showOpenDialog({
      title: title || 'Выберите папку',
      properties: ['openDirectory'],
    });
    return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
  });

  ipcMain.handle('ide:getAppVersion', () => {
    return getAppVersion();
  });

  ipcMain.handle('ide:listAppReleases', async () => {
    return listAppReleases();
  });

  ipcMain.handle('ide:checkForAppUpdate', async () => {
    return checkForAppUpdate();
  });

  ipcMain.handle('ide:setProxySettings', async (_e, proxy?: Partial<ProxySettings> | null) => {
    return applyProxySettings(proxy, true);
  });

  ipcMain.handle('ide:testProxyConnection', async (_e, proxy?: Partial<ProxySettings> | null) => {
    return testProxyConnection(proxy);
  });

  ipcMain.handle('ide:downloadAndInstallUpdate', async (_e, downloadUrl: string, assetName: string) => {
    return downloadAndInstallUpdate(downloadUrl, assetName, (progress) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('ide:updateProgress', progress);
      }
    });
  });

  ipcMain.handle('ide:openExternalUrl', async (_e, url: string) => {
    openExternalUrl(url);
    return true;
  });

  ipcMain.handle('ide:appendLog', async (_e, level: 'info' | 'warn' | 'error', message: string) => {
    const mapped = level === 'error' ? 'ERROR' : level === 'warn' ? 'WARN' : 'INFO';
    writeAppLog(mapped, 'UI', message);
    return true;
  });

  ipcMain.handle('ide:openLogsFolder', async () => {
    const logPath = getLogFilePath();
    if (!fs.existsSync(logPath)) {
      writeAppLog('INFO', 'APP', `Nexo BSL v${getAppVersion()} — журнал создан`);
    }
    shell.showItemInFolder(logPath);
    return logPath;
  });

  ipcMain.handle('ide:exportLogFile', async (_e, contextSnapshot?: Record<string, unknown>) => {
    const logPath = getLogFilePath();
    if (!fs.existsSync(logPath)) {
      writeAppLog('INFO', 'APP', `Nexo BSL v${getAppVersion()} — журнал создан`);
    }
    const stamp = new Date().toISOString().slice(0, 10);
    const res = await dialog.showSaveDialog({
      title: 'Сохранить диагностический лог Nexo BSL',
      defaultPath: `nexo-bsl-log-${stamp}.txt`,
      filters: [
        { name: 'Текстовый лог', extensions: ['txt', 'log'] },
        { name: 'Все файлы', extensions: ['*'] },
      ],
    });
    if (res.canceled || !res.filePath) return null;
    const header = buildDiagnosticHeader(getAppVersion(), contextSnapshot);
    const body = await fs.promises.readFile(logPath, 'utf8').catch(() => '');
    await fs.promises.writeFile(res.filePath, header + body, 'utf8');
    return res.filePath;
  });

  ipcMain.handle('ide:setTitleBarTheme', async (_e, mode: 'light' | 'dark') => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setTitleBarOverlay(
        mode === 'light'
          ? { color: '#f0efe9', symbolColor: '#1f1f1f', height: 30 }
          : { color: '#1e2025', symbolColor: '#c8cdd5', height: 30 }
      );
    }
  });

  ipcMain.handle('ide:setWindowMode', async (_e, mode: 'launcher' | 'editor') => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mode === 'launcher') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      mainWindow.setMinimumSize(560, 380);
      mainWindow.setSize(680, 480);
      mainWindow.center();
    } else {
      mainWindow.setMinimumSize(900, 560);
      const [w, h] = mainWindow.getSize();
      if (w < 960 || h < 600) {
        mainWindow.setSize(1260, 760);
        mainWindow.center();
      }
    }
  });

  // Keep the grip responsive even when the renderer is busy laying out a form.
  let finishResize: ((commit: boolean) => void) | undefined;
  ipcMain.on('ide:beginWindowResize', (event) => {
    const win = mainWindow;
    if (!win || win.isDestroyed() || win.webContents !== event.sender || win.isMaximized()) return;
    finishResize?.(false);
    const start = screen.getCursorScreenPoint();
    const [width, height] = win.getSize();
    const [minWidth, minHeight] = win.getMinimumSize();
    let lastWidth = width;
    let lastHeight = height;
    const update = () => {
      if (win.isDestroyed() || win.isMaximized()) return cancel();
      const point = screen.getCursorScreenPoint();
      const w = Math.max(minWidth, width + point.x - start.x);
      const h = Math.max(minHeight, height + point.y - start.y);
      if (w === lastWidth && h === lastHeight) return;
      lastWidth = w;
      lastHeight = h;
      win.setSize(w, h);
    };
    const timer = setInterval(update, 8);
    const cancel = () => finishResize?.(false);
    finishResize = (commit) => {
      finishResize = undefined;
      clearInterval(timer);
      win.off('blur', cancel);
      win.off('closed', cancel);
      event.sender.off('did-start-loading', cancel);
      event.sender.off('render-process-gone', cancel);
      if (commit) update();
    };
    win.once('blur', cancel);
    win.once('closed', cancel);
    event.sender.once('did-start-loading', cancel);
    event.sender.once('render-process-gone', cancel);
  });
  ipcMain.on('ide:endWindowResize', (event) => {
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents === event.sender) {
      finishResize?.(true);
    }
  });

  ipcMain.handle('ide:gitSwitchBranch', async (_e, root: string, name: string, create: boolean) => {
    const result = await withSuppressedWatcher(() => gitSwitchBranch(root, name, create));
    if (result.ok && !create) invalidateSymbolCache(root);
    return result;
  });
  ipcMain.handle('ide:gitGetStatus', async (_e, rootPath: string) => gitGetStatus(rootPath));
  ipcMain.handle('ide:gitInit', async (_e, rootPath: string) => gitInitRepo(rootPath));
  ipcMain.handle('ide:gitStageFile', async (_e, rootPath: string, relPath: string) => gitStageFile(rootPath, relPath));
  ipcMain.handle('ide:gitUnstageFile', async (_e, rootPath: string, relPath: string) => gitUnstageFile(rootPath, relPath));
  ipcMain.handle(
    'ide:gitDiscardFile',
    async (_e, rootPath: string, relPath: string, isUntracked: boolean, isStaged?: boolean) =>
      withSuppressedWatcher(() => gitDiscardFile(rootPath, relPath, isUntracked, Boolean(isStaged)))
  );
  ipcMain.handle('ide:gitDiscardAll', async (_e, rootPath: string) =>
    withSuppressedWatcher(() => gitDiscardAll(rootPath))
  );
  ipcMain.handle('ide:gitStashPush', async (_e, rootPath: string, customName?: string) =>
    withSuppressedWatcher(() => gitStashPush(rootPath, customName))
  );
  ipcMain.handle('ide:gitStashApply', async (_e, rootPath: string, stashRef: string, pop?: boolean) =>
    withSuppressedWatcher(() => gitStashApply(rootPath, stashRef, Boolean(pop)))
  );
  ipcMain.handle('ide:gitStashDrop', async (_e, rootPath: string, stashRef: string) =>
    gitStashDrop(rootPath, stashRef)
  );
  ipcMain.handle('ide:gitFetch', async (_e, rootPath: string, prune?: boolean) =>
    gitFetch(rootPath, Boolean(prune))
  );
  ipcMain.handle('ide:gitPull', async (_e, rootPath: string, rebase?: boolean) => {
    const result = await withSuppressedWatcher(() => gitPull(rootPath, Boolean(rebase)));
    if (result.ok) invalidateSymbolCache(rootPath);
    return result;
  });
  ipcMain.handle(
    'ide:gitPush',
    async (_e, rootPath: string, forceMode?: 'none' | 'force' | 'force-with-lease') =>
      gitPush(rootPath, forceMode ?? 'none')
  );
  ipcMain.handle('ide:gitSetRemote', async (_e, rootPath: string, url: string) =>
    gitSetRemote(rootPath, url)
  );
  ipcMain.handle(
    'ide:gitSaveCredentials',
    async (_e, rootPath: string, remoteUrl: string, username: string, password: string) =>
      gitSaveCredentials(rootPath, remoteUrl, username, password)
  );
  ipcMain.handle('ide:gitEraseCredentials', async (_e, rootPath: string, remoteUrl: string) =>
    gitEraseCredentials(rootPath, remoteUrl)
  );
  ipcMain.handle('ide:gitGetAccount', async (_e, rootPath?: string | null, preferredHost?: string) =>
    gitGetAccount(rootPath, preferredHost)
  );
  ipcMain.handle(
    'ide:gitSaveAccount',
    async (
      _e,
      rootPath: string | null,
      payload: { userName?: string; userEmail?: string; host?: string; login?: string; token?: string }
    ) => gitSaveAccount(rootPath, payload)
  );
  ipcMain.handle('ide:gitSignOutAccount', async (_e, rootPath: string | null, host: string) =>
    gitSignOutAccount(rootPath, host)
  );
  ipcMain.handle('ide:gitGetMetadataXmlChildDiff', async (_e, rootPath: string, xmlAbsPath: string) =>
    gitGetMetadataXmlChildDiff(rootPath, xmlAbsPath)
  );
  ipcMain.handle('ide:openTerminalInFolder', async (_e, folderPath: string, shell?: string) => openGitConsole(folderPath, shell));
  ipcMain.handle('ide:gitCommit', async (_e, rootPath: string, message: string, stageAll?: boolean) =>
    gitCommitChanges(rootPath, message, Boolean(stageAll))
  );
  ipcMain.handle('ide:gitGetWorkingDiff', async (_e, rootPath: string, relPath: string, mode?: 'staged' | 'unstaged') =>
    gitGetWorkingDiff(rootPath, relPath, mode)
  );
  ipcMain.handle('ide:gitGetCommitFiles', async (_e, rootPath: string, hash: string) =>
    gitGetCommitFiles(rootPath, hash)
  );
  ipcMain.handle('ide:gitGetCommitFileDiff', async (_e, rootPath: string, hash: string, relPath: string) =>
    gitGetCommitFileDiff(rootPath, hash, relPath)
  );
  ipcMain.handle('ide:gitRestoreFileFromCommit', async (_e, rootPath: string, hash: string, relPath: string) =>
    withSuppressedWatcher(() => gitRestoreFileFromCommit(rootPath, hash, relPath))
  );

  // --- Debugger (1C HTTP RDBG / dbgs) ---
  ipcMain.handle('ide:debugGetState', () => debugSession.getState());
  ipcMain.handle('ide:debugSetSourceSets', (_e, sourceSets: SourceSetInfo[]) => {
    debugSession.setSourceSets(sourceSets);
    return true;
  });
  ipcMain.handle(
    'ide:debugStart',
    async (
      _e,
      payload: {
        settings: OneCSettings;
        breakpoints: DebugBreakpoint[];
        launchClient: boolean;
        breakOnError?: DebugBreakOnErrorSettings;
        changedExtensions?: DirtyLoadTarget[];
      }
    ) => {
      let loadedExtensions: string[] = [];
      let extLog: string | undefined;
      if (payload.launchClient && payload.settings.autoLoadToDbBeforeRun) {
        const loadRes = await loadDirtyExtensionsBeforeDebug(payload.settings, payload.changedExtensions, loadProgressFor(_e));
        if (!loadRes.ok) {
          return { ok: false, message: loadRes.message, log: loadRes.log };
        }
        loadedExtensions = loadRes.loadedNames;
        extLog = loadRes.log;
        if (loadedExtensions.length) loadProgressFor(_e)('Запуск отладки…');
      }
      const res = await debugSession.startSession({
        settings: payload.settings,
        breakpoints: payload.breakpoints,
        launchClient: payload.launchClient,
        breakOnError: payload.breakOnError,
      });
      return {
        ...res,
        loadedExtensions,
        log: extLog,
      };
    }
  );
  ipcMain.handle('ide:debugStop', async () => {
    await debugSession.stopSession();
    return true;
  });
  ipcMain.handle('ide:debugUpdateBreakpoints', async (_e, breakpoints: DebugBreakpoint[]) =>
    debugSession.updateBreakpoints(breakpoints)
  );
  ipcMain.handle('ide:debugStep', async (_e, action: RdbgStepAction, targetId?: string) => {
    await debugSession.step(action, targetId);
    return true;
  });
  ipcMain.handle('ide:debugPause', async () => {
    await debugSession.pause();
    return true;
  });
  ipcMain.handle('ide:debugRunToCursor', async (_e, filePath: string, line: number, targetId?: string) => {
    await debugSession.runToCursor(filePath, line, targetId);
    return true;
  });
  ipcMain.handle('ide:debugSetBreakOnError', async (_e, settings: DebugBreakOnErrorSettings) =>
    debugSession.setBreakOnError(settings)
  );
  ipcMain.handle('ide:debugSetAutoAttach', async (_e, types: string[]) =>
    debugSession.setAutoAttachTypes(types)
  );
  ipcMain.handle('ide:debugAttachTarget', async (_e, targetId: string, attach: boolean) => {
    await debugSession.attachTarget(targetId, attach);
    return true;
  });
  ipcMain.handle('ide:debugTerminateTarget', async (_e, targetId: string) => {
    await debugSession.terminateTarget(targetId);
    return true;
  });
  ipcMain.handle('ide:debugSelectFrame', (_e, targetId: string, frameLevel: number) => {
    debugSession.selectFrame(targetId, frameLevel);
    return true;
  });
  ipcMain.handle('ide:debugEvalLocals', async (_e, targetId?: string, stackLevel?: number) =>
    debugSession.evalLocalVariables(targetId, stackLevel)
  );
  ipcMain.handle(
    'ide:debugEvalExpr',
    async (
      _e,
      params: {
        pathSteps: DebugCalcPathStep[];
        targetId?: string;
        stackLevel?: number;
        interfaces?: ('context' | 'collection' | 'enum')[];
      }
    ) => debugSession.evalExpression(params)
  );
  ipcMain.handle(
    'ide:debugModifyVariable',
    async (
      _e,
      params: {
        pathSteps: DebugCalcPathStep[];
        valueExpression: string;
        targetId?: string;
        stackLevel?: number;
      }
    ) => debugSession.modifyVariable(params)
  );

  // --- Built-in MCP Server ---
  ipcMain.handle('ide:mcpGetStatus', () => mcpServer.getStatus());
  ipcMain.handle('ide:mcpGetSettings', () => mcpServer.getSettings());
  ipcMain.handle('ide:mcpUpdateSettings', async (_e, next?: Partial<McpSettings> | null) =>
    mcpServer.applySettings(next, true)
  );
  ipcMain.handle('ide:mcpTestServer', async () => {
    const status = mcpServer.getStatus();
    if (!status.running) {
      return {
        ok: false,
        message: status.error || 'MCP-сервер остановлен. Включите его в настройках.',
      };
    }
    const t0 = Date.now();
    try {
      const resp = await mcpServer.handleJsonRpc({
        jsonrpc: '2.0',
        id: 'self-test',
        method: 'tools/list',
        params: {},
      });
      const tools = ((resp?.result as { tools?: unknown[] } | undefined)?.tools ?? []).length;
      const latencyMs = Date.now() - t0;
      return {
        ok: true,
        toolCount: tools,
        latencyMs,
        message: `MCP работает (${status.url}): инструментов — ${tools} (${latencyMs} мс)`,
      };
    } catch (err) {
      return {
        ok: false,
        message: `Ошибка проверки MCP: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  });
  ipcMain.on('ide:mcpSyncUiSnapshot', (_e, snapshot: McpUiSnapshot) => {
    if (snapshot && typeof snapshot === 'object') {
      latestMcpUiSnapshot = snapshot;
    }
  });
  ipcMain.on('ide:mcpSendUiResult', (_e, result: McpUiCommandResult) => {
    if (!result?.requestId) return;
    const pending = pendingMcpUiRequests.get(result.requestId);
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingMcpUiRequests.delete(result.requestId);
    pending.resolve(result);
  });
}
