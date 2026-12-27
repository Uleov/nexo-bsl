import { contextBridge, ipcRenderer, webUtils } from 'electron';
import {
  DebugBreakOnErrorSettings,
  DebugBreakpoint,
  DebugCalcPathStep,
  DebugLogEvent,
  DebugSessionState,
  DebugStackFrame,
  FormModel,
  IndexedObject,
  McpServerStatus,
  McpSettings,
  McpUiCommand,
  McpUiCommandResult,
  McpUiSnapshot,
  MetadataAttributeProps,
  MetadataCategoryKey,
  MetadataFormProps,
  MetadataObjectModel,
  MetadataTabularSectionProps,
  OneCSettings,
  ProxySettings,
  SourceSetInfo,
} from './types';
import { ExtensionActionKind, MainConfigActionKind } from './oneCRunner';

export const ideApi = {
  pickProjectFolder: (): Promise<string | null> => ipcRenderer.invoke('ide:pickProjectFolder'),
  getDefaultProjectPath: (): Promise<string | null> => ipcRenderer.invoke('ide:getDefaultProjectPath'),
  openProject: (rootPath: string, excludedDirs?: string[]) =>
    ipcRenderer.invoke('ide:openProject', rootPath, excludedDirs),
  indexSourceSet: (sourceSet: SourceSetInfo) => ipcRenderer.invoke('ide:indexSourceSet', sourceSet),
  loadObjectDetails: (obj: IndexedObject) => ipcRenderer.invoke('ide:loadObjectDetails', obj),
  readFile: (filePath: string) => ipcRenderer.invoke('ide:readFile', filePath),
  writeFile: (filePath: string, content: string, addBom?: boolean) =>
    ipcRenderer.invoke('ide:writeFile', filePath, content, addBom),
  searchCode: (rootPath: string, query: string) => ipcRenderer.invoke('ide:searchCode', rootPath, query),
  searchProjectSymbols: (rootPath: string, query: string) =>
    ipcRenderer.invoke('ide:searchProjectSymbols', rootPath, query),
  loadForm: (formXmlPath: string, modulePath: string, baseSourcePath?: string) =>
    ipcRenderer.invoke('ide:loadForm', formXmlPath, modulePath, baseSourcePath),
  saveForm: (model: FormModel) => ipcRenderer.invoke('ide:saveForm', model),
  serializeForm: (model: FormModel) => ipcRenderer.invoke('ide:serializeForm', model),
  loadFormPreviewContext: (formXmlPath: string, baseSourcePath?: string) =>
    ipcRenderer.invoke('ide:loadFormPreviewContext', formXmlPath, baseSourcePath),
  saveMetadataAttribute: (attr: MetadataAttributeProps) =>
    ipcRenderer.invoke('ide:saveMetadataAttribute', attr),
  saveMetadataTabularSection: (ts: MetadataTabularSectionProps) =>
    ipcRenderer.invoke('ide:saveMetadataTabularSection', ts),
  loadMetadataFormProps: (
    objectXmlPath: string,
    formName: string,
    objectName: string,
    categoryLabel: string,
    isLocked: boolean
  ) => ipcRenderer.invoke('ide:loadMetadataFormProps', objectXmlPath, formName, objectName, categoryLabel, isLocked),
  saveMetadataFormProps: (props: MetadataFormProps) =>
    ipcRenderer.invoke('ide:saveMetadataFormProps', props),
  createMetadataObject: (sourceSet: SourceSetInfo, category: MetadataCategoryKey, customName?: string) =>
    ipcRenderer.invoke('ide:createMetadataObject', sourceSet, category, customName),
  loadMetadataObjectModel: (obj: IndexedObject, sourceSet: SourceSetInfo) =>
    ipcRenderer.invoke('ide:loadMetadataObjectModel', obj, sourceSet),
  saveMetadataObjectModel: (model: MetadataObjectModel) =>
    ipcRenderer.invoke('ide:saveMetadataObjectModel', model),
  addMetadataChild: (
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
  ) => ipcRenderer.invoke('ide:addMetadataChild', objectXmlPath, kind, options),
  deleteMetadataChild: (
    objectXmlPath: string,
    kind: 'Attribute' | 'Dimension' | 'Resource' | 'TabularSection' | 'EnumValue' | 'Form',
    uuid: string,
    tabularSectionName?: string
  ) => ipcRenderer.invoke('ide:deleteMetadataChild', objectXmlPath, kind, uuid, tabularSectionName),
  deleteMetadataObject: (sourceSet: SourceSetInfo, obj: IndexedObject) =>
    ipcRenderer.invoke('ide:deleteMetadataObject', sourceSet, obj),
  pickExeFile: (): Promise<string | null> => ipcRenderer.invoke('ide:pickExeFile'),
  pickInfobaseFolder: (): Promise<string | null> => ipcRenderer.invoke('ide:pickInfobaseFolder'),
  pickSaveCfeFile: (defaultName?: string): Promise<string | null> =>
    ipcRenderer.invoke('ide:pickSaveCfeFile', defaultName),
  pickOpenCfeFile: (): Promise<string | null> => ipcRenderer.invoke('ide:pickOpenCfeFile'),
  pickDirectory: (title?: string): Promise<string | null> => ipcRenderer.invoke('ide:pickDirectory', title),
  setTitleBarTheme: (mode: 'light' | 'dark'): Promise<void> =>
    ipcRenderer.invoke('ide:setTitleBarTheme', mode),
  setWindowMode: (mode: 'launcher' | 'editor'): Promise<void> =>
    ipcRenderer.invoke('ide:setWindowMode', mode),
  beginWindowResize: () => ipcRenderer.send('ide:beginWindowResize'),
  endWindowResize: () => ipcRenderer.send('ide:endWindowResize'),
  exportCfe: (settings: OneCSettings) => ipcRenderer.invoke('ide:exportCfe', settings),
  launchOneC: (
    settings: OneCSettings,
    mode: 'enterprise' | 'debug' | 'designer',
    changedExtensions?: { name: string; sourcePath: string; isExtension?: boolean; files?: string[] }[]
  ) => ipcRenderer.invoke('ide:launchOneC', settings, mode, changedExtensions),
  collectPartialLoadPlan: (
    rootPath: string,
    sourceSets: SourceSetInfo[],
    trackedFilesBySource?: Record<string, string[]>
  ) => ipcRenderer.invoke('ide:collectPartialLoadPlan', rootPath, sourceSets, trackedFilesBySource),
  loadPartialFilesToDb: (
    settings: OneCSettings,
    targets: { name: string; sourcePath: string; isExtension?: boolean; files?: string[] }[]
  ) => ipcRenderer.invoke('ide:loadPartialFilesToDb', settings, targets),
  lintBslFolder: (folderPath: string) => ipcRenderer.invoke('ide:lintBslFolder', folderPath),
  checkBslContent: (filePath: string, relativePath: string, content: string, hasBom: boolean) =>
    ipcRenderer.invoke('ide:checkBslContent', filePath, relativePath, content, hasBom),
  discoverLocalExtensions: (rootPath: string, excludedDirs?: string[]) =>
    ipcRenderer.invoke('ide:discoverLocalExtensions', rootPath, excludedDirs),
  hasExtensionXml: (dir: string) => ipcRenderer.invoke('ide:hasExtensionXml', dir),
  getLatestMtimeMs: (dirPath: string): Promise<number> => ipcRenderer.invoke('ide:getLatestMtimeMs', dirPath),
  createExtension: (params: {
    parentDir: string;
    folderName: string;
    name: string;
    synonym?: string;
    namePrefix: string;
    purpose: 'Customization' | 'AddOn' | 'Patch';
    mainConfigAbsPath?: string;
  }) => ipcRenderer.invoke('ide:createExtension', params),
  borrowObjectToExtension: (params: {
    sourceObj: IndexedObject;
    targetExtAbsPath: string;
    targetExtName: string;
    formName?: string;
    child?: {
      kind:
        | 'Attribute'
        | 'Dimension'
        | 'Resource'
        | 'TabularSection'
        | 'TabularSectionAttribute'
        | 'EnumValue'
        | 'Command'
        | 'Template';
      name: string;
      tabularSectionName?: string;
    };
  }) => ipcRenderer.invoke('ide:borrowObjectToExtension', params),
  listInfobaseExtensions: (settings: OneCSettings) => ipcRenderer.invoke('ide:listInfobaseExtensions', settings),
  runMainConfigAction: (
    settings: OneCSettings,
    action: MainConfigActionKind,
    dirPath?: string
  ) => ipcRenderer.invoke('ide:runMainConfigAction', settings, action, dirPath),
  runExtensionAction: (
    settings: OneCSettings,
    action: ExtensionActionKind,
    payload: { extensionName: string; filePath?: string; dirPath?: string }
  ) => ipcRenderer.invoke('ide:runExtensionAction', settings, action, payload),
  importCfeToProject: (settings: OneCSettings, cfeFilePath: string, targetParentDir: string) =>
    ipcRenderer.invoke('ide:importCfeToProject', settings, cfeFilePath, targetParentDir),
  pickExternalFile: () => ipcRenderer.invoke('ide:pickExternalFile'),
  pickExternalSavePath: (defaultPath?: string, kind?: 'epf' | 'erf') =>
    ipcRenderer.invoke('ide:pickExternalSavePath', defaultPath, kind),
  unpackExternalEpfErf: (settings: OneCSettings, binaryFilePath: string, targetParentDir?: string) =>
    ipcRenderer.invoke('ide:unpackExternalEpfErf', settings, binaryFilePath, targetParentDir),
  packExternalEpfErf: (settings: OneCSettings, sourceXmlPath: string, targetBinaryPath: string) =>
    ipcRenderer.invoke('ide:packExternalEpfErf', settings, sourceXmlPath, targetBinaryPath),
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  gitSwitchBranch: (root: string, name: string, create: boolean) =>
    ipcRenderer.invoke('ide:gitSwitchBranch', root, name, create),
  gitGetStatus: (rootPath: string) => ipcRenderer.invoke('ide:gitGetStatus', rootPath),
  gitInit: (rootPath: string) => ipcRenderer.invoke('ide:gitInit', rootPath),
  gitStageFile: (rootPath: string, relPath: string) => ipcRenderer.invoke('ide:gitStageFile', rootPath, relPath),
  gitUnstageFile: (rootPath: string, relPath: string) => ipcRenderer.invoke('ide:gitUnstageFile', rootPath, relPath),
  gitDiscardFile: (rootPath: string, relPath: string, isUntracked: boolean, isStaged?: boolean) =>
    ipcRenderer.invoke('ide:gitDiscardFile', rootPath, relPath, isUntracked, isStaged),
  gitDiscardAll: (rootPath: string) => ipcRenderer.invoke('ide:gitDiscardAll', rootPath),
  gitStashPush: (rootPath: string, customName?: string) =>
    ipcRenderer.invoke('ide:gitStashPush', rootPath, customName),
  gitStashApply: (rootPath: string, stashRef: string, pop?: boolean) =>
    ipcRenderer.invoke('ide:gitStashApply', rootPath, stashRef, pop),
  gitStashDrop: (rootPath: string, stashRef: string) =>
    ipcRenderer.invoke('ide:gitStashDrop', rootPath, stashRef),
  gitFetch: (rootPath: string, prune?: boolean) =>
    ipcRenderer.invoke('ide:gitFetch', rootPath, prune),
  gitPull: (rootPath: string, rebase?: boolean) =>
    ipcRenderer.invoke('ide:gitPull', rootPath, rebase),
  gitPush: (rootPath: string, forceMode?: 'none' | 'force' | 'force-with-lease') =>
    ipcRenderer.invoke('ide:gitPush', rootPath, forceMode),
  gitSetRemote: (rootPath: string, url: string) =>
    ipcRenderer.invoke('ide:gitSetRemote', rootPath, url),
  gitSaveCredentials: (rootPath: string, remoteUrl: string, username: string, password: string) =>
    ipcRenderer.invoke('ide:gitSaveCredentials', rootPath, remoteUrl, username, password),
  gitEraseCredentials: (rootPath: string, remoteUrl: string) =>
    ipcRenderer.invoke('ide:gitEraseCredentials', rootPath, remoteUrl),
  gitGetAccount: (rootPath?: string | null, preferredHost?: string) =>
    ipcRenderer.invoke('ide:gitGetAccount', rootPath, preferredHost),
  gitSaveAccount: (
    rootPath: string | null,
    payload: { userName?: string; userEmail?: string; host?: string; login?: string; token?: string }
  ) => ipcRenderer.invoke('ide:gitSaveAccount', rootPath, payload),
  gitSignOutAccount: (rootPath: string | null, host: string) =>
    ipcRenderer.invoke('ide:gitSignOutAccount', rootPath, host),
  gitGetMetadataXmlChildDiff: (rootPath: string, xmlAbsPath: string) =>
    ipcRenderer.invoke('ide:gitGetMetadataXmlChildDiff', rootPath, xmlAbsPath),
  openTerminalInFolder: (folderPath: string, shell?: string) => ipcRenderer.invoke('ide:openTerminalInFolder', folderPath, shell),
  gitCommit: (rootPath: string, message: string, stageAll?: boolean) =>
    ipcRenderer.invoke('ide:gitCommit', rootPath, message, stageAll),
  gitGetWorkingDiff: (rootPath: string, relPath: string, mode?: 'staged' | 'unstaged') =>
    ipcRenderer.invoke('ide:gitGetWorkingDiff', rootPath, relPath, mode),
  gitGetCommitFiles: (rootPath: string, hash: string) => ipcRenderer.invoke('ide:gitGetCommitFiles', rootPath, hash),
  gitGetCommitFileDiff: (rootPath: string, hash: string, relPath: string) =>
    ipcRenderer.invoke('ide:gitGetCommitFileDiff', rootPath, hash, relPath),
  gitRestoreFileFromCommit: (rootPath: string, hash: string, relPath: string) =>
    ipcRenderer.invoke('ide:gitRestoreFileFromCommit', rootPath, hash, relPath),
  getAppVersion: () => ipcRenderer.invoke('ide:getAppVersion'),
  listAppReleases: () => ipcRenderer.invoke('ide:listAppReleases'),
  checkForAppUpdate: () => ipcRenderer.invoke('ide:checkForAppUpdate'),
  setProxySettings: (proxy?: Partial<ProxySettings> | null) =>
    ipcRenderer.invoke('ide:setProxySettings', proxy),
  testProxyConnection: (proxy?: Partial<ProxySettings> | null) =>
    ipcRenderer.invoke('ide:testProxyConnection', proxy),
  downloadAndInstallUpdate: (downloadUrl: string, assetName: string) =>
    ipcRenderer.invoke('ide:downloadAndInstallUpdate', downloadUrl, assetName),
  openExternalUrl: (url: string) => ipcRenderer.invoke('ide:openExternalUrl', url),
  appendLog: (level: 'info' | 'warn' | 'error', message: string) =>
    ipcRenderer.invoke('ide:appendLog', level, message),
  openLogsFolder: () => ipcRenderer.invoke('ide:openLogsFolder'),
  exportLogFile: (contextSnapshot?: Record<string, unknown>) =>
    ipcRenderer.invoke('ide:exportLogFile', contextSnapshot),
  onUpdateProgress: (
    cb: (payload: { percent: number; receivedBytes: number; totalBytes: number }) => void
  ) => {
    const listener = (
      _e: Electron.IpcRendererEvent,
      payload: { percent: number; receivedBytes: number; totalBytes: number }
    ) => cb(payload);
    ipcRenderer.on('ide:updateProgress', listener);
    return () => {
      ipcRenderer.removeListener('ide:updateProgress', listener);
    };
  },
  onFileChanged: (cb: (payload: { filePath: string; eventType: string }) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, payload: { filePath: string; eventType: string }) =>
      cb(payload);
    ipcRenderer.on('ide:fileChanged', listener);
    return () => {
      ipcRenderer.removeListener('ide:fileChanged', listener);
    };
  },
  // Debugger API
  debugGetState: (): Promise<DebugSessionState> => ipcRenderer.invoke('ide:debugGetState'),
  debugSetSourceSets: (sourceSets: SourceSetInfo[]) => ipcRenderer.invoke('ide:debugSetSourceSets', sourceSets),
  debugStart: (payload: {
    settings: OneCSettings;
    breakpoints: DebugBreakpoint[];
    launchClient: boolean;
    breakOnError?: DebugBreakOnErrorSettings;
    changedExtensions?: { name: string; sourcePath: string }[];
  }) => ipcRenderer.invoke('ide:debugStart', payload),
  debugStop: () => ipcRenderer.invoke('ide:debugStop'),
  debugUpdateBreakpoints: (breakpoints: DebugBreakpoint[]) =>
    ipcRenderer.invoke('ide:debugUpdateBreakpoints', breakpoints),
  debugStep: (action: 'Continue' | 'Step' | 'StepIn' | 'StepOut', targetId?: string) =>
    ipcRenderer.invoke('ide:debugStep', action, targetId),
  debugPause: () => ipcRenderer.invoke('ide:debugPause'),
  debugRunToCursor: (filePath: string, line: number, targetId?: string) =>
    ipcRenderer.invoke('ide:debugRunToCursor', filePath, line, targetId),
  debugSetBreakOnError: (settings: DebugBreakOnErrorSettings) =>
    ipcRenderer.invoke('ide:debugSetBreakOnError', settings),
  debugSetAutoAttach: (types: string[]) => ipcRenderer.invoke('ide:debugSetAutoAttach', types),
  debugAttachTarget: (targetId: string, attach: boolean) =>
    ipcRenderer.invoke('ide:debugAttachTarget', targetId, attach),
  debugTerminateTarget: (targetId: string) => ipcRenderer.invoke('ide:debugTerminateTarget', targetId),
  debugSelectFrame: (targetId: string, frameLevel: number) =>
    ipcRenderer.invoke('ide:debugSelectFrame', targetId, frameLevel),
  debugEvalLocals: (targetId?: string, stackLevel?: number) =>
    ipcRenderer.invoke('ide:debugEvalLocals', targetId, stackLevel),
  debugEvalExpr: (params: {
    pathSteps: DebugCalcPathStep[];
    targetId?: string;
    stackLevel?: number;
    interfaces?: ('context' | 'collection' | 'enum')[];
  }) => ipcRenderer.invoke('ide:debugEvalExpr', params),
  debugModifyVariable: (params: {
    pathSteps: DebugCalcPathStep[];
    valueExpression: string;
    targetId?: string;
    stackLevel?: number;
  }) => ipcRenderer.invoke('ide:debugModifyVariable', params),
  onDebugState: (cb: (state: DebugSessionState) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, state: DebugSessionState) => cb(state);
    ipcRenderer.on('ide:debugState', listener);
    return () => {
      ipcRenderer.removeListener('ide:debugState', listener);
    };
  },
  onLoadProgress: (cb: (label: string) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, label: string) => cb(label);
    ipcRenderer.on('ide:loadProgress', listener);
    return () => { ipcRenderer.removeListener('ide:loadProgress', listener); };
  },
  onDebugLog: (cb: (entry: DebugLogEvent) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, entry: DebugLogEvent) => cb(entry);
    ipcRenderer.on('ide:debugLog', listener);
    return () => {
      ipcRenderer.removeListener('ide:debugLog', listener);
    };
  },
  onDebugStopped: (
    cb: (payload: {
      targetId: string;
      frame: DebugStackFrame;
      reason: 'breakpoint' | 'step' | 'exception' | 'pause';
      exceptionText?: string;
    }) => void
  ) => {
    const listener = (
      _e: Electron.IpcRendererEvent,
      payload: {
        targetId: string;
        frame: DebugStackFrame;
        reason: 'breakpoint' | 'step' | 'exception' | 'pause';
        exceptionText?: string;
      }
    ) => cb(payload);
    ipcRenderer.on('ide:debugStopped', listener);
    return () => {
      ipcRenderer.removeListener('ide:debugStopped', listener);
    };
  },
  // Built-in MCP server API
  mcpGetStatus: (): Promise<McpServerStatus> => ipcRenderer.invoke('ide:mcpGetStatus'),
  mcpGetSettings: (): Promise<McpSettings> => ipcRenderer.invoke('ide:mcpGetSettings'),
  mcpUpdateSettings: (settings: Partial<McpSettings>): Promise<McpServerStatus> =>
    ipcRenderer.invoke('ide:mcpUpdateSettings', settings),
  mcpTestServer: (): Promise<{ ok: boolean; toolCount?: number; latencyMs?: number; message: string }> =>
    ipcRenderer.invoke('ide:mcpTestServer'),
  mcpSyncUiSnapshot: (snapshot: McpUiSnapshot) => ipcRenderer.send('ide:mcpSyncUiSnapshot', snapshot),
  mcpSendUiResult: (result: McpUiCommandResult) => ipcRenderer.send('ide:mcpSendUiResult', result),
  onMcpStatus: (cb: (status: McpServerStatus) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, status: McpServerStatus) => cb(status);
    ipcRenderer.on('ide:mcpStatus', listener);
    return () => {
      ipcRenderer.removeListener('ide:mcpStatus', listener);
    };
  },
  onMcpUiCommand: (cb: (cmd: McpUiCommand) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, cmd: McpUiCommand) => cb(cmd);
    ipcRenderer.on('ide:mcpUiCommand', listener);
    return () => {
      ipcRenderer.removeListener('ide:mcpUiCommand', listener);
    };
  },
};

contextBridge.exposeInMainWorld('ideApi', ideApi);
