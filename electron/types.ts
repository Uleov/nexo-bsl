export type MetadataCategoryKey =
  | 'Subsystems'
  | 'CommonModules'
  | 'SessionParameters'
  | 'Roles'
  | 'CommonAttributes'
  | 'ExchangePlans'
  | 'FilterCriteria'
  | 'EventSubscriptions'
  | 'ScheduledJobs'
  | 'Bots'
  | 'FunctionalOptions'
  | 'FunctionalOptionsParameters'
  | 'DefinedTypes'
  | 'SettingsStorages'
  | 'CommonCommands'
  | 'CommandGroups'
  | 'CommonForms'
  | 'CommonTemplates'
  | 'CommonPictures'
  | 'XDTOPackages'
  | 'WebServices'
  | 'HTTPServices'
  | 'WSReferences'
  | 'WebSocketClients'
  | 'IntegrationServices'
  | 'PaletteColors'
  | 'StyleItems'
  | 'Styles'
  | 'Languages'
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
  | 'Tasks'
  | 'ExternalDataSources';

export interface SourceSetInfo {
  name: string;
  type: 'CONFIGURATION' | 'EXTENSION' | 'EXTERNAL';
  path: string;
  absPath: string;
  configName: string;
  configSynonym: string;
  vendor: string;
  version: string;
  isSupportLocked: boolean;
  rootModules?: { label: string; path: string }[];
  externalXmlPath?: string;
  externalKind?: 'epf' | 'erf';
  externalBinaryPath?: string;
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
  isAdopted?: boolean;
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

export interface MetadataFormProps {
  objectXmlPath: string;
  objectName: string;
  categoryLabel: string;
  formMetaXmlPath: string;
  formXmlPath: string;
  modulePath: string;
  uuid: string;
  originalName: string;
  name: string;
  synonym: string;
  comment: string;
  formType: string;
  includeHelpInContents: boolean;
  usePurposes: string[];
  extendedPresentation: string;
  explanation: string;
  isLocked: boolean;
}

export interface MetadataSubsystemEntry {
  name: string;
  synonym: string;
  xmlPath: string;
  included: boolean;
}

export interface HttpMethodInfo {
  uuid: string;
  name: string;
  synonym: string;
  comment: string;
  httpMethod: string;
  handler: string;
}

export interface HttpUrlTemplateInfo {
  uuid: string;
  name: string;
  synonym: string;
  comment: string;
  template: string;
  methods: HttpMethodInfo[];
}

export interface WebServiceParamInfo {
  uuid: string;
  name: string;
  synonym: string;
  comment: string;
  valueType: string;
  nillable: boolean;
  direction: string;
}

export interface WebServiceOperationInfo {
  uuid: string;
  name: string;
  synonym: string;
  comment: string;
  returnType: string;
  nillable: boolean;
  transactioned: boolean;
  procedureName: string;
  parameters: WebServiceParamInfo[];
}

export interface IntegrationChannelInfo {
  uuid: string;
  name: string;
  synonym: string;
  comment: string;
  externalChannelName: string;
  direction: string;
  receiveHandler: string;
  transactioned: boolean;
}

export interface JournalColumnInfo {
  uuid: string;
  name: string;
  synonym: string;
  comment: string;
  references: string[];
}

export interface AccountingFlagInfo {
  uuid: string;
  name: string;
  synonym: string;
  comment: string;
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
  foldersOnTop?: boolean;
  codeLength?: number;
  descriptionLength?: number;
  codeType?: 'String' | 'Number';
  numberLength?: number;
  numberType?: 'String' | 'Number';
  numberPeriodicity?: 'Nonperiodical' | 'Year' | 'Quarter' | 'Month' | 'Day';
  posting?: 'Allow' | 'Deny';
  realTimePosting?: 'Allow' | 'Deny';
  registerRecordsDeletion?: 'AutoDeleteOnUnpost' | 'AutoDelete' | 'AutoDeleteOff';
  registerRecordsWritingOnPost?: 'WriteModified' | 'WriteSelected';
  registerRecords?: string[];
  postInPrivilegedMode?: boolean;
  unpostInPrivilegedMode?: boolean;
  periodicity?: 'Nonperiodical' | 'Second' | 'Day' | 'Month' | 'Quarter' | 'Year' | 'RecorderPosition';
  writeMode?: 'Independent' | 'RecorderSubordinate';
  registerType?: 'Balance' | 'Turnovers';
  enableTotalsSplitting?: boolean;
  global?: boolean;
  clientManagedApplication?: boolean;
  server?: boolean;
  serverCall?: boolean;
  privileged?: boolean;
  externalConnection?: boolean;
  clientOrdinaryApplication?: boolean;
  returnValuesReuse?: 'DontUse' | 'DuringRequest' | 'DuringSession';
  // HTTP Service
  rootURL?: string;
  reuseSessions?: 'DontUse' | 'AutoUse' | 'Use';
  sessionMaxAge?: number;
  urlTemplates?: HttpUrlTemplateInfo[];
  // Web Service / XDTO / WSReference
  namespace?: string;
  descriptorFileName?: string;
  wsOperations?: WebServiceOperationInfo[];
  locationURL?: string;
  // Integration Service
  externalIntegrationServiceAddress?: string;
  integrationChannels?: IntegrationChannelInfo[];
  // Event Subscription
  eventSourceTypes?: string[];
  eventName?: string;
  eventHandler?: string;
  // Scheduled Job
  methodName?: string;
  jobDescription?: string;
  jobKey?: string;
  jobUse?: boolean;
  jobPredefined?: boolean;
  restartCountOnFailure?: number;
  restartIntervalOnFailure?: number;
  // Subsystem
  includeInCommandInterface?: boolean;
  useOneCommand?: boolean;
  includeHelpInContents?: boolean;
  subsystemContent?: string[];
  childSubsystems?: string[];
  // CommonCommand / CommandGroup
  commandGroup?: string;
  representation?: string;
  toolTip?: string;
  shortcut?: string;
  parameterUseMode?: string;
  modifiesData?: boolean;
  commandCategory?: string;
  // FunctionalOption / Parameter
  foLocation?: string;
  foPrivilegedGetMode?: boolean;
  foContent?: string[];
  fopUse?: string[];
  // Typed objects (Constants, SessionParameters, DefinedTypes, CommonAttributes, FilterCriteria, ChartsOfCharacteristicTypes)
  valueTypes?: string[];
  valueStringLength?: string;
  valueNumberDigits?: string;
  valueNumberFraction?: string;
  valueDateFractions?: 'Date' | 'Time' | 'DateTime';
  autoUse?: string;
  dataSeparation?: string;
  separatedDataUse?: string;
  indexing?: string;
  fullTextSearch?: string;
  filterContent?: string[];
  // Document Journal
  registeredDocuments?: string[];
  journalColumns?: JournalColumnInfo[];
  // Exchange Plan
  distributedInfoBase?: boolean;
  includeConfigurationExtensions?: boolean;
  // Chart of Accounts & Accounting Register
  extDimensionTypes?: string;
  maxExtDimensionCount?: number;
  codeMask?: string;
  autoOrderByCode?: boolean;
  orderLength?: number;
  accountingFlags?: AccountingFlagInfo[];
  extDimensionAccountingFlags?: AccountingFlagInfo[];
  chartOfAccounts?: string;
  correspondence?: boolean;
  periodAdjustmentLength?: number;
  // Chart of Calculation Types & Calculation Register
  dependenceOnCalculationTypes?: string;
  actionPeriodUse?: boolean;
  chartOfCalculationTypes?: string;
  calcPeriodicity?: string;
  actionPeriod?: boolean;
  basePeriod?: boolean;
  schedule?: string;
  // BusinessProcess & Task
  bpTask?: string;
  createTaskInPrivilegedMode?: boolean;
  taskAddressing?: string;
  mainAddressingAttribute?: string;
  currentPerformer?: string;
  addressingAttributes?: MetadataAttributeProps[];
  // Misc (Templates, Pictures, Forms, StyleItems, Languages, Bots)
  templateType?: string;
  availabilityForChoice?: boolean;
  availabilityForAppearance?: boolean;
  formType?: string;
  useStandardCommands?: boolean;
  styleItemType?: string;
  styleItemValue?: string;
  languageCode?: string;
  botPredefined?: boolean;
  subsystems: MetadataSubsystemEntry[];
  attributes: MetadataAttributeProps[];
  dimensions: MetadataAttributeProps[];
  resources: MetadataAttributeProps[];
  tabularSections: MetadataTabularSectionProps[];
  enumValues: { uuid: string; name: string; synonym: string; comment: string }[];
  forms: { name: string; synonym: string; formXmlPath: string; modulePath: string }[];
  modules: { label: string; kind: string; filePath: string; exists: boolean }[];
  rawProps?: Record<string, string | boolean | string[]>;
  isLocked: boolean;
}

export interface ObjectDetails {
  objectId: string;
  objectBelonging?: string;
  dimensions: MetadataAttributeProps[];
  resources: MetadataAttributeProps[];
  attributes: MetadataAttributeProps[];
  enumValues?: { name: string; synonym: string; isAdopted?: boolean }[];
  tabularSections: {
    name: string;
    synonym: string;
    isAdopted?: boolean;
    attributes: MetadataAttributeProps[];
  }[];
  forms: {
    name: string;
    synonym: string;
    formXmlPath: string;
    modulePath: string;
    hasModule: boolean;
    isAdopted?: boolean;
  }[];
  commands: {
    name: string;
    synonym: string;
    modulePath?: string;
    isAdopted?: boolean;
  }[];
  templates: {
    name: string;
    synonym: string;
    filePath?: string;
    isAdopted?: boolean;
  }[];
  modules: {
    label: string;
    kind: string;
    filePath: string;
  }[];
  urlTemplates?: HttpUrlTemplateInfo[];
  wsOperations?: WebServiceOperationInfo[];
  integrationChannels?: IntegrationChannelInfo[];
  journalColumns?: JournalColumnInfo[];
  accountingFlags?: AccountingFlagInfo[];
  extDimensionAccountingFlags?: AccountingFlagInfo[];
  addressingAttributes?: MetadataAttributeProps[];
  childSubsystems?: string[];
}

export interface CodeSearchMatch {
  filePath: string;
  relativePath: string;
  line: number;
  column: number;
  preview: string;
}

export interface ProjectSymbolEntry {
  name: string;
  kind: 'procedure' | 'function';
  isExport: boolean;
  params: string;
  line: number;
  filePath: string;
  relativePath: string;
  ownerTitle: string;
}

export interface FormChoiceListItem {
  presentation: string;
  value: string;
  valueType?: string;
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
  choiceList?: FormChoiceListItem[];
  rawProps?: Record<string, string | boolean>;
  inheritedProps?: { title?: string; dataPath?: string; commandName?: string };
  events: { name: string; handler: string; callType?: string }[];
  children: FormItemNode[];
}

export interface FormAttributeNode {
  dynamicList?: {
    query: string;
    manual: boolean;
    mainTable: string;
    fields: { path: string; field: string }[];
  };
  uid: string;
  name: string;
  id: string;
  title: string;
  types: string[];
  typeDisplay: string;
  mainAttribute: boolean;
  useAlways: boolean;
  useAlwaysFields?: string[];
  savedData: boolean;
  fromBase?: boolean;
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
  fromBase?: boolean;
}

export interface FormParameterNode {
  uid: string;
  name: string;
  types: string[];
  typeDisplay: string;
  keyParameter: boolean;
  fromBase?: boolean;
}

export interface FormModel {
  formXmlPath: string;
  modulePath: string;
  hasModule: boolean;
  isExtensionForm?: boolean;
  formProps?: Record<string, string | boolean>;
  events: { name: string; handler: string; callType?: string }[];
  autoCommandBar: FormItemNode | null;
  childItems: FormItemNode[];
  attributes: FormAttributeNode[];
  commands: FormCommandNode[];
  parameters: FormParameterNode[];
  objectSynonyms: Record<string, string>;
  objectTypes: Record<string, string[]>;
  objectMetaXml?: string;
  baseFormXml?: string;
  rawXml: string;
}

export interface FormPreviewContextData {
  objectMetaXml?: string;
  baseFormXml?: string;
  interfaceMode?: string;
  configInterfaceMode?: string;
  styleItems?: Record<string, string>;
  commonCommands?: Record<string, string>;
  commonPictures?: Record<string, { mime: string; data: string }>;
  refMeta?: Record<string, string>;
}

export interface ProxySettings {
  mode: 'system' | 'manual' | 'none';
  protocol: 'http' | 'https' | 'socks5';
  host: string;
  port: string;
  username: string;
  password: string;
}

export interface McpSettings {
  enabled: boolean;
  port: number;
  allowWrites: boolean;
  allowOneCActions: boolean;
}

export interface McpServerStatus {
  running: boolean;
  enabled: boolean;
  port: number;
  url: string;
  sseUrl: string;
  activeSessions: number;
  toolCallsCount: number;
  lastToolCall?: {
    name: string;
    at: number;
    ok: boolean;
  };
  error?: string;
}

export interface McpUiTabInfo {
  id: string;
  kind: string;
  title: string;
  subtitle?: string;
  filePath: string;
  modulePath?: string;
  dirty: boolean;
  isLocked: boolean;
  formSubView?: 'design' | 'module' | 'xml';
}

export interface McpUiSnapshot {
  projectRoot: string | null;
  projectName?: string;
  sourceSets: SourceSetInfo[];
  openTabs: McpUiTabInfo[];
  activeTabId: string | null;
  cursor?: { line: number; column: number };
  dirtyExtensions: { name: string; sourcePath: string }[];
  gitBranch?: string | null;
  oneCSettings?: OneCSettings;
}

export interface McpUiCommand {
  requestId: string;
  type:
    | 'openProject'
    | 'openFile'
    | 'openForm'
    | 'refreshProject'
    | 'reloadFile'
    | 'setFormSubView'
    | 'showNotification'
    | 'uiPanel';
  payload: Record<string, unknown>;
}

export interface McpUiCommandResult {
  requestId: string;
  ok: boolean;
  data?: unknown;
  error?: string;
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
  excludedDirs?: string;
  // Proxy settings for updates & network
  proxy?: ProxySettings;
  // Built-in MCP server settings
  mcp?: McpSettings;
  // Partial loading & 1C 8.5.5+ LoadConfigFromFiles options
  loadFilesMode?: 'full' | 'partial';
  loadUpdateConfigDumpInfo?: boolean;
  loadNoCheck?: boolean;
  loadFormat?: '' | 'Hierarchical' | 'Plain';
  loadJobsCount?: number;
  // HTTP Debugger (dbgs / RDBG)
  debugMode?: 'auto' | 'external';
  debuggerUrl?: string;
  debugPort?: number;
  debugInfoBaseAlias?: string;
  debugPassword?: string;
  debugAutoAttachTypes?: string[];
  debugUseThinClient?: boolean;
}

export interface DebugBreakpoint {
  id: string;
  filePath: string;
  moduleTitle: string;
  line: number;
  enabled: boolean;
  condition?: string;
  hitCount?: number;
  hitCountVariant?: number; // 0 = equal, 1 = greater or equal, 2 = multiple of
  codePreview?: string;
  temp?: boolean;
}

export interface DebugCalcPathStep {
  itemType: 'expression' | 'property' | 'index';
  expression?: string;
  property?: string;
  index?: number;
}

export interface DebugVariable {
  name: string;
  typeName: string;
  value: string;
  expandable: boolean;
  isError?: boolean;
  isContext?: boolean;
  isCollection?: boolean;
  isEnum?: boolean;
  isWritable?: boolean;
  collectionSize?: number;
  path: DebugCalcPathStep[];
  children?: DebugVariable[];
}

export interface DebugStackFrame {
  level: number;
  line: number;
  presentation: string;
  methodName: string;
  moduleName: string;
  objectId: string;
  propertyId: string;
  extensionName?: string;
  moduleType?: string;
  url?: string;
  extId?: string;
  version?: string;
  filePath?: string;
}

export interface DebugTargetInfo {
  id: string;
  seanceId: string;
  seanceNo: number;
  infoBaseAlias: string;
  userName: string;
  targetType: string;
  targetTypeLabel: string;
  attached: boolean;
  state: 'running' | 'stopped' | 'terminated' | 'unknown';
  callStack: DebugStackFrame[];
}

export interface DebugBreakOnErrorSettings {
  stopOnErrors: boolean;
  analyzeErrorStr: boolean;
  patterns: { include: boolean; str: string }[];
}

export interface DebugSessionState {
  status: 'idle' | 'starting' | 'running' | 'paused' | 'stopping' | 'error';
  debuggerUrl: string | null;
  infoBaseAlias: string;
  managedDbgsPid: number | null;
  targets: DebugTargetInfo[];
  activeTargetId: string | null;
  activeFrameLevel: number;
  errorMessage?: string;
  waitingHint?: string;
  lastStopReason?: 'breakpoint' | 'step' | 'exception' | 'pause' | null;
  lastExceptionText?: string;
  breakOnError: DebugBreakOnErrorSettings;
  autoAttachTypes: string[];
}

export interface DebugEvalResponse {
  ok: boolean;
  variable?: DebugVariable;
  children?: DebugVariable[];
  error?: string;
  durationMs: number;
}

export interface DebugLogEvent {
  time: string;
  level: 'info' | 'warn' | 'error' | 'proto';
  message: string;
}

export interface SyntaxDiagnostic {
  filePath: string;
  relativePath: string;
  code?: string;
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
  severity: 'error' | 'warning';
  message: string;
}

export interface ExtensionListEntry {
  id: string;
  name: string;
  synonym: string;
  version: string;
  dbVersion?: string;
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

export interface DirtyLoadTarget {
  name: string;
  sourcePath: string;
  isExtension?: boolean;
  files?: string[];
}

export interface PartialLoadPlanItem {
  name: string;
  sourcePath: string;
  isExtension: boolean;
  files: string[];
  hasConfigDumpInfo: boolean;
  localVersion?: string;
}

export interface RunnerResult {
  ok: boolean;
  message: string;
  log?: string;
  durationMs?: number;
}
