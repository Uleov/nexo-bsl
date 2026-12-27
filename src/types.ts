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
  rootURL?: string;
  reuseSessions?: 'DontUse' | 'AutoUse' | 'Use';
  sessionMaxAge?: number;
  urlTemplates?: HttpUrlTemplateInfo[];
  namespace?: string;
  descriptorFileName?: string;
  wsOperations?: WebServiceOperationInfo[];
  locationURL?: string;
  externalIntegrationServiceAddress?: string;
  integrationChannels?: IntegrationChannelInfo[];
  eventSourceTypes?: string[];
  eventName?: string;
  eventHandler?: string;
  methodName?: string;
  jobDescription?: string;
  jobKey?: string;
  jobUse?: boolean;
  jobPredefined?: boolean;
  restartCountOnFailure?: number;
  restartIntervalOnFailure?: number;
  includeInCommandInterface?: boolean;
  useOneCommand?: boolean;
  includeHelpInContents?: boolean;
  subsystemContent?: string[];
  childSubsystems?: string[];
  commandGroup?: string;
  representation?: string;
  toolTip?: string;
  shortcut?: string;
  parameterUseMode?: string;
  modifiesData?: boolean;
  commandCategory?: string;
  foLocation?: string;
  foPrivilegedGetMode?: boolean;
  foContent?: string[];
  fopUse?: string[];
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
  registeredDocuments?: string[];
  journalColumns?: JournalColumnInfo[];
  distributedInfoBase?: boolean;
  includeConfigurationExtensions?: boolean;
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
  dependenceOnCalculationTypes?: string;
  actionPeriodUse?: boolean;
  chartOfCalculationTypes?: string;
  calcPeriodicity?: string;
  actionPeriod?: boolean;
  basePeriod?: boolean;
  schedule?: string;
  bpTask?: string;
  createTaskInPrivilegedMode?: boolean;
  taskAddressing?: string;
  mainAddressingAttribute?: string;
  currentPerformer?: string;
  addressingAttributes?: MetadataAttributeProps[];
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

export type FormSelection =
  | { kind: 'form' }
  | { kind: 'item'; uid: string }
  | { kind: 'attribute'; uid: string }
  | { kind: 'attribute-col'; attrUid: string; colName: string }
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

export interface BslQuickFixEdit {
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
  newText: string;
}

export interface BslQuickFix {
  title: string;
  isPreferred?: boolean;
  edits: BslQuickFixEdit[];
}

