export type MetadataCategoryKey =
  | 'CommonModules'
  | 'Subsystems'
  | 'Roles'
  | 'SessionParameters'
  | 'CommonAttributes'
  | 'ExchangePlans'
  | 'EventSubscriptions'
  | 'ScheduledJobs'
  | 'FunctionalOptions'
  | 'DefinedTypes'
  | 'CommonCommands'
  | 'CommandGroups'
  | 'CommonForms'
  | 'CommonTemplates'
  | 'CommonPictures'
  | 'HTTPServices'
  | 'WebServices'
  | 'XDTOPackages'
  | 'Constants'
  | 'Catalogs'
  | 'Documents'
  | 'DocumentJournals'
  | 'Enums'
  | 'Reports'
  | 'DataProcessors'
  | 'ChartsOfCharacteristicTypes'
  | 'ChartsOfAccounts'
  | 'ChartsOfCalculationTypes'
  | 'InformationRegisters'
  | 'AccumulationRegisters'
  | 'AccountingRegisters'
  | 'CalculationRegisters'
  | 'BusinessProcesses'
  | 'Tasks';

export interface SourceSetInfo {
  name: string;
  type: 'CONFIGURATION' | 'EXTENSION';
  path: string;
  absPath: string;
  configName: string;
  configSynonym: string;
  vendor: string;
  version: string;
  isSupportLocked: boolean;
}

export interface ProjectInfo {
  rootPath: string;
  gitBranch: string | null;
  sourceSets: SourceSetInfo[];
  rootFiles: { name: string; path: string; isDir: boolean }[];
}

export interface IndexedObject {
  id: string;
  sourceSetName: string;
  category: MetadataCategoryKey;
  categoryLabel: string;
  name: string;
  synonym: string;
  xmlPath: string;
  dirPath: string;
  isLocked: boolean;
}

export interface CategorySummary {
  key: MetadataCategoryKey;
  label: string;
  objects: IndexedObject[];
}

export interface MetadataAttributeProps {
  objectXmlPath: string;
  tabularSectionName?: string;
  uuid: string;
  name: string;
  synonym: string;
  comment: string;
  objectBelonging: string;
  extendedConfigurationObject: string;
  typeText: string;
  rawTypes: string[];
  stringLength?: string;
  allowedLength?: 'Variable' | 'Fixed';
  unlimitedLength?: boolean;
  numberDigits?: string;
  numberFraction?: string;
  numberNonNegative?: boolean;
  dateFractions?: 'Date' | 'Time' | 'DateTime';
  use?: string;
  fullTextSearch?: string;
  mask?: string;
  extendedEdit?: boolean;
  toolTip: string;
  format: string;
  editFormat: string;
  multiLine: boolean;
  passwordMode: boolean;
  fillChecking: string;
  indexing: string;
  isLocked: boolean;
}

export interface MetadataTabularSectionProps {
  objectXmlPath: string;
  uuid: string;
  name: string;
  synonym: string;
  comment: string;
  toolTip: string;
  fillChecking: string;
  use: string;
  isLocked: boolean;
  attributes: MetadataAttributeProps[];
}

export interface MetadataSubsystemEntry {
  name: string;
  synonym: string;
  xmlPath: string;
  included: boolean;
}

export interface MetadataObjectModel {
  sourceSetAbsPath: string;
  sourceSetName: string;
  isExtension: boolean;
  category: MetadataCategoryKey;
  xmlTag: string;
  xmlPath: string;
  dirPath: string;
  uuid: string;
  name: string;
  synonym: string;
  comment: string;
  objectPresentation: string;
  extendedObjectPresentation: string;
  listPresentation: string;
  extendedListPresentation: string;
  explanation: string;
  hierarchical?: boolean;
  hierarchyType?: 'HierarchyFoldersAndItems' | 'HierarchyOfItems';
  codeLength?: number;
  descriptionLength?: number;
  codeType?: 'String' | 'Number';
  numberLength?: number;
  numberType?: 'String' | 'Number';
  numberPeriodicity?: 'Nonperiodical' | 'Year' | 'Quarter' | 'Month' | 'Day';
  posting?: 'Allow' | 'Deny';
  periodicity?: 'Nonperiodical' | 'Second' | 'Day' | 'Month' | 'Quarter' | 'Year' | 'RecorderPosition';
  writeMode?: 'Independent' | 'RecorderSubordinate';
  registerType?: 'Balance' | 'Turnovers';
  global?: boolean;
  clientManagedApplication?: boolean;
  server?: boolean;
  serverCall?: boolean;
  privileged?: boolean;
  externalConnection?: boolean;
  clientOrdinaryApplication?: boolean;
  subsystems: MetadataSubsystemEntry[];
  attributes: MetadataAttributeProps[];
  dimensions: MetadataAttributeProps[];
  resources: MetadataAttributeProps[];
  tabularSections: MetadataTabularSectionProps[];
  enumValues: { uuid: string; name: string; synonym: string; comment: string }[];
  forms: { name: string; synonym: string; formXmlPath: string; modulePath: string }[];
  modules: { label: string; kind: string; filePath: string; exists: boolean }[];
  isLocked: boolean;
}

