import { contextBridge, ipcRenderer, webUtils } from 'electron';
import {
  FormModel,
  IndexedObject,
  MetadataAttributeProps,
  MetadataCategoryKey,
  MetadataFormProps,
  MetadataObjectModel,
  MetadataTabularSectionProps,
  OneCSettings,
  SourceSetInfo,
} from './types';
import { ExtensionActionKind, MainConfigActionKind } from './oneCRunner';

export const ideApi = {
  pickProjectFolder: (): Promise<string | null> => ipcRenderer.invoke('ide:pickProjectFolder'),
  getDefaultProjectPath: (): Promise<string | null> => ipcRenderer.invoke('ide:getDefaultProjectPath'),
  openProject: (rootPath: string) => ipcRenderer.invoke('ide:openProject', rootPath),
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
  exportCfe: (settings: OneCSettings) => ipcRenderer.invoke('ide:exportCfe', settings),
  launchOneC: (
    settings: OneCSettings,
    mode: 'enterprise' | 'debug' | 'designer',
    changedExtensions?: { name: string; sourcePath: string }[]
  ) => ipcRenderer.invoke('ide:launchOneC', settings, mode, changedExtensions),
  lintBslFolder: (folderPath: string) => ipcRenderer.invoke('ide:lintBslFolder', folderPath),
  checkBslContent: (filePath: string, relativePath: string, content: string, hasBom: boolean) =>
    ipcRenderer.invoke('ide:checkBslContent', filePath, relativePath, content, hasBom),
  discoverLocalExtensions: (rootPath: string) => ipcRenderer.invoke('ide:discoverLocalExtensions', rootPath),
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
  gitDiscardFile: (rootPath: string, relPath: string, isUntracked: boolean) =>
    ipcRenderer.invoke('ide:gitDiscardFile', rootPath, relPath, isUntracked),
  gitCommit: (rootPath: string, message: string, stageAll?: boolean) =>
    ipcRenderer.invoke('ide:gitCommit', rootPath, message, stageAll),
  gitGetWorkingDiff: (rootPath: string, relPath: string) =>
    ipcRenderer.invoke('ide:gitGetWorkingDiff', rootPath, relPath),
  gitGetCommitFiles: (rootPath: string, hash: string) => ipcRenderer.invoke('ide:gitGetCommitFiles', rootPath, hash),
  gitGetCommitFileDiff: (rootPath: string, hash: string, relPath: string) =>
    ipcRenderer.invoke('ide:gitGetCommitFileDiff', rootPath, hash, relPath),
  gitRestoreFileFromCommit: (rootPath: string, hash: string, relPath: string) =>
    ipcRenderer.invoke('ide:gitRestoreFileFromCommit', rootPath, hash, relPath),
  getAppVersion: () => ipcRenderer.invoke('ide:getAppVersion'),
  listAppReleases: () => ipcRenderer.invoke('ide:listAppReleases'),
  checkForAppUpdate: () => ipcRenderer.invoke('ide:checkForAppUpdate'),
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
};

contextBridge.exposeInMainWorld('ideApi', ideApi);