export interface BslProblem {
  code?: string;
  source?: string;
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
  fixes?: BslQuickFix[];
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

export interface GitStashEntry {
  index: number;
  ref: string;
  date: string;
  message: string;
}

export interface GitStatusResult {
  branches?: string[];
  isRepo: boolean;
  branch: string;
  changes: GitChangedFile[];
  commits: GitCommitInfo[];
  stashes?: GitStashEntry[];
  hasRemote?: boolean;
  remoteUrl?: string;
  error?: string;
}

export interface GitAccountInfo {
  userName: string;
  userEmail: string;
  host: string;
  authenticated: boolean;
  login: string;
  avatarUrl?: string;
}

export interface MetadataXmlChildDiff {
  attributes: Record<string, 'A' | 'M' | 'U'>;
  dimensions: Record<string, 'A' | 'M' | 'U'>;
  resources: Record<string, 'A' | 'M' | 'U'>;
  enumValues: Record<string, 'A' | 'M' | 'U'>;
  tabularSections: Record<string, 'A' | 'M' | 'U'>;
  tabularAttrs: Record<string, 'A' | 'M' | 'U'>;
}

export interface GitDiffResult {
  relPath: string;
  original: string;
  modified: string;
  originalLabel: string;
  modifiedLabel: string;
  commitHash?: string;
  agentFilePath?: string;
}

export interface AgentFileChange {
  filePath: string;
  relPath: string;
  title: string;
  originalContent: string;
  currentContent: string;
  hasBom: boolean;
  addedCount: number;
  deletedCount: number;
  updatedAt: number;
  isNewFile?: boolean;
}

export interface QueryBuilderTabPayload {
  sourceTabId: string;
  sourceTabTitle: string;
  mode: 'query-only' | 'with-processing';
  initialQueryText: string;
  existingLiteral: {
    found: boolean;
    looksLikeQuery: boolean;
    queryText: string;
    startLine: number;
    startCol: number;
    endLine: number;
    endCol: number;
    indent: string;
    isQueryTextAssignment: boolean;
  };
  cursorLine: number;
  cursorColumn: number;
  lineIndent: string;
  linePrefixIsBlank: boolean;
}

export interface EditorTab {
  id: string;
  kind: 'bsl' | 'form' | 'text' | 'extensions' | 'doc' | 'diff' | 'metadata' | 'releases' | 'query-builder';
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
  queryBuilderPayload?: QueryBuilderTabPayload;
  isLocked: boolean;
  editUnlocked: boolean;
  hasBom: boolean;
  scrollToLine?: number;
  diffBaseContent?: string | null;
  externalChanged?: boolean;
  externalConflictContent?: string | null;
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
  proxy?: ProxySettings;
  mcp?: McpSettings;
  loadFilesMode?: 'full' | 'partial';
  loadUpdateConfigDumpInfo?: boolean;
  loadNoCheck?: boolean;
  loadFormat?: '' | 'Hierarchical' | 'Plain';
  loadJobsCount?: number;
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
  hitCountVariant?: number;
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

export interface DebugWatchItem {
  id: string;
  expression: string;
  variable?: DebugVariable;
  children?: DebugVariable[];
  error?: string;
  loading?: boolean;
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

export type MainConfigActionKind = 'update-db-cfg' | 'dump-xml' | 'load-xml' | 'check-config';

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
      openProject: (rootPath: string, excludedDirs?: string[]) => Promise<ProjectInfo>;
      indexSourceSet: (sourceSet: SourceSetInfo) => Promise<CategorySummary[]>;
      loadObjectDetails: (obj: IndexedObject) => Promise<ObjectDetails>;
      readFile: (filePath: string) => Promise<{ content: string; hasBom: boolean }>;
      writeFile: (filePath: string, content: string, addBom?: boolean) => Promise<boolean>;
      searchCode: (rootPath: string, query: string) => Promise<CodeSearchMatch[]>;
      searchProjectSymbols: (
        rootPath: string,
        query: string
      ) => Promise<{ totalIndexed: number; items: ProjectSymbolEntry[] }>;
      loadForm: (formXmlPath: string, modulePath: string, baseSourcePath?: string) => Promise<FormModel>;
      saveForm: (model: FormModel) => Promise<string>;
      serializeForm: (model: FormModel) => Promise<string>;
      loadFormPreviewContext: (formXmlPath: string, baseSourcePath?: string) => Promise<FormPreviewContextData>;
      saveMetadataAttribute: (attr: MetadataAttributeProps) => Promise<boolean>;
      saveMetadataTabularSection: (ts: MetadataTabularSectionProps) => Promise<boolean>;
      loadMetadataFormProps: (
        objectXmlPath: string,
        formName: string,
        objectName: string,
        categoryLabel: string,
        isLocked: boolean
      ) => Promise<MetadataFormProps>;
      saveMetadataFormProps: (props: MetadataFormProps) => Promise<MetadataFormProps>;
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
      ) => Promise<{ uuid?: string; name: string; filePath?: string; formXmlPath?: string; modulePath?: string }>;
      deleteMetadataChild: (
        objectXmlPath: string,
        kind: 'Attribute' | 'Dimension' | 'Resource' | 'TabularSection' | 'EnumValue' | 'Form',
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
      setWindowMode: (mode: 'launcher' | 'editor') => Promise<void>;
      beginWindowResize: () => void;
      endWindowResize: () => void;

      exportCfe: (settings: OneCSettings) => Promise<RunnerResult>;
      launchOneC: (
        settings: OneCSettings,
        mode: 'enterprise' | 'debug' | 'designer',
        changedExtensions?: DirtyLoadTarget[]
      ) => Promise<RunnerResult>;
      collectPartialLoadPlan: (
        rootPath: string,
        sourceSets: SourceSetInfo[],
        trackedFilesBySource?: Record<string, string[]>
      ) => Promise<PartialLoadPlanItem[]>;
      loadPartialFilesToDb: (
        settings: OneCSettings,
        targets: DirtyLoadTarget[]
      ) => Promise<RunnerResult>;
      lintBslFolder: (folderPath: string) => Promise<{ checkedFiles: number; diagnostics: SyntaxDiagnostic[] }>;
      checkBslContent: (
        filePath: string,
        relativePath: string,
        content: string,
        hasBom: boolean
      ) => Promise<SyntaxDiagnostic[]>;
      discoverLocalExtensions: (rootPath: string, excludedDirs?: string[]) => Promise<ExtensionListEntry[]>;
      hasExtensionXml: (dir: string) => Promise<boolean>;
      getLatestMtimeMs: (dirPath: string) => Promise<number>;
      createExtension: (params: {
        parentDir: string;
        folderName: string;
        name: string;
        synonym?: string;
        namePrefix: string;
        purpose: 'Customization' | 'AddOn' | 'Patch';
        mainConfigAbsPath?: string;
      }) => Promise<{
        absPath: string;
        name: string;
        synonym: string;
        namePrefix: string;
        purpose: 'Customization' | 'AddOn' | 'Patch';
        sourceSet: SourceSetInfo;
      }>;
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
      }) => Promise<{
        ok: boolean;
        alreadyExisted: boolean;
        objectXmlPath: string;
        openedModulePath?: string;
        openedFormXmlPath?: string;
        message: string;
      }>;
      listInfobaseExtensions: (settings: OneCSettings) => Promise<{
        ok: boolean;
        message: string;
        extensions: ExtensionListEntry[];
      }>;
      runMainConfigAction: (
        settings: OneCSettings,
        action: MainConfigActionKind,
        dirPath?: string
      ) => Promise<RunnerResult>;
      runExtensionAction: (
        settings: OneCSettings,
        action: ExtensionActionKind,
        payload: { extensionName: string; filePath?: string; dirPath?: string }
      ) => Promise<RunnerResult>;
      importCfeToProject: (
        settings: OneCSettings,
        cfeFilePath: string,
        targetParentDir: string
      ) => Promise<RunnerResult & { targetDir?: string; extensionName?: string }>;
      pickExternalFile: () => Promise<string | null>;
      pickExternalSavePath: (defaultPath?: string, kind?: 'epf' | 'erf') => Promise<string | null>;
      unpackExternalEpfErf: (
        settings: OneCSettings,
        binaryFilePath: string,
        targetParentDir?: string
      ) => Promise<
        RunnerResult & {
          targetDir?: string;
          rootXmlPath?: string;
          kind?: 'epf' | 'erf';
          objectName?: string;
          binaryPath?: string;
        }
      >;
      packExternalEpfErf: (
        settings: OneCSettings,
        sourceXmlPath: string,
        targetBinaryPath: string
      ) => Promise<RunnerResult & { outputPath?: string }>;
      getPathForFile: (file: File) => string;
      gitSwitchBranch: (root: string, name: string, create: boolean) => Promise<{ ok: boolean; message: string }>;
      gitGetStatus: (rootPath: string) => Promise<GitStatusResult>;
      gitInit: (rootPath: string) => Promise<{ ok: boolean; message: string }>;
      gitStageFile: (rootPath: string, relPath: string) => Promise<{ ok: boolean; message?: string }>;
      gitUnstageFile: (rootPath: string, relPath: string) => Promise<{ ok: boolean; message?: string }>;
      gitDiscardFile: (
        rootPath: string,
        relPath: string,
        isUntracked: boolean,
        isStaged?: boolean
      ) => Promise<{ ok: boolean; message?: string }>;
      gitDiscardAll: (rootPath: string) => Promise<{ ok: boolean; message: string }>;
      gitStashPush: (rootPath: string, customName?: string) => Promise<{ ok: boolean; message: string }>;
      gitStashApply: (rootPath: string, stashRef: string, pop?: boolean) => Promise<{ ok: boolean; message: string }>;
      gitStashDrop: (rootPath: string, stashRef: string) => Promise<{ ok: boolean; message: string }>;
      gitFetch: (rootPath: string, prune?: boolean) => Promise<{ ok: boolean; message: string }>;
      gitPull: (rootPath: string, rebase?: boolean) => Promise<{ ok: boolean; message: string }>;
      gitPush: (
        rootPath: string,
        forceMode?: 'none' | 'force' | 'force-with-lease'
      ) => Promise<{ ok: boolean; message: string }>;
      gitSetRemote: (rootPath: string, url: string) => Promise<{ ok: boolean; message: string }>;
      gitSaveCredentials: (
        rootPath: string,
        remoteUrl: string,
        username: string,
        password: string
      ) => Promise<{ ok: boolean; message: string }>;
      gitEraseCredentials: (rootPath: string, remoteUrl: string) => Promise<{ ok: boolean; message: string }>;
      gitGetAccount: (rootPath?: string | null, preferredHost?: string) => Promise<GitAccountInfo>;
      gitSaveAccount: (
        rootPath: string | null,
        payload: { userName?: string; userEmail?: string; host?: string; login?: string; token?: string }
      ) => Promise<{ ok: boolean; message: string; account?: GitAccountInfo }>;
      gitSignOutAccount: (
        rootPath: string | null,
        host: string
      ) => Promise<{ ok: boolean; message: string; account?: GitAccountInfo }>;
      gitGetMetadataXmlChildDiff: (rootPath: string, xmlAbsPath: string) => Promise<MetadataXmlChildDiff>;
      openTerminalInFolder: (folderPath: string, shell?: 'powershell' | 'cmd' | 'bash') => Promise<{ ok: boolean; message?: string }>;
      gitCommit: (rootPath: string, message: string, stageAll?: boolean) => Promise<{ ok: boolean; message: string }>;
      gitGetWorkingDiff: (rootPath: string, relPath: string, mode?: 'staged' | 'unstaged') => Promise<GitDiffResult>;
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
      setProxySettings: (
        proxy?: Partial<ProxySettings> | null
      ) => Promise<{ ok: boolean; proxy: ProxySettings; message?: string }>;
      testProxyConnection: (
        proxy?: Partial<ProxySettings> | null
      ) => Promise<{ ok: boolean; message: string }>;
      downloadAndInstallUpdate: (
        downloadUrl: string,
        assetName: string
      ) => Promise<{ ok: boolean; message: string }>;
      openExternalUrl: (url: string) => Promise<boolean>;
      appendLog: (level: 'info' | 'warn' | 'error', message: string) => Promise<boolean>;
      openLogsFolder: () => Promise<string>;
      exportLogFile: (contextSnapshot?: Record<string, unknown>) => Promise<string | null>;
      onUpdateProgress: (
        cb: (payload: { percent: number; receivedBytes: number; totalBytes: number }) => void
      ) => () => void;
      onFileChanged: (cb: (payload: { filePath: string; eventType: string }) => void) => () => void;
      debugGetState: () => Promise<DebugSessionState>;
      debugSetSourceSets: (sourceSets: SourceSetInfo[]) => Promise<boolean>;
      debugStart: (payload: {
        settings: OneCSettings;
        breakpoints: DebugBreakpoint[];
        launchClient: boolean;
        breakOnError?: DebugBreakOnErrorSettings;
        changedExtensions?: DirtyLoadTarget[];
      }) => Promise<{
        ok: boolean;
        message: string;
        debuggerUrl?: string;
        loadedExtensions?: string[];
        log?: string;
      }>;
      debugStop: () => Promise<boolean>;
      debugUpdateBreakpoints: (
        breakpoints: DebugBreakpoint[]
      ) => Promise<{ ok: boolean; syncedCount: number; skippedCount: number }>;
      debugStep: (action: 'Continue' | 'Step' | 'StepIn' | 'StepOut', targetId?: string) => Promise<boolean>;
      debugPause: () => Promise<boolean>;
      debugRunToCursor: (filePath: string, line: number, targetId?: string) => Promise<boolean>;
      debugSetBreakOnError: (settings: DebugBreakOnErrorSettings) => Promise<boolean>;
      debugSetAutoAttach: (types: string[]) => Promise<boolean>;
      debugAttachTarget: (targetId: string, attach: boolean) => Promise<boolean>;
      debugTerminateTarget: (targetId: string) => Promise<boolean>;
      debugSelectFrame: (targetId: string, frameLevel: number) => Promise<boolean>;
      debugEvalLocals: (
        targetId?: string,
        stackLevel?: number
      ) => Promise<{ ok: boolean; variables: DebugVariable[]; error?: string }>;
      debugEvalExpr: (params: {
        pathSteps: DebugCalcPathStep[];
        targetId?: string;
        stackLevel?: number;
        interfaces?: ('context' | 'collection' | 'enum')[];
      }) => Promise<DebugEvalResponse>;
      debugModifyVariable: (params: {
        pathSteps: DebugCalcPathStep[];
        valueExpression: string;
        targetId?: string;
        stackLevel?: number;
      }) => Promise<{ ok: boolean; variable?: DebugVariable; error?: string }>;
      onDebugState: (cb: (state: DebugSessionState) => void) => () => void;
      onLoadProgress: (cb: (label: string) => void) => () => void;
      onDebugLog: (cb: (entry: DebugLogEvent) => void) => () => void;
      onDebugStopped: (
        cb: (payload: {
          targetId: string;
          frame: DebugStackFrame;
          reason: 'breakpoint' | 'step' | 'exception' | 'pause';
          exceptionText?: string;
        }) => void
      ) => () => void;
      // Built-in MCP server API
      mcpGetStatus: () => Promise<McpServerStatus>;
      mcpGetSettings: () => Promise<McpSettings>;
      mcpUpdateSettings: (settings: Partial<McpSettings>) => Promise<McpServerStatus>;
      mcpTestServer: () => Promise<{ ok: boolean; toolCount?: number; latencyMs?: number; message: string }>;
      mcpSyncUiSnapshot: (snapshot: McpUiSnapshot) => void;
      mcpSendUiResult: (result: McpUiCommandResult) => void;
      onMcpStatus: (cb: (status: McpServerStatus) => void) => () => void;
      onMcpUiCommand: (cb: (cmd: McpUiCommand) => void) => () => void;
    };
  }
}