export interface ObjectDetails {
  objectId: string;
  objectBelonging?: string;
  dimensions: MetadataAttributeProps[];
  resources: MetadataAttributeProps[];
  attributes: MetadataAttributeProps[];
  enumValues?: { name: string; synonym: string }[];
  tabularSections: {
    name: string;
    synonym: string;
    attributes: MetadataAttributeProps[];
  }[];
  forms: {
    name: string;
    synonym: string;
    formXmlPath: string;
    modulePath: string;
    hasModule: boolean;
  }[];
  commands: {
    name: string;
    synonym: string;
    modulePath?: string;
  }[];
  templates: {
    name: string;
    synonym: string;
  }[];
  modules: {
    label: string;
    kind: string;
    filePath: string;
  }[];
}

export interface CodeSearchMatch {
  filePath: string;
  relativePath: string;
  line: number;
  column: number;
  preview: string;
}

export interface FormItemNode {
  uid: string;
  tag: string;
  name: string;
  id: string;
  title: string;
  dataPath: string;
  commandName: string;
  representation: string;
  groupDirection: string;
  showTitle?: boolean;
  defaultButton?: boolean;
  autofill?: boolean;
  pictureRef?: string;
  autoMarkIncomplete?: boolean;
  clearButton?: boolean;
  spinButton?: boolean;
  behavior?: string;
  locationInCommandBar?: string;
  pagesRepresentation?: string;
  maxWidth?: string;
  width?: string;
  readOnly?: boolean;
  visible?: boolean;
  enabled?: boolean;
  titleLocation?: string;
  events: { name: string; handler: string }[];
  children: FormItemNode[];
}

export interface FormAttributeNode {
  uid: string;
  name: string;
  id: string;
  title: string;
  types: string[];
  typeDisplay: string;
  mainAttribute: boolean;
  useAlways: boolean;
  savedData: boolean;
  columns: { name: string; id: string; title: string; types: string[]; typeDisplay: string }[];
}

export interface FormCommandNode {
  uid: string;
  name: string;
  id: string;
  title: string;
  toolTip: string;
  action: string;
  pictureRef?: string;
  modifiesSavedData: boolean;
}

export interface FormParameterNode {
  uid: string;
  name: string;
  types: string[];
  typeDisplay: string;
  keyParameter: boolean;
}

export interface FormModel {
  formXmlPath: string;
  modulePath: string;
  hasModule: boolean;
  events: { name: string; handler: string }[];
  autoCommandBar: FormItemNode | null;
  childItems: FormItemNode[];
  attributes: FormAttributeNode[];
  commands: FormCommandNode[];
  parameters: FormParameterNode[];
  objectSynonyms: Record<string, string>;
  objectTypes: Record<string, string[]>;
  rawXml: string;
}

export type FormSelection =
  | { kind: 'form' }
  | { kind: 'item'; uid: string }
  | { kind: 'attribute'; uid: string }
  | { kind: 'command'; uid: string }
  | { kind: 'parameter'; uid: string }
  | null;

export interface BslStructureNode {
  id: string;
  kind: 'region' | 'procedure' | 'function' | 'var';
  name: string;
  directive?: string;
  isExport?: boolean;
  params?: string;
  line: number;
  endLine?: number;
  children: BslStructureNode[];
}

export interface BslProblem {
  line: number;
  column: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
}

