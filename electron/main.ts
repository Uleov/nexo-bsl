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
import { checkBslContent, lintBslFolder } from './bslLinter';
import { buildDiagnosticHeader, getLogFilePath, writeAppLog } from './logger';
import {
  checkForAppUpdate,
  downloadAndInstallUpdate,
  getAppVersion,
  listAppReleases,
  openExternalUrl,
} from './updater';
import {
  gitCommitChanges,
  gitDiscardAll,
  gitDiscardFile,
  gitGetCommitFileDiff,
  gitGetCommitFiles,
  gitGetStatus,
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
  MetadataAttributeProps,
  MetadataCategoryKey,
  MetadataObjectModel,
  MetadataTabularSectionProps,
  OneCSettings,
  SourceSetInfo,
} from './types';

let mainWindow: BrowserWindow | null = null;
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
const activeWatchers = new Map<string, fs.FSWatcher>();
const watchDebounceTimers = new Map<string, NodeJS.Timeout>();
const watchFileSignatures = new Map<string, string>();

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

app.whenReady().then(() => {
  setSymbolCacheDir(path.join(app.getPath('userData'), 'symbol-cache'));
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
    void debugSession.stopSession().finally(() => {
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
    const result = await gitSwitchBranch(root, name, create);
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
      gitDiscardFile(rootPath, relPath, isUntracked, Boolean(isStaged))
  );
  ipcMain.handle('ide:gitDiscardAll', async (_e, rootPath: string) => gitDiscardAll(rootPath));
  ipcMain.handle('ide:openTerminalInFolder', async (_e, folderPath: string) => openGitConsole(folderPath));
  ipcMain.handle('ide:gitCommit', async (_e, rootPath: string, message: string, stageAll?: boolean) =>
    gitCommitChanges(rootPath, message, Boolean(stageAll))
  );
  ipcMain.handle('ide:gitGetWorkingDiff', async (_e, rootPath: string, relPath: string) =>
    gitGetWorkingDiff(rootPath, relPath)
  );
  ipcMain.handle('ide:gitGetCommitFiles', async (_e, rootPath: string, hash: string) =>
    gitGetCommitFiles(rootPath, hash)
  );
  ipcMain.handle('ide:gitGetCommitFileDiff', async (_e, rootPath: string, hash: string, relPath: string) =>
    gitGetCommitFileDiff(rootPath, hash, relPath)
  );
  ipcMain.handle('ide:gitRestoreFileFromCommit', async (_e, rootPath: string, hash: string, relPath: string) =>
    gitRestoreFileFromCommit(rootPath, hash, relPath)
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
}
