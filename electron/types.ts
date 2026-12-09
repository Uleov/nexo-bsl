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