export interface SymbolDocPayload {
  symbolName: string;
  ownerName?: string;
  sourceKind: 'builtin' | 'member' | 'local' | 'project' | 'not-found';
  categoryLabel: string;
  kindLabel: string;
  syntax: string;
  directives?: string[];
  summary: string;
  params: {
    name: string;
    type?: string;
    required?: boolean;
    byVal?: boolean;
    defaultValue?: string;
    description?: string;
  }[];
  returns?: string;
  availability?: string;
  example?: string;
  sourceCode?: string;
  calledMethods?: string[];
  sourceFilePath?: string;
  sourceTabId?: string;
  sourceLine?: number;
}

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
  commitHash?: string;
}

export interface EditorTab {
  id: string;
  kind: 'bsl' | 'form' | 'text' | 'extensions' | 'doc' | 'diff' | 'metadata' | 'releases';
  title: string;
  subtitle?: string;
  filePath: string;
  modulePath?: string;
  metadataModel?: MetadataObjectModel;
  metadataObject?: IndexedObject;
  content: string;
  savedContent: string;
  formModel?: FormModel;
  savedFormJson?: string;
  docPayload?: SymbolDocPayload;
  diffPayload?: GitDiffResult;
  isLocked: boolean;
  editUnlocked: boolean;
  hasBom: boolean;
  scrollToLine?: number;
}

export interface OneCSettings {
  platformExePath: string;
  connectionType: 'file' | 'server' | 'custom';
  infobasePath: string;
  serverName: string;
  refName: string;
  customConnString: string;
  userName: string;
  password: string;
  extensionName: string;
  extensionSourcePath: string;
  cfeOutputPath: string;
  autoBuildCfeOnSave: boolean;
  autoLoadToDbBeforeRun: boolean;
  extraArgs: string;
}

export interface SyntaxDiagnostic {
  filePath: string;
  relativePath: string;
  line: number;
  column: number;
  severity: 'error' | 'warning';
  message: string;
}

export interface ExtensionListEntry {
  id: string;
  name: string;
  synonym: string;
  version: string;
  purpose: string;
  namePrefix: string;
  xmlPath: string;
  relPath: string;
  inDatabase: boolean;
  active: boolean;
  safeMode: boolean;
  unsafeActionProtection: boolean;
  scope: string;
}

export interface RunnerResult {
  ok: boolean;
  message: string;
  log?: string;
  durationMs?: number;
}

export interface AppReleaseEntry {
  version: string;
  tag: string;
  title: string;
  body: string;
  publishedAt: string;
  htmlUrl: string;
  downloadUrl: string | null;
  assetName: string | null;
  assetSize: number;
  isNewer: boolean;
  isCurrent: boolean;
}

export interface AppUpdateInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseTitle: string;
  releaseNotes: string;
  releaseUrl: string;
  downloadUrl: string | null;
  assetName: string | null;
  assetSize: number;
  error?: string;
}

export interface IdeLogEntry {
  id: string;
  time: string;
  level: 'info' | 'warn' | 'error';
  message: string;
}

export type ExtensionActionKind =
  | 'dump-cfe'
  | 'load-and-dump-cfe'
  | 'load-cfe'
  | 'dump-xml'
  | 'load-xml'
  | 'check-config'
  | 'delete-ext';

