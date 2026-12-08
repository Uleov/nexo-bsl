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
  numberDigits?: string;
  numberFraction?: string;
  toolTip: string;
  format: string;
  editFormat: string;
  multiLine: boolean;
  passwordMode: boolean;
  fillChecking: string;
  indexing: string;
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