declare global {
  interface Window {
    ideApi: {
      pickProjectFolder: () => Promise<string | null>;
      getDefaultProjectPath: () => Promise<string | null>;
      openProject: (rootPath: string) => Promise<ProjectInfo>;
      indexSourceSet: (sourceSet: SourceSetInfo) => Promise<CategorySummary[]>;
      loadObjectDetails: (obj: IndexedObject) => Promise<ObjectDetails>;
      readFile: (filePath: string) => Promise<{ content: string; hasBom: boolean }>;
      writeFile: (filePath: string, content: string, addBom?: boolean) => Promise<boolean>;
      searchCode: (rootPath: string, query: string) => Promise<CodeSearchMatch[]>;
      loadForm: (formXmlPath: string, modulePath: string, baseSourcePath?: string) => Promise<FormModel>;
      saveForm: (model: FormModel) => Promise<string>;
      saveMetadataAttribute: (attr: MetadataAttributeProps) => Promise<boolean>;
      saveMetadataTabularSection: (ts: MetadataTabularSectionProps) => Promise<boolean>;
      createMetadataObject: (
        sourceSet: SourceSetInfo,
        category: MetadataCategoryKey,
        customName?: string
      ) => Promise<{ obj: IndexedObject; model: MetadataObjectModel }>;
      loadMetadataObjectModel: (obj: IndexedObject, sourceSet: SourceSetInfo) => Promise<MetadataObjectModel>;
      saveMetadataObjectModel: (
        model: MetadataObjectModel
      ) => Promise<{ renamed: boolean; newXmlPath: string; newDirPath: string }>;
      addMetadataChild: (
        objectXmlPath: string,
        kind: 'Attribute' | 'Dimension' | 'Resource' | 'TabularSection' | 'EnumValue' | 'Form' | 'Module',
        options?: { tabularSectionName?: string; name?: string; moduleKind?: string }
      ) => Promise<{ uuid?: string; name: string; filePath?: string; formXmlPath?: string; modulePath?: string }>;
      deleteMetadataChild: (
        objectXmlPath: string,
        kind: 'Attribute' | 'Dimension' | 'Resource' | 'TabularSection' | 'EnumValue',
        uuid: string,
        tabularSectionName?: string
      ) => Promise<boolean>;
      deleteMetadataObject: (sourceSet: SourceSetInfo, obj: IndexedObject) => Promise<boolean>;
      pickExeFile: () => Promise<string | null>;
      pickInfobaseFolder: () => Promise<string | null>;
      pickSaveCfeFile: (defaultName?: string) => Promise<string | null>;
      pickOpenCfeFile: () => Promise<string | null>;
      pickDirectory: (title?: string) => Promise<string | null>;
      setTitleBarTheme: (mode: 'light' | 'dark') => Promise<void>;
      exportCfe: (settings: OneCSettings) => Promise<RunnerResult>;
      launchOneC: (settings: OneCSettings, mode: 'enterprise' | 'debug' | 'designer') => Promise<RunnerResult>;
      lintBslFolder: (folderPath: string) => Promise<{ checkedFiles: number; diagnostics: SyntaxDiagnostic[] }>;
      checkBslContent: (
        filePath: string,
        relativePath: string,
        content: string,
        hasBom: boolean
      ) => Promise<SyntaxDiagnostic[]>;
      discoverLocalExtensions: (rootPath: string) => Promise<ExtensionListEntry[]>;
      listInfobaseExtensions: (settings: OneCSettings) => Promise<{
        ok: boolean;
        message: string;
        extensions: ExtensionListEntry[];
      }>;
      runExtensionAction: (
        settings: OneCSettings,
        action: ExtensionActionKind,
        payload: { extensionName: string; filePath?: string; dirPath?: string }
      ) => Promise<RunnerResult>;
      gitGetStatus: (rootPath: string) => Promise<GitStatusResult>;
      gitInit: (rootPath: string) => Promise<{ ok: boolean; message: string }>;
      gitStageFile: (rootPath: string, relPath: string) => Promise<{ ok: boolean; message?: string }>;
      gitUnstageFile: (rootPath: string, relPath: string) => Promise<{ ok: boolean; message?: string }>;
      gitDiscardFile: (
        rootPath: string,
        relPath: string,
        isUntracked: boolean
      ) => Promise<{ ok: boolean; message?: string }>;
      gitCommit: (rootPath: string, message: string, stageAll?: boolean) => Promise<{ ok: boolean; message: string }>;
      gitGetWorkingDiff: (rootPath: string, relPath: string) => Promise<GitDiffResult>;
      gitGetCommitFiles: (rootPath: string, hash: string) => Promise<{ relPath: string; status: string }[]>;
      gitGetCommitFileDiff: (rootPath: string, hash: string, relPath: string) => Promise<GitDiffResult>;
      gitRestoreFileFromCommit: (
        rootPath: string,
        hash: string,
        relPath: string
      ) => Promise<{ ok: boolean; message: string }>;
      getAppVersion: () => Promise<string>;
      listAppReleases: () => Promise<{
        currentVersion: string;
        releases: AppReleaseEntry[];
        error?: string;
      }>;
      checkForAppUpdate: () => Promise<AppUpdateInfo>;
      downloadAndInstallUpdate: (
        downloadUrl: string,
        assetName: string
      ) => Promise<{ ok: boolean; message: string }>;
      openExternalUrl: (url: string) => Promise<boolean>;
      onUpdateProgress: (
        cb: (payload: { percent: number; receivedBytes: number; totalBytes: number }) => void
      ) => () => void;
      onFileChanged: (cb: (payload: { filePath: string; eventType: string }) => void) => () => void;
    };
  }
}
