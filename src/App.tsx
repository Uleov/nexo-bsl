import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Bug,
  Calculator,
  Check,
  CheckCircle2,
  Code2,
  Columns2,
  CornerDownRight,
  Database,
  EyeOff,
  FileDown,
  FileUp,
  FolderDown,
  FolderOpen,
  FolderUp,
  GitBranch,
  LayoutTemplate,
  Link2,
  LocateFixed,
  ListChecks,
  Lock,
  Moon,
  MoreHorizontal,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Puzzle,
  Redo2,
  RefreshCw,
  RotateCw,
  Save,
  Search,
  Settings,
  ShieldAlert,
  Square,
  Sun,
  Terminal,
  Trash2,
  Undo2,
  Unlock,
  User,
  Wrench,
  X,
} from 'lucide-react';
import {
  AgentFileChange,
  AppUpdateInfo,
  CategorySummary,
  CodeSearchMatch,
  DebugBreakOnErrorSettings,
  DebugBreakpoint,
  DebugLogEvent,
  DebugSessionState,
  DebugStackFrame,
  DebugVariable,
  DebugWatchItem,
  EditorTab,
  ExtensionActionKind,
  ExtensionListEntry,
  FormAttributeNode,
  FormCommandNode,
  FormItemNode,
  FormModel,
  FormParameterNode,
  FormSelection,
  GitAccountInfo,
  GitChangedFile,
  GitStatusResult,
  IdeLogEntry,
  IndexedObject,
  MainConfigActionKind,
  McpServerStatus,
  McpUiCommand,
  MetadataAttributeProps,
  MetadataCategoryKey,
  MetadataFormProps,
  MetadataObjectModel,
  MetadataTabularSectionProps,
  ObjectDetails,
  OneCSettings,
  ProjectInfo,
  ProjectSymbolEntry,
  SourceSetInfo,
  SymbolDocPayload,
  SyntaxDiagnostic,
} from './types';
import { applyNexoLintFix, parseBslStructure } from './bsl/bslStructure';
import { computeLineDiff } from './bsl/lineDiff';
import {
  analyzeLocalScope,
  buildLocalMethodSignature,
  parseLocalMethods,
  TYPE_MEMBERS,
} from './bsl/bslIntelliSense';
import {
  clearBslProjectIndexCaches,
  getCommonModuleBslPath,
  getCommonModuleByName,
  getExportedMethodsForModulePath,
  getIndexedObject,
  getObjectManagerModuleBslPath,
  resolveMetadataManager,
  updateBslProjectIndex,
} from './bsl/bslProjectContext';
import { findExactSyntaxEntryByWord } from './bsl/syntaxHelperData';
import { ConfigurationTree, TreeChildAddKind } from './components/ConfigurationTree';
import { FormWizardModal, FormWizardSubmitPayload } from './components/FormWizardModal';
import { MetadataObjectEditor } from './components/MetadataObjectEditor';
import {
  BslEditorPane,
  EditorInsertRequest,
  EnclosingBslMethod,
  InterceptMode,
  QueryBuilderOpenRequest,
} from './components/BslEditorPane';
import { QueryBuilderModal, QueryBuilderMode } from './components/QueryBuilderModal';
import { ProjectPickerModal, RecentProjectEntry } from './components/ProjectPickerModal';
import { WindowResizeGrip } from './components/WindowResizeGrip';
import { DebugSettingsModal } from './components/DebugSettingsModal';
import {
  formatQueryBslLiteral,
  generateQueryWithResultProcessing,
} from './bsl/queryParser';
import { StructurePanel } from './components/StructurePanel';
import { FormEditor } from './components/FormEditor';
import { QuickSearchModal } from './components/QuickSearchModal';
import { SymbolSearchModal } from './components/SymbolSearchModal';
import { PropertyPalette, PropertyTarget } from './components/PropertyPalette';
import { SettingsModal, SettingsSectionId, getAccountInitials } from './components/SettingsModal';
import { UpdateModal } from './components/UpdateModal';
import { ReleasesTab } from './components/ReleasesTab';
import { ExtensionsPanel } from './components/ExtensionsPanel';
import { SyntaxHelperPanel } from './components/SyntaxHelperPanel';
import { SymbolDocTab } from './components/SymbolDocTab';
import { GitPanel } from './components/GitPanel';
import { DiffViewerPane } from './components/DiffViewerPane';
import { SpreadsheetViewer } from './components/SpreadsheetViewer';
import { isSpreadsheetXml } from './bsl/mxlParser';
import {
  EventCallType,
  EventExecMode,
  EventHandlerCreateRequest,
  EventHandlerModal,
} from './components/EventHandlerModal';
import { DebugSidebar } from './components/DebugSidebar';
import { DebugToolbar } from './components/DebugToolbar';
import { BreakpointConditionModal, BreakpointsModal } from './components/BreakpointsModal';
import { DebugEvaluateModal } from './components/DebugEvaluateModal';

const SETTINGS_STORAGE_KEY = 'nexo_bsl_settings_v1';
const LEGACY_SETTINGS_KEY = '1c_studio_settings_v1';
const LAST_PROJECT_STORAGE_KEY = 'nexo_bsl_last_project';
const RECENT_PROJECTS_STORAGE_KEY = 'nexo_bsl_recent_projects_v1';
const STARTUP_AUTO_OPEN_KEY = 'nexo_bsl_startup_auto_open_v1';
const EXT_TOGGLES_STORAGE_KEY = 'nexo_bsl_ext_toggles_v1';

function extractFolderName(p: string): string {
  const cleaned = p.replace(/[\\/]+$/, '');
  const parts = cleaned.split(/[\\/]/);
  return parts[parts.length - 1] || p;
}

function loadRecentProjects(): RecentProjectEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_PROJECTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as RecentProjectEntry[];
      if (Array.isArray(parsed)) {
        return parsed.filter((x) => x && typeof x.path === 'string' && x.path.trim());
      }
    }
    const last = localStorage.getItem(LAST_PROJECT_STORAGE_KEY);
    if (last && last.trim()) {
      return [{ path: last, name: extractFolderName(last), lastOpenedAt: Date.now() }];
    }
  } catch {
    // ignore
  }
  return [];
}

function saveRecentProjects(list: RecentProjectEntry[]): void {
  try {
    localStorage.setItem(RECENT_PROJECTS_STORAGE_KEY, JSON.stringify(list.slice(0, 12)));
  } catch {
    // ignore
  }
}

function upsertRecentProject(list: RecentProjectEntry[], rootPath: string): RecentProjectEntry[] {
  const norm = rootPath.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
  const next: RecentProjectEntry[] = [
    { path: rootPath, name: extractFolderName(rootPath), lastOpenedAt: Date.now() },
    ...list.filter((x) => x.path.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase() !== norm),
  ].slice(0, 12);
  saveRecentProjects(next);
  return next;
}
const DIRTY_EXTENSIONS_STORAGE_KEY = 'nexo_bsl_dirty_extensions_v1';
const EXT_LAST_LOADED_STORAGE_KEY = 'nexo_bsl_ext_last_loaded_v1';
const BREAKPOINTS_STORAGE_KEY = 'nexo_bsl_breakpoints_v1';
const WATCHES_STORAGE_KEY = 'nexo_bsl_watches_v1';

const DEFAULT_DEBUG_SESSION: DebugSessionState = {
  status: 'idle',
  debuggerUrl: null,
  infoBaseAlias: 'DefAlias',
  managedDbgsPid: null,
  targets: [],
  activeTargetId: null,
  activeFrameLevel: 0,
  breakOnError: { stopOnErrors: false, analyzeErrorStr: false, patterns: [] },
  autoAttachTypes: [
    'Client',
    'ManagedClient',
    'WEBClient',
    'Server',
    'ServerEmulation',
    'JOB',
    'JobFileMode',
    'HTTPService',
    'WEBService',
  ],
};

function normFileKey(p: string): string {
  return (p || '').replace(/\//g, '\\').toLowerCase();
}

function loadSavedBreakpoints(rootPath: string): DebugBreakpoint[] {
  try {
    const raw = localStorage.getItem(BREAKPOINTS_STORAGE_KEY);
    if (!raw) return [];
    const all = JSON.parse(raw) as Record<string, DebugBreakpoint[]>;
    const key = rootPath.replace(/\\/g, '/').toLowerCase();
    return Array.isArray(all[key]) ? all[key] : [];
  } catch {
    return [];
  }
}

function saveBreakpointsForProject(rootPath: string, bps: DebugBreakpoint[]): void {
  try {
    const raw = localStorage.getItem(BREAKPOINTS_STORAGE_KEY);
    const all: Record<string, DebugBreakpoint[]> = raw ? JSON.parse(raw) : {};
    const key = rootPath.replace(/\\/g, '/').toLowerCase();
    if (bps.length === 0) delete all[key];
    else all[key] = bps;
    localStorage.setItem(BREAKPOINTS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}

function loadSavedWatches(): DebugWatchItem[] {
  try {
    const raw = localStorage.getItem(WATCHES_STORAGE_KEY);
    if (!raw) return [];
    const exprs = JSON.parse(raw) as string[];
    if (!Array.isArray(exprs)) return [];
    return exprs
      .filter((e) => typeof e === 'string' && e.trim())
      .map((expression, i) => ({ id: `w_${i}_${Date.now()}`, expression }));
  } catch {
    return [];
  }
}

function saveWatchesList(watches: DebugWatchItem[]): void {
  try {
    localStorage.setItem(WATCHES_STORAGE_KEY, JSON.stringify(watches.map((w) => w.expression)));
  } catch {
    // ignore
  }
}

type DirtyExtensionsMap = Record<string, { name: string; sourcePath: string; files?: string[] }>;

function compareVersionStrings(a?: string, b?: string): number {
  const pa = String(a || '')
    .trim()
    .split('.')
    .map((x) => Number.parseInt(x, 10));
  const pb = String(b || '')
    .trim()
    .split('.')
    .map((x) => Number.parseInt(x, 10));
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const na = Number.isFinite(pa[i]) ? pa[i] : 0;
    const nb = Number.isFinite(pb[i]) ? pb[i] : 0;
    if (na !== nb) return na - nb;
  }
  return 0;
}

function normExtKey(p: string): string {
  return p.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
}

function loadExtLastLoadedMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(EXT_LAST_LOADED_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function recordExtLoadedNow(sourcePaths: string[]): void {
  try {
    const map = loadExtLastLoadedMap();
    const now = Date.now();
    for (const p of sourcePaths) {
      if (p) map[normExtKey(p)] = now;
    }
    localStorage.setItem(EXT_LAST_LOADED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function loadSavedDirtyExtensions(rootPath: string): DirtyExtensionsMap {
  try {
    const raw = localStorage.getItem(DIRTY_EXTENSIONS_STORAGE_KEY);
    if (!raw) return {};
    const all = JSON.parse(raw) as Record<string, DirtyExtensionsMap>;
    const key = rootPath.replace(/\\/g, '/').toLowerCase();
    return all[key] && typeof all[key] === 'object' ? all[key] : {};
  } catch {
    return {};
  }
}

async function missingExtensionKeys(queue: DirtyExtensionsMap): Promise<string[]> {
  const keys = Object.keys(queue);
  const found = await Promise.all(keys.map(key => window.ideApi.hasExtensionXml(queue[key].sourcePath)));
  return keys.filter((_, i) => !found[i]);
}

function saveDirtyExtensionsForProject(rootPath: string, map: DirtyExtensionsMap): void {
  try {
    const raw = localStorage.getItem(DIRTY_EXTENSIONS_STORAGE_KEY);
    const all: Record<string, DirtyExtensionsMap> = raw ? JSON.parse(raw) : {};
    const key = rootPath.replace(/\\/g, '/').toLowerCase();
    if (Object.keys(map).length === 0) {
      delete all[key];
    } else {
      all[key] = map;
    }
    localStorage.setItem(DIRTY_EXTENSIONS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}

type ExtToggleState = { active?: boolean; safeMode?: boolean };
type ExtTogglesMap = Record<string, ExtToggleState>;

function extToggleKey(ext: { name: string; xmlPath?: string }): string {
  return (ext.xmlPath || ext.name).replace(/\\/g, '/').toLowerCase();
}

function loadSavedExtToggles(rootPath: string): ExtTogglesMap {
  try {
    const raw = localStorage.getItem(EXT_TOGGLES_STORAGE_KEY);
    if (!raw) return {};
    const all = JSON.parse(raw) as Record<string, ExtTogglesMap>;
    const key = rootPath.replace(/\\/g, '/').toLowerCase();
    return all[key] && typeof all[key] === 'object' ? all[key] : {};
  } catch {
    return {};
  }
}

function saveExtTogglesForProject(rootPath: string, map: ExtTogglesMap): void {
  try {
    const raw = localStorage.getItem(EXT_TOGGLES_STORAGE_KEY);
    const all: Record<string, ExtTogglesMap> = raw ? JSON.parse(raw) : {};
    const key = rootPath.replace(/\\/g, '/').toLowerCase();
    if (Object.keys(map).length === 0) {
      delete all[key];
    } else {
      all[key] = map;
    }
    localStorage.setItem(EXT_TOGGLES_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}

function applySavedExtToggles(rootPath: string | null | undefined, list: ExtensionListEntry[]): ExtensionListEntry[] {
  if (!rootPath) return list;
  const saved = loadSavedExtToggles(rootPath);
  if (Object.keys(saved).length === 0) return list;
  return list.map((ext) => {
    const ov = saved[extToggleKey(ext)];
    if (!ov) return ext;
    return {
      ...ext,
      active: typeof ov.active === 'boolean' ? ov.active : ext.active,
      safeMode: typeof ov.safeMode === 'boolean' ? ov.safeMode : ext.safeMode,
    };
  });
}

const DEFAULT_SETTINGS: OneCSettings = {
  platformExePath: '',
  connectionType: 'file',
  infobasePath: '',
  serverName: 'localhost',
  refName: '',
  customConnString: '',
  userName: '',
  password: '',
  extensionName: '',
  extensionSourcePath: '',
  cfeOutputPath: '',
  autoBuildCfeOnSave: false,
  autoLoadToDbBeforeRun: true,
  extraArgs: '',
  proxy: {
    mode: 'system',
    protocol: 'http',
    host: '',
    port: '',
    username: '',
    password: '',
  },
};

function loadSavedSettings(): OneCSettings {
  try {
    const raw =
      localStorage.getItem(SETTINGS_STORAGE_KEY) || localStorage.getItem(LEGACY_SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return DEFAULT_SETTINGS;
}

function updateFormItemByUid(
  items: FormItemNode[],
  uid: string,
  updater: (it: FormItemNode) => FormItemNode
): FormItemNode[] {
  return items.map((it) => {
    if (it.uid === uid) return updater(it);
    if (it.children.length > 0) {
      return { ...it, children: updateFormItemByUid(it.children, uid, updater) };
    }
    return it;
  });
}

function applyRangeEditToText(
  content: string,
  range: { startLineNumber: number; startColumn: number; endLineNumber: number; endColumn: number },
  replacement: string
): string {
  const eol = content.includes('\r\n') ? '\r\n' : '\n';
  const lines = content.split(/\r?\n/);
  const sLine = Math.max(0, Math.min(lines.length - 1, range.startLineNumber - 1));
  const eLine = Math.max(0, Math.min(lines.length - 1, range.endLineNumber - 1));
  const before = (lines[sLine] ?? '').slice(0, Math.max(0, range.startColumn - 1));
  const after = (lines[eLine] ?? '').slice(Math.max(0, range.endColumn - 1));
  const inserted = replacement.replace(/\r?\n/g, eol);
  const head = lines.slice(0, sLine);
  const tail = lines.slice(eLine + 1);
  return [...head, `${before}${inserted}${after}`, ...tail].join(eol);
}

export const App: React.FC = () => {
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>('light');
  const [project, setProject] = useState<ProjectInfo | null>(null);
  const [recentProjects, setRecentProjects] = useState<RecentProjectEntry[]>(loadRecentProjects);
  const [startupMode, setStartupMode] = useState<'checking' | 'launcher' | 'editor'>('checking');
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [autoOpenLastProject, setAutoOpenLastProject] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STARTUP_AUTO_OPEN_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [categoriesBySet, setCategoriesBySet] = useState<Record<string, CategorySummary[]>>({});
  const categoriesBySetRef = useRef<Record<string, CategorySummary[]>>({});
  categoriesBySetRef.current = categoriesBySet;
  const [detailsCache, setDetailsCache] = useState<Record<string, ObjectDetails>>({});
  const detailsCacheRef = useRef<Record<string, ObjectDetails>>({});
  detailsCacheRef.current = detailsCache;
  const inFlightLoadsRef = useRef<Map<string, Promise<ObjectDetails>>>(new Map());
  const [loadingObjectIds, setLoadingObjectIds] = useState<Record<string, boolean>>({});
  const [indexing, setIndexing] = useState(false);

  const [leftActivity, setLeftActivity] = useState<'tree' | 'codeSearch' | 'git' | 'debug'>('tree');
  const [rightTab, setRightTab] = useState<'structure' | 'properties' | 'syntax'>('structure');
  const [leftWidth, setLeftWidth] = useState<number>(() => {
    const v = Number(localStorage.getItem('nexo_bsl_left_w'));
    const raw = Number.isFinite(v) && v >= 200 && v <= 700 ? v : 300;
    const maxSafe = Math.max(220, Math.floor((window.innerWidth - 480) * 0.48));
    return Math.min(raw, maxSafe);
  });
  const [rightWidth, setRightWidth] = useState<number>(() => {
    const v = Number(localStorage.getItem('nexo_bsl_right_w'));
    const raw = Number.isFinite(v) && v >= 220 && v <= 760 ? v : 300;
    const maxSafe = Math.max(220, Math.floor((window.innerWidth - 480) * 0.48));
    return Math.min(raw, maxSafe);
  });
  const [rightPanelCollapsed, setRightPanelCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('nexo_bsl_right_collapsed') === '1';
  });

  // Always guarantee at least 420px for the central editor area on startup and window resize
  useEffect(() => {
    const clampPanels = () => {
      const minCenter = 420;
      const chrome = 60;
      const budget = Math.max(440, window.innerWidth - chrome - minCenter);
      if (rightPanelCollapsed) {
        setLeftWidth((lw) => Math.min(lw, Math.max(220, budget)));
      } else {
        setRightWidth((rw) => {
          setLeftWidth((lw) => {
            if (lw + rw <= budget) return lw;
            return Math.max(220, Math.min(lw, Math.floor(budget * 0.5)));
          });
          return Math.max(220, Math.min(rw, Math.floor(budget * 0.5)));
        });
      }
    };
    clampPanels();
    let timer = 0;
    const scheduleClamp = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(clampPanels, 100);
    };
    window.addEventListener('resize', scheduleClamp);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', scheduleClamp);
    };
  }, [rightPanelCollapsed]);
  const toggleRightPanel = useCallback((next?: boolean) => {
    setRightPanelCollapsed((prev) => {
      const val = typeof next === 'boolean' ? next : !prev;
      localStorage.setItem('nexo_bsl_right_collapsed', val ? '1' : '0');
      return val;
    });
  }, []);
  const [bottomHeight, setBottomHeight] = useState<number>(210);
  const [gitStatus, setGitStatus] = useState<GitStatusResult | null>(null);
  const [gitLoading, setGitLoading] = useState(false);
  const [gitNotice, setGitNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [syntaxLookup, setSyntaxLookup] = useState<{ word: string; seq: number } | null>(null);
  const [insertRequest, setInsertRequest] = useState<EditorInsertRequest | null>(null);
  const [bottomTab, setBottomTab] = useState<'problems' | 'logs' | 'search' | 'debug'>('logs');
  const [bottomOpen, setBottomOpen] = useState(false);
  const bottomTabsBarRef = useRef<HTMLDivElement | null>(null);
  const [bottomTabsWidth, setBottomTabsWidth] = useState(900);
  const [bottomOverflowMenu, setBottomOverflowMenu] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!bottomOpen) return;
    const el = bottomTabsBarRef.current;
    if (!el) return;
    // The tab overflow menu only needs the settled width, not every drag pixel.
    let timer = 0;
    setBottomTabsWidth(el.clientWidth);
    const ro = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setBottomTabsWidth(el.clientWidth), 100);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      window.clearTimeout(timer);
    };
  }, [bottomOpen]);

  useEffect(() => {
    if (!bottomOverflowMenu) return;
    const close = () => setBottomOverflowMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('resize', close);
    };
  }, [bottomOverflowMenu]);

  const [tabs, setTabs] = useState<EditorTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [cursorPos, setCursorPos] = useState({ line: 1, column: 1 });

  const [formSubViews, setFormSubViews] = useState<Record<string, 'design' | 'module' | 'xml'>>({});
  const [formSelections, setFormSelections] = useState<Record<string, FormSelection>>({});

  const [selectedMetaAttr, setSelectedMetaAttr] = useState<MetadataAttributeProps | null>(null);
  const [savedMetaAttrJson, setSavedMetaAttrJson] = useState<string>('');
  const [selectedMetaTs, setSelectedMetaTs] = useState<MetadataTabularSectionProps | null>(null);
  const [savedMetaTsJson, setSavedMetaTsJson] = useState<string>('');
  const [selectedMetaObj, setSelectedMetaObj] = useState<MetadataObjectModel | null>(null);
  const [selectedMetaObjCtx, setSelectedMetaObjCtx] = useState<{ obj: IndexedObject; ss: SourceSetInfo } | null>(null);
  const [savedMetaObjJson, setSavedMetaObjJson] = useState<string>('');
  const [selectedMetaForm, setSelectedMetaForm] = useState<MetadataFormProps | null>(null);
  const [selectedMetaFormCtx, setSelectedMetaFormCtx] = useState<{ obj: IndexedObject; ss: SourceSetInfo } | null>(null);
  const [savedMetaFormJson, setSavedMetaFormJson] = useState<string>('');
  const [formWizardCtx, setFormWizardCtx] = useState<{
    obj: IndexedObject;
    ss: SourceSetInfo;
    model: MetadataObjectModel;
    namePrefix?: string;
    extraExistingNames?: string[];
  } | null>(null);

  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [symbolSearchOpen, setSymbolSearchOpen] = useState(false);
  const [splitTabIds, setSplitTabIds] = useState<string[]>([]);
  const [movedToSplitIds, setMovedToSplitIds] = useState<string[]>([]);
  const [splitTabId, setSplitTabId] = useState<string | null>(null);
  const [splitRatio, setSplitRatio] = useState<number>(0.5);
  const [dragTabInfo, setDragTabInfo] = useState<{ tabId: string; fromPane: 'left' | 'right' } | null>(null);
  const [dragDropZone, setDragDropZone] = useState<'none' | 'right-edge' | 'left-bar' | 'right-bar'>('none');
  const [dragOverTab, setDragOverTab] = useState<{ key: string; side: 'left' | 'right' } | null>(null);
  const editorStageRef = useRef<HTMLDivElement | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState<'default' | SettingsSectionId>('default');
  const [gitAccount, setGitAccount] = useState<GitAccountInfo | null>(null);
  const [dirtyExtPopoverX, setDirtyExtPopoverX] = useState<number | null>(null);
  const [mcpStatus, setMcpStatus] = useState<McpServerStatus | null>(null);
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [configMenuOpen, setConfigMenuOpen] = useState(false);
  const [debugMenuOpen, setDebugMenuOpen] = useState(false);

  // Debugger state
  const [debugSession, setDebugSession] = useState<DebugSessionState>(DEFAULT_DEBUG_SESSION);
  const debugSessionRef = useRef<DebugSessionState>(debugSession);
  debugSessionRef.current = debugSession;
  const [breakpoints, setBreakpoints] = useState<DebugBreakpoint[]>([]);
  const breakpointsRef = useRef<DebugBreakpoint[]>(breakpoints);
  breakpointsRef.current = breakpoints;
  const [localVariables, setLocalVariables] = useState<DebugVariable[]>([]);
  const localVariablesRef = useRef<DebugVariable[]>(localVariables);
  localVariablesRef.current = localVariables;
  const [localsLoading, setLocalsLoading] = useState(false);
  const [watches, setWatches] = useState<DebugWatchItem[]>(loadSavedWatches);
  const watchesRef = useRef<DebugWatchItem[]>(watches);
  watchesRef.current = watches;
  const [debugLogs, setDebugLogs] = useState<DebugLogEvent[]>([]);
  const [breakpointsModalOpen, setBreakpointsModalOpen] = useState(false);
  const [debugSettingsOpen, setDebugSettingsOpen] = useState(false);
  const [editingBreakpoint, setEditingBreakpoint] = useState<DebugBreakpoint | null>(null);
  const [evaluateModal, setEvaluateModal] = useState<{ open: boolean; expr: string }>({
    open: false,
    expr: '',
  });
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [appVersion, setAppVersion] = useState<string>('');
  const [hasUpdateAvailable, setHasUpdateAvailable] = useState<boolean>(false);
  const [oneCSettings, setOneCSettings] = useState<OneCSettings>(loadSavedSettings);
  const [busyTask, setBusyTask] = useState<string | null>(null);
  const [taskProgress, setTaskProgress] = useState<{
    key: string;
    label: string;
    startedAt: number;
    estMs: number;
    done?: { ok: boolean; text: string; durationMs: number };
  } | null>(null);
  const [progressNow, setProgressNow] = useState<number>(Date.now());
  const taskClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [folderDiagnostics, setFolderDiagnostics] = useState<SyntaxDiagnostic[]>([]);
  const [extensionsList, setExtensionsList] = useState<ExtensionListEntry[]>([]);
  const [dirtyExtensions, setDirtyExtensions] = useState<DirtyExtensionsMap>({});
  const trackedSavedFilesRef = useRef<Record<string, string[]>>({});
  const extensionsListRef = useRef<ExtensionListEntry[]>(extensionsList);
  extensionsListRef.current = extensionsList;
  const dirtyExtensionsRef = useRef(dirtyExtensions);
  dirtyExtensionsRef.current = dirtyExtensions;

  useEffect(() => {
    if (!project?.rootPath) return;
    saveDirtyExtensionsForProject(project.rootPath, dirtyExtensions);
  }, [project?.rootPath, dirtyExtensions]);
  const [codeQuery, setCodeQuery] = useState('');
  const [codeResults, setCodeResults] = useState<CodeSearchMatch[]>([]);
  const [searchingCode, setSearchingCode] = useState(false);

  const [logs, setLogs] = useState<IdeLogEntry[]>([]);
  const [eventCreateReq, setEventCreateReq] = useState<EventHandlerCreateRequest | null>(null);
  const [pendingCloseTab, setPendingCloseTab] = useState<EditorTab | null>(null);
  const [formHistory, setFormHistory] = useState<
    Record<string, { past: FormModel[]; future: FormModel[] }>
  >({});
  const [metaHistory, setMetaHistory] = useState<
    Record<string, { past: MetadataObjectModel[]; future: MetadataObjectModel[] }>
  >({});
  const [treeXmlHistory, setTreeXmlHistory] = useState<{
    past: { xmlPath: string; obj: IndexedObject; ss: SourceSetInfo; before: string; after: string; label: string }[];
    future: { xmlPath: string; obj: IndexedObject; ss: SourceSetInfo; before: string; after: string; label: string }[];
  }>({ past: [], future: [] });

  type PropSnapshot =
    | { kind: 'attr'; data: MetadataAttributeProps }
    | { kind: 'obj'; data: MetadataObjectModel }
    | { kind: 'ts'; data: MetadataTabularSectionProps }
    | { kind: 'form'; data: MetadataFormProps };

  const [propHistory, setPropHistory] = useState<{
    past: PropSnapshot[];
    future: PropSnapshot[];
  }>({ past: [], future: [] });

  const updateSelectedMetaAttr = useCallback((next: MetadataAttributeProps) => {
    setSelectedMetaAttr((prev) => {
      if (prev) {
        setPropHistory((h) => ({ past: [...h.past.slice(-49), { kind: 'attr', data: prev }], future: [] }));
      }
      return next;
    });
  }, []);

  const updateSelectedMetaObj = useCallback((next: MetadataObjectModel) => {
    setSelectedMetaObj((prev) => {
      if (prev) {
        setPropHistory((h) => ({ past: [...h.past.slice(-49), { kind: 'obj', data: prev }], future: [] }));
      }
      return next;
    });
  }, []);

  const updateSelectedMetaTs = useCallback((next: MetadataTabularSectionProps) => {
    setSelectedMetaTs((prev) => {
      if (prev) {
        setPropHistory((h) => ({ past: [...h.past.slice(-49), { kind: 'ts', data: prev }], future: [] }));
      }
      return next;
    });
  }, []);

  const updateSelectedMetaForm = useCallback((next: MetadataFormProps) => {
    setSelectedMetaForm((prev) => {
      if (prev) {
        setPropHistory((h) => ({ past: [...h.past.slice(-49), { kind: 'form', data: prev }], future: [] }));
      }
      return next;
    });
  }, []);

  const applyFormModelChange = useCallback((tabId: string, nextModel: FormModel) => {
    const cur = tabsRef.current.find((t) => t.id === tabId)?.formModel;
    if (cur) {
      setFormHistory((prev) => {
        const entry = prev[tabId] ?? { past: [], future: [] };
        return {
          ...prev,
          [tabId]: {
            past: [...entry.past.slice(-49), cur],
            future: [],
          },
        };
      });
    }
    setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, formModel: nextModel } : t)));
  }, []);

  const applyMetaModelChange = useCallback((tabId: string, nextModel: MetadataObjectModel) => {
    const cur = tabsRef.current.find((t) => t.id === tabId)?.metadataModel;
    if (cur) {
      setMetaHistory((prev) => {
        const entry = prev[tabId] ?? { past: [], future: [] };
        return {
          ...prev,
          [tabId]: {
            past: [...entry.past.slice(-49), cur],
            future: [],
          },
        };
      });
    }
    setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, metadataModel: nextModel } : t)));
  }, []);

  const handleGlobalUndo = useCallback(async () => {
    if (propHistory.past.length > 0) {
      const prevSnap = propHistory.past[propHistory.past.length - 1];
      let curSnap: PropSnapshot | null = null;
      if (prevSnap.kind === 'attr' && selectedMetaAttr) curSnap = { kind: 'attr', data: selectedMetaAttr };
      else if (prevSnap.kind === 'obj' && selectedMetaObj) curSnap = { kind: 'obj', data: selectedMetaObj };
      else if (prevSnap.kind === 'ts' && selectedMetaTs) curSnap = { kind: 'ts', data: selectedMetaTs };
      else if (prevSnap.kind === 'form' && selectedMetaForm) curSnap = { kind: 'form', data: selectedMetaForm };
      if (curSnap) {
        setPropHistory((h) => ({
          past: h.past.slice(0, -1),
          future: [curSnap!, ...h.future.slice(0, 49)],
        }));
        if (prevSnap.kind === 'attr') setSelectedMetaAttr(prevSnap.data);
        else if (prevSnap.kind === 'obj') setSelectedMetaObj(prevSnap.data);
        else if (prevSnap.kind === 'ts') setSelectedMetaTs(prevSnap.data);
        else if (prevSnap.kind === 'form') setSelectedMetaForm(prevSnap.data);
        return;
      }
    }
    const tab = tabsRef.current.find((t) => t.id === activeTabId);
    if (tab && tab.kind === 'form' && tab.formModel && (formSubViews[tab.id] ?? 'design') === 'design') {
      const entry = formHistory[tab.id];
      if (entry && entry.past.length > 0) {
        const previous = entry.past[entry.past.length - 1];
        const current = tab.formModel;
        setFormHistory((prev) => ({
          ...prev,
          [tab.id]: {
            past: entry.past.slice(0, -1),
            future: [current, ...entry.future.slice(0, 49)],
          },
        }));
        setTabs((prev) => prev.map((t) => (t.id === tab.id ? { ...t, formModel: previous } : t)));
        return;
      }
    }
    if (tab && tab.kind === 'metadata' && tab.metadataModel) {
      const entry = metaHistory[tab.id];
      if (entry && entry.past.length > 0) {
        const previous = entry.past[entry.past.length - 1];
        const current = tab.metadataModel;
        setMetaHistory((prev) => ({
          ...prev,
          [tab.id]: {
            past: entry.past.slice(0, -1),
            future: [current, ...entry.future.slice(0, 49)],
          },
        }));
        setTabs((prev) => prev.map((t) => (t.id === tab.id ? { ...t, metadataModel: previous } : t)));
        return;
      }
    }
    if (treeXmlHistory.past.length > 0) {
      const last = treeXmlHistory.past[treeXmlHistory.past.length - 1];
      try {
        markSelfWrite(last.xmlPath);
        await window.ideApi.writeFile(last.xmlPath, last.before, false);
        setTreeXmlHistory((prev) => ({
          past: prev.past.slice(0, -1),
          future: [last, ...prev.future.slice(0, 49)],
        }));
        setSelectedMetaAttr(null);
        setSelectedMetaTs(null);
        const refreshed = await window.ideApi.loadObjectDetails(last.obj);
        setDetailsCache((prev) => ({ ...prev, [last.obj.id]: refreshed }));
        const openTab = tabsRef.current.find((t) => t.kind === 'metadata' && t.filePath === last.xmlPath);
        if (openTab) await refreshMetadataTab(openTab.id, last.obj, last.ss);
        addLog('info', `Отменено: ${last.label}`);
      } catch (err) {
        addLog('error', `Ошибка отмены: ${String(err)}`);
      }
      return;
    }
    document.execCommand('undo');
  }, [
    activeTabId,
    formSubViews,
    formHistory,
    metaHistory,
    treeXmlHistory,
    propHistory,
    selectedMetaAttr,
    selectedMetaObj,
    selectedMetaTs,
    selectedMetaForm,
  ]);

  const handleGlobalRedo = useCallback(async () => {
    if (propHistory.future.length > 0) {
      const nextSnap = propHistory.future[0];
      let curSnap: PropSnapshot | null = null;
      if (nextSnap.kind === 'attr' && selectedMetaAttr) curSnap = { kind: 'attr', data: selectedMetaAttr };
      else if (nextSnap.kind === 'obj' && selectedMetaObj) curSnap = { kind: 'obj', data: selectedMetaObj };
      else if (nextSnap.kind === 'ts' && selectedMetaTs) curSnap = { kind: 'ts', data: selectedMetaTs };
      else if (nextSnap.kind === 'form' && selectedMetaForm) curSnap = { kind: 'form', data: selectedMetaForm };
      if (curSnap) {
        setPropHistory((h) => ({
          past: [...h.past.slice(-49), curSnap!],
          future: h.future.slice(1),
        }));
        if (nextSnap.kind === 'attr') setSelectedMetaAttr(nextSnap.data);
        else if (nextSnap.kind === 'obj') setSelectedMetaObj(nextSnap.data);
        else if (nextSnap.kind === 'ts') setSelectedMetaTs(nextSnap.data);
        else if (nextSnap.kind === 'form') setSelectedMetaForm(nextSnap.data);
        return;
      }
    }
    const tab = tabsRef.current.find((t) => t.id === activeTabId);
    if (tab && tab.kind === 'form' && tab.formModel && (formSubViews[tab.id] ?? 'design') === 'design') {
      const entry = formHistory[tab.id];
      if (entry && entry.future.length > 0) {
        const next = entry.future[0];
        const current = tab.formModel;
        setFormHistory((prev) => ({
          ...prev,
          [tab.id]: {
            past: [...entry.past.slice(-49), current],
            future: entry.future.slice(1),
          },
        }));
        setTabs((prev) => prev.map((t) => (t.id === tab.id ? { ...t, formModel: next } : t)));
        return;
      }
    }
    if (tab && tab.kind === 'metadata' && tab.metadataModel) {
      const entry = metaHistory[tab.id];
      if (entry && entry.future.length > 0) {
        const next = entry.future[0];
        const current = tab.metadataModel;
        setMetaHistory((prev) => ({
          ...prev,
          [tab.id]: {
            past: [...entry.past.slice(-49), current],
            future: entry.future.slice(1),
          },
        }));
        setTabs((prev) => prev.map((t) => (t.id === tab.id ? { ...t, metadataModel: next } : t)));
        return;
      }
    }
    if (treeXmlHistory.future.length > 0) {
      const nextItem = treeXmlHistory.future[0];
      try {
        markSelfWrite(nextItem.xmlPath);
        await window.ideApi.writeFile(nextItem.xmlPath, nextItem.after, false);
        setTreeXmlHistory((prev) => ({
          past: [...prev.past.slice(-49), nextItem],
          future: prev.future.slice(1),
        }));
        const refreshed = await window.ideApi.loadObjectDetails(nextItem.obj);
        setDetailsCache((prev) => ({ ...prev, [nextItem.obj.id]: refreshed }));
        const openTab = tabsRef.current.find((t) => t.kind === 'metadata' && t.filePath === nextItem.xmlPath);
        if (openTab) await refreshMetadataTab(openTab.id, nextItem.obj, nextItem.ss);
        addLog('info', `Повторено: ${nextItem.label}`);
      } catch (err) {
        addLog('error', `Ошибка повтора: ${String(err)}`);
      }
      return;
    }
    document.execCommand('redo');
  }, [
    activeTabId,
    formSubViews,
    formHistory,
    metaHistory,
    treeXmlHistory,
    propHistory,
    selectedMetaAttr,
    selectedMetaObj,
    selectedMetaTs,
    selectedMetaForm,
  ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const isUndo = e.code === 'KeyZ' && !e.shiftKey;
      const isRedo = e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey);
      if (!isUndo && !isRedo) return;
      const el = document.activeElement as HTMLElement | null;
      const tag = (el?.tagName || '').toLowerCase();
      const isTextInput =
        tag === 'textarea' ||
        el?.isContentEditable ||
        (tag === 'input' &&
          !['checkbox', 'radio', 'button', 'submit'].includes((el as HTMLInputElement).type));
      const inMonaco = Boolean(el?.closest('.monaco-editor'));
      if (inMonaco) return;
      const hasPropHist = isUndo ? propHistory.past.length > 0 : propHistory.future.length > 0;
      if (isTextInput && !hasPropHist) return;
      const tab = tabsRef.current.find((t) => t.id === activeTabId);
      const inFormDesign = Boolean(tab && tab.kind === 'form' && (formSubViews[tab.id] ?? 'design') === 'design');
      const inMetadata = Boolean(tab && tab.kind === 'metadata');
      const hasTreeHist = isUndo ? treeXmlHistory.past.length > 0 : treeXmlHistory.future.length > 0;
      if (!inFormDesign && !inMetadata && !hasTreeHist && !hasPropHist) return;
      e.preventDefault();
      if (isUndo) void handleGlobalUndo();
      else void handleGlobalRedo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTabId, formSubViews, treeXmlHistory, propHistory, handleGlobalUndo, handleGlobalRedo]);

  const recentSelfWritesRef = useRef<Map<string, number>>(new Map());
  const tabsRef = useRef<EditorTab[]>(tabs);
  tabsRef.current = tabs;
  const projectRef = useRef<ProjectInfo | null>(project);
  projectRef.current = project;
  const [agentChanges, setAgentChanges] = useState<AgentFileChange[]>([]);
  const agentChangesRef = useRef<AgentFileChange[]>(agentChanges);
  agentChangesRef.current = agentChanges;
  const suppressAgentTrackingUntilRef = useRef<number>(0);
  const gitRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const markExtensionDirtyByPath = useCallback((filePath?: string) => {
    if (!filePath || /(?:^|[\\/])ConfigDumpInfo\.xml$/i.test(filePath)) return;
    const norm = filePath.replace(/\//g, '\\').toLowerCase();
    // Track saved relative file path per sourceSet (supports both main config and extensions for partial load)
    const allSets = [...(projectRef.current?.sourceSets ?? [])].sort(
      (a, b) => b.absPath.length - a.absPath.length
    );
    for (const ss of allSets) {
      if ((ss.type !== 'CONFIGURATION' && ss.type !== 'EXTENSION') || !ss.absPath) continue;
      const ssBase = ss.absPath.replace(/\//g, '\\').replace(/\\+$/, '');
      const ssBaseLow = ssBase.toLowerCase();
      if (norm.startsWith(`${ssBaseLow}\\`)) {
        const rel = filePath.replace(/\//g, '\\').slice(ssBase.length + 1).replace(/\\/g, '/');
        if (rel) {
          const cur = trackedSavedFilesRef.current[ss.absPath] ?? [];
          if (!cur.includes(rel)) {
            trackedSavedFilesRef.current[ss.absPath] = [...cur, rel];
          }
        }
        break;
      }
    }

    const candidates: { name: string; sourcePath: string }[] = [];
    for (const ss of projectRef.current?.sourceSets ?? []) {
      if (ss.type === 'EXTENSION' && ss.absPath) {
        candidates.push({ name: ss.configName || ss.name, sourcePath: ss.absPath });
      }
    }
    for (const ext of extensionsListRef.current) {
      if (ext.xmlPath) {
        candidates.push({ name: ext.name, sourcePath: ext.xmlPath });
      }
    }
    for (const c of candidates) {
      const cleanBase = c.sourcePath.replace(/\//g, '\\').replace(/\\+$/, '');
      const base = cleanBase.toLowerCase();
      if (norm === base || norm.startsWith(`${base}\\`)) {
        const rel = norm.startsWith(`${base}\\`)
          ? filePath.replace(/\//g, '\\').slice(cleanBase.length + 1).replace(/\\/g, '/')
          : '';
        setDirtyExtensions((prev) => {
          const existing = prev[base];
          const prevFiles = existing?.files ?? [];
          const nextFiles = rel && !prevFiles.includes(rel) ? [...prevFiles, rel] : prevFiles;
          return { ...prev, [base]: { ...c, files: nextFiles.length > 0 ? nextFiles : undefined } };
        });
        return;
      }
    }
  }, []);

  const markSelfWrite = useCallback(
    (filePath?: string) => {
      if (!filePath) return;
      recentSelfWritesRef.current.set(filePath.toLowerCase(), Date.now());
      markExtensionDirtyByPath(filePath);
    },
    [markExtensionDirtyByPath]
  );

  const addLog = useCallback((level: IdeLogEntry['level'], message: string) => {
    const time = new Date().toLocaleTimeString('ru-RU');
    setLogs((prev) => [{ id: `${Date.now()}_${Math.random()}`, time, level, message }, ...prev].slice(0, 200));
    window.ideApi?.appendLog?.(level, message).catch(() => {});
  }, []);

  useEffect(() => {
    const onWinError = (ev: ErrorEvent) => {
      const msg = ev.error?.stack || `${ev.message} (${ev.filename}:${ev.lineno})`;
      addLog('error', `Необработанная ошибка UI: ${msg}`);
    };
    const onRejection = (ev: PromiseRejectionEvent) => {
      const reason = ev.reason instanceof Error ? ev.reason.stack || ev.reason.message : String(ev.reason);
      addLog('error', `Необработанное отклонение промиса: ${reason}`);
    };
    window.addEventListener('error', onWinError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onWinError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, [addLog]);

  const saveSettings = useCallback((next: OneCSettings) => {
    setOneCSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    if (next.proxy) {
      void window.ideApi.setProxySettings(next.proxy).catch(() => undefined);
    }
    if (next.mcp) {
      void window.ideApi
        .mcpUpdateSettings(next.mcp)
        .then((st) => setMcpStatus(st))
        .catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    if (oneCSettings.proxy) {
      void window.ideApi.setProxySettings(oneCSettings.proxy).catch(() => undefined);
    }
    void window.ideApi
      .mcpGetStatus()
      .then((st) => setMcpStatus(st))
      .catch(() => undefined);
    void window.ideApi
      .mcpGetSettings()
      .then((savedMcp) => {
        if (!oneCSettings.mcp && savedMcp) {
          setOneCSettings((prev) => ({ ...prev, mcp: savedMcp }));
        } else if (oneCSettings.mcp) {
          void window.ideApi
            .mcpUpdateSettings(oneCSettings.mcp)
            .then((st) => setMcpStatus(st))
            .catch(() => undefined);
        }
      })
      .catch(() => undefined);
    const unsubMcpStatus = window.ideApi.onMcpStatus((st) => setMcpStatus(st));
    return () => {
      unsubMcpStatus();
    };
    // Sync saved proxy & MCP once on startup
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

function parseExcludedDirs(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[,;\r\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

  const excludedDirsRef = useRef<string | undefined>(oneCSettings.excludedDirs);
  excludedDirsRef.current = oneCSettings.excludedDirs;

  const loadProjectPath = useCallback(
    async (rootPath: string, overrideExcludedDirs?: string[]) => {
      setIndexing(true);
      addLog('info', `Открытие проекта: ${rootPath}`);
      try {
        const excludedDirs =
          overrideExcludedDirs !== undefined
            ? overrideExcludedDirs
            : parseExcludedDirs(excludedDirsRef.current);
        const info = await window.ideApi.openProject(rootPath, excludedDirs);
        const savedQueue = loadSavedDirtyExtensions(info.rootPath);
        for (const key of await missingExtensionKeys(savedQueue).catch(() => [])) {
          addLog('warn', `Расширение «${savedQueue[key].name}» исключено из очереди загрузки. Нет Configuration.xml в ${savedQueue[key].sourcePath}`);
          delete savedQueue[key];
        }
        setProject(info);
        setBreakpoints(loadSavedBreakpoints(info.rootPath));
        void window.ideApi.debugSetSourceSets(info.sourceSets).catch(() => {});
        try {
          localStorage.setItem(LAST_PROJECT_STORAGE_KEY, rootPath);
        } catch {
          // ignore
        }
        setRecentProjects((prev) => upsertRecentProject(prev, rootPath));
        setDetailsCache({});
        trackedSavedFilesRef.current = {};
        setDirtyExtensions(savedQueue);

        // Auto-populate extension name & source path in settings if not yet set
        const extSet = info.sourceSets.find((s) => s.type === 'EXTENSION');
        if (extSet) {
          setOneCSettings((prev) => {
            const updated: OneCSettings = {
              ...prev,
              extensionName: prev.extensionName || extSet.configName || extSet.name,
              extensionSourcePath: prev.extensionSourcePath || extSet.absPath,
            };
            try {
              localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(updated));
            } catch {
              // ignore
            }
            return updated;
          });
        }

        setCategoriesBySet({});
        const map: Record<string, CategorySummary[]> = {};
        let total = 0;
        const [discoveredExts] = await Promise.all([
          window.ideApi.discoverLocalExtensions(rootPath, excludedDirs),
          Promise.all(
            info.sourceSets.map(async (ss) => {
              const cats = await window.ideApi.indexSourceSet(ss);
              map[ss.name] = cats;
              total += cats.reduce((acc, c) => acc + c.objects.length, 0);
              setCategoriesBySet((prev) => ({ ...prev, [ss.name]: cats }));
            })
          ),
        ]);
        setExtensionsList(applySavedExtToggles(rootPath, discoveredExts));

        // Detect extensions modified offline (e.g. by AI agents while Nexo BSL was closed)
        const lastLoadedMap = loadExtLastLoadedMap();
        const extCandidates: { name: string; sourcePath: string }[] = [];
        for (const ss of info.sourceSets) {
          if (ss.type === 'EXTENSION' && ss.absPath) {
            extCandidates.push({ name: ss.configName || ss.name, sourcePath: ss.absPath });
          }
        }
        for (const ext of discoveredExts) {
          if (ext.xmlPath) {
            extCandidates.push({ name: ext.name, sourcePath: ext.xmlPath });
          }
        }
        const seenExtKeys = new Set<string>();
        const offlineDirty: DirtyExtensionsMap = {};
        for (const cand of extCandidates) {
          const k = normExtKey(cand.sourcePath);
          if (seenExtKeys.has(k)) continue;
          seenExtKeys.add(k);
          const lastLoaded = lastLoadedMap[k];
          if (!lastLoaded) continue;
          try {
            const latestMs = await window.ideApi.getLatestMtimeMs(cand.sourcePath);
            if (latestMs > lastLoaded + 1000) {
              offlineDirty[k] = cand;
            }
          } catch {
            // ignore
          }
        }
        if (Object.keys(offlineDirty).length > 0) {
          setDirtyExtensions((prev) => ({ ...offlineDirty, ...prev }));
        }
        window.ideApi.gitGetStatus(rootPath).then(setGitStatus).catch(() => setGitStatus(null));

        // Preload details for extension objects in background so tree expansion is instant (0 jitter)
        const extObjects: IndexedObject[] = [];
        for (const ss of info.sourceSets) {
          if (ss.type === 'EXTENSION') {
            for (const c of map[ss.name] ?? []) {
              extObjects.push(...c.objects);
            }
          }
        }
        if (extObjects.length > 0 && extObjects.length <= 300) {
          // Preload extension object details politely in small chunks so Electron IPC
          // never saturates or blocks user clicks on metadata/modules right after startup.
          void (async () => {
            await new Promise((r) => setTimeout(r, 600));
            const CHUNK = 4;
            for (let idx = 0; idx < extObjects.length; idx += CHUNK) {
              if (projectRef.current?.rootPath !== rootPath) break;
              const slice = extObjects.slice(idx, idx + CHUNK);
              const loaded = await Promise.all(
                slice.map((o) => window.ideApi.loadObjectDetails(o).catch(() => null))
              );
              const batch: Record<string, ObjectDetails> = {};
              let hasAny = false;
              for (const d of loaded) {
                if (d) {
                  batch[d.objectId] = d;
                  hasAny = true;
                }
              }
              if (hasAny) {
                setDetailsCache((prev) => ({ ...prev, ...batch }));
              }
              await new Promise((r) => setTimeout(r, 40));
            }
          })();
        }

        addLog(
          'info',
          `Индексация завершена: ${total} объектов метаданных, найдено расширений XML: ${discoveredExts.length}.`
        );
      } catch (err) {
        addLog('error', `Ошибка открытия проекта: ${String(err)}`);
      } finally {
        setIndexing(false);
      }
    },
    [addLog]
  );

  useEffect(() => {
    window.ideApi.setTitleBarTheme(themeMode);
  }, [themeMode]);

  useEffect(() => {
    (async () => {
      const cliPath = await window.ideApi.getDefaultProjectPath();
      if (cliPath) {
        await window.ideApi.setWindowMode('editor').catch(() => {});
        setStartupMode('editor');
        await loadProjectPath(cliPath);
        return;
      }
      try {
        const shouldAutoOpen = localStorage.getItem(STARTUP_AUTO_OPEN_KEY) === '1';
        const savedPath = localStorage.getItem(LAST_PROJECT_STORAGE_KEY);
        if (shouldAutoOpen && savedPath) {
          await window.ideApi.setWindowMode('editor').catch(() => {});
          setStartupMode('editor');
          await loadProjectPath(savedPath);
          return;
        }
      } catch {
        // ignore
      }
      await window.ideApi.setWindowMode('launcher').catch(() => {});
      setStartupMode('launcher');
    })();
  }, [loadProjectPath]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'p' || e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        setQuickSearchOpen(true);
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        setSymbolSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Live file watcher: dynamically reload files modified by external agents or scripts
  // Load app version & automatic GitHub Release update check on every startup (silent if offline)
  useEffect(() => {
    window.ideApi
      .getAppVersion()
      .then((v) => setAppVersion(v))
      .catch(() => undefined);

    const timer = window.setTimeout(async () => {
      try {
        const res = await window.ideApi.checkForAppUpdate();
        if (res.currentVersion) setAppVersion(res.currentVersion);
        if (res.hasUpdate) {
          setHasUpdateAvailable(true);
          setUpdateInfo(res);
          addLog('info', `Доступна новая версия Nexo BSL v${res.latestVersion} (текущая v${res.currentVersion})`);
        }
      } catch {
        // ignore offline errors silently
      }
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [addLog]);

  const toProjectRelPath = useCallback((filePath: string): string => {
    const root = projectRef.current?.rootPath;
    if (!root) return filePath.replace(/\\/g, '/');
    const normRoot = root.replace(/\\/g, '/').replace(/\/+$/, '');
    const normFile = filePath.replace(/\\/g, '/');
    if (normFile.toLowerCase().startsWith(`${normRoot.toLowerCase()}/`)) {
      return normFile.slice(normRoot.length + 1);
    }
    return normFile;
  }, []);

  const upsertAgentChange = useCallback(
    (
      filePath: string,
      originalContent: string,
      currentContent: string,
      hasBom: boolean,
      title?: string,
      isNewFile?: boolean
    ) => {
      const norm = filePath.toLowerCase();
      setAgentChanges((prev) => {
        const existing = prev.find((c) => c.filePath.toLowerCase() === norm);
        const baseOriginal = existing ? existing.originalContent : originalContent;
        if (baseOriginal === currentContent) {
          return prev.filter((c) => c.filePath.toLowerCase() !== norm);
        }
        const diff = computeLineDiff(baseOriginal, currentContent);
        const relPath = toProjectRelPath(filePath);
        const displayTitle =
          title ||
          existing?.title ||
          relPath.split('/').slice(-2).join('/') ||
          filePath.split(/[\\/]/).pop() ||
          filePath;
        const item: AgentFileChange = {
          filePath,
          relPath,
          title: displayTitle,
          originalContent: baseOriginal,
          currentContent,
          hasBom,
          addedCount: diff.addedCount,
          deletedCount: diff.deletedCount,
          updatedAt: Date.now(),
          isNewFile: existing?.isNewFile ?? isNewFile,
        };
        const rest = prev.filter((c) => c.filePath.toLowerCase() !== norm);
        return [item, ...rest];
      });
    },
    [toProjectRelPath]
  );

  const handleAcceptAgentChange = useCallback((filePath: string) => {
    const norm = filePath.toLowerCase();
    setAgentChanges((prev) => prev.filter((c) => c.filePath.toLowerCase() !== norm));
    setTabs((prev) =>
      prev
        .filter((t) => !(t.kind === 'diff' && t.diffPayload?.agentFilePath?.toLowerCase() === norm))
        .map((t) =>
          t.filePath.toLowerCase() === norm || t.modulePath?.toLowerCase() === norm
            ? { ...t, diffBaseContent: null, externalChanged: false, externalConflictContent: null }
            : t
        )
    );
  }, []);

  const handleRevertAgentChange = useCallback(
    async (filePath: string) => {
      const norm = filePath.toLowerCase();
      const ch = agentChangesRef.current.find((c) => c.filePath.toLowerCase() === norm);
      const matchingTab = tabsRef.current.find(
        (t) => t.filePath.toLowerCase() === norm || t.modulePath?.toLowerCase() === norm
      );
      const restoreContent = ch?.originalContent ?? matchingTab?.diffBaseContent;
      if (restoreContent === undefined || restoreContent === null) return;
      const hasBom = ch?.hasBom ?? matchingTab?.hasBom ?? true;
      try {
        markSelfWrite(filePath);
        await window.ideApi.writeFile(filePath, restoreContent, hasBom);
        setAgentChanges((prev) => prev.filter((c) => c.filePath.toLowerCase() !== norm));
        setTabs((prev) =>
          prev
            .filter((t) => !(t.kind === 'diff' && t.diffPayload?.agentFilePath?.toLowerCase() === norm))
            .map((t) =>
              t.filePath.toLowerCase() === norm || t.modulePath?.toLowerCase() === norm
                ? {
                    ...t,
                    content: restoreContent,
                    savedContent: restoreContent,
                    diffBaseContent: null,
                    externalChanged: false,
                    externalConflictContent: null,
                  }
                : t
            )
        );
        addLog('info', `Откачены правки файла: ${ch?.title || filePath}`);
      } catch (err) {
        addLog('error', `Не удалось откатить файл: ${String(err)}`);
      }
    },
    [addLog, markSelfWrite]
  );

  const handleOpenAgentDiff = useCallback((change: AgentFileChange) => {
    const tabId = `diff:agent:${change.filePath}`;
    const payload = {
      relPath: change.relPath,
      original: change.originalContent,
      modified: change.currentContent,
      originalLabel: 'До правок',
      modifiedLabel: 'На диске (агент)',
      agentFilePath: change.filePath,
    };
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === tabId);
      const diffTab: EditorTab = {
        id: tabId,
        kind: 'diff',
        title: `Diff: ${change.title}`,
        subtitle: change.relPath,
        filePath: change.filePath,
        content: '',
        savedContent: '',
        diffPayload: payload,
        isLocked: true,
        editUnlocked: false,
        hasBom: false,
      };
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = diffTab;
        return next;
      }
      return [...prev, diffTab];
    });
    setActiveTabId(tabId);
  }, []);

  const handleAcceptAllAgentChanges = useCallback(() => {
    const allPaths = new Set(agentChangesRef.current.map((c) => c.filePath.toLowerCase()));
    setAgentChanges([]);
    setTabs((prev) =>
      prev
        .filter((t) => !(t.kind === 'diff' && t.diffPayload?.agentFilePath && allPaths.has(t.diffPayload.agentFilePath.toLowerCase())))
        .map((t) => ({ ...t, diffBaseContent: null, externalChanged: false, externalConflictContent: null }))
    );
  }, []);

  const handleRevertAllAgentChanges = useCallback(async () => {
    const snapshot = [...agentChangesRef.current];
    for (const ch of snapshot) {
      await handleRevertAgentChange(ch.filePath);
    }
  }, [handleRevertAgentChange]);

  useEffect(() => {
    let reindexTimer: ReturnType<typeof setTimeout> | null = null;

    const unsubscribe = window.ideApi.onFileChanged(async ({ filePath, eventType }) => {
      if (Date.now() < suppressAgentTrackingUntilRef.current) {
        return;
      }
      const norm = filePath.toLowerCase();
      const lastSelf = recentSelfWritesRef.current.get(norm);
      if (lastSelf && Date.now() - lastSelf < 1200) {
        return;
      }

      // Mark extension dirty when modified externally (e.g. by AI agents or scripts)
      if (/\.(bsl|xml|txt|html|mxl|bin)$/i.test(filePath)) {
        markExtensionDirtyByPath(filePath);
      }

      // Debounced Git status refresh when files change on disk
      const rootForGit = projectRef.current?.rootPath;
      if (rootForGit) {
        if (gitRefreshTimerRef.current) clearTimeout(gitRefreshTimerRef.current);
        gitRefreshTimerRef.current = setTimeout(() => {
          window.ideApi
            .gitGetStatus(rootForGit)
            .then((st) => setGitStatus(st))
            .catch(() => undefined);
        }, 700);
      }

      // 1. Update any matching open editor tabs
      const currentTabs = tabsRef.current;
      let matchedOpenTab = false;
      for (const tab of currentTabs) {
        const matchesMain = tab.filePath.toLowerCase() === norm;
        const matchesModule = tab.modulePath?.toLowerCase() === norm;
        if (!matchesMain && !matchesModule) continue;
        matchedOpenTab = true;

        const dirty =
          tab.content !== tab.savedContent ||
          (tab.kind === 'form' &&
            Boolean(tab.formModel && tab.savedFormJson && JSON.stringify(tab.formModel) !== tab.savedFormJson));

        if (dirty) {
          try {
            const targetPath = matchesModule && tab.modulePath ? tab.modulePath : tab.filePath;
            const { content } = await window.ideApi.readFile(targetPath);
            setTabs((prev) =>
              prev.map((t) => (t.id === tab.id ? { ...t, externalConflictContent: content } : t))
            );
          } catch {
            // ignore
          }
          addLog('warn', `Файл изменён извне, но вкладка «${tab.title}» содержит несохранённые правки.`);
          continue;
        }

        try {
          if (tab.kind === 'bsl' || tab.kind === 'text') {
            const { content, hasBom } = await window.ideApi.readFile(tab.filePath);
            if (content === tab.content) continue;
            const baseContent = tab.diffBaseContent ?? tab.savedContent;
            setTabs((prev) =>
              prev.map((t) =>
                t.id === tab.id
                  ? {
                      ...t,
                      content,
                      savedContent: content,
                      hasBom,
                      diffBaseContent: baseContent,
                      externalChanged: content !== baseContent,
                      externalConflictContent: null,
                    }
                  : t
              )
            );
            upsertAgentChange(tab.filePath, baseContent, content, hasBom, tab.title);
            addLog('info', `Автообновлён файл (внешняя правка): ${tab.title}`);
          } else if (tab.kind === 'form') {
            if (matchesMain) {
              const baseSourcePath = projectRef.current?.sourceSets.find((s) => s.type === 'CONFIGURATION')?.absPath;
              const nextModel = await window.ideApi.loadForm(tab.filePath, tab.modulePath ?? '', baseSourcePath);
              setTabs((prev) =>
                prev.map((t) =>
                  t.id === tab.id
                    ? { ...t, formModel: nextModel, savedFormJson: JSON.stringify(nextModel) }
                    : t
                )
              );
              addLog('info', `Автообновлена форма: ${tab.title}`);
            } else if (matchesModule && tab.modulePath) {
              const { content, hasBom } = await window.ideApi.readFile(tab.modulePath);
              if (content === tab.content) continue;
              const baseContent = tab.diffBaseContent ?? tab.savedContent;
              setTabs((prev) =>
                prev.map((t) =>
                  t.id === tab.id
                    ? {
                        ...t,
                        content,
                        savedContent: content,
                        hasBom,
                        diffBaseContent: baseContent,
                        externalChanged: content !== baseContent,
                        externalConflictContent: null,
                      }
                    : t
                )
              );
              upsertAgentChange(tab.modulePath, baseContent, content, hasBom, `${tab.title} (Модуль)`);
              addLog('info', `Автообновлён модуль формы: ${tab.title}`);
            }
          }
        } catch {
          // file might have been deleted or temporarily locked during atomic write
        }
      }

      // 1b. Track externally modified files that are not currently open in a tab
      if (!matchedOpenTab && /\.(bsl|xml)$/i.test(filePath)) {
        try {
          const { content, hasBom } = await window.ideApi.readFile(filePath);
          const existing = agentChangesRef.current.find((c) => c.filePath.toLowerCase() === norm);
          let baseOriginal = existing?.originalContent;
          let isNewFile = existing?.isNewFile ?? false;
          if (baseOriginal === undefined && rootForGit) {
            try {
              const rel = toProjectRelPath(filePath);
              const gitDiff = await window.ideApi.gitGetWorkingDiff(rootForGit, rel);
              if (gitDiff) {
                baseOriginal = gitDiff.original;
                isNewFile = gitDiff.original.length === 0;
              }
            } catch {
              // not a git repo or untracked
            }
          }
          if (baseOriginal === undefined) {
            baseOriginal = '';
            isNewFile = eventType === 'rename';
          }
          if (baseOriginal !== content) {
            upsertAgentChange(filePath, baseOriginal, content, hasBom, undefined, isNewFile);
          }
        } catch {
          // file may have been deleted
        }
      }

      // 2. Refresh detailsCache in-place for modified metadata object/form XML (never leave expanded nodes blank)
      const staleObjIds: string[] = [];
      for (const [objId, det] of Object.entries(detailsCacheRef.current)) {
        const hit =
          det.attributes.some((a) => a.objectXmlPath.toLowerCase() === norm) ||
          det.modules.some((m) => m.filePath.toLowerCase() === norm) ||
          det.forms.some((f) => f.formXmlPath.toLowerCase() === norm || f.modulePath.toLowerCase() === norm);
        if (hit) staleObjIds.push(objId);
      }
      if (staleObjIds.length > 0) {
        const allCats = Object.values(categoriesBySetRef.current).flat();
        for (const objId of staleObjIds) {
          let foundObj: IndexedObject | undefined;
          for (const c of allCats) {
            foundObj = c.objects.find((o) => o.id === objId);
            if (foundObj) break;
          }
          if (foundObj) {
            const targetObj = foundObj;
            window.ideApi
              .loadObjectDetails(targetObj)
              .then((fresh) => {
                setDetailsCache((prev) => ({ ...prev, [targetObj.id]: fresh }));
              })
              .catch(() => undefined);
          }
        }
      }

      // 3. Reindex tree if an object XML file was created/renamed/deleted
      if (eventType === 'rename' && filePath.endsWith('.xml') && projectRef.current) {
        if (reindexTimer) clearTimeout(reindexTimer);
        reindexTimer = setTimeout(async () => {
          const proj = projectRef.current;
          if (!proj) return;
          const map: Record<string, CategorySummary[]> = {};
          for (const ss of proj.sourceSets) {
            map[ss.name] = await window.ideApi.indexSourceSet(ss);
          }
          setCategoriesBySet(map);
        }, 500);
      }
    });

  return () => {
      if (reindexTimer) clearTimeout(reindexTimer);
      if (gitRefreshTimerRef.current) clearTimeout(gitRefreshTimerRef.current);
      unsubscribe();
    };
  }, [addLog, markExtensionDirtyByPath, toProjectRelPath, upsertAgentChange]);

  const allObjects = useMemo(() => {
    const out: IndexedObject[] = [];
    for (const cats of Object.values(categoriesBySet)) {
      for (const c of cats) out.push(...c.objects);
    }
    return out;
  }, [categoriesBySet]);

  const [treeRequest, setTreeRequest] = useState<{ object: IndexedObject; filePath?: string }>();
  useEffect(() => { if (treeRequest) setTreeRequest(undefined); }, [treeRequest]);
  const objectPaths = useMemo(() => {
    const paths = new Map<string, IndexedObject>();
    for (const obj of allObjects) {
      if (obj.xmlPath) paths.set(normFileKey(obj.xmlPath), obj);
      if (obj.dirPath) paths.set(normFileKey(obj.dirPath), obj);
    }
    return paths;
  }, [allObjects]);
  function objectForFile(file: string) {
    let key = normFileKey(file);
    while (key) {
      const obj = objectPaths.get(key);
      if (obj) return obj;
      key = key.slice(0, Math.max(0, key.lastIndexOf('\\')));
    }
  }
  function revealObject(object: IndexedObject, filePath?: string) {
    setLeftActivity('tree');
    setTreeRequest({ object, filePath });
  }
  function revealButton(tab: EditorTab) {
    const targetPath = tab.modulePath || tab.filePath;
    const obj = tab.metadataObject ?? objectForFile(targetPath);
    if (!obj) return null;
    return <button className="tab-close" title="Показать в дереве метаданных"
      onClick={e => { e.stopPropagation(); revealObject(obj, targetPath); }}>
      <LocateFixed size={13} />
    </button>;
  }

  const handleExpandObject = useCallback(
    async (obj: IndexedObject): Promise<ObjectDetails> => {
      const cached = detailsCacheRef.current[obj.id];
      if (cached) return cached;
      const existingPromise = inFlightLoadsRef.current.get(obj.id);
      if (existingPromise) return existingPromise;

      setLoadingObjectIds((p) => ({ ...p, [obj.id]: true }));
      const req = window.ideApi
        .loadObjectDetails(obj)
        .then((det) => {
          setDetailsCache((p) => ({ ...p, [obj.id]: det }));
          return det;
        })
        .finally(() => {
          inFlightLoadsRef.current.delete(obj.id);
          setLoadingObjectIds((p) => {
            if (!p[obj.id]) return p;
            const next = { ...p };
            delete next[obj.id];
            return next;
          });
        });
      inFlightLoadsRef.current.set(obj.id, req);
      return req;
    },
    []
  );

  const openBslFile = useCallback(
    async (filePath: string, title: string, subtitle: string, isLocked: boolean, line?: number) => {
      const existing = tabs.find((t) => t.id === `bsl:${filePath}`);
      setRightTab('structure');
      if (existing) {
        setActiveTabId(existing.id);
        if (line) {
          setTabs((prev) =>
            prev.map((t) => (t.id === existing.id ? { ...t, scrollToLine: line + Math.random() * 0.0001 } : t))
          );
        }
        return;
      }
      try {
        const { content, hasBom } = await window.ideApi.readFile(filePath);
        const existingAgentChange = agentChangesRef.current.find(
          (c) => c.filePath.toLowerCase() === filePath.toLowerCase()
        );
        const newTab: EditorTab = {
          id: `bsl:${filePath}`,
          kind: 'bsl',
          title,
          subtitle,
          filePath,
          content,
          savedContent: content,
          isLocked,
          editUnlocked: !isLocked,
          hasBom,
          scrollToLine: line,
          diffBaseContent: existingAgentChange ? existingAgentChange.originalContent : null,
          externalChanged: Boolean(existingAgentChange),
        };
        setTabs((prev) => [...prev, newTab]);
        setActiveTabId(newTab.id);
      } catch (err) {
        addLog('error', `Не удалось открыть модуль ${filePath}: ${String(err)}`);
      }
    },
    [tabs, addLog]
  );

  const splitTabs = useMemo(
    () => splitTabIds.map((id) => tabs.find((t) => t.id === id)).filter((t): t is EditorTab => Boolean(t)),
    [tabs, splitTabIds]
  );
  const leftTabs = useMemo(
    () => tabs.filter((t) => !movedToSplitIds.includes(t.id)),
    [tabs, movedToSplitIds]
  );
  const splitTab = useMemo(
    () => splitTabs.find((t) => t.id === splitTabId) ?? splitTabs[0] ?? null,
    [splitTabs, splitTabId]
  );

  useEffect(() => {
    if (leftTabs.length === 0 && splitTabIds.length > 0) {
      setMovedToSplitIds([]);
      setSplitTabIds([]);
      setSplitTabId(null);
      setActiveTabId(splitTabIds[0] ?? null);
    }
  }, [leftTabs.length, splitTabIds]);

  const openTabInSplit = useCallback((id: string, moveFromLeft = false) => {
    setSplitTabIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setSplitTabId(id);
    if (moveFromLeft) {
      setMovedToSplitIds((prev) => {
        const remainingLeft = tabsRef.current.filter((t) => t.id !== id && !prev.includes(t.id));
        if (remainingLeft.length === 0) return prev; // keep at least 1 tab in left pane
        const nextMoved = prev.includes(id) ? prev : [...prev, id];
        setActiveTabId((cur) => (cur === id ? remainingLeft[0]?.id ?? null : cur));
        return nextMoved;
      });
    }
  }, []);

  const moveTabToLeft = useCallback((id: string) => {
    setMovedToSplitIds((prev) => prev.filter((x) => x !== id));
    setSplitTabIds((prev) => {
      const next = prev.filter((x) => x !== id);
      setSplitTabId((cur) => (cur === id ? next[0] ?? null : cur));
      return next;
    });
    setActiveTabId(id);
  }, []);

  const closeTabInSplit = useCallback(
    (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      const isMovedOnly = movedToSplitIds.includes(id);
      if (isMovedOnly) {
        closeTab(id, e);
        return;
      }
      setSplitTabIds((prev) => {
        const idx = prev.indexOf(id);
        const next = prev.filter((x) => x !== id);
        setSplitTabId((cur) => (cur === id ? next[Math.min(idx, next.length - 1)] ?? null : cur));
        return next;
      });
    },
    [movedToSplitIds]
  );

  const reorderTabs = useCallback((dragId: string, targetId: string, pane: 'left' | 'right') => {
    if (dragId === targetId) return;
    if (pane === 'right') {
      setSplitTabIds((prev) => {
        const from = prev.indexOf(dragId);
        const to = prev.indexOf(targetId);
        if (from < 0 || to < 0) return prev;
        const copy = [...prev];
        const [item] = copy.splice(from, 1);
        copy.splice(to, 0, item);
        return copy;
      });
    } else {
      setTabs((prev) => {
        const from = prev.findIndex((t) => t.id === dragId);
        const to = prev.findIndex((t) => t.id === targetId);
        if (from < 0 || to < 0) return prev;
        const copy = [...prev];
        const [item] = copy.splice(from, 1);
        copy.splice(to, 0, item);
        return copy;
      });
    }
  }, []);

  const startResizeSplit = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const stage = editorStageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const onMove = (ev: MouseEvent) => {
      const ratio = (ev.clientX - rect.left) / Math.max(1, rect.width);
      setSplitRatio(Math.max(0.22, Math.min(0.78, ratio)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, []);

  const handleToggleSplitEditor = useCallback(() => {
    // If split is already open, merge all tabs back to left and close split
    if (splitTabIds.length > 0) {
      setMovedToSplitIds([]);
      setSplitTabIds([]);
      setSplitTabId(null);
      return;
    }
    if (activeTabId) {
      // Move active tab to right if there is another tab in left; otherwise duplicate
      openTabInSplit(activeTabId, leftTabs.length > 1);
    } else if (tabs[0]) {
      openTabInSplit(tabs[0].id, false);
    }
  }, [splitTabIds.length, activeTabId, leftTabs.length, tabs, openTabInSplit]);

  const handleSelectProjectSymbol = useCallback(
    async (entry: ProjectSymbolEntry, inSplit?: boolean) => {
      if (!inSplit) {
        await openBslFile(entry.filePath, entry.ownerTitle, entry.relativePath, false, entry.line);
        return;
      }
      const tabId = `bsl:${entry.filePath}`;
      const existing = tabsRef.current.find((t) => t.id === tabId);
      if (existing) {
        setTabs((prev) =>
          prev.map((t) =>
            t.id === tabId ? { ...t, scrollToLine: entry.line + Math.random() * 0.0001 } : t
          )
        );
        openTabInSplit(tabId, false);
        return;
      }
      try {
        const { content, hasBom } = await window.ideApi.readFile(entry.filePath);
        const existingAgentChange = agentChangesRef.current.find(
          (c) => c.filePath.toLowerCase() === entry.filePath.toLowerCase()
        );
        const newTab: EditorTab = {
          id: tabId,
          kind: 'bsl',
          title: entry.ownerTitle,
          subtitle: entry.relativePath,
          filePath: entry.filePath,
          content,
          savedContent: content,
          isLocked: false,
          editUnlocked: true,
          hasBom,
          scrollToLine: entry.line,
          diffBaseContent: existingAgentChange ? existingAgentChange.originalContent : null,
          externalChanged: Boolean(existingAgentChange),
        };
        setTabs((prev) => [...prev, newTab]);
        openTabInSplit(tabId, false);
      } catch (err) {
        addLog('error', `Не удалось открыть модуль ${entry.filePath}: ${String(err)}`);
      }
    },
    [openBslFile, openTabInSplit, addLog]
  );

  const openFormTab = useCallback(
    async (
      formXmlPath: string,
      modulePath: string,
      title: string,
      subtitle: string,
      isLocked: boolean
    ) => {
      const tabId = `form:${formXmlPath}`;
      setSelectedMetaObj(null);
      setSelectedMetaAttr(null);
      setSelectedMetaTs(null);
      setSelectedMetaForm(null);
      setRightTab('properties');
      const existing = tabs.find((t) => t.id === tabId);
      if (existing) {
        setActiveTabId(existing.id);
        return;
      }
      try {
        const baseSourcePath = project?.sourceSets.find((s) => s.type === 'CONFIGURATION')?.absPath;
        const formModel = await window.ideApi.loadForm(formXmlPath, modulePath, baseSourcePath);
        let moduleContent = '';
        let hasBom = true;
        if (formModel.hasModule) {
          const res = await window.ideApi.readFile(modulePath);
          moduleContent = res.content;
          hasBom = res.hasBom;
        }
        const newTab: EditorTab = {
          id: tabId,
          kind: 'form',
          title,
          subtitle,
          filePath: formXmlPath,
          modulePath,
          content: moduleContent,
          savedContent: moduleContent,
          formModel,
          savedFormJson: JSON.stringify(formModel),
          isLocked,
          editUnlocked: !isLocked,
          hasBom,
        };
        setTabs((prev) => [...prev, newTab]);
        setFormSubViews((p) => ({ ...p, [tabId]: 'design' }));
        setFormSelections((p) => ({ ...p, [tabId]: { kind: 'form' } }));
        setActiveTabId(tabId);
      } catch (err) {
        addLog('error', `Не удалось открыть форму ${formXmlPath}: ${String(err)}`);
      }
    },
    [tabs, addLog, project]
  );

  const openTextFile = useCallback(
    async (filePath: string, title: string, locked = false) => {
      const tabId = `text:${filePath}`;
      const existing = tabs.find((t) => t.id === tabId);
      if (existing) {
        setActiveTabId(existing.id);
        return;
      }
      try {
        const { content, hasBom } = await window.ideApi.readFile(filePath);
        const existingAgentChange = agentChangesRef.current.find(
          (c) => c.filePath.toLowerCase() === filePath.toLowerCase()
        );
        const isBslFile = /\.(bsl|os)$/i.test(filePath);
        const newTab: EditorTab = {
          id: tabId,
          kind: isBslFile ? 'bsl' : 'text',
          title,
          filePath,
          content,
          savedContent: content,
          isLocked: locked,
          editUnlocked: !locked,
          hasBom,
          diffBaseContent: existingAgentChange ? existingAgentChange.originalContent : null,
          externalChanged: Boolean(existingAgentChange),
        };
        setTabs((prev) => [...prev, newTab]);
        setActiveTabId(tabId);
      } catch (err) {
        addLog('error', `Ошибка чтения файла ${filePath}: ${String(err)}`);
      }
    },
    [tabs, addLog]
  );

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? null,
    [tabs, activeTabId]
  );

  // Sync live IDE state snapshot to built-in MCP server
  useEffect(() => {
    window.ideApi?.mcpSyncUiSnapshot?.({
      projectRoot: project?.rootPath ?? null,
      projectName: project?.sourceSets[0]?.configSynonym || project?.sourceSets[0]?.configName || undefined,
      sourceSets: project?.sourceSets ?? [],
      openTabs: tabs.map((t) => ({
        id: t.id,
        kind: t.kind,
        title: t.title,
        subtitle: t.subtitle,
        filePath: t.filePath,
        modulePath: t.modulePath,
        dirty:
          t.content !== t.savedContent ||
          (t.kind === 'form' && t.formModel ? JSON.stringify(t.formModel) !== t.savedFormJson : false),
        isLocked: t.isLocked,
        formSubView: t.kind === 'form' ? formSubViews[t.id] ?? 'design' : undefined,
      })),
      activeTabId,
      cursor: cursorPos,
      dirtyExtensions: Object.values(dirtyExtensions).map((e) => ({ name: e.name, sourcePath: e.sourcePath })),
      gitBranch: gitStatus?.branch || project?.gitBranch || null,
      oneCSettings,
    });
  }, [project, tabs, activeTabId, cursorPos, dirtyExtensions, gitStatus, formSubViews, oneCSettings]);

  const mcpHandlersRef = useRef({
    loadProjectPath,
    openBslFile,
    openFormTab,
    openTextFile,
    addLog,
    project,
  });
  mcpHandlersRef.current = {
    loadProjectPath,
    openBslFile,
    openFormTab,
    openTextFile,
    addLog,
    project,
  };

  // Handle live UI commands coming from the built-in MCP server
  useEffect(() => {
    if (!window.ideApi?.onMcpUiCommand) return;
    const unsub = window.ideApi.onMcpUiCommand(async (cmd: McpUiCommand) => {
      const reply = (ok: boolean, data?: unknown, error?: string) => {
        window.ideApi.mcpSendUiResult({ requestId: cmd.requestId, ok, data, error });
      };
      try {
        const h = mcpHandlersRef.current;
        if (cmd.type === 'openProject') {
          const rootPath = String(cmd.payload.rootPath ?? '');
          await window.ideApi.setWindowMode('editor').catch(() => {});
          setStartupMode('editor');
          setProjectPickerOpen(false);
          await h.loadProjectPath(rootPath);
          reply(true, { rootPath });
          return;
        }
        if (cmd.type === 'refreshProject') {
          if (h.project?.rootPath) {
            await h.loadProjectPath(h.project.rootPath);
          }
          reply(true);
          return;
        }
        if (cmd.type === 'openFile') {
          const filePath = String(cmd.payload.filePath ?? '');
          const line = typeof cmd.payload.line === 'number' ? cmd.payload.line : undefined;
          const forceReload = Boolean(cmd.payload.forceReload);
          const norm = filePath.toLowerCase();
          const isBsl = /\.(bsl|os)$/i.test(filePath);
          const baseName = filePath.split(/[\\/]/).pop() || filePath;
          const parentName = filePath.split(/[\\/]/).slice(-2, -1)[0] || '';
          const title = parentName ? `${parentName}/${baseName}` : baseName;

          const existing = tabsRef.current.find((t) => t.filePath.toLowerCase() === norm);
          if (existing) {
            if (forceReload) {
              const { content, hasBom } = await window.ideApi.readFile(filePath);
              setTabs((prev) =>
                prev.map((t) =>
                  t.id === existing.id
                    ? {
                        ...t,
                        content,
                        savedContent: content,
                        hasBom,
                        scrollToLine: line ? line + Math.random() * 0.0001 : t.scrollToLine,
                      }
                    : t
                )
              );
            } else if (line) {
              setTabs((prev) =>
                prev.map((t) =>
                  t.id === existing.id ? { ...t, scrollToLine: line + Math.random() * 0.0001 } : t
                )
              );
            }
            setActiveTabId(existing.id);
          } else if (isBsl) {
            await h.openBslFile(filePath, title, filePath, false, line);
          } else {
            await h.openTextFile(filePath, baseName, false);
          }
          reply(true, { filePath, line });
          return;
        }
        if (cmd.type === 'openForm') {
          const formXmlPath = String(cmd.payload.filePath ?? '');
          const formSubView = cmd.payload.formSubView as 'design' | 'module' | 'xml' | undefined;
          const forceReload = Boolean(cmd.payload.forceReload);
          const sep = formXmlPath.includes('\\') ? '\\' : '/';
          const dir = formXmlPath.slice(0, Math.max(formXmlPath.lastIndexOf('\\'), formXmlPath.lastIndexOf('/')));
          const modulePath = `${dir}${sep}Module.bsl`;
          const parts = formXmlPath.split(/[\\/]/);
          const formsIdx = parts.findIndex((p) => p.toLowerCase() === 'forms');
          const formName = formsIdx >= 0 && parts[formsIdx + 1] ? parts[formsIdx + 1] : 'Форма';
          const objName = formsIdx > 0 ? parts[formsIdx - 1] : '';
          const title = objName ? `${objName}.Форма ${formName}` : `Форма ${formName}`;
          const tabId = `form:${formXmlPath}`;
          const existing = tabsRef.current.find((t) => t.id === tabId);

          if (existing) {
            if (forceReload) {
              const baseSourcePath = h.project?.sourceSets.find((s) => s.type === 'CONFIGURATION')?.absPath;
              const formModel = await window.ideApi.loadForm(formXmlPath, modulePath, baseSourcePath);
              let moduleContent = existing.content;
              let hasBom = existing.hasBom;
              if (formModel.hasModule) {
                const res = await window.ideApi.readFile(modulePath);
                moduleContent = res.content;
                hasBom = res.hasBom;
              }
              setTabs((prev) =>
                prev.map((t) =>
                  t.id === tabId
                    ? {
                        ...t,
                        formModel,
                        savedFormJson: JSON.stringify(formModel),
                        content: moduleContent,
                        savedContent: moduleContent,
                        hasBom,
                      }
                    : t
                )
              );
            }
            setActiveTabId(tabId);
          } else {
            await h.openFormTab(formXmlPath, modulePath, title, formXmlPath, false);
          }
          if (formSubView) {
            setFormSubViews((p) => ({ ...p, [tabId]: formSubView }));
          }
          reply(true, { formXmlPath, formSubView });
          return;
        }
        if (cmd.type === 'reloadFile') {
          const filePath = String(cmd.payload.filePath ?? '');
          const norm = filePath.toLowerCase();
          const matching = tabsRef.current.filter(
            (t) => t.filePath.toLowerCase() === norm || t.modulePath?.toLowerCase() === norm
          );
          for (const tab of matching) {
            if (tab.kind === 'form' && tab.filePath.toLowerCase() === norm) {
              const baseSourcePath = h.project?.sourceSets.find((s) => s.type === 'CONFIGURATION')?.absPath;
              const formModel = await window.ideApi.loadForm(tab.filePath, tab.modulePath || '', baseSourcePath);
              setTabs((prev) =>
                prev.map((t) =>
                  t.id === tab.id ? { ...t, formModel, savedFormJson: JSON.stringify(formModel) } : t
                )
              );
            } else {
              const { content, hasBom } = await window.ideApi.readFile(filePath);
              setTabs((prev) =>
                prev.map((t) =>
                  t.id === tab.id ? { ...t, content, savedContent: content, hasBom } : t
                )
              );
            }
          }
          reply(true, { reloaded: matching.length });
          return;
        }
        if (cmd.type === 'setFormSubView') {
          const tabId = String(cmd.payload.tabId ?? activeTabId ?? '');
          const view = cmd.payload.view as 'design' | 'module' | 'xml';
          if (tabId && view) {
            setFormSubViews((p) => ({ ...p, [tabId]: view }));
          }
          reply(true);
          return;
        }
        if (cmd.type === 'showNotification') {
          const text = String(cmd.payload.message ?? '');
          if (text) h.addLog('info', `[MCP] ${text}`);
          reply(true);
          return;
        }
        if (cmd.type === 'uiPanel') {
          const action = String(cmd.payload.action ?? '');
          if (action === 'open-settings') {
            setSettingsInitialSection('default');
            setSettingsOpen(true);
            reply(true, { modal: 'settings' });
            return;
          }
          if (action === 'open-mcp-settings') {
            setSettingsInitialSection('mcp');
            setSettingsOpen(true);
            reply(true, { modal: 'mcp-settings' });
            return;
          }
          if (action === 'open-debug-settings') {
            setDebugSettingsOpen(true);
            reply(true, { modal: 'debug-settings' });
            return;
          }
          if (action === 'open-quick-search') {
            setQuickSearchOpen(true);
            reply(true, { modal: 'quick-search' });
            return;
          }
          if (action === 'open-symbol-search') {
            setSymbolSearchOpen(true);
            reply(true, { modal: 'symbol-search' });
            return;
          }
          if (action === 'toggle-console' || action === 'open-console' || action === 'close-console') {
            const consoleTab = cmd.payload.consoleTab as 'problems' | 'logs' | 'search' | 'debug' | undefined;
            if (consoleTab) setBottomTab(consoleTab);
            if (action === 'open-console') setBottomOpen(true);
            else if (action === 'close-console') setBottomOpen(false);
            else setBottomOpen((o) => !o);
            reply(true, { consoleTab: consoleTab ?? null });
            return;
          }
          if (action === 'switch-sidebar') {
            const sb = cmd.payload.sidebar as 'tree' | 'codeSearch' | 'git' | 'debug' | undefined;
            if (!sb) {
              reply(false, undefined, 'Укажите sidebar: tree | codeSearch | git | debug');
              return;
            }
            setLeftActivity(sb);
            reply(true, { sidebar: sb });
            return;
          }
          if (action === 'switch-right-tab') {
            const rt = cmd.payload.rightTab as 'structure' | 'properties' | 'syntax' | undefined;
            if (!rt) {
              reply(false, undefined, 'Укажите rightTab: structure | properties | syntax');
              return;
            }
            setRightTab(rt);
            toggleRightPanel(false);
            reply(true, { rightTab: rt });
            return;
          }
          if (action === 'switch-theme') {
            const th = cmd.payload.theme === 'dark' ? 'dark' : 'light';
            setThemeMode(th);
            reply(true, { theme: th });
            return;
          }
          if (action === 'close-modals') {
            setSettingsOpen(false);
            setSettingsInitialSection('default');
            setDebugSettingsOpen(false);
            setQuickSearchOpen(false);
            setSymbolSearchOpen(false);
            setProjectPickerOpen(false);
            setFileMenuOpen(false);
            setConfigMenuOpen(false);
            setDebugMenuOpen(false);
            reply(true, { closed: true });
            return;
          }
          reply(false, undefined, `Неизвестное действие uiPanel: ${action}`);
          return;
        }
        reply(false, undefined, `Неизвестная UI-команда MCP: ${cmd.type}`);
      } catch (err) {
        reply(false, undefined, err instanceof Error ? err.message : String(err));
      }
    });
    return () => unsub();
  }, [activeTabId]);

  const isTabDirty = (t: EditorTab): boolean => {
    if (t.content !== t.savedContent) return true;
    if (t.kind === 'form' && t.formModel && t.savedFormJson) {
      return JSON.stringify(t.formModel) !== t.savedFormJson;
    }
    if (t.kind === 'metadata' && t.metadataModel && t.savedFormJson) {
      return JSON.stringify(t.metadataModel) !== t.savedFormJson;
    }
    return false;
  };

  useEffect(() => {
    if (!taskProgress || taskProgress.done) return;
    setProgressNow(Date.now());
    const id = setInterval(() => setProgressNow(Date.now()), 150);
    return () => clearInterval(id);
  }, [taskProgress]);

  const DEFAULT_TASK_EST_MS: Record<string, number> = {
    'load-xml': 8500,
    'dump-xml': 10000,
    'dump-cfe': 7000,
    'load-and-dump-cfe': 14000,
    'load-cfe': 8000,
    'check-config': 12000,
    'delete-ext': 6000,
    'launch-enterprise': 5000,
    'launch-debug': 5000,
    'lint': 2500,
    'list-ext': 5000,
  };

  useEffect(() => window.ideApi.onLoadProgress((label) => {
    setTaskProgress((task) => task && !task.done ? { ...task, label } : task);
  }), []);

  const beginTask = useCallback((key: string, label: string) => {
    if (taskClearTimerRef.current) {
      clearTimeout(taskClearTimerRef.current);
      taskClearTimerRef.current = null;
    }
    let estMs = DEFAULT_TASK_EST_MS[key] ?? 8000;
    try {
      const raw = localStorage.getItem('nexo_bsl_task_timings');
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, number>;
        if (typeof parsed[key] === 'number' && parsed[key] > 500) {
          estMs = parsed[key];
        }
      }
    } catch {
      // ignore
    }
    const now = Date.now();
    setBusyTask(label);
    setProgressNow(now);
    setTaskProgress({ key, label, startedAt: now, estMs });
  }, []);

  const endTask = useCallback((key: string, ok: boolean, summaryText: string) => {
    setBusyTask(null);
    setTaskProgress((prev) => {
      const started = prev?.startedAt ?? Date.now();
      const durationMs = Math.max(100, Date.now() - started);
      if (ok) {
        try {
          const raw = localStorage.getItem('nexo_bsl_task_timings');
          const map: Record<string, number> = raw ? JSON.parse(raw) : {};
          const prevEst = map[key];
          map[key] = prevEst ? Math.round(prevEst * 0.4 + durationMs * 0.6) : durationMs;
          localStorage.setItem('nexo_bsl_task_timings', JSON.stringify(map));
        } catch {
          // ignore
        }
      }
      return {
        key,
        label: prev?.label || summaryText,
        startedAt: started,
        estMs: prev?.estMs ?? durationMs,
        done: { ok, text: summaryText, durationMs },
      };
    });
    taskClearTimerRef.current = setTimeout(() => {
      setTaskProgress((cur) => (cur?.done ? null : cur));
    }, 4000);
  }, []);

  const handleExportCfe = useCallback(async () => {
    if (!oneCSettings.platformExePath || !oneCSettings.cfeOutputPath) {
      setSettingsOpen(true);
      addLog('warn', 'Укажите путь к 1cv8.exe, информационную базу и выходной файл .cfe в настройках.');
      return;
    }
    beginTask('load-and-dump-cfe', `Сборка .cfe для «${oneCSettings.extensionName}»`);
    setBottomOpen(true);
    setBottomTab('logs');
    addLog('info', `Запуск выгрузки расширения «${oneCSettings.extensionName}» в ${oneCSettings.cfeOutputPath}...`);
    let ok = false;
    let msg = 'Выгрузка .cfe завершена';
    try {
      const res = await window.ideApi.exportCfe(oneCSettings);
      ok = res.ok;
      msg = res.message;
      if (res.ok) {
        addLog('info', `${res.message} (${res.durationMs} мс)`);
      } else {
        addLog('error', `${res.message}${res.log ? `\n${res.log}` : ''}`);
      }
    } finally {
      endTask('load-and-dump-cfe', ok, msg);
    }
  }, [oneCSettings, addLog, beginTask, endTask]);

  const confirmExtensionVersionConflicts = useCallback(
    (targets: { name: string; sourcePath: string; localVersion?: string }[]): boolean => {
      const conflicts: string[] = [];
      for (const t of targets) {
        const ext = extensionsListRef.current.find(
          (e) =>
            e.name.toLowerCase() === t.name.toLowerCase() ||
            (e.xmlPath && normExtKey(e.xmlPath) === normExtKey(t.sourcePath))
        );
        if (ext?.inDatabase && ext.dbVersion) {
          const localVer = t.localVersion || ext.version;
          if (localVer && compareVersionStrings(ext.dbVersion, localVer) > 0) {
            conflicts.push(`• ${t.name}: в базе версия ${ext.dbVersion}, на диске — ${localVer}`);
          }
        }
      }
      if (conflicts.length === 0) return true;
      return window.confirm(
        `Обнаружен конфликт версий расширений (в базе версия новее, чем на диске):\n\n${conflicts.join('\n')}\n\nПродолжить загрузку файлов с диска в базу?`
      );
    },
    []
  );

  const enrichTargetsForPartialLoad = useCallback(
    async (
      targets: { name: string; sourcePath: string; files?: string[] }[]
    ): Promise<{ name: string; sourcePath: string; isExtension: boolean; files?: string[] }[]> => {
      const root = projectRef.current?.rootPath;
      const sets = projectRef.current?.sourceSets ?? [];
      if (oneCSettings.loadFilesMode === 'full' || !root || sets.length === 0) {
        return targets.map((t) => ({ ...t, isExtension: true }));
      }
      try {
        const plan = await window.ideApi.collectPartialLoadPlan(
          root,
          sets,
          trackedSavedFilesRef.current
        );
        return targets.map((t) => {
          const match = plan.find((p) => normExtKey(p.sourcePath) === normExtKey(t.sourcePath));
          const mergedFiles = Array.from(new Set([...(t.files ?? []), ...(match?.files ?? [])]));
          return {
            name: t.name,
            sourcePath: t.sourcePath,
            isExtension: true,
            files: mergedFiles.length > 0 ? mergedFiles : undefined,
          };
        });
      } catch {
        return targets.map((t) => ({ ...t, isExtension: true }));
      }
    },
    [oneCSettings.loadFilesMode]
  );

  const handlePartialLoadChangedFiles = useCallback(async () => {
    const proj = projectRef.current;
    if (!proj) {
      addLog('warn', 'Сначала откройте папку проекта.');
      return;
    }
    if (!oneCSettings.platformExePath) {
      setSettingsOpen(true);
      addLog('warn', 'Сначала укажите путь к 1cv8.exe и информационной базе в настройках 1С.');
      return;
    }
    const plan = await window.ideApi.collectPartialLoadPlan(
      proj.rootPath,
      proj.sourceSets,
      trackedSavedFilesRef.current
    );
    if (plan.length === 0) {
      addLog('info', 'Нет изменённых файлов конфигурации или расширений для частичной загрузки.');
      return;
    }

    if (!confirmExtensionVersionConflicts(plan.filter((p) => p.isExtension))) {
      addLog('info', 'Частичная загрузка отменена из-за конфликта версий.');
      return;
    }

    const summaryLines = plan.map((p) => {
      const kind = p.isExtension ? `Расширение «${p.name}»` : `Конфигурация (${p.name})`;
      const preview = p.files.slice(0, 5).map((f) => `    - ${f}`).join('\n');
      const more = p.files.length > 5 ? `\n    ... и ещё ${p.files.length - 5}` : '';
      const dumpWarn = p.hasConfigDumpInfo ? '' : ' [нет ConfigDumpInfo.xml!]';
      return `${kind}: ${p.files.length} ф.${dumpWarn}\n${preview}${more}`;
    });
    const okConfirm = window.confirm(
      `Загрузить изменённые файлы в базу и обновить её? Расширения, которых ещё нет в базе, будут загружены целиком.\n\n${summaryLines.join('\n\n')}`
    );
    if (!okConfirm) return;

    const totalFiles = plan.reduce((acc, p) => acc + p.files.length, 0);
    beginTask('partial-load', `Подготовка загрузки в базу 1С (${totalFiles} ф.)…`);
    setBottomOpen(true);
    setBottomTab('logs');
    let ok = false;
    let msg = 'Частичная загрузка завершена';
    try {
      const res = await window.ideApi.loadPartialFilesToDb(
        oneCSettings,
        plan.map((p) => ({
          name: p.name,
          sourcePath: p.sourcePath,
          isExtension: p.isExtension,
          files: p.files,
        }))
      );
      ok = res.ok;
      msg = res.message;
      addLog(
        res.ok ? 'info' : 'error',
        `${res.message}${res.durationMs ? ` (${res.durationMs} мс)` : ''}${res.log ? `\n${res.log}` : ''}`
      );
      if (res.ok) {
        recordExtLoadedNow(plan.filter((p) => p.isExtension).map((p) => p.sourcePath));
        for (const p of plan) {
          delete trackedSavedFilesRef.current[p.sourcePath];
        }
        setDirtyExtensions((prev) => {
          const next = { ...prev };
          for (const p of plan) {
            if (p.isExtension) delete next[normExtKey(p.sourcePath)];
          }
          return next;
        });
      }
    } finally {
      endTask('partial-load', ok, msg);
    }
  }, [oneCSettings, confirmExtensionVersionConflicts, addLog, beginTask, endTask]);

  // A save during the load replaces the queue entry. Keep that newer revision.
  const finishExtensionLoad = useCallback((toLoad: DirtyExtensionsMap[string][]) => {
    recordExtLoadedNow(toLoad.map((e) => e.sourcePath));
    for (const e of toLoad) {
      if (dirtyExtensionsRef.current[normExtKey(e.sourcePath)] === e) {
        delete trackedSavedFilesRef.current[e.sourcePath];
      }
    }
    setDirtyExtensions((prev) => {
      const copy = { ...prev };
      for (const e of toLoad) {
        const key = normExtKey(e.sourcePath);
        if (copy[key] === e) delete copy[key];
      }
      return copy;
    });
  }, []);

  const handleLaunchOneC = useCallback(
    async (mode: 'enterprise' | 'debug' | 'designer') => {
      if (!oneCSettings.platformExePath) {
        setSettingsOpen(true);
        addLog('warn', 'Сначала укажите путь к 1cv8.exe и информационной базе в настройках 1С.');
        return;
      }
      let toLoad =
        (mode === 'enterprise' || mode === 'debug') && oneCSettings.autoLoadToDbBeforeRun
          ? Object.values(dirtyExtensionsRef.current)
          : [];
      const key = mode === 'debug' ? 'launch-debug' : 'launch-enterprise';
      const taskTitle =
        toLoad.length > 0
          ? `Загрузка расширений (${toLoad.map((e) => e.name).join(', ')}) и запуск 1С...`
          : mode === 'debug'
            ? 'Запуск отладки 1С...'
            : 'Запуск 1С:Предприятие...';
      beginTask(key, taskTitle);
      let ok = false;
      let msg = 'Запущено';
      try {
        if (toLoad.length) {
          const queue = dirtyExtensionsRef.current;
          const missing = await missingExtensionKeys(queue);
          if (missing.length) {
            const names = missing.map(key => queue[key].name).join(', ');
            if (!window.confirm(`Нет Configuration.xml у расширений: ${names}. Убрать их из очереди и продолжить запуск без их загрузки?`)) {
              msg = 'Запуск отменён';
              return;
            }
            setDirtyExtensions(prev => {
              const next = { ...prev };
              for (const key of missing) delete next[key];
              return next;
            });
            toLoad = toLoad.filter(ext => !missing.some(key => queue[key] === ext));
          }
          if (toLoad.length && !confirmExtensionVersionConflicts(toLoad)) {
            msg = 'Запуск отменён из-за конфликта версий';
            return;
          }
        }
        const preparedTargets = toLoad.length > 0 ? await enrichTargetsForPartialLoad(toLoad) : [];
        const res = await window.ideApi.launchOneC(oneCSettings, mode, preparedTargets);
        ok = res.ok;
        msg = res.message;
        if (res.ok) {
          if (toLoad.length > 0) {
            finishExtensionLoad(toLoad);
          }
          addLog('info', res.log ? `${res.message}\n${res.log}` : res.message);
        } else {
          setBottomOpen(true);
          setBottomTab('logs');
          addLog('error', `${res.message}${res.log ? `\n${res.log}` : ''}`);
        }
      } catch (err) {
        msg = String(err);
        addLog('error', msg);
      } finally {
        endTask(key, ok, msg);
      }
    },
    [oneCSettings, confirmExtensionVersionConflicts, enrichTargetsForPartialLoad, finishExtensionLoad, addLog, beginTask, endTask]
  );

  // ---------------- Debugger Engine Integration ----------------

  const persistAndSyncBreakpoints = useCallback(
    (updater: (prev: DebugBreakpoint[]) => DebugBreakpoint[]) => {
      setBreakpoints((prev) => {
        const next = updater(prev);
        if (projectRef.current?.rootPath) {
          saveBreakpointsForProject(projectRef.current.rootPath, next);
        }
        void window.ideApi.debugUpdateBreakpoints(next).catch(() => {});
        return next;
      });
    },
    []
  );

  const buildModuleTitleForFile = useCallback((filePath: string, fallbackTitle?: string): string => {
    if (fallbackTitle && !fallbackTitle.includes('\\')) return fallbackTitle;
    const parts = filePath.replace(/\\/g, '/').split('/');
    if (parts.length >= 4 && parts[parts.length - 2].toLowerCase() === 'form') {
      const formName = parts[parts.length - 4] || 'Форма';
      const objName = parts[parts.length - 6] || '';
      return objName ? `${objName} · Форма ${formName}` : `Форма ${formName}`;
    }
    if (parts.length >= 3 && parts[parts.length - 2].toLowerCase() === 'ext') {
      const fn = parts[parts.length - 1].toLowerCase();
      const obj = parts[parts.length - 3] || '';
      if (fn === 'objectmodule.bsl') return `${obj} · Модуль объекта`;
      if (fn === 'managermodule.bsl') return `${obj} · Модуль менеджера`;
      if (fn === 'recordsetmodule.bsl') return `${obj} · Модуль набора записей`;
      if (fn === 'valuemanagermodule.bsl') return `${obj} · Модуль менеджера значения`;
      if (fn === 'module.bsl') return obj || 'Общий модуль';
      if (fn === 'managedapplicationmodule.bsl') return 'Модуль управляемого приложения';
      if (fn === 'ordinaryapplicationmodule.bsl') return 'Модуль обычного приложения';
      if (fn === 'sessionmodule.bsl') return 'Модуль сеанса';
      if (fn === 'externalconnectionmodule.bsl') return 'Модуль внешнего соединения';
    }
    return parts.slice(-2).join('/');
  }, []);

  const toggleBreakpointAt = useCallback(
    (filePath: string, moduleTitle: string, line: number, codePreview?: string) => {
      if (!filePath || line < 1) return;
      const key = normFileKey(filePath);
      const title = buildModuleTitleForFile(filePath, moduleTitle);
      persistAndSyncBreakpoints((prev) => {
        const idx = prev.findIndex((b) => normFileKey(b.filePath) === key && b.line === line);
        if (idx >= 0) {
          return prev.filter((_, i) => i !== idx);
        }
        const bp: DebugBreakpoint = {
          id: `bp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          filePath,
          moduleTitle: title,
          line,
          enabled: true,
          codePreview: codePreview?.trim() || undefined,
        };
        return [...prev, bp];
      });
    },
    [buildModuleTitleForFile, persistAndSyncBreakpoints]
  );

  const toggleBreakpointEnabledAt = useCallback(
    (filePath: string, line: number) => {
      const key = normFileKey(filePath);
      persistAndSyncBreakpoints((prev) =>
        prev.map((b) => (normFileKey(b.filePath) === key && b.line === line ? { ...b, enabled: !b.enabled } : b))
      );
    },
    [persistAndSyncBreakpoints]
  );

  const removeBreakpointAt = useCallback(
    (filePath: string, line: number) => {
      const key = normFileKey(filePath);
      persistAndSyncBreakpoints((prev) =>
        prev.filter((b) => !(normFileKey(b.filePath) === key && b.line === line))
      );
    },
    [persistAndSyncBreakpoints]
  );

  const openEditBreakpointAt = useCallback(
    (filePath: string, moduleTitle: string, line: number, codePreview?: string) => {
      const key = normFileKey(filePath);
      const existing = breakpointsRef.current.find((b) => normFileKey(b.filePath) === key && b.line === line);
      if (existing) {
        setEditingBreakpoint(existing);
      } else {
        setEditingBreakpoint({
          id: `bp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          filePath,
          moduleTitle: buildModuleTitleForFile(filePath, moduleTitle),
          line,
          enabled: true,
          codePreview: codePreview?.trim() || undefined,
        });
      }
    },
    [buildModuleTitleForFile]
  );

  const saveEditedBreakpoint = useCallback(
    (updated: DebugBreakpoint) => {
      const key = normFileKey(updated.filePath);
      persistAndSyncBreakpoints((prev) => {
        const exists = prev.some(
          (b) => b.id === updated.id || (normFileKey(b.filePath) === key && b.line === updated.line)
        );
        if (exists) {
          return prev.map((b) =>
            b.id === updated.id || (normFileKey(b.filePath) === key && b.line === updated.line)
              ? updated
              : b
          );
        }
        return [...prev, updated];
      });
    },
    [persistAndSyncBreakpoints]
  );

  const toggleBreakpointsEnabledMany = useCallback(
    (ids: string[], enable: boolean) => {
      const set = new Set(ids);
      persistAndSyncBreakpoints((prev) => prev.map((b) => (set.has(b.id) ? { ...b, enabled: enable } : b)));
    },
    [persistAndSyncBreakpoints]
  );

  const removeBreakpointsMany = useCallback(
    (ids: string[]) => {
      const set = new Set(ids);
      persistAndSyncBreakpoints((prev) => prev.filter((b) => !set.has(b.id)));
    },
    [persistAndSyncBreakpoints]
  );

  const toggleModuleBreakpoints = useCallback(
    (filePath: string, enable: boolean) => {
      const key = normFileKey(filePath);
      persistAndSyncBreakpoints((prev) =>
        prev.map((b) => (normFileKey(b.filePath) === key ? { ...b, enabled: enable } : b))
      );
    },
    [persistAndSyncBreakpoints]
  );

  const removeModuleBreakpoints = useCallback(
    (filePath: string) => {
      const key = normFileKey(filePath);
      persistAndSyncBreakpoints((prev) => prev.filter((b) => normFileKey(b.filePath) !== key));
    },
    [persistAndSyncBreakpoints]
  );

  const refreshLocalVariables = useCallback(async (targetId?: string, frameLevel?: number, force = false) => {
    const sess = debugSessionRef.current;
    if (!force && sess.status !== 'paused') {
      setLocalVariables([]);
      return;
    }
    setLocalsLoading(true);
    try {
      const res = await window.ideApi.debugEvalLocals(
        targetId ?? sess.activeTargetId ?? undefined,
        frameLevel ?? sess.activeFrameLevel
      );
      if (res.ok) {
        setLocalVariables(res.variables);
      }
    } finally {
      setLocalsLoading(false);
    }
  }, []);

  const refreshWatches = useCallback(async (targetId?: string, frameLevel?: number, force = false) => {
    const sess = debugSessionRef.current;
    if (!force && sess.status !== 'paused') {
      setWatches((prev) => prev.map((w) => ({ ...w, variable: undefined, children: undefined, error: undefined, loading: false })));
      return;
    }
    const items = watchesRef.current;
    if (items.length === 0) return;
    const tid = targetId ?? sess.activeTargetId ?? undefined;
    const lvl = frameLevel ?? sess.activeFrameLevel;
    setWatches((prev) => prev.map((w) => ({ ...w, loading: true })));
    await Promise.all(
      items.map(async (item) => {
        try {
          const res = await window.ideApi.debugEvalExpr({
            pathSteps: [{ itemType: 'expression', expression: item.expression }],
            targetId: tid,
            stackLevel: lvl,
            interfaces: ['context', 'collection', 'enum'],
          });
          setWatches((prev) =>
            prev.map((w) =>
              w.id === item.id
                ? {
                    ...w,
                    loading: false,
                    variable: res.ok ? res.variable : undefined,
                    children: res.ok ? res.children : undefined,
                    error: res.ok ? undefined : res.error || 'Ошибка',
                  }
                : w
            )
          );
        } catch (err) {
          setWatches((prev) =>
            prev.map((w) =>
              w.id === item.id ? { ...w, loading: false, variable: undefined, error: String(err) } : w
            )
          );
        }
      })
    );
  }, []);

  const handleAddWatch = useCallback((expr: string) => {
    const clean = expr.trim();
    if (!clean) return;
    const id = `w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const isPausedNow = debugSessionRef.current.status === 'paused';
    const cachedLocal = isPausedNow
      ? localVariablesRef.current.find((v) => v.name.toLowerCase() === clean.toLowerCase())
      : undefined;
    setWatches((prev) => {
      if (prev.some((w) => w.expression === clean)) return prev;
      const next = [
        ...prev,
        {
          id,
          expression: clean,
          variable: cachedLocal,
          loading: isPausedNow,
        },
      ];
      saveWatchesList(next);
      return next;
    });
    setLeftActivity('debug');
    if (isPausedNow) {
      void window.ideApi
        .debugEvalExpr({
          pathSteps: [{ itemType: 'expression', expression: clean }],
          targetId: debugSessionRef.current.activeTargetId ?? undefined,
          stackLevel: debugSessionRef.current.activeFrameLevel,
          interfaces: ['context', 'collection', 'enum'],
        })
        .then((res) => {
          setWatches((prev) =>
            prev.map((w) =>
              w.id === id
                ? {
                    ...w,
                    loading: false,
                    variable: res.ok ? res.variable : undefined,
                    children: res.ok ? res.children : undefined,
                    error: res.ok ? undefined : res.error || 'Ошибка',
                  }
                : w
            )
          );
        });
    }
  }, []);

  const handleRemoveWatch = useCallback((id: string) => {
    setWatches((prev) => {
      const next = prev.filter((w) => w.id !== id);
      saveWatchesList(next);
      return next;
    });
  }, []);

  const handleClearWatches = useCallback(() => {
    setWatches([]);
    saveWatchesList([]);
  }, []);

  const navigateToModule = useCallback(
    async (filePath: string, line: number, fallbackTitle?: string) => {
      if (!filePath) return;
      const key = normFileKey(filePath);
      const existingTab = tabsRef.current.find(
        (t) =>
          (t.kind === 'bsl' && normFileKey(t.filePath) === key) ||
          (t.kind === 'form' && t.modulePath && normFileKey(t.modulePath) === key)
      );
      if (existingTab) {
        setActiveTabId(existingTab.id);
        if (existingTab.kind === 'form') {
          setFormSubViews((p) => ({ ...p, [existingTab.id]: 'module' }));
        }
        setTabs((prev) =>
          prev.map((t) =>
            t.id === existingTab.id ? { ...t, scrollToLine: line + Math.random() * 0.0001 } : t
          )
        );
        return;
      }
      const title = buildModuleTitleForFile(filePath, fallbackTitle);
      const source = projectRef.current?.sourceSets.find(ss => key.startsWith(normFileKey(ss.absPath) + '\\'));
      await openBslFile(filePath, title, filePath, !!source?.isSupportLocked, line);
    },
    [buildModuleTitleForFile, openBslFile]
  );

  const handleStartDebug = useCallback(
    async (launchClient = true) => {
      const mode = oneCSettings.debugMode ?? 'auto';
      if ((mode === 'auto' || launchClient) && !oneCSettings.platformExePath) {
        setSettingsOpen(true);
        addLog('warn', 'Сначала укажите путь к 1cv8.exe и информационной базе в Настройках 1С.');
        return;
      }
      setLeftActivity('debug');
      let toLoad =
        launchClient && oneCSettings.autoLoadToDbBeforeRun
          ? Object.values(dirtyExtensionsRef.current)
          : [];
      const taskKey = 'debug-start';
      const taskTitle =
        toLoad.length > 0
          ? `Обновление расширений (${toLoad.map((e) => e.name).join(', ')}) и запуск отладки...`
          : launchClient
            ? 'Запуск отладки 1С (dbgs + 1С:Предприятие)...'
            : 'Подключение к серверу отладки...';
      beginTask(taskKey, taskTitle);
      let ok = false;
      let msg = 'Отладка запущена';
      try {
        if (toLoad.length) {
          const queue = dirtyExtensionsRef.current;
          const missing = await missingExtensionKeys(queue);
          if (missing.length) {
            toLoad = toLoad.filter((ext) => !missing.some((k) => queue[k] === ext));
          }
          if (toLoad.length && !confirmExtensionVersionConflicts(toLoad)) {
            msg = 'Запуск отладки отменён из-за конфликта версий';
            return;
          }
        }
        if (projectRef.current?.sourceSets) {
          await window.ideApi.debugSetSourceSets(projectRef.current.sourceSets);
        }
        const preparedTargets = toLoad.length > 0 ? await enrichTargetsForPartialLoad(toLoad) : [];
        const res = await window.ideApi.debugStart({
          settings: oneCSettings,
          breakpoints: breakpointsRef.current,
          launchClient,
          breakOnError: debugSessionRef.current.breakOnError,
          changedExtensions: preparedTargets,
        });
        ok = res.ok;
        msg = res.message;
        if (res.ok) {
          if (res.loadedExtensions && res.loadedExtensions.length > 0 && toLoad.length > 0) {
            finishExtensionLoad(toLoad);
          }
          addLog('info', res.log ? `${res.message}\n${res.log}` : res.message);
        } else {
          setBottomOpen(true);
          setBottomTab('debug');
          addLog('error', `${res.message}${res.log ? `\n${res.log}` : ''}`);
        }
      } catch (err) {
        msg = String(err);
        addLog('error', msg);
      } finally {
        endTask(taskKey, ok, msg);
      }
    },
    [oneCSettings, confirmExtensionVersionConflicts, enrichTargetsForPartialLoad, finishExtensionLoad, addLog, beginTask, endTask]
  );

  const handleStopDebug = useCallback(async () => {
    await window.ideApi.debugStop();
    setLocalVariables([]);
  }, []);

  const handleRestartDebug = useCallback(async () => {
    await window.ideApi.debugStop();
    setLocalVariables([]);
    await handleStartDebug(true);
  }, [handleStartDebug]);

  const handleDebugStep = useCallback(async (action: 'Continue' | 'Step' | 'StepIn' | 'StepOut') => {
    await window.ideApi.debugStep(action, debugSessionRef.current.activeTargetId ?? undefined);
  }, []);

  const handleDebugPause = useCallback(async () => {
    await window.ideApi.debugPause();
  }, []);

  const handleSelectStackFrame = useCallback(
    async (targetId: string, frame: DebugStackFrame) => {
      await window.ideApi.debugSelectFrame(targetId, frame.level);
      if (frame.filePath) {
        await navigateToModule(frame.filePath, frame.line, frame.moduleName);
      }
      await refreshLocalVariables(targetId, frame.level);
      await refreshWatches(targetId, frame.level);
    },
    [navigateToModule, refreshLocalVariables, refreshWatches]
  );

  const handleJumpToBreakpoint = useCallback(
    async (bp: DebugBreakpoint) => {
      await navigateToModule(bp.filePath, bp.line, bp.moduleTitle);
    },
    [navigateToModule]
  );

  const handleHoverDebugVariable = useCallback(
    async (expr: string): Promise<{ typeName: string; value: string } | null> => {
      const sess = debugSessionRef.current;
      if (sess.status !== 'paused' || !expr.trim()) return null;
      const res = await window.ideApi.debugEvalExpr({
        pathSteps: [{ itemType: 'expression', expression: expr.trim() }],
        targetId: sess.activeTargetId ?? undefined,
        stackLevel: sess.activeFrameLevel,
        interfaces: ['context'],
      });
      if (!res.ok || !res.variable || res.variable.isError) return null;
      return { typeName: res.variable.typeName, value: res.variable.value };
    },
    []
  );

  useEffect(() => {
    void window.ideApi.debugGetState().then(setDebugSession).catch(() => {});
    const unsubState = window.ideApi.onDebugState((st) => {
      setDebugSession(st);
      if (st.status !== 'paused') {
        setLocalVariables([]);
      }
    });
    const unsubLog = window.ideApi.onDebugLog((entry) => {
      setDebugLogs((prev) => [entry, ...prev].slice(0, 300));
    });
    const unsubStopped = window.ideApi.onDebugStopped((payload) => {
      setLeftActivity('debug');
      setLocalsLoading(true);
      if (payload.frame?.filePath) {
        void navigateToModule(payload.frame.filePath, payload.frame.line, payload.frame.moduleName);
      }
      void refreshLocalVariables(payload.targetId, 0, true);
      void refreshWatches(payload.targetId, 0, true);
    });
    return () => {
      unsubState();
      unsubLog();
      unsubStopped();
    };
  }, [navigateToModule, refreshLocalVariables, refreshWatches]);

  const activeDebugFrame = useMemo(() => {
    if (debugSession.status !== 'paused') return null;
    const target =
      debugSession.targets.find((t) => t.id === debugSession.activeTargetId) ??
      debugSession.targets.find((t) => t.state === 'stopped');
    if (!target || target.callStack.length === 0) return null;
    return target.callStack[debugSession.activeFrameLevel] ?? target.callStack[0] ?? null;
  }, [debugSession]);

  const getTabBslFilePath = useCallback((tab: EditorTab | null | undefined): string | null => {
    if (!tab) return null;
    if (tab.kind === 'bsl') return tab.filePath;
    if (tab.kind === 'form' && tab.modulePath) return tab.modulePath;
    return null;
  }, []);

  const handleSyntaxCheckAll = useCallback(async () => {
    const targetDir =
      oneCSettings.extensionSourcePath.trim() ||
      project?.sourceSets.find((s) => s.type === 'EXTENSION')?.absPath ||
      project?.sourceSets[0]?.absPath;

    if (!targetDir) {
      addLog('warn', 'Нет открытой папки конфигурации для проверки синтаксиса.');
      return;
    }
    beginTask('lint', 'Проверка синтаксиса всех модулей BSL...');
    setBottomOpen(true);
    setBottomTab('problems');
    let ok = false;
    let msg = 'Проверка завершена';
    try {
      const res = await window.ideApi.lintBslFolder(targetDir);
      let merged = [...res.diagnostics];
      // Also check unsaved open BSL / Form-module tabs so live edits are included immediately
      const openCodeTabs = tabs.filter(
        (t) =>
          (t.kind === 'bsl' || t.kind === 'form') &&
          t.content !== t.savedContent &&
          Boolean(t.kind === 'form' ? t.modulePath : t.filePath)
      );
      for (const tab of openCodeTabs) {
        const fp = tab.kind === 'form' ? tab.modulePath! : tab.filePath;
        const normFp = fp.replace(/\\/g, '/').toLowerCase();
        merged = merged.filter((d) => d.filePath.replace(/\\/g, '/').toLowerCase() !== normFp);
        const liveDiags = await window.ideApi.checkBslContent(fp, tab.title, tab.content, tab.hasBom);
        merged.push(...liveDiags);
      }
      setFolderDiagnostics(merged);
      ok = merged.filter((d) => d.severity === 'error').length === 0;
      msg = `Проверено файлов: ${res.checkedFiles}, замечаний: ${merged.length}`;
      addLog(
        merged.length === 0 ? 'info' : 'warn',
        `Проверка синтаксиса всех модулей BSL (${res.checkedFiles} файлов): найдено замечаний — ${merged.length}`
      );
    } finally {
      endTask('lint', ok, msg);
    }
  }, [oneCSettings.extensionSourcePath, project, tabs, addLog, beginTask, endTask]);

  const handleSyntaxCheckCurrent = useCallback(async () => {
    const fp = getTabBslFilePath(activeTab);
    if (!activeTab || !fp) {
      addLog('warn', 'Нет открытого BSL-модуля. Для проверки всех файлов используйте «Проверить все модули (BSL)».');
      return;
    }
    beginTask('lint', `Проверка синтаксиса: ${activeTab.title}...`);
    setBottomOpen(true);
    setBottomTab('problems');
    let ok = false;
    let msg = 'Проверка завершена';
    try {
      const liveDiags = await window.ideApi.checkBslContent(fp, activeTab.title, activeTab.content, activeTab.hasBom);
      const structureProblems = parseBslStructure(activeTab.content).problems;
      const seen = new Set(structureProblems.map((p) => `${p.line}|${p.message}`));
      const extraDiags = liveDiags.filter((d) => !seen.has(`${d.line}|${d.message}`));
      setFolderDiagnostics(extraDiags);
      const totalCount = structureProblems.length + extraDiags.length;
      const errorCount =
        structureProblems.filter((p) => p.severity === 'error').length +
        extraDiags.filter((d) => d.severity === 'error').length;
      ok = errorCount === 0;
      msg = `${activeTab.title}: замечаний — ${totalCount}`;
      addLog(
        totalCount === 0 ? 'info' : 'warn',
        `Проверка синтаксиса модуля «${activeTab.title}»: найдено замечаний — ${totalCount}`
      );
    } finally {
      endTask('lint', ok, msg);
    }
  }, [activeTab, getTabBslFilePath, addLog, beginTask, endTask]);

  const maybeAutoExportCfe = useCallback(
    async (savedFilePath: string) => {
      if (!oneCSettings.autoBuildCfeOnSave) return;
      const extRoot = oneCSettings.extensionSourcePath.trim().toLowerCase();
      if (!extRoot || !savedFilePath.toLowerCase().startsWith(extRoot)) return;
      await handleExportCfe();
    },
    [oneCSettings.autoBuildCfeOnSave, oneCSettings.extensionSourcePath, handleExportCfe]
  );

  const handleSaveTab = useCallback(
    async (tab: EditorTab) => {
      if (tab.isLocked && !tab.editUnlocked) {
        addLog('warn', 'Сначала разрешите изменение модуля на поддержке.');
        return;
      }
      try {
        if (tab.kind === 'metadata') {
          await handleSaveMetadataModel(tab);
          return;
        }
        if (tab.kind === 'bsl' || tab.kind === 'text') {
          if (tab.content === tab.savedContent) {
            return;
          }
          markSelfWrite(tab.filePath);
          await window.ideApi.writeFile(tab.filePath, tab.content, tab.kind === 'bsl');
          setTabs((prev) =>
            prev.map((t) => (t.id === tab.id ? { ...t, savedContent: t.content } : t))
          );
          addLog('info', `Сохранено: ${tab.title}`);
          await maybeAutoExportCfe(tab.filePath);
        } else if (tab.kind === 'form' && tab.formModel) {
          const formDirty = tab.savedFormJson ? JSON.stringify(tab.formModel) !== tab.savedFormJson : false;
          const moduleDirty = Boolean(tab.modulePath && tab.content !== tab.savedContent);
          if (!formDirty && !moduleDirty) {
            return;
          }
          let nextModel: FormModel = tab.formModel;
          if (formDirty) {
            markSelfWrite(tab.filePath);
            const updatedXml = await window.ideApi.saveForm(tab.formModel);
            nextModel = { ...tab.formModel, rawXml: updatedXml };
          }
          if (moduleDirty && tab.modulePath) {
            markSelfWrite(tab.modulePath);
            await window.ideApi.writeFile(tab.modulePath, tab.content, true);
          }
          setTabs((prev) =>
            prev.map((t) =>
              t.id === tab.id
                ? {
                    ...t,
                    savedContent: t.content,
                    formModel: nextModel,
                    savedFormJson: formDirty ? JSON.stringify(nextModel) : t.savedFormJson,
                  }
                : t
            )
          );
          addLog(
            'info',
            formDirty && moduleDirty
              ? `Сохранена форма и модуль: ${tab.title}`
              : formDirty
                ? `Сохранена форма: ${tab.title}`
                : `Сохранён модуль формы: ${tab.title}`
          );
          await maybeAutoExportCfe(moduleDirty && !formDirty && tab.modulePath ? tab.modulePath : tab.filePath);
        }
      } catch (err) {
        addLog('error', `Ошибка сохранения ${tab.title}: ${String(err)}`);
      }
    },
    [addLog, maybeAutoExportCfe]
  );

  const [bslAnalysis, setBslAnalysis] = useState<{
    nodes: import('./types').BslStructureNode[];
    problems: import('./types').BslProblem[];
    elapsedMs: number;
  }>({ nodes: [], problems: [], elapsedMs: 0 });
  const lastAnalyzedTabIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!activeTab || (activeTab.kind !== 'bsl' && activeTab.kind !== 'form')) {
      lastAnalyzedTabIdRef.current = null;
      setBslAnalysis({ nodes: [], problems: [], elapsedMs: 0 });
      return;
    }
    const isTabSwitch = lastAnalyzedTabIdRef.current !== activeTab.id;
    lastAnalyzedTabIdRef.current = activeTab.id;
    const content = activeTab.content;
    // Defer analysis so opening a large module paints Monaco immediately (0ms UI freeze),
    // and debounce while typing for smooth 60fps editing.
    const delayMs = isTabSwitch ? 16 : 220;
    const timer = window.setTimeout(() => {
      setBslAnalysis(parseBslStructure(content));
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [activeTab?.id, activeTab?.kind, activeTab?.content]);

  const handleApplyQuickFix = useCallback(
    (fix: NonNullable<import('./types').BslProblem['fixes']>[number]) => {
      if (!activeTab) return;
      if (activeTab.isLocked && !activeTab.editUnlocked) return;
      const nextContent = applyNexoLintFix(activeTab.content, fix);
      if (nextContent === activeTab.content) return;
      setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, content: nextContent } : t)));
      addLog('info', `NexoLint: применено исправление «${fix.title}»`);
    },
    [activeTab, addLog]
  );

  const handleApplyAllPreferredFixes = useCallback(() => {
    if (!activeTab) return;
    if (activeTab.isLocked && !activeTab.editUnlocked) return;
    let content = activeTab.content;
    let applied = 0;
    for (let pass = 0; pass < 50; pass++) {
      const analysis = parseBslStructure(content);
      const candidate = analysis.problems.find((p) => p.fixes?.some((f) => f.isPreferred));
      const fix = candidate?.fixes?.find((f) => f.isPreferred);
      if (!fix) break;
      const next = applyNexoLintFix(content, fix);
      if (next === content) break;
      content = next;
      applied++;
    }
    if (applied > 0) {
      setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, content } : t)));
      addLog('info', `NexoLint: автоматически применено исправлений — ${applied}`);
    }
  }, [activeTab, addLog]);

  const [listEditor, setListEditor] = useState<{
    tabId: string; uid: string; text: string; builder: boolean;
  } | null>(null);
  const propertyTarget: PropertyTarget = useMemo(() => {
    if (selectedMetaForm) {
      return {
        source: 'metadata-form',
        form: selectedMetaForm,
        dirty: JSON.stringify(selectedMetaForm) !== savedMetaFormJson,
      };
    }

    if (selectedMetaTs) {
      return {
        source: 'metadata-ts',
        ts: selectedMetaTs,
        dirty: JSON.stringify(selectedMetaTs) !== savedMetaTsJson,
      };
    }

    if (selectedMetaAttr) {
      return {
        source: 'metadata-attr',
        attr: selectedMetaAttr,
        dirty: JSON.stringify(selectedMetaAttr) !== savedMetaAttrJson,
      };
    }

    if (selectedMetaObj) {
      return {
        source: 'metadata-obj',
        model: selectedMetaObj,
        dirty: JSON.stringify(selectedMetaObj) !== savedMetaObjJson,
      };
    }

    if (activeTab?.kind === 'form' && activeTab.formModel && (formSubViews[activeTab.id] ?? 'design') === 'design') {
      const model = activeTab.formModel;
      const readOnly = activeTab.isLocked && !activeTab.editUnlocked;
      const selection = formSelections[activeTab.id] ?? { kind: 'form' };
      return {
        source: 'form',
        selection,
        model,
        readOnly,
        onUpdateFormProps: (patch: Record<string, string | boolean>) => {
          if (readOnly) return;
          const nextModel: FormModel = {
            ...model,
            formProps: { ...(model.formProps ?? {}), ...patch },
          };
          applyFormModelChange(activeTab.id, nextModel);
        },
        onUpdateFormEvent: (eventName: string, handler: string, callType?: string) => {
          if (readOnly) return;
          const clean = handler.trim();
          const prevEv = model.events.find((e) => e.name === eventName);
          const resolvedCallType = callType ?? prevEv?.callType;
          const filtered = model.events.filter((e) => e.name !== eventName);
          const nextEvents = clean
            ? [
                ...filtered,
                resolvedCallType
                  ? { name: eventName, handler: clean, callType: resolvedCallType }
                  : { name: eventName, handler: clean },
              ]
            : filtered;
          const nextModel: FormModel = { ...model, events: nextEvents };
          applyFormModelChange(activeTab.id, nextModel);
        },
        onUpdateItem: (uid: string, patch: Partial<FormItemNode>) => {
          if (readOnly) return;
          const updatedAcb =
            model.autoCommandBar?.uid === uid
              ? { ...model.autoCommandBar, ...patch }
              : model.autoCommandBar
                ? {
                    ...model.autoCommandBar,
                    children: updateFormItemByUid(model.autoCommandBar.children, uid, (it) => ({
                      ...it,
                      ...patch,
                    })),
                  }
                : null;
          const nextModel: FormModel = {
            ...model,
            autoCommandBar: updatedAcb,
            childItems: updateFormItemByUid(model.childItems, uid, (it) => ({ ...it, ...patch })),
          };
          applyFormModelChange(activeTab.id, nextModel);
        },
        onOpenList: (attr: FormAttributeNode) => setListEditor({
          tabId: activeTab.id, uid: attr.uid, text: attr.dynamicList?.query ?? '', builder: false,
        }),
        onUpdateAttr: (uid: string, patch: Partial<FormAttributeNode>) => {
          if (readOnly) return;
          const nextModel: FormModel = {
            ...model,
            attributes: model.attributes.map((a) => (a.uid === uid ? { ...a, ...patch } : a)),
          };
          applyFormModelChange(activeTab.id, nextModel);
        },
        onUpdateCmd: (uid: string, patch: Partial<FormCommandNode>) => {
          if (readOnly) return;
          const nextModel: FormModel = {
            ...model,
            commands: model.commands.map((c) => (c.uid === uid ? { ...c, ...patch } : c)),
          };
          applyFormModelChange(activeTab.id, nextModel);
        },
        onUpdateParam: (uid: string, patch: Partial<FormParameterNode>) => {
          if (readOnly) return;
          const nextModel: FormModel = {
            ...model,
            parameters: model.parameters.map((p) => (p.uid === uid ? { ...p, ...patch } : p)),
          };
          applyFormModelChange(activeTab.id, nextModel);
        },
        onJumpHandler: (
          handlerName: string,
          isServer: boolean,
          paramSig: string,
          regionName: string,
          bindEvent?: (finalHandler: string, callType?: 'Before' | 'After' | 'Instead') => void
        ) => {
          const lines = activeTab.content.split(/\r?\n/);
          const rx = new RegExp(`(?:Процедура|Функция)\\s+${handlerName}\\s*\\(`, 'i');
          const existingIdx = lines.findIndex((l) => rx.test(l));
          if (existingIdx !== -1) {
            bindEvent?.(handlerName);
            setFormSubViews((p) => ({ ...p, [activeTab.id]: 'module' }));
            setRightTab('structure');
            setTimeout(() => {
              setTabs((prev) =>
                prev.map((t) =>
                  t.id === activeTab.id ? { ...t, scrollToLine: existingIdx + 1 + Math.random() * 0.0001 } : t
                )
              );
            }, 80);
            return;
          }
          if (readOnly) {
            setFormSubViews((p) => ({ ...p, [activeTab.id]: 'module' }));
            setRightTab('structure');
            return;
          }
          const matchingExt = extensionsList.find((ext) =>
            activeTab.filePath.toLowerCase().includes(ext.relPath.toLowerCase().replace(/\//g, '\\'))
          );
          const isExtForm = Boolean(model.isExtensionForm || matchingExt);
          setEventCreateReq({
            tabId: activeTab.id,
            handlerName,
            isServerOnly: isServer,
            paramSig,
            regionName,
            isExtensionForm: isExtForm,
            extensionPrefix: matchingExt?.namePrefix || 'Расш1_',
            bindEvent,
          });
        },
      };
    }

    return null;
  }, [
    activeTab,
    formSubViews,
    formSelections,
    selectedMetaAttr,
    savedMetaAttrJson,
    selectedMetaTs,
    savedMetaTsJson,
    selectedMetaObj,
    savedMetaObjJson,
    selectedMetaForm,
    savedMetaFormJson,
  ]);

  const availableRefTypes = useMemo(() => {
    const out: { value: string; label: string }[] = [];
    const seen = new Set<string>();
    const mapPrefix: Partial<Record<MetadataCategoryKey, { xml: string; ru: string }>> = {
      Catalogs: { xml: 'cfg:CatalogRef', ru: 'СправочникСсылка' },
      Documents: { xml: 'cfg:DocumentRef', ru: 'ДокументСсылка' },
      Enums: { xml: 'cfg:EnumRef', ru: 'ПеречислениеСсылка' },
    };
    for (const cats of Object.values(categoriesBySet)) {
      for (const c of cats) {
        const mp = mapPrefix[c.key];
        if (!mp) continue;
        for (const o of c.objects) {
          const val = `${mp.xml}.${o.name}`;
          if (seen.has(val)) continue;
          seen.add(val);
          out.push({ value: val, label: `${mp.ru}.${o.name}` });
        }
      }
    }
    return out.sort((a, b) => a.label.localeCompare(b.label, 'ru'));
  }, [categoriesBySet]);

  const refreshMetadataTab = async (tabId: string, obj: IndexedObject, ss: SourceSetInfo) => {
    const [freshModel, freshDetails] = await Promise.all([
      window.ideApi.loadMetadataObjectModel(obj, ss),
      window.ideApi.loadObjectDetails(obj),
    ]);
    setDetailsCache((prev) => ({ ...prev, [obj.id]: freshDetails }));
    setTabs((prev) =>
      prev.map((t) =>
        t.id === tabId
          ? {
              ...t,
              title: freshModel.name,
              filePath: freshModel.xmlPath,
              metadataModel: freshModel,
              metadataObject: obj,
              savedFormJson: JSON.stringify(freshModel),
            }
          : t
      )
    );
    return freshModel;
  };

  const reindexSingleSourceSet = async (ss: SourceSetInfo) => {
    const cats = await window.ideApi.indexSourceSet(ss);
    setCategoriesBySet((prev) => ({ ...prev, [ss.name]: cats }));
  };

  const handleOpenMetadataEditor = async (obj: IndexedObject, ss: SourceSetInfo) => {
    const tabId = `meta:${obj.xmlPath}`;
    const existing = tabs.find((t) => t.id === tabId);
    if (existing) {
      setActiveTabId(tabId);
      return;
    }
    try {
      const model = await window.ideApi.loadMetadataObjectModel(obj, ss);
      const newTab: EditorTab = {
        id: tabId,
        kind: 'metadata',
        title: model.name,
        subtitle: `${obj.categoryLabel} • ${ss.configName || ss.name}`,
        filePath: obj.xmlPath,
        metadataModel: model,
        metadataObject: obj,
        content: '',
        savedContent: '',
        savedFormJson: JSON.stringify(model),
        isLocked: obj.isLocked,
        editUnlocked: false,
        hasBom: false,
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(tabId);
    } catch (err) {
      addLog('error', `Не удалось открыть редактор объекта «${obj.name}»: ${String(err)}`);
    }
  };

  const handleCreateMetadataObject = async (ss: SourceSetInfo, category: MetadataCategoryKey) => {
    try {
      const { obj, model } = await window.ideApi.createMetadataObject(ss, category);
      markExtensionDirtyByPath(obj.xmlPath);
      await reindexSingleSourceSet(ss);
      const tabId = `meta:${obj.xmlPath}`;
      const newTab: EditorTab = {
        id: tabId,
        kind: 'metadata',
        title: model.name,
        subtitle: `${obj.categoryLabel} • ${ss.configName || ss.name}`,
        filePath: obj.xmlPath,
        metadataModel: model,
        metadataObject: obj,
        content: '',
        savedContent: '',
        savedFormJson: JSON.stringify(model),
        isLocked: obj.isLocked,
        editUnlocked: false,
        hasBom: false,
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(tabId);
      addLog('info', `Создан объект метаданных: ${model.xmlTag}.${model.name}`);
    } catch (err) {
      addLog('error', `Ошибка создания объекта: ${String(err)}`);
    }
  };

  const handleSaveMetadataModel = async (tab: EditorTab) => {
    if (!tab.metadataModel || !project) return;
    const model = tab.metadataModel;
    const ss = project.sourceSets.find((s) => s.name === model.sourceSetName);
    if (!ss) return;
    try {
      markSelfWrite(model.xmlPath);
      const res = await window.ideApi.saveMetadataObjectModel(model);
      await reindexSingleSourceSet(ss);
      const updatedObj: IndexedObject = {
        ...(tab.metadataObject ?? {
          id: `${ss.name}::${model.category}::${model.name}`,
          sourceSetName: ss.name,
          category: model.category,
          categoryLabel: model.category,
          name: model.name,
          synonym: model.synonym,
          xmlPath: res.newXmlPath,
          dirPath: res.newDirPath,
          isLocked: model.isLocked,
        }),
        id: `${ss.name}::${model.category}::${model.name}`,
        name: model.name,
        synonym: model.synonym,
        xmlPath: res.newXmlPath,
        dirPath: res.newDirPath,
      };
      await refreshMetadataTab(tab.id, updatedObj, ss);
      addLog('info', `Сохранён объект метаданных «${model.name}»`);
      await maybeAutoExportCfe(res.newXmlPath);
    } catch (err) {
      addLog('error', `Ошибка сохранения объекта «${model.name}»: ${String(err)}`);
    }
  };

  const openFormWizardForObj = async (
    obj: IndexedObject,
    ss: SourceSetInfo,
    model: MetadataObjectModel
  ) => {
    let namePrefix = '';
    const extraExistingNames: string[] = [];
    if (ss.type === 'EXTENSION') {
      const normSs = ss.absPath.replace(/\\/g, '/').toLowerCase();
      const extEntry = extensionsList.find((e) => {
        const ep = e.xmlPath ? e.xmlPath.replace(/\\/g, '/').toLowerCase() : '';
        return (ep && ep.startsWith(normSs)) || e.name === (ss.configName || ss.name);
      });
      namePrefix = extEntry?.namePrefix || '';
      const mainSs = project?.sourceSets.find((s) => s.type === 'CONFIGURATION');
      if (mainSs) {
        const mainCat = (categoriesBySet[mainSs.name] ?? []).find((c) => c.key === obj.category);
        const mainObj = mainCat?.objects.find(
          (o) => o.name.toLowerCase() === obj.name.toLowerCase()
        );
        if (mainObj) {
          try {
            const det = detailsCache[mainObj.id] ?? (await window.ideApi.loadObjectDetails(mainObj));
            for (const f of det.forms ?? []) {
              extraExistingNames.push(f.name);
            }
          } catch {
            // ignore
          }
        }
      }
    }
    setFormWizardCtx({ obj, ss, model, namePrefix, extraExistingNames });
  };

  const handleAddMetadataChild = async (
    tab: EditorTab,
    kind: 'Attribute' | 'Dimension' | 'Resource' | 'TabularSection' | 'EnumValue' | 'Form' | 'Module',
    options?: { tabularSectionName?: string; moduleKind?: string }
  ) => {
    if (!tab.metadataModel || !tab.metadataObject || !project) return;
    const ss = project.sourceSets.find((s) => s.name === tab.metadataModel!.sourceSetName);
    if (!ss) return;
    if (kind === 'Form') {
      await openFormWizardForObj(tab.metadataObject, ss, tab.metadataModel);
      return;
    }
    try {
      markSelfWrite(tab.metadataModel.xmlPath);
      const created = await window.ideApi.addMetadataChild(tab.metadataModel.xmlPath, kind, options);
      const freshModel = await refreshMetadataTab(tab.id, tab.metadataObject, ss);
      void refreshGitStatus();
      if (kind === 'Module' && created.filePath) {
        openBslFile(
          created.filePath,
          `${freshModel.name}: ${options?.moduleKind || 'Модуль'}`,
          freshModel.xmlTag,
          freshModel.isLocked
        );
      } else if (kind === 'TabularSection' && created.uuid) {
        const ts = freshModel.tabularSections.find((t) => t.uuid === created.uuid);
        if (ts) {
          setSelectedMetaAttr(null);
          setSelectedMetaTs(ts);
          setSavedMetaTsJson(JSON.stringify(ts));
          setRightTab('properties');
          toggleRightPanel(false);
        }
      } else if (created.uuid) {
        const allAttrs = [
          ...freshModel.attributes,
          ...freshModel.dimensions,
          ...freshModel.resources,
          ...freshModel.tabularSections.flatMap((t) => t.attributes),
        ];
        const attr = allAttrs.find((a) => a.uuid === created.uuid);
        if (attr) {
          setSelectedMetaTs(null);
          setSelectedMetaAttr(attr);
          setSavedMetaAttrJson(JSON.stringify(attr));
          setRightTab('properties');
          toggleRightPanel(false);
        }
      }
      addLog('info', `Добавлен элемент «${created.name}» в «${freshModel.name}»`);
    } catch (err) {
      addLog('error', `Ошибка добавления элемента: ${String(err)}`);
    }
  };

  const handleDeleteMetadataChild = async (
    tab: EditorTab,
    kind: 'Attribute' | 'Dimension' | 'Resource' | 'TabularSection' | 'EnumValue',
    uuid: string,
    tabularSectionName?: string
  ) => {
    if (!tab.metadataModel || !tab.metadataObject || !project) return;
    const ss = project.sourceSets.find((s) => s.name === tab.metadataModel!.sourceSetName);
    if (!ss) return;
    try {
      markSelfWrite(tab.metadataModel.xmlPath);
      await window.ideApi.deleteMetadataChild(tab.metadataModel.xmlPath, kind, uuid, tabularSectionName);
      if (selectedMetaAttr?.uuid === uuid) setSelectedMetaAttr(null);
      if (selectedMetaTs?.uuid === uuid) setSelectedMetaTs(null);
      await refreshMetadataTab(tab.id, tab.metadataObject, ss);
      void refreshGitStatus();
      addLog('info', `Элемент удалён из «${tab.metadataModel.name}»`);
    } catch (err) {
      addLog('error', `Ошибка удаления элемента: ${String(err)}`);
    }
  };

  const handleDeleteMetadataObject = async (obj: IndexedObject, ss: SourceSetInfo) => {
    if (!window.confirm(`Удалить объект «${obj.name}» из ${ss.configName || ss.name}?`)) return;
    try {
      await window.ideApi.deleteMetadataObject(ss, obj);
      markExtensionDirtyByPath(obj.xmlPath);
      await reindexSingleSourceSet(ss);
      void refreshGitStatus();
      setTabs((prev) => prev.filter((t) => t.filePath !== obj.xmlPath));
      addLog('info', `Удалён объект «${obj.name}»`);
    } catch (err) {
      addLog('error', `Ошибка удаления объекта «${obj.name}»: ${String(err)}`);
    }
  };

  const handleDeleteMetadataChildFromTree = async (
    obj: IndexedObject,
    ss: SourceSetInfo,
    kind: 'Attribute' | 'Dimension' | 'Resource' | 'TabularSection' | 'EnumValue' | 'Form',
    name: string,
    uuid?: string,
    tabularSectionName?: string
  ) => {
    const labelMap: Record<typeof kind, string> = {
      Attribute: tabularSectionName ? `реквизит «${name}» табличной части «${tabularSectionName}»` : `реквизит «${name}»`,
      Dimension: `измерение «${name}»`,
      Resource: `ресурс «${name}»`,
      TabularSection: `табличную часть «${name}»`,
      EnumValue: `значение перечисления «${name}»`,
      Form: `форму «${name}»`,
    };
    if (!window.confirm(`Удалить ${labelMap[kind]} из «${obj.name}»?`)) return;
    try {
      let targetUuid = kind === 'Form' ? name : uuid;
      if (!targetUuid) {
        const m = await window.ideApi.loadMetadataObjectModel(obj, ss);
        if (kind === 'TabularSection') {
          targetUuid = m.tabularSections.find((t) => t.name === name)?.uuid;
        } else if (kind === 'EnumValue') {
          targetUuid = m.enumValues.find((v) => v.name === name)?.uuid;
        } else if (kind === 'Dimension') {
          targetUuid = m.dimensions.find((d) => d.name === name)?.uuid;
        } else if (kind === 'Resource') {
          targetUuid = m.resources.find((r) => r.name === name)?.uuid;
        } else if (tabularSectionName) {
          const ts = m.tabularSections.find((t) => t.name === tabularSectionName);
          targetUuid = ts?.attributes.find((a) => a.name === name)?.uuid;
        } else {
          targetUuid = m.attributes.find((a) => a.name === name)?.uuid;
        }
      }
      if (!targetUuid) {
        addLog('error', `Не найден UUID элемента «${name}» в «${obj.name}»`);
        return;
      }
      const beforeFile = await window.ideApi.readFile(obj.xmlPath).catch(() => null);
      markSelfWrite(obj.xmlPath);
      await window.ideApi.deleteMetadataChild(obj.xmlPath, kind, targetUuid, tabularSectionName);
      const afterFile = await window.ideApi.readFile(obj.xmlPath).catch(() => null);
      if (kind !== 'Form' && beforeFile && afterFile && beforeFile.content !== afterFile.content) {
        setTreeXmlHistory((prev) => ({
          past: [
            ...prev.past.slice(-49),
            {
              xmlPath: obj.xmlPath,
              obj,
              ss,
              before: beforeFile.content,
              after: afterFile.content,
              label: `удаление «${name}» из «${obj.name}»`,
            },
          ],
          future: [],
        }));
      }
      if (kind === 'Form') {
        if (selectedMetaForm?.name === name && selectedMetaFormCtx?.obj.id === obj.id) {
          setSelectedMetaForm(null);
          setSelectedMetaFormCtx(null);
        }
        const formDirNorm = `${obj.dirPath.replace(/\\/g, '/').toLowerCase()}/forms/${name.toLowerCase()}/`;
        setTabs((prev) => {
          const next = prev.filter((t) => {
            const fp = (t.filePath || '').replace(/\\/g, '/').toLowerCase();
            const fxp = (t.formModel?.formXmlPath || '').replace(/\\/g, '/').toLowerCase();
            return !fp.startsWith(formDirNorm) && !fxp.startsWith(formDirNorm);
          });
          if (next.length !== prev.length && activeTabId && !next.some((t) => t.id === activeTabId)) {
            setActiveTabId(next[next.length - 1]?.id ?? null);
          }
          return next;
        });
      }
      if (selectedMetaAttr?.uuid === targetUuid) setSelectedMetaAttr(null);
      if (selectedMetaTs?.uuid === targetUuid) setSelectedMetaTs(null);
      const refreshed = await window.ideApi.loadObjectDetails(obj);
      setDetailsCache((prev) => ({ ...prev, [obj.id]: refreshed }));
      void refreshGitStatus();
      const openTab = tabsRef.current.find((t) => t.kind === 'metadata' && t.filePath === obj.xmlPath);
      if (openTab) {
        await refreshMetadataTab(openTab.id, obj, ss);
      }
      addLog('info', `Удалён элемент «${name}» из «${obj.name}»`);
    } catch (err) {
      addLog('error', `Ошибка удаления «${name}»: ${String(err)}`);
    }
  };

  const handleAddMetadataChildToObj = async (
    obj: IndexedObject,
    ss: SourceSetInfo,
    kind: TreeChildAddKind,
    options?: { tabularSectionName?: string }
  ) => {
    try {
      if (kind === 'Form') {
        const model = await window.ideApi.loadMetadataObjectModel(obj, ss);
        await openFormWizardForObj(obj, ss, model);
        return;
      }

      if (
        kind === 'URLTemplate' ||
        kind === 'Operation' ||
        kind === 'IntegrationServiceChannel' ||
        kind === 'Column' ||
        kind === 'AccountingFlag' ||
        kind === 'ExtDimensionAccountingFlag'
      ) {
        await handleOpenMetadataEditor(obj, ss);
        return;
      }

      const beforeAddFile = await window.ideApi.readFile(obj.xmlPath).catch(() => null);
      markSelfWrite(obj.xmlPath);
      const created = await window.ideApi.addMetadataChild(obj.xmlPath, kind, options);
      const afterAddFile = await window.ideApi.readFile(obj.xmlPath).catch(() => null);
      if (beforeAddFile && afterAddFile && beforeAddFile.content !== afterAddFile.content) {
        setTreeXmlHistory((prev) => ({
          past: [
            ...prev.past.slice(-49),
            {
              xmlPath: obj.xmlPath,
              obj,
              ss,
              before: beforeAddFile.content,
              after: afterAddFile.content,
              label: `добавление «${created.name}» в «${obj.name}»`,
            },
          ],
          future: [],
        }));
      }
      const freshDetails = await window.ideApi.loadObjectDetails(obj);
      setDetailsCache((prev) => ({ ...prev, [obj.id]: freshDetails }));
      void refreshGitStatus();
      const openTab = tabs.find((t) => t.kind === 'metadata' && t.filePath === obj.xmlPath);
      if (openTab) {
        await refreshMetadataTab(openTab.id, obj, ss);
      }

      const freshModel = await window.ideApi.loadMetadataObjectModel(obj, ss);
      if (selectedMetaObjCtx?.obj.id === obj.id) {
        setSelectedMetaObj(freshModel);
        setSavedMetaObjJson(JSON.stringify(freshModel));
      }

      if (kind === 'Command' && created.filePath) {
        openBslFile(
          created.filePath,
          `${obj.name}.Команда ${created.name}`,
          `${obj.categoryLabel} • Модуль команды`,
          obj.isLocked
        );
      } else if (kind === 'Template' && created.filePath) {
        openTextFile(created.filePath, `${obj.name}.Макет ${created.name}`);
      } else if (kind === 'TabularSection' && created.uuid) {
        const ts = freshModel.tabularSections.find((t) => t.uuid === created.uuid);
        if (ts) {
          setSelectedMetaObj(null);
          setSelectedMetaAttr(null);
          setSelectedMetaTs(ts);
          setSavedMetaTsJson(JSON.stringify(ts));
          setRightTab('properties');
          toggleRightPanel(false);
        }
      } else if (created.uuid) {
        const allAttrs = [
          ...freshModel.attributes,
          ...freshModel.dimensions,
          ...freshModel.resources,
          ...(freshModel.addressingAttributes ?? []),
          ...freshModel.tabularSections.flatMap((t) => t.attributes),
        ];
        const attr = allAttrs.find((a) => a.uuid === created.uuid);
        if (attr) {
          setSelectedMetaObj(null);
          setSelectedMetaTs(null);
          setSelectedMetaAttr(attr);
          setSavedMetaAttrJson(JSON.stringify(attr));
          setRightTab('properties');
          toggleRightPanel(false);
        }
      }
      addLog('info', `Добавлен элемент «${created.name}» в «${obj.name}»`);
    } catch (err) {
      addLog('error', `Ошибка добавления элемента: ${String(err)}`);
    }
  };

  const handleFormWizardSubmit = async (payload: FormWizardSubmitPayload) => {
    if (!formWizardCtx) return;
    const { obj, ss } = formWizardCtx;
    markSelfWrite(obj.xmlPath);
    const created = await window.ideApi.addMetadataChild(obj.xmlPath, 'Form', payload);
    const freshDetails = await window.ideApi.loadObjectDetails(obj);
    setDetailsCache((prev) => ({ ...prev, [obj.id]: freshDetails }));
    const openTab = tabs.find((t) => t.kind === 'metadata' && t.filePath === obj.xmlPath);
    if (openTab) {
      await refreshMetadataTab(openTab.id, obj, ss);
    }
    if (selectedMetaObjCtx?.obj.id === obj.id) {
      const reloaded = await window.ideApi.loadMetadataObjectModel(obj, ss);
      setSelectedMetaObj(reloaded);
      setSavedMetaObjJson(JSON.stringify(reloaded));
    }
    if (created.formXmlPath && created.modulePath) {
      openFormTab(
        created.formXmlPath,
        created.modulePath,
        `${obj.name}.Форма ${created.name}`,
        obj.categoryLabel,
        obj.isLocked
      );
    }
    addLog('info', `Создана форма «${created.name}» для «${obj.name}»`);
  };

  const handleSaveMetaAttr = async () => {
    if (!selectedMetaAttr) return;
    try {
      markSelfWrite(selectedMetaAttr.objectXmlPath);
      await window.ideApi.saveMetadataAttribute(selectedMetaAttr);
      setSavedMetaAttrJson(JSON.stringify(selectedMetaAttr));
      // Reload tree details for the parent object so renamed/updated attributes refresh immediately
      const ownerObj = objectForFile(selectedMetaAttr.objectXmlPath);
      if (ownerObj) {
        const freshDetails = await window.ideApi.loadObjectDetails(ownerObj).catch(() => null);
        if (freshDetails) setDetailsCache((prev) => ({ ...prev, [ownerObj.id]: freshDetails }));
      }
      void refreshGitStatus();
      // Refresh any open metadata editor tab for this object
      const openMetaTab = tabs.find(
        (t) => t.kind === 'metadata' && t.filePath === selectedMetaAttr.objectXmlPath
      );
      if (openMetaTab && openMetaTab.metadataObject && project) {
        const ss = project.sourceSets.find((s) => s.name === openMetaTab.metadataModel?.sourceSetName);
        if (ss) await refreshMetadataTab(openMetaTab.id, openMetaTab.metadataObject, ss);
      }
      addLog('info', `Сохранён реквизит «${selectedMetaAttr.name}»`);
      await maybeAutoExportCfe(selectedMetaAttr.objectXmlPath);
    } catch (err) {
      addLog('error', `Ошибка сохранения реквизита: ${String(err)}`);
    }
  };

  const handleSaveMetaTs = async () => {
    if (!selectedMetaTs) return;
    try {
      markSelfWrite(selectedMetaTs.objectXmlPath);
      await window.ideApi.saveMetadataTabularSection(selectedMetaTs);
      setSavedMetaTsJson(JSON.stringify(selectedMetaTs));
      const ownerObj = objectForFile(selectedMetaTs.objectXmlPath);
      if (ownerObj) {
        const freshDetails = await window.ideApi.loadObjectDetails(ownerObj).catch(() => null);
        if (freshDetails) setDetailsCache((prev) => ({ ...prev, [ownerObj.id]: freshDetails }));
      }
      void refreshGitStatus();
      const openMetaTab = tabs.find(
        (t) => t.kind === 'metadata' && t.filePath === selectedMetaTs.objectXmlPath
      );
      if (openMetaTab && openMetaTab.metadataObject && project) {
        const ss = project.sourceSets.find((s) => s.name === openMetaTab.metadataModel?.sourceSetName);
        if (ss) await refreshMetadataTab(openMetaTab.id, openMetaTab.metadataObject, ss);
      }
      addLog('info', `Сохранена табличная часть «${selectedMetaTs.name}»`);
      await maybeAutoExportCfe(selectedMetaTs.objectXmlPath);
    } catch (err) {
      addLog('error', `Ошибка сохранения табличной части: ${String(err)}`);
    }
  };

  const handleSelectMetadataObject = useCallback(
    async (obj: IndexedObject, ss: SourceSetInfo) => {
      try {
        const model = await window.ideApi.loadMetadataObjectModel(obj, ss);
        setSelectedMetaAttr(null);
        setSelectedMetaTs(null);
        setSelectedMetaForm(null);
        setSelectedMetaObj(model);
        setSelectedMetaObjCtx({ obj, ss });
        setSavedMetaObjJson(JSON.stringify(model));
        setRightTab('properties');
        toggleRightPanel(false);
      } catch (err) {
        addLog('error', `Не удалось загрузить свойства «${obj.name}»: ${String(err)}`);
      }
    },
    [addLog, toggleRightPanel]
  );

  const handleSelectMetadataForm = useCallback(
    async (
      obj: IndexedObject,
      form: { name: string; synonym: string; formXmlPath: string; modulePath: string },
      ss: SourceSetInfo
    ) => {
      try {
        const props = await window.ideApi.loadMetadataFormProps(
          obj.xmlPath,
          form.name,
          obj.name,
          obj.categoryLabel,
          obj.isLocked
        );
        setSelectedMetaObj(null);
        setSelectedMetaAttr(null);
        setSelectedMetaTs(null);
        setSelectedMetaForm(props);
        setSelectedMetaFormCtx({ obj, ss });
        setSavedMetaFormJson(JSON.stringify(props));
        setRightTab('properties');
        toggleRightPanel(false);
      } catch (err) {
        addLog('error', `Не удалось загрузить свойства формы «${form.name}»: ${String(err)}`);
      }
    },
    [addLog, toggleRightPanel]
  );

  const handleSaveMetaForm = useCallback(async () => {
    if (!selectedMetaForm || !selectedMetaFormCtx) return;
    try {
      markSelfWrite(selectedMetaForm.formMetaXmlPath);
      markSelfWrite(selectedMetaForm.objectXmlPath);
      const saved = await window.ideApi.saveMetadataFormProps(selectedMetaForm);
      setSelectedMetaForm(saved);
      setSavedMetaFormJson(JSON.stringify(saved));
      const { obj, ss } = selectedMetaFormCtx;
      const freshDetails = await window.ideApi.loadObjectDetails(obj);
      setDetailsCache((prev) => ({ ...prev, [obj.id]: freshDetails }));
      void refreshGitStatus();
      const openMetaTab = tabs.find((t) => t.kind === 'metadata' && t.filePath === obj.xmlPath);
      if (openMetaTab) {
        await refreshMetadataTab(openMetaTab.id, obj, ss);
      }
      addLog('info', `Сохранены свойства формы «${saved.name}»`);
      await maybeAutoExportCfe(saved.formMetaXmlPath);
    } catch (err) {
      addLog('error', `Ошибка сохранения свойств формы: ${String(err)}`);
    }
  }, [selectedMetaForm, selectedMetaFormCtx, tabs, addLog, maybeAutoExportCfe]);

  const handleSaveSelectedMetaObj = useCallback(async () => {
    if (!selectedMetaObj || !selectedMetaObjCtx) return;
    try {
      markSelfWrite(selectedMetaObj.xmlPath);
      const res = await window.ideApi.saveMetadataObjectModel(selectedMetaObj);
      const updatedObj: IndexedObject = res.renamed
        ? {
            ...selectedMetaObjCtx.obj,
            id: `${selectedMetaObjCtx.ss.name}:${selectedMetaObj.category}.${selectedMetaObj.name}`,
            name: selectedMetaObj.name,
            synonym: selectedMetaObj.synonym || selectedMetaObj.name,
            xmlPath: res.newXmlPath,
            dirPath: res.newDirPath,
          }
        : selectedMetaObjCtx.obj;
      const reloaded = await window.ideApi.loadMetadataObjectModel(updatedObj, selectedMetaObjCtx.ss);
      setSelectedMetaObj(reloaded);
      setSelectedMetaObjCtx({ obj: updatedObj, ss: selectedMetaObjCtx.ss });
      setSavedMetaObjJson(JSON.stringify(reloaded));
      if (res.renamed) {
        const cats = await window.ideApi.indexSourceSet(selectedMetaObjCtx.ss);
        setCategoriesBySet((prev) => ({ ...prev, [selectedMetaObjCtx.ss.name]: cats }));
      }
      setDetailsCache((prev) => {
        const next = { ...prev };
        delete next[selectedMetaObjCtx.obj.id];
        delete next[updatedObj.id];
        return next;
      });
      void refreshGitStatus();
      const openMetaTab = tabs.find(
        (t) => t.kind === 'metadata' && (t.filePath === selectedMetaObj.xmlPath || t.filePath === res.newXmlPath)
      );
      if (openMetaTab) {
        await refreshMetadataTab(openMetaTab.id, updatedObj, selectedMetaObjCtx.ss);
      }
      addLog('info', `Сохранены свойства объекта «${reloaded.name}»`);
      await maybeAutoExportCfe(res.newXmlPath);
    } catch (err) {
      addLog('error', `Ошибка сохранения свойств: ${String(err)}`);
    }
  }, [selectedMetaObj, selectedMetaObjCtx, tabs, refreshMetadataTab, markSelfWrite, addLog, maybeAutoExportCfe]);

  const handleOpenObjectDefaultForm = useCallback(
    async (obj: IndexedObject, ss: SourceSetInfo, role: 'object' | 'list' | 'choice') => {
      try {
        const [model, det] = await Promise.all([
          window.ideApi.loadMetadataObjectModel(obj, ss),
          detailsCacheRef.current[obj.id]
            ? Promise.resolve(detailsCacheRef.current[obj.id])
            : handleExpandObject(obj),
        ]);
        const raw = model.rawProps ?? {};
        const tagOrder =
          role === 'object'
            ? ['DefaultObjectForm', 'DefaultRecordForm', 'DefaultForm']
            : role === 'list'
              ? ['DefaultListForm']
              : ['DefaultChoiceForm'];

        let targetFormName = '';
        for (const tag of tagOrder) {
          const v = String(raw[tag] ?? '').trim();
          if (v) {
            const parts = v.split('.');
            targetFormName = parts[parts.length - 1] || '';
            break;
          }
        }

        let found = targetFormName
          ? det.forms.find((f) => f.name.toLowerCase() === targetFormName.toLowerCase())
          : undefined;

        if (!found) {
          if (role === 'object') {
            found = det.forms.find((f) => !/списк|выбор/i.test(f.name)) ?? det.forms[0];
          } else if (role === 'list') {
            found = det.forms.find((f) => /списк/i.test(f.name));
          } else {
            found = det.forms.find((f) => /выбор/i.test(f.name));
          }
        }

        if (!found) {
          const roleLabel =
            role === 'object' ? 'объекта' : role === 'list' ? 'списка' : 'для выбора';
          addLog('warn', `Основная форма ${roleLabel} для «${obj.name}» не задана.`);
          return;
        }

        await openFormTab(
          found.formXmlPath,
          found.modulePath,
          `${obj.name}.Форма ${found.name}`,
          `${obj.categoryLabel} • ${found.synonym || found.name}`,
          obj.isLocked
        );
      } catch (err) {
        addLog('error', `Не удалось открыть форму «${obj.name}»: ${String(err)}`);
      }
    },
    [handleExpandObject, openFormTab, addLog]
  );

  const handleSearchObjectReferences = useCallback(
    async (obj: IndexedObject) => {
      if (!project) return;
      setCodeQuery(obj.name);
      setSearchingCode(true);
      setBottomTab('search');
      setBottomOpen(true);
      try {
        const targetRoot = project.sourceSets[0]?.absPath ?? project.rootPath;
        const res = await window.ideApi.searchCode(targetRoot, obj.name);
        setCodeResults(res);
        addLog('info', `Поиск ссылок на «${obj.name}»: найдено ${res.length} вхождений.`);
      } finally {
        setSearchingCode(false);
      }
    },
    [project, addLog]
  );

  const handleOpenObjectModuleFromTree = useCallback(
    async (obj: IndexedObject, ss: SourceSetInfo, moduleKind: string, label: string) => {
      try {
        const det = detailsCacheRef.current[obj.id] ?? (await handleExpandObject(obj));
        const fileNameMap: Record<string, string> = {
          ObjectModule: 'objectmodule.bsl',
          ManagerModule: 'managermodule.bsl',
          RecordSetModule: 'recordsetmodule.bsl',
          Module: 'module.bsl',
          ValueManagerModule: 'valuemanagermodule.bsl',
          CommandModule: 'commandmodule.bsl',
        };
        const expectedFile = (fileNameMap[moduleKind] || `${moduleKind}.bsl`).toLowerCase();
        const existing = det.modules.find((m) =>
          m.filePath.replace(/\\/g, '/').toLowerCase().endsWith(`/${expectedFile}`)
        );
        if (existing) {
          await openBslFile(
            existing.filePath,
            `${obj.name}: ${label}`,
            `${obj.categoryLabel} • ${obj.synonym || obj.name}`,
            obj.isLocked
          );
          return;
        }
        if (obj.isLocked) {
          addLog('warn', `«${label}» отсутствует у объекта «${obj.name}» (конфигурация на поддержке).`);
          return;
        }
        markSelfWrite(obj.xmlPath);
        const added = await window.ideApi.addMetadataChild(obj.xmlPath, 'Module', { moduleKind });
        const freshDetails = await window.ideApi.loadObjectDetails(obj);
        setDetailsCache((prev) => ({ ...prev, [obj.id]: freshDetails }));
        if (selectedMetaObjCtx?.obj.id === obj.id) {
          const reloaded = await window.ideApi.loadMetadataObjectModel(obj, ss);
          setSelectedMetaObj(reloaded);
          setSavedMetaObjJson(JSON.stringify(reloaded));
        }
        if (added.filePath) {
          await openBslFile(
            added.filePath,
            `${obj.name}: ${label}`,
            `${obj.categoryLabel} • ${obj.synonym || obj.name}`,
            false
          );
        }
      } catch (err) {
        addLog('error', `Не удалось открыть «${label}» для «${obj.name}»: ${String(err)}`);
      }
    },
    [handleExpandObject, openBslFile, selectedMetaObjCtx, markSelfWrite, addLog]
  );

  const handleOpenMetadataObjModule = useCallback(
    async (model: MetadataObjectModel, filePath: string, label: string, exists: boolean, kind: string) => {
      try {
        if (exists) {
          await openBslFile(filePath, `${model.name}: ${label}`, model.synonym || model.name, model.isLocked);
        } else if (!model.isLocked) {
          const added = await window.ideApi.addMetadataChild(model.xmlPath, 'Module', { moduleKind: kind });
          if (added.filePath) {
            await openBslFile(added.filePath, `${model.name}: ${label}`, model.synonym || model.name, false);
          }
          if (selectedMetaObjCtx) {
            const reloaded = await window.ideApi.loadMetadataObjectModel(selectedMetaObjCtx.obj, selectedMetaObjCtx.ss);
            setSelectedMetaObj(reloaded);
            setSavedMetaObjJson(JSON.stringify(reloaded));
          }
        }
      } catch (err) {
        addLog('error', `Не удалось открыть модуль: ${String(err)}`);
      }
    },
    [openBslFile, selectedMetaObjCtx, addLog]
  );

  const handlePickProject = async () => {
    const dir = await window.ideApi.pickProjectFolder();
    if (dir) await loadProjectPath(dir);
  };

  const handleCodeSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!project || !codeQuery.trim()) return;
    setSearchingCode(true);
    setBottomTab('search');
    setBottomOpen(true);
    try {
      const targetRoot = project.sourceSets[0]?.absPath ?? project.rootPath;
      const res = await window.ideApi.searchCode(targetRoot, codeQuery);
      setCodeResults(res);
      addLog('info', `Поиск по коду «${codeQuery}»: найдено ${res.length} совпадений.`);
    } finally {
      setSearchingCode(false);
    }
  };

  const forceCloseTab = useCallback((id: string) => {
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === id);
      const next = prev.filter((t) => t.id !== id);
      if (activeTabId === id) {
        const fallback = next[Math.min(idx, next.length - 1)] ?? null;
        setActiveTabId(fallback?.id ?? null);
      }
      setMovedToSplitIds((prev) => prev.filter((x) => x !== id));
      setSplitTabIds((prev) => {
        const nextSplit = prev.filter((x) => x !== id);
        setSplitTabId((curSplit) => (curSplit === id ? nextSplit[0] ?? null : curSplit));
        return nextSplit;
      });
      return next;
    });
    setFormHistory((prev) => {
      if (!(id in prev)) return prev;
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    setMetaHistory((prev) => {
      if (!(id in prev)) return prev;
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  }, [activeTabId]);

  const closeTab = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const target = tabs.find((t) => t.id === id);
    if (target && isTabDirty(target)) {
      setPendingCloseTab(target);
      return;
    }
    forceCloseTab(id);
  };

  const textLanguage = (filePath: string) => {
    if (filePath.endsWith('.yaml') || filePath.endsWith('.yml')) return 'yaml';
    if (filePath.endsWith('.xml')) return 'xml';
    if (filePath.endsWith('.json')) return 'json';
    if (filePath.endsWith('.bsl') || filePath.endsWith('.os')) return 'bsl';
    return 'plaintext';
  };

  const totalProblemsCount = bslAnalysis.problems.length + folderDiagnostics.length;

  const openQueryBuilderTab = useCallback(
    (req: QueryBuilderOpenRequest) => {
      if (!activeTab) return;
      const tabId = `qb:${activeTab.id}`;
      const shortSrc = activeTab.title.length > 26 ? activeTab.title.slice(0, 26) + '…' : activeTab.title;
      const payload = {
        sourceTabId: activeTab.id,
        sourceTabTitle: activeTab.title,
        mode: req.mode,
        initialQueryText: req.initialQueryText,
        existingLiteral: req.existingLiteral,
        cursorLine: req.cursorLine,
        cursorColumn: req.cursorColumn,
        lineIndent: req.lineIndent,
        linePrefixIsBlank: req.linePrefixIsBlank,
      };
      setTabs((prev) => {
        const exists = prev.some((t) => t.id === tabId);
        if (exists) {
          return prev.map((t) =>
            t.id === tabId
              ? {
                  ...t,
                  title: `Конструктор запроса (${shortSrc})`,
                  content: req.initialQueryText,
                  savedContent: req.initialQueryText,
                  queryBuilderPayload: payload,
                }
              : t
          );
        }
        return [
          ...prev,
          {
            id: tabId,
            kind: 'query-builder',
            title: `Конструктор запроса (${shortSrc})`,
            subtitle: activeTab.title,
            filePath: tabId,
            content: req.initialQueryText,
            savedContent: req.initialQueryText,
            queryBuilderPayload: payload,
            isLocked: false,
            editUnlocked: true,
            hasBom: false,
          },
        ];
      });
      setActiveTabId(tabId);
    },
    [activeTab]
  );

  const handleConfirmQueryBuilderTab = useCallback(
    (qbTab: EditorTab, queryText: string, mode: QueryBuilderMode) => {
      const payload = qbTab.queryBuilderPayload;
      if (!payload) return;
      const sourceId = payload.sourceTabId;

      if (queryText.trim()) {
        let replacement = '';
        let range = {
          startLineNumber: payload.cursorLine,
          startColumn: payload.cursorColumn,
          endLineNumber: payload.cursorLine,
          endColumn: payload.cursorColumn,
        };
        let targetLine = payload.cursorLine;

        if (
          mode === 'with-processing' &&
          !(payload.existingLiteral.found && payload.existingLiteral.looksLikeQuery)
        ) {
          const generated = generateQueryWithResultProcessing(queryText, payload.lineIndent);
          if (payload.linePrefixIsBlank) {
            range = {
              startLineNumber: payload.cursorLine,
              startColumn: 1,
              endLineNumber: payload.cursorLine,
              endColumn: payload.cursorColumn,
            };
            replacement = generated;
          } else {
            replacement = `\n${generated}`;
          }
        } else if (payload.existingLiteral.found && payload.existingLiteral.looksLikeQuery) {
          replacement = formatQueryBslLiteral(queryText, payload.existingLiteral.indent);
          range = {
            startLineNumber: payload.existingLiteral.startLine,
            startColumn: payload.existingLiteral.startCol,
            endLineNumber: payload.existingLiteral.endLine,
            endColumn: payload.existingLiteral.endCol,
          };
          targetLine = payload.existingLiteral.startLine;
        } else {
          replacement = formatQueryBslLiteral(queryText, payload.lineIndent);
        }

        setTabs((prev) =>
          prev
            .filter((t) => t.id !== qbTab.id)
            .map((t) =>
              t.id === sourceId
                ? {
                    ...t,
                    content: applyRangeEditToText(t.content, range, replacement),
                    scrollToLine: targetLine + Math.random() * 0.0001,
                  }
                : t
            )
        );
      } else {
        setTabs((prev) => prev.filter((t) => t.id !== qbTab.id));
      }

      setActiveTabId(sourceId);
      const srcTab = tabsRef.current.find((t) => t.id === sourceId);
      if (srcTab?.kind === 'form') {
        setFormSubViews((p) => ({ ...p, [sourceId]: 'module' }));
      }
    },
    []
  );

  const openReleasesTab = useCallback(() => {
    const tabId = 'releases:all';
    setTabs((prev) => {
      if (prev.some((t) => t.id === tabId)) return prev;
      return [
        ...prev,
        {
          id: tabId,
          kind: 'releases',
          title: 'Обновления и релизы',
          subtitle: 'GitHub Releases',
          filePath: tabId,
          content: '',
          savedContent: '',
          isLocked: false,
          editUnlocked: false,
          hasBom: false,
        },
      ];
    });
    setActiveTabId(tabId);
  }, []);

  const openExtensionsTab = useCallback(() => {
    const tabId = 'extensions:manager';
    setTabs((prev) => {
      if (prev.some((t) => t.id === tabId)) return prev;
      return [
        ...prev,
        {
          id: tabId,
          kind: 'extensions',
          title: 'Расширения конфигурации',
          filePath: project?.rootPath ?? '',
          content: '',
          savedContent: '',
          isLocked: false,
          editUnlocked: true,
          hasBom: false,
        },
      ];
    });
    setActiveTabId(tabId);
  }, [project?.rootPath]);

  const handleToggleExtensionFlag = useCallback(
    (ext: ExtensionListEntry, field: 'active' | 'safeMode', value: boolean) => {
      setExtensionsList((prev) =>
        prev.map((item) => (item.id === ext.id ? { ...item, [field]: value } : item))
      );
      if (project?.rootPath) {
        const saved = loadSavedExtToggles(project.rootPath);
        const k = extToggleKey(ext);
        saved[k] = { ...saved[k], [field]: value };
        saveExtTogglesForProject(project.rootPath, saved);
      }
    },
    [project?.rootPath]
  );

  const handleRefreshLocalExtensions = useCallback(async () => {
    if (!project) return;
    const list = applySavedExtToggles(
      project.rootPath,
      await window.ideApi.discoverLocalExtensions(project.rootPath, parseExcludedDirs(excludedDirsRef.current))
    );
    setExtensionsList((prev) => {
      const dbOnly = prev.filter((e) => e.inDatabase && !list.some((l) => l.name.toLowerCase() === e.name.toLowerCase()));
      const merged = list.map((l) => {
        const dbMatch = prev.find((p) => p.inDatabase && p.name.toLowerCase() === l.name.toLowerCase());
        return dbMatch ? { ...l, inDatabase: true, active: dbMatch.active, safeMode: dbMatch.safeMode } : l;
      });
      return [...merged, ...dbOnly];
    });
    addLog('info', `Найдено локальных расширений (XML): ${list.length}`);
  }, [project, addLog]);

  const handleLoadExtensionsFromDb = useCallback(async () => {
    if (!oneCSettings.platformExePath) {
      setSettingsOpen(true);
      addLog('warn', 'Укажите путь к 1cv8.exe и базе в Настройках 1С.');
      return;
    }
    beginTask('list-ext', 'Чтение списка расширений из базы...');
    let ok = false;
    let msg = 'Чтение расширений завершено';
    try {
      const res = await window.ideApi.listInfobaseExtensions(oneCSettings);
      ok = res.ok;
      msg = res.message;
      if (!res.ok) {
        setBottomOpen(true);
        setBottomTab('logs');
        addLog('error', res.message);
        return;
      }
      setExtensionsList((prev) => {
        const byName = new Map<string, ExtensionListEntry>();
        for (const loc of prev) {
          byName.set(loc.name.toLowerCase(), { ...loc, inDatabase: false });
        }
        for (const dbExt of res.extensions) {
          const k = dbExt.name.toLowerCase();
          const existing = byName.get(k);
          if (existing) {
            byName.set(k, {
              ...existing,
              inDatabase: true,
              version: existing.version || dbExt.version,
              dbVersion: dbExt.version || existing.dbVersion,
              purpose: dbExt.purpose || existing.purpose,
              active: dbExt.active,
              safeMode: dbExt.safeMode,
            });
          } else {
            byName.set(k, { ...dbExt, dbVersion: dbExt.version });
          }
        }
        return Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
      });
      addLog('info', res.message);
    } finally {
      endTask('list-ext', ok, msg);
    }
  }, [oneCSettings, addLog, beginTask, endTask]);

  const handleOpenExtensionInTree = useCallback(
    async (ext: ExtensionListEntry) => {
      if (!project || !ext.xmlPath) return;
      const existingSet = project.sourceSets.find(
        (s) => s.absPath.toLowerCase() === ext.xmlPath.toLowerCase()
      );
      if (!existingSet) {
        const newSet = {
          name: ext.relPath || ext.name,
          type: 'EXTENSION' as const,
          path: ext.relPath || ext.xmlPath,
          absPath: ext.xmlPath,
          configName: ext.name,
          configSynonym: ext.synonym,
          vendor: '',
          version: ext.version,
          isSupportLocked: false,
        };
        const cats = await window.ideApi.indexSourceSet(newSet);
        setProject((prev) => (prev ? { ...prev, sourceSets: [...prev.sourceSets, newSet] } : prev));
        setCategoriesBySet((prev) => ({ ...prev, [newSet.name]: cats }));
        addLog('info', `Расширение «${ext.name}» добавлено в дерево конфигурации.`);
      }
      setLeftActivity('tree');
    },
    [project, addLog]
  );

  const handleRemoveExtensionFromTree = useCallback(
    (ss: SourceSetInfo) => {
      setProject((prev) =>
        prev
          ? {
              ...prev,
              sourceSets: prev.sourceSets.filter(
                (s) => s.absPath.toLowerCase() !== ss.absPath.toLowerCase()
              ),
            }
          : prev
      );
      setCategoriesBySet((prev) => {
        const next = { ...prev };
        delete next[ss.name];
        return next;
      });
      addLog('info', `Расширение «${ss.configName || ss.name}» убрано из дерева конфигурации (файлы на диске сохранены).`);
    },
    [addLog]
  );

  const handleImportCfeToProject = useCallback(async () => {
    if (!oneCSettings.platformExePath) {
      setSettingsOpen(true);
      addLog('warn', 'Сначала укажите путь к 1cv8.exe и базе в «Настройках 1С».');
      return;
    }
    const cfePath = await window.ideApi.pickOpenCfeFile();
    if (!cfePath) return;

    let parentDir = project?.rootPath || '';
    if (!parentDir) {
      const pickedDir = await window.ideApi.pickDirectory('Выберите папку проекта для распаковки расширения');
      if (!pickedDir) return;
      parentDir = pickedDir;
    }

    beginTask('import-cfe', 'Импорт расширения (.cfe) в проект...');
    setBottomOpen(true);
    setBottomTab('logs');
    let ok = false;
    let msg = 'Импорт .cfe завершён';
    try {
      const res = await window.ideApi.importCfeToProject(oneCSettings, cfePath, parentDir);
      ok = res.ok;
      msg = res.message;
      addLog(
        res.ok ? 'info' : 'error',
        `${res.message}${res.durationMs ? ` (${res.durationMs} мс)` : ''}${res.log ? `\n${res.log}` : ''}`
      );
      if (res.ok && res.targetDir) {
        const discovered = applySavedExtToggles(
          parentDir,
          await window.ideApi.discoverLocalExtensions(parentDir)
        );
        setExtensionsList(discovered);
        const imported = discovered.find(
          (e) => e.xmlPath.toLowerCase() === res.targetDir!.toLowerCase()
        );
        if (imported) {
          await handleOpenExtensionInTree(imported);
        }
      }
    } finally {
      endTask('import-cfe', ok, msg);
    }
  }, [oneCSettings, project?.rootPath, addLog, beginTask, endTask, handleOpenExtensionInTree]);

  const handleAddExtensionFolder = useCallback(async () => {
    const dir = await window.ideApi.pickDirectory('Выберите папку XML исходников расширения');
    if (!dir) return;
    const found = await window.ideApi.discoverLocalExtensions(dir);
    if (found.length > 0) {
      setExtensionsList((prev) => {
        const ids = new Set(prev.map((x) => x.xmlPath.toLowerCase()));
        return [...prev, ...found.filter((f) => !ids.has(f.xmlPath.toLowerCase()))];
      });
    } else {
      const name = dir.split(/[\\/]/).pop() || 'Расширение';
      setExtensionsList((prev) => [
        ...prev,
        {
          id: `manual:${dir}`,
          name,
          synonym: name,
          version: '',
          purpose: 'Дополнение',
          namePrefix: '',
          xmlPath: dir,
          relPath: dir,
          inDatabase: false,
          active: true,
          safeMode: false,
          unsafeActionProtection: false,
          scope: 'Информационная база',
        },
      ]);
    }
  }, []);

  const handleCreateExtension = useCallback(
    async (params: {
      parentDir: string;
      folderName: string;
      name: string;
      synonym: string;
      namePrefix: string;
      purpose: 'Customization' | 'AddOn' | 'Patch';
    }) => {
      const mainConfigAbsPath = project?.sourceSets.find((s) => s.type === 'CONFIGURATION')?.absPath;
      const res = await window.ideApi.createExtension({
        ...params,
        mainConfigAbsPath,
      });
      const purposeLabels: Record<string, string> = {
        Customization: 'Адаптация',
        AddOn: 'Дополнение',
        Patch: 'Исправление',
      };
      const newEntry: ExtensionListEntry = {
        id: `local:${res.absPath}`,
        name: res.name,
        synonym: res.synonym,
        version: '1.0.0.1',
        purpose: purposeLabels[res.purpose] || 'Дополнение',
        namePrefix: res.namePrefix,
        xmlPath: res.absPath,
        relPath: params.folderName,
        inDatabase: false,
        active: true,
        safeMode: false,
        unsafeActionProtection: false,
        scope: 'Информационная база',
      };
      setExtensionsList((prev) => {
        const exists = prev.some((x) => x.xmlPath.toLowerCase() === res.absPath.toLowerCase());
        return exists ? prev : [...prev, newEntry].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
      });
      const normKey = res.absPath.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
      setDirtyExtensions((prev) => ({
        ...prev,
        [normKey]: { name: res.name, sourcePath: res.absPath },
      }));
      const cats = await window.ideApi.indexSourceSet(res.sourceSet);
      setProject((prev) => {
        if (!prev) return prev;
        const hasSet = prev.sourceSets.some(
          (s) => s.absPath.toLowerCase() === res.sourceSet.absPath.toLowerCase()
        );
        return hasSet ? prev : { ...prev, sourceSets: [...prev.sourceSets, res.sourceSet] };
      });
      setCategoriesBySet((prev) => ({ ...prev, [res.sourceSet.name]: cats }));
      addLog('info', `Создано новое расширение «${res.name}» (${res.absPath}).`);
    },
    [project, addLog]
  );

  const handleBorrowObjectToExtension = useCallback(
    async (
      obj: IndexedObject,
      targetExt: { name: string; absPath: string },
      formName?: string,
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
      }
    ) => {
      try {
        const res = await window.ideApi.borrowObjectToExtension({
          sourceObj: obj,
          targetExtAbsPath: targetExt.absPath,
          targetExtName: targetExt.name,
          formName,
          child,
        });
        markExtensionDirtyByPath(targetExt.absPath);
        addLog('info', res.message);

        // Ensure target extension is mounted in project.sourceSets and re-indexed
        let targetSet = project?.sourceSets.find(
          (s) => s.absPath.toLowerCase() === targetExt.absPath.toLowerCase()
        );
        if (!targetSet) {
          const extInfo = extensionsList.find(
            (e) => e.xmlPath.toLowerCase() === targetExt.absPath.toLowerCase()
          );
          targetSet = {
            name: extInfo?.relPath || targetExt.name,
            type: 'EXTENSION',
            path: extInfo?.relPath || targetExt.absPath,
            absPath: targetExt.absPath,
            configName: targetExt.name,
            configSynonym: extInfo?.synonym || targetExt.name,
            vendor: '',
            version: extInfo?.version || '',
            isSupportLocked: false,
          };
          setProject((prev) =>
            prev ? { ...prev, sourceSets: [...prev.sourceSets, targetSet!] } : prev
          );
        }

        const cats = await window.ideApi.indexSourceSet(targetSet);
        setCategoriesBySet((prev) => ({ ...prev, [targetSet!.name]: cats }));

        // Refresh details cache for borrowed object in target extension
        const borrowedObjId = `${targetSet.name}:${obj.category}.${obj.name}`;
        const borrowedObj = cats
          .find((c) => c.key === obj.category)
          ?.objects.find((o) => o.name === obj.name);
        if (borrowedObj) {
          const freshDetails = await window.ideApi.loadObjectDetails(borrowedObj);
          setDetailsCache((prev) => ({ ...prev, [borrowedObjId]: freshDetails }));
        } else {
          setDetailsCache((prev) => {
            if (!prev[borrowedObjId]) return prev;
            const next = { ...prev };
            delete next[borrowedObjId];
            return next;
          });
        }

        // Open borrowed form or module immediately
        if (res.openedFormXmlPath && res.openedModulePath) {
          await openFormTab(
            res.openedFormXmlPath,
            res.openedModulePath,
            `${obj.name}.Форма ${formName} (${targetExt.name})`,
            `Расширение «${targetExt.name}»`,
            false
          );
        } else if (res.openedModulePath) {
          const title = child?.kind === 'Command'
            ? `${obj.name}.Команда ${child.name} (${targetExt.name})`
            : `${obj.name} (${targetExt.name})`;
          await openBslFile(
            res.openedModulePath,
            title,
            `Расширение «${targetExt.name}»`,
            false
          );
        }
      } catch (err) {
        addLog('error', err instanceof Error ? err.message : String(err));
        setBottomOpen(true);
        setBottomTab('logs');
      }
    },
    [project, extensionsList, addLog, openFormTab, openBslFile]
  );

  const handleCheckExtensionModules = useCallback(
    async (ext: ExtensionListEntry) => {
      if (!ext.xmlPath) {
        addLog('warn', `У расширения «${ext.name}» нет локальной папки XML для проверки модулей.`);
        return;
      }
      setBusyTask(`Проверка «${ext.name}»...`);
      setBottomOpen(true);
      setBottomTab('problems');
      try {
        const res = await window.ideApi.lintBslFolder(ext.xmlPath);
        setFolderDiagnostics(res.diagnostics);
        addLog(
          res.diagnostics.length === 0 ? 'info' : 'warn',
          `Проверка модулей «${ext.name}» (${res.checkedFiles} файлов): замечаний — ${res.diagnostics.length}`
        );
      } finally {
        setBusyTask(null);
      }
    },
    [addLog]
  );

  const handleRunExtensionAction = useCallback(
    async (ext: ExtensionListEntry, action: ExtensionActionKind, forcePickDir = false) => {
      if (!oneCSettings.platformExePath) {
        setSettingsOpen(true);
        addLog('warn', 'Сначала укажите путь к 1cv8.exe и базе в Настройках 1С.');
        return;
      }

      let filePath: string | undefined;
      let dirPath: string | undefined = ext.xmlPath || undefined;

      if (action === 'dump-cfe' || action === 'load-and-dump-cfe') {
        const picked = await window.ideApi.pickSaveCfeFile(ext.name);
        if (!picked) return;
        filePath = picked;
      } else if (action === 'load-cfe') {
        const picked = await window.ideApi.pickOpenCfeFile();
        if (!picked) return;
        filePath = picked;
      } else if (action === 'dump-xml') {
        const picked = await window.ideApi.pickDirectory(`Куда выгрузить XML расширения «${ext.name}»`);
        if (!picked) return;
        dirPath = picked;
      } else if (action === 'load-xml' && (forcePickDir || !dirPath)) {
        const picked = await window.ideApi.pickDirectory(`Выберите папку XML для загрузки в «${ext.name}»`);
        if (!picked) return;
        dirPath = picked;
      } else if (action === 'delete-ext') {
        if (!window.confirm(`Удалить расширение «${ext.name}» из информационной базы?`)) return;
      }

      const actionLabels: Record<ExtensionActionKind, string> = {
        'load-xml': `Полная загрузка расширения «${ext.name}» из XML…`,
        'dump-xml': `Выгрузка расширения «${ext.name}» из базы в XML...`,
        'load-and-dump-cfe': `Полная загрузка XML и сборка .cfe для «${ext.name}»…`,
        'dump-cfe': `Сохранение «${ext.name}» в .cfe...`,
        'load-cfe': `Загрузка .cfe в расширение «${ext.name}»...`,
        'check-config': `Проверка конфигурации «${ext.name}» (1cv8)...`,
        'delete-ext': `Удаление расширения «${ext.name}» из базы...`,
      };
      beginTask(action, actionLabels[action] || `Операция «${ext.name}»...`);
      setBottomOpen(true);
      setBottomTab('logs');
      let ok = false;
      let msg = `Операция «${ext.name}» завершена`;
      try {
        const res = await window.ideApi.runExtensionAction(oneCSettings, action, {
          extensionName: ext.name,
          filePath,
          dirPath,
        });
        ok = res.ok;
        msg = res.message;
        if (
          res.ok &&
          ext.xmlPath &&
          (action === 'load-xml' || action === 'load-cfe' || action === 'load-and-dump-cfe')
        ) {
          const k = ext.xmlPath.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
          recordExtLoadedNow([ext.xmlPath]);
          setDirtyExtensions((prev) => {
            if (!(k in prev)) return prev;
            const copy = { ...prev };
            delete copy[k];
            return copy;
          });
        }
        addLog(
          res.ok ? 'info' : 'error',
          `${res.message}${res.durationMs ? ` (${res.durationMs} мс)` : ''}${res.log ? `\n${res.log}` : ''}`
        );
      } finally {
        endTask(action, ok, msg);
      }
    },
    [oneCSettings, addLog, beginTask, endTask]
  );

  const openDocTab = useCallback((payload: SymbolDocPayload) => {
    const id = `doc:${payload.ownerName ? `${payload.ownerName}.` : ''}${payload.symbolName.toLowerCase()}`;
    const title = `Справка: ${payload.ownerName ? `${payload.ownerName}.` : ''}${payload.symbolName}`;
    setTabs((prev) => {
      const exists = prev.find((t) => t.id === id);
      if (exists) {
        return prev.map((t) => (t.id === id ? { ...t, title, docPayload: payload } : t));
      }
      return [
        ...prev,
        {
          id,
          kind: 'doc',
          title,
          subtitle: payload.categoryLabel,
          filePath: payload.sourceFilePath || id,
          content: '',
          savedContent: '',
          docPayload: payload,
          isLocked: false,
          editUnlocked: true,
          hasBom: false,
        },
      ];
    });
    setActiveTabId(id);
  }, []);

  useEffect(() => {
    updateBslProjectIndex(categoriesBySet);
  }, [categoriesBySet]);

  useEffect(() => {
    clearBslProjectIndexCaches();
  }, [project?.rootPath]);

  const interceptExtensions = useMemo(() => {
    const map = new Map<string, { name: string; absPath: string; namePrefix?: string }>();
    for (const ss of project?.sourceSets ?? []) {
      if (ss.type === 'EXTENSION') {
        const extMeta = extensionsList.find(
          (e) => e.xmlPath.toLowerCase() === ss.absPath.toLowerCase()
        );
        map.set(ss.absPath.toLowerCase(), {
          name: ss.configName || ss.name,
          absPath: ss.absPath,
          namePrefix: extMeta?.namePrefix,
        });
      }
    }
    for (const ext of extensionsList) {
      if (!ext.xmlPath) continue;
      const key = ext.xmlPath.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: ext.name,
          absPath: ext.xmlPath,
          namePrefix: ext.namePrefix,
        });
      }
    }
    return Array.from(map.values());
  }, [project?.sourceSets, extensionsList]);

  const activeTabIsInExtension = useMemo(() => {
    if (!activeTab) return false;
    const fp = (activeTab.modulePath || activeTab.filePath || '').replace(/\//g, '\\').toLowerCase();
    if (!fp) return false;
    return interceptExtensions.some((ext) =>
      fp.startsWith(ext.absPath.replace(/\//g, '\\').toLowerCase() + '\\')
    );
  }, [activeTab, interceptExtensions]);

  const handleFindReferences = useCallback(
    async (symbolName: string) => {
      const cleanName = symbolName.trim();
      if (!cleanName || !project) return;
      setCodeQuery(cleanName);
      setBottomOpen(true);
      setBottomTab('search');
      setSearchingCode(true);
      try {
        const res = await window.ideApi.searchCode(project.rootPath, cleanName);
        setCodeResults(res);
        addLog('info', `Поиск вызовов «${cleanName}»: найдено ${res.length} вхождений.`);
      } catch (err) {
        addLog('error', `Ошибка поиска вызовов «${cleanName}»: ${String(err)}`);
      } finally {
        setSearchingCode(false);
      }
    },
    [project, addLog]
  );

  const handleInterceptMethod = useCallback(
    async (
      method: EnclosingBslMethod,
      mode: InterceptMode,
      targetExt: { name: string; absPath: string; namePrefix?: string }
    ) => {
      if (!activeTab || !project) return;
      const curPath = activeTab.kind === 'form' ? activeTab.modulePath || activeTab.filePath : activeTab.filePath;
      if (!curPath) return;
      const normCur = curPath.replace(/\//g, '\\').toLowerCase();

      // Locate source IndexedObject from main configuration sourceSets
      let sourceObj: IndexedObject | null = null;
      for (const ss of project.sourceSets) {
        if (ss.type !== 'CONFIGURATION') continue;
        const cats = categoriesBySet[ss.name] ?? [];
        for (const cat of cats) {
          for (const o of cat.objects) {
            const normDir = o.dirPath.replace(/\//g, '\\').toLowerCase() + '\\';
            if (normCur.startsWith(normDir)) {
              sourceObj = o;
              break;
            }
          }
          if (sourceObj) break;
        }
        if (sourceObj) break;
      }

      if (!sourceObj) {
        addLog('error', 'Не удалось определить объект основной конфигурации для текущего модуля.');
        setBottomOpen(true);
        return;
      }

      // Detect if current module is a Form module
      const normDir = sourceObj.dirPath.replace(/\//g, '\\');
      const relFromObj = curPath.replace(/\//g, '\\').slice(normDir.length + 1);
      const formMatch = relFromObj.match(/^Forms\\([^\\]+)\\Ext\\Form\\Module\.bsl$/i);
      const formName = formMatch ? formMatch[1] : undefined;

      try {
        // 1. Borrow object (and form if form module) into target extension
        await window.ideApi.borrowObjectToExtension({
          sourceObj,
          targetExtAbsPath: targetExt.absPath,
          targetExtName: targetExt.name,
          formName,
        });

        // 2. Compute target BSL module path inside extension
        const sep = targetExt.absPath.includes('\\') ? '\\' : '/';
        const targetModPath = `${targetExt.absPath}${sep}${sourceObj.category}${sep}${sourceObj.name}${sep}${relFromObj.replace(/\\/g, sep)}`;

        let existingText = '';
        try {
          existingText = (await window.ideApi.readFile(targetModPath)).content;
        } catch {
          existingText = formName
            ? `#Область ОбработчикиСобытийФормы\r\n\r\n#КонецОбласти\r\n`
            : `#Область ОбработчикиСобытий\r\n\r\n#КонецОбласти\r\n`;
        }

        const rawPrefix =
          targetExt.namePrefix ||
          `${targetExt.name.replace(/[^А-Яа-яЁёA-Za-z0-9_]/g, '')}_`;
        const prefix = rawPrefix.endsWith('_') ? rawPrefix : `${rawPrefix}_`;
        const newMethodName = `${prefix}${method.name}`;
        const kwStart = method.kind === 'function' ? 'Функция' : 'Процедура';
        const kwEnd = method.kind === 'function' ? 'КонецФункции' : 'КонецПроцедуры';

        const stubLines: string[] = [];
        if (method.directive) {
          stubLines.push(method.directive);
        }
        stubLines.push(`&${mode}("${method.name}")`);
        stubLines.push(`${kwStart} ${newMethodName}(${method.paramsRaw})`);
        if (mode === 'ИзменениеИКонтроль' && method.bodyLines.length > 0) {
          stubLines.push(...method.bodyLines);
        } else if (mode === 'Вместо') {
          const paramNames = method.paramsRaw
            .split(',')
            .map((p) => p.replace(/^\s*(?:Знач|Val)\s+/i, '').split('=')[0].trim())
            .filter(Boolean)
            .join(', ');
          if (method.kind === 'function') {
            stubLines.push(`\tВозврат ПродолжитьВызов(${paramNames});`);
          } else {
            stubLines.push(`\tПродолжитьВызов(${paramNames});`);
          }
        } else {
          stubLines.push(`\t`);
        }
        stubLines.push(kwEnd);
        const stubBlock = stubLines.join('\r\n');

        // Insert cleanly inside the first matching region (or wrap in a new region)
        const eol = existingText.includes('\r\n') ? '\r\n' : '\n';
        const endRegionIdx = existingText.lastIndexOf('#КонецОбласти');
        let nextText: string;
        let jumpLine = 1;
        if (endRegionIdx !== -1) {
          const before = existingText.slice(0, endRegionIdx).replace(/\s*$/, '');
          const after = existingText.slice(endRegionIdx);
          nextText = `${before}${eol}${eol}${stubBlock}${eol}${eol}${after}`;
          jumpLine = before.split(/\r?\n/).length + 2;
        } else {
          const regionName = formName ? 'ОбработчикиСобытийФормы' : 'ОбработчикиСобытий';
          const trimmed = existingText.trimEnd();
          nextText = `${trimmed ? trimmed + eol + eol : ''}#Область ${regionName}${eol}${eol}${stubBlock}${eol}${eol}#КонецОбласти${eol}`;
          jumpLine = (trimmed ? trimmed.split(/\r?\n/).length + 4 : 3);
        }

        await window.ideApi.writeFile(targetModPath, nextText);
        markExtensionDirtyByPath(targetExt.absPath);
        addLog('info', `Создан перехватчик &${mode}("${method.name}") в расширении «${targetExt.name}».`);

        // Refresh extension in tree
        const targetSet = project.sourceSets.find(
          (s) => s.absPath.toLowerCase() === targetExt.absPath.toLowerCase()
        );
        if (targetSet) {
          const cats = await window.ideApi.indexSourceSet(targetSet);
          setCategoriesBySet((prev) => ({ ...prev, [targetSet.name]: cats }));
        }

        // Open extension module (or form module) at the newly created interceptor
        await openBslFile(
          targetModPath,
          formName
            ? `${sourceObj.name}.Форма ${formName} (${targetExt.name})`
            : `${sourceObj.name} (${targetExt.name})`,
          `Расширение «${targetExt.name}»`,
          false,
          jumpLine
        );
      } catch (err) {
        addLog('error', `Ошибка создания перехватчика: ${err instanceof Error ? err.message : String(err)}`);
        setBottomOpen(true);
      }
    },
    [activeTab, project, categoriesBySet, addLog, markExtensionDirtyByPath, openBslFile]
  );

  const handleOpenExternalEpfErf = useCallback(async (explicitFilePath?: string) => {
    const filePath = explicitFilePath || (await window.ideApi.pickExternalFile());
    if (!filePath) return;
    setBusyTask(`Распаковка ${filePath.split(/[\\/]/).pop()}...`);
    setBottomOpen(true);
    setBottomTab('logs');
    addLog('info', `Распаковка ${filePath.split(/[\\/]/).pop()} в XML через 1cv8...`);
    try {
      const res = await window.ideApi.unpackExternalEpfErf(
        oneCSettings,
        filePath,
        project?.rootPath
      );
      addLog(res.ok ? 'info' : 'error', res.log ? `${res.message}\n${res.log}` : res.message);
      if (res.ok && res.targetDir && res.rootXmlPath) {
        const objName = res.objectName || 'ВнешняяОбработка';
        const kind = res.kind === 'erf' ? 'erf' : 'epf';
        const extSet: SourceSetInfo = {
          name: `ext_bin:${objName}`,
          type: 'EXTERNAL',
          path: res.targetDir,
          absPath: res.targetDir,
          configName: objName,
          configSynonym: objName,
          vendor: '',
          version: '',
          isSupportLocked: false,
          externalXmlPath: res.rootXmlPath,
          externalKind: kind,
          externalBinaryPath: res.binaryPath || filePath,
        };
        const cats = await window.ideApi.indexSourceSet(extSet);
        if (project) {
          const nextSets = [
            ...project.sourceSets.filter(
              (s) => s.absPath.toLowerCase() !== extSet.absPath.toLowerCase()
            ),
            extSet,
          ];
          setProject((prev) => {
            if (!prev) return prev;
            const filtered = prev.sourceSets.filter(
              (s) => s.absPath.toLowerCase() !== extSet.absPath.toLowerCase()
            );
            return { ...prev, sourceSets: [...filtered, extSet] };
          });
          setCategoriesBySet((prev) => ({ ...prev, [extSet.name]: cats }));
          void window.ideApi.debugSetSourceSets(nextSets).catch(() => {});
        } else {
          setProject({
            rootPath: res.targetDir,
            gitBranch: null,
            sourceSets: [extSet],
            rootFiles: [],
          });
          setCategoriesBySet({ [extSet.name]: cats });
          void window.ideApi.debugSetSourceSets([extSet]).catch(() => {});
        }
        setLeftActivity('tree');
      }
    } catch (err) {
      addLog('error', err instanceof Error ? err.message : String(err));
    } finally {
      setBusyTask(null);
    }
  }, [oneCSettings, project, addLog]);

  const handlePackExternalEpfErf = useCallback(
    async (ss: SourceSetInfo) => {
      if (!ss.externalXmlPath) {
        addLog('error', 'Не найден корневой XML-файл внешней обработки/отчёта.');
        setBottomOpen(true);
        return;
      }
      const kind = ss.externalKind === 'erf' ? 'erf' : 'epf';
      const defaultPath = ss.externalBinaryPath || `${ss.configName || ss.name}.${kind}`;
      const outPath = await window.ideApi.pickExternalSavePath(defaultPath, kind);
      if (!outPath) return;

      setBusyTask(`Сборка ${outPath.split(/[\\/]/).pop()}...`);
      setBottomOpen(true);
      setBottomTab('logs');
      addLog('info', `Сборка ${outPath.split(/[\\/]/).pop()} из XML через 1cv8...`);
      try {
        const res = await window.ideApi.packExternalEpfErf(
          oneCSettings,
          ss.externalXmlPath,
          outPath
        );
        addLog(res.ok ? 'info' : 'error', res.log ? `${res.message}\n${res.log}` : res.message);
        if (res.ok) {
          // Remember last saved binary path for next quick save and sync with debugger (<URL>file://...</URL>)
          const nextSets = project
            ? project.sourceSets.map((s) =>
                s.name === ss.name ? { ...s, externalBinaryPath: outPath } : s
              )
            : [];
          setProject((prev) =>
            prev
              ? {
                  ...prev,
                  sourceSets: prev.sourceSets.map((s) =>
                    s.name === ss.name ? { ...s, externalBinaryPath: outPath } : s
                  ),
                }
              : prev
          );
          if (nextSets.length > 0) {
            void window.ideApi.debugSetSourceSets(nextSets).catch(() => {});
          }
        }
      } catch (err) {
        addLog('error', err instanceof Error ? err.message : String(err));
      } finally {
        setBusyTask(null);
      }
    },
    [oneCSettings, addLog]
  );

  const [fileDropActive, setFileDropActive] = useState(false);

  useEffect(() => {
    let dragDepth = 0;
    const hasFilePayload = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes('Files');

    const onDragEnter = (e: DragEvent) => {
      if (!hasFilePayload(e)) return;
      e.preventDefault();
      dragDepth++;
      setFileDropActive(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!hasFilePayload(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = (e: DragEvent) => {
      if (!hasFilePayload(e)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) setFileDropActive(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFilePayload(e)) return;
      e.preventDefault();
      dragDepth = 0;
      setFileDropActive(false);
      const files = Array.from(e.dataTransfer?.files ?? []);
      for (const f of files) {
        let fp = '';
        try {
          fp = window.ideApi.getPathForFile(f);
        } catch {
          fp = (f as unknown as { path?: string }).path || '';
        }
        if (fp && /\.(epf|erf)$/i.test(fp)) {
          void handleOpenExternalEpfErf(fp);
          return;
        }
      }
      if (files.length > 0) {
        addLog('warn', 'Перетаскивание поддерживает внешние обработки и отчёты (.epf / .erf).');
        setBottomOpen(true);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleOpenExternalEpfErf, addLog]);

  const handleOpenSymbolDocTab = useCallback(
    async (symbolName: string, ownerName?: string) => {
      const cleanName = symbolName.trim();
      if (!cleanName) return;

      const sourceTab =
        activeTab && (activeTab.kind === 'bsl' || activeTab.kind === 'form') ? activeTab : null;
      const sourceCode = sourceTab?.content ?? '';
      const sourceFile = sourceTab?.kind === 'form' ? sourceTab.modulePath || sourceTab.filePath : sourceTab?.filePath;

      // 1. Check member of a known type or inferred variable (e.g. `Запрос.УстановитьПараметр`, `ПолеЗаглушка.Видимость`)
      if (ownerName) {
        const scope = analyzeLocalScope(sourceCode, cursorPos.line);
        let ownerType: string | undefined;
        const lowOwner = ownerName.toLowerCase();
        if (lowOwner === 'элементы') ownerType = 'ЭлементыФормы';
        else if (lowOwner === 'этаформа' || lowOwner === 'этотобъект') ownerType = 'УправляемаяФорма';
        else {
          for (const tk of Object.keys(TYPE_MEMBERS)) {
            if (tk.toLowerCase() === lowOwner) ownerType = tk;
          }
          if (!ownerType) {
            const v = scope.variables.find((item) => item.name.toLowerCase() === lowOwner);
            if (v?.inferredType) {
              for (const tk of Object.keys(TYPE_MEMBERS)) {
                if (tk.toLowerCase() === v.inferredType.toLowerCase()) ownerType = tk;
              }
            }
          }
        }
        if (ownerType) {
          const member = (TYPE_MEMBERS[ownerType] ?? []).find(
            (m) => m.name.toLowerCase() === cleanName.toLowerCase()
          );
          if (member) {
            openDocTab({
              symbolName: member.name,
              ownerName: ownerType,
              sourceKind: 'member',
              categoryLabel: `Член типа «${ownerType}»`,
              kindLabel: member.kind === 'method' ? 'Метод' : member.kind === 'enum' ? 'Значение перечисления' : 'Свойство',
              syntax: member.signature || `${ownerType}.${member.name}`,
              summary: member.description,
              params: (member.params ?? []).map((p) => ({
                name: p.name,
                type: p.type,
                required: p.required,
                description: p.description,
              })),
              returns: member.returns,
              availability: 'Платформа 1С:Предприятие',
            });
            return;
          }
        }
      }

      // 2. Check local procedure / function in current module
      if (sourceCode) {
        const localMethods = parseLocalMethods(sourceCode);
        const lm = localMethods.find((m) => m.name.toLowerCase() === cleanName.toLowerCase());
        if (lm) {
          const autoSummaryParts: string[] = [];
          if (lm.summary) autoSummaryParts.push(lm.summary);
          const ctxInfo = lm.directives.length > 0 ? lm.directives.join(', ') : 'Контекст модуля';
          if (!lm.summary) {
            autoSummaryParts.push(
              `${lm.kind === 'function' ? 'Функция' : 'Процедура'} определена в текущем модуле (${sourceTab?.title || 'модуль'}), строка ${lm.startLine}.`
            );
          }
          openDocTab({
            symbolName: lm.name,
            sourceKind: 'local',
            categoryLabel: sourceTab?.title || 'Текущий модуль',
            kindLabel: `${lm.kind === 'function' ? 'Функция' : 'Процедура'}${lm.isExport ? ' (Экспорт)' : ''}`,
            syntax: buildLocalMethodSignature(lm),
            directives: lm.directives,
            summary: autoSummaryParts.join('\n\n'),
            params: lm.params.map((p) => ({
              name: p.name,
              type: p.typeHint || 'Произвольный',
              byVal: p.byVal,
              required: p.defaultValue === undefined,
              defaultValue: p.defaultValue,
              description: p.description,
            })),
            returns: lm.returnsHint,
            availability: ctxInfo,
            calledMethods: lm.calledMethods,
            sourceCode: lm.bodyCode,
            sourceFilePath: sourceFile,
            sourceTabId: sourceTab?.id,
            sourceLine: lm.startLine,
          });
          return;
        }
      }

      // 3. Check built-in platform syntax reference
      const builtin = findExactSyntaxEntryByWord(cleanName);
      if (builtin) {
        openDocTab({
          symbolName: builtin.title,
          sourceKind: 'builtin',
          categoryLabel: builtin.category,
          kindLabel:
            builtin.kind === 'function'
              ? 'Встроенная функция'
              : builtin.kind === 'procedure'
                ? 'Встроенная процедура'
                : builtin.kind === 'type'
                  ? 'Тип / Объект 1С'
                  : builtin.kind === 'directive'
                    ? 'Директива компиляции'
                    : 'Язык запросов',
          syntax: builtin.syntax,
          summary: builtin.summary,
          params: (builtin.params ?? []).map((p) => ({
            name: p.name,
            type: p.type,
            required: p.required,
            description: p.description,
          })),
          returns: builtin.returns,
          availability: builtin.availability,
          example: builtin.example,
        });
        return;
      }

      // 4. Search across project BSL modules for procedure/function definition
      if (project?.rootPath) {
        try {
          const matches = await window.ideApi.searchCode(project.rootPath, cleanName);
          const defRe = new RegExp(
            `(?:Процедура|Procedure|Функция|Function)\\s+${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\(`,
            'i'
          );
          const bestMatch =
            matches.find((m) => defRe.test(m.preview) && (!ownerName || m.relativePath.toLowerCase().includes(ownerName.toLowerCase()))) ??
            matches.find((m) => defRe.test(m.preview));

          if (bestMatch) {
            const fileData = await window.ideApi.readFile(bestMatch.filePath);
            const methods = parseLocalMethods(fileData.content);
            const found = methods.find((m) => m.name.toLowerCase() === cleanName.toLowerCase());
            if (found) {
              openDocTab({
                symbolName: found.name,
                ownerName,
                sourceKind: 'project',
                categoryLabel: bestMatch.relativePath,
                kindLabel: `${found.kind === 'function' ? 'Функция проекта' : 'Процедура проекта'}${found.isExport ? ' (Экспорт)' : ''}`,
                syntax: buildLocalMethodSignature(found),
                directives: found.directives,
                summary:
                  found.summary ||
                  `${found.kind === 'function' ? 'Функция' : 'Процедура'} определена в модуле ${bestMatch.relativePath} (строка ${found.startLine}).`,
                params: found.params.map((p) => ({
                  name: p.name,
                  type: p.typeHint || 'Произвольный',
                  byVal: p.byVal,
                  required: p.defaultValue === undefined,
                  defaultValue: p.defaultValue,
                  description: p.description,
                })),
                returns: found.returnsHint,
                availability: found.directives.length > 0 ? found.directives.join(', ') : 'Модуль конфигурации/расширения',
                calledMethods: found.calledMethods,
                sourceCode: found.bodyCode,
                sourceFilePath: bestMatch.filePath,
                sourceLine: found.startLine,
              });
              return;
            }
          }
        } catch {
          // ignore search failure
        }
      }

      // 5. Fallback card
      openDocTab({
        symbolName: cleanName,
        ownerName,
        sourceKind: 'not-found',
        categoryLabel: 'Справка по символу',
        kindLabel: 'Символ BSL',
        syntax: ownerName ? `${ownerName}.${cleanName}(...)` : `${cleanName}(...)`,
        summary: `Определение «${cleanName}» не найдено в текущем модуле, встроенном справочнике и открытых исходниках проекта.`,
        params: [],
        availability: 'Не определено',
      });
    },
    [activeTab, cursorPos.line, project, openDocTab]
  );

  const handleGoToDefinition = useCallback(
    async (symbolName: string, ownerName?: string) => {
      const cleanName = symbolName.trim();
      if (!cleanName) return;

      // 1. CommonModule.Method -> jump directly to CommonModule/Ext/Module.bsl at method line
      if (ownerName) {
        const cm = getCommonModuleByName(ownerName);
        if (cm) {
          const bslPath = getCommonModuleBslPath(cm);
          const methods = await getExportedMethodsForModulePath(bslPath);
          const target = methods.find((m) => m.name.toLowerCase() === cleanName.toLowerCase());
          await openBslFile(
            bslPath,
            `${cm.name}: Модуль`,
            `Общий модуль • ${cm.synonym || cm.name}`,
            cm.isLocked,
            target?.startLine ?? 1
          );
          return;
        }

        // 2. MetadataManager.Object -> open ManagerModule.bsl or ObjectModule.bsl
        const mgr = resolveMetadataManager(ownerName);
        if (mgr) {
          const obj = getIndexedObject(mgr.category, cleanName);
          if (obj) {
            const mgrPath = getObjectManagerModuleBslPath(obj);
            const sep = obj.dirPath.includes('\\') ? '\\' : '/';
            const objModPath = `${obj.dirPath}${sep}Ext${sep}ObjectModule.bsl`;
            try {
              await window.ideApi.readFile(mgrPath);
              await openBslFile(mgrPath, `${obj.name}: Модуль менеджера`, obj.categoryLabel, obj.isLocked, 1);
              return;
            } catch {
              try {
                await window.ideApi.readFile(objModPath);
                await openBslFile(objModPath, `${obj.name}: Модуль объекта`, obj.categoryLabel, obj.isLocked, 1);
                return;
              } catch {
                // fall through
              }
            }
          }
        }
      }

      // 3. Click on CommonModule name itself -> open its Module.bsl
      const directCm = getCommonModuleByName(cleanName);
      if (directCm) {
        const bslPath = getCommonModuleBslPath(directCm);
        await openBslFile(
          bslPath,
          `${directCm.name}: Модуль`,
          `Общий модуль • ${directCm.synonym || directCm.name}`,
          directCm.isLocked,
          1
        );
        return;
      }

      // 4. Local procedure/function in the active module
      if (activeTab && (activeTab.kind === 'bsl' || activeTab.kind === 'form')) {
        const localMethods = parseLocalMethods(activeTab.content);
        const local = localMethods.find((m) => m.name.toLowerCase() === cleanName.toLowerCase());
        if (local) {
          setTabs((prev) =>
            prev.map((t) =>
              t.id === activeTab.id ? { ...t, scrollToLine: local.startLine + Math.random() * 0.0001 } : t
            )
          );
          return;
        }
      }

      // 5. Cross-project search for procedure/function definition
      if (project?.rootPath) {
        try {
          const matches = await window.ideApi.searchCode(project.rootPath, cleanName);
          const escaped = cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const defRe = new RegExp(`(?:Процедура|Procedure|Функция|Function)\\s+${escaped}\\s*\\(`, 'i');
          const best =
            matches.find(
              (m) =>
                defRe.test(m.preview) &&
                (!ownerName || m.relativePath.toLowerCase().includes(ownerName.toLowerCase()))
            ) ?? matches.find((m) => defRe.test(m.preview));
          if (best) {
            const baseName = best.filePath.split(/[\\/]/).pop() || best.relativePath;
            await openBslFile(best.filePath, baseName, best.relativePath, false, best.line);
            return;
          }
        } catch {
          // ignore
        }
      }

      // 6. Fallback to symbol doc / syntax help
      await handleOpenSymbolDocTab(cleanName, ownerName);
    },
    [activeTab, project, openBslFile, handleOpenSymbolDocTab]
  );

  const refreshGitStatus = useCallback(async () => {
    const root = projectRef.current?.rootPath;
    if (!root) return;
    setGitLoading(true);
    try {
      const st = await window.ideApi.gitGetStatus(root);
      setGitStatus(st);
    } catch {
      // ignore
    } finally {
      setGitLoading(false);
    }
  }, []);

  const [switchingBranch, setSwitchingBranch] = useState(false);
  const [gitRemoteBusy, setGitRemoteBusy] = useState<string | null>(null);
  const [branchSwitchPrompt, setBranchSwitchPrompt] = useState<{
    targetBranch: string;
    currentBranch: string;
    changedCount: number;
    stashName: string;
  } | null>(null);

  const reloadOpenTabsAfterGitSync = useCallback(async () => {
    const currentTabs = tabsRef.current;
    if (currentTabs.length === 0) return;
    const updated: EditorTab[] = [];
    for (const tab of currentTabs) {
      if (tab.kind === 'bsl' || tab.kind === 'text') {
        try {
          const { content, hasBom } = await window.ideApi.readFile(tab.filePath);
          updated.push({
            ...tab,
            content,
            savedContent: content,
            hasBom,
            diffBaseContent: content,
            externalChanged: false,
            externalConflictContent: null,
          });
        } catch {
          // File doesn't exist on the new branch — close tab silently
        }
      } else if (tab.kind === 'form') {
        try {
          const model = await window.ideApi.loadForm(tab.filePath, tab.modulePath || '');
          let modContent = tab.content;
          if (tab.modulePath) {
            try {
              const modRes = await window.ideApi.readFile(tab.modulePath);
              modContent = modRes.content;
            } catch {
              // ignore
            }
          }
          updated.push({
            ...tab,
            formModel: model,
            savedFormJson: JSON.stringify(model),
            content: modContent,
            savedContent: modContent,
            externalChanged: false,
            externalConflictContent: null,
          });
        } catch {
          // Form doesn't exist on the new branch — close tab silently
        }
      } else {
        updated.push(tab);
      }
    }
    setTabs(updated);
    setActiveTabId((prev) => (prev && updated.some((t) => t.id === prev) ? prev : updated[0]?.id ?? null));
    setSplitTabIds((prev) => prev.filter((id) => updated.some((t) => t.id === id)));
    setSplitTabId((prev) => (prev && updated.some((t) => t.id === prev) ? prev : null));
  }, []);

  const executeBranchSwitch = useCallback(
    async (
      name: string,
      create: boolean,
      preAction: 'none' | 'stash' | 'discard' = 'none',
      stashName?: string
    ): Promise<boolean> => {
      const root = projectRef.current?.rootPath;
      if (!root) return false;
      setSwitchingBranch(true);
      setGitNotice(null);
      suppressAgentTrackingUntilRef.current = Date.now() + 180000;
      const taskId = `git-branch-${Date.now()}`;
      beginTask(taskId, create ? `Git: создание ветки «${name}»` : `Git: переключение на «${name}»`);
      let finalOk = false;
      let finalMsg = '';
      try {
        if (preAction === 'stash') {
          const stRes = await window.ideApi.gitStashPush(root, stashName);
          if (!stRes.ok) {
            finalMsg = stRes.message;
            setGitNotice({ ok: false, text: stRes.message });
            addLog('error', stRes.message);
            return false;
          }
          addLog('info', stRes.message);
        } else if (preAction === 'discard') {
          const dRes = await window.ideApi.gitDiscardAll(root);
          if (!dRes.ok) {
            finalMsg = dRes.message;
            setGitNotice({ ok: false, text: dRes.message });
            addLog('error', dRes.message);
            return false;
          }
          addLog('info', dRes.message);
        }

        const result = await window.ideApi.gitSwitchBranch(root, name, create);
        finalOk = result.ok;
        finalMsg = result.message;
        suppressAgentTrackingUntilRef.current = Date.now() + 2000;
        setGitNotice({ ok: result.ok, text: result.message });
        addLog(result.ok ? 'info' : 'error', result.message);

        if (result.ok) {
          // Clear phantom "Правки на диске" generated by branch switch and sync open tabs
          setAgentChanges([]);
          if (!create) {
            setSelectedMetaObj(null);
            setSelectedMetaObjCtx(null);
            setSelectedMetaAttr(null);
            setSelectedMetaTs(null);
            setSelectedMetaForm(null);
            setSelectedMetaFormCtx(null);
            await reloadOpenTabsAfterGitSync();
            void loadProjectPath(root);
          }
        }
        await refreshGitStatus();
        return result.ok;
      } catch (err) {
        finalMsg = String(err);
        setGitNotice({ ok: false, text: finalMsg });
        addLog('error', finalMsg);
        return false;
      } finally {
        suppressAgentTrackingUntilRef.current = Date.now() + 1500;
        setSwitchingBranch(false);
        endTask(taskId, finalOk, finalMsg || 'Git: переключение ветки');
      }
    },
    [addLog, beginTask, endTask, loadProjectPath, refreshGitStatus, reloadOpenTabsAfterGitSync]
  );

  const handleBranch = async (name: string, create: boolean) => {
    if (!project || switchingBranch) return false;
    if (!create) {
      if (tabs.some(isTabDirty) || (propertyTarget && 'dirty' in propertyTarget && propertyTarget.dirty)) {
        setGitNotice({ ok: false, text: 'Сохраните несохранённые вкладки в редакторе перед переключением ветки.' });
        return false;
      }
      const changedCount = gitStatus?.changes.length ?? 0;
      if (changedCount > 0) {
        setBranchSwitchPrompt({
          targetBranch: name,
          currentBranch: gitStatus?.branch || 'HEAD',
          changedCount,
          stashName: '',
        });
        return false;
      }
    }
    return executeBranchSwitch(name, create, 'none');
  };

  const handleGitStashPush = useCallback(
    async (customName?: string): Promise<boolean> => {
      const root = projectRef.current?.rootPath;
      if (!root) return false;
      setGitNotice(null);
      suppressAgentTrackingUntilRef.current = Date.now() + 15000;
      try {
        const res = await window.ideApi.gitStashPush(root, customName);
        suppressAgentTrackingUntilRef.current = Date.now() + 1500;
        setGitNotice({ ok: res.ok, text: res.message });
        addLog(res.ok ? 'info' : 'error', res.message);
        if (res.ok) {
          setAgentChanges([]);
          await reloadOpenTabsAfterGitSync();
        }
        await refreshGitStatus();
        return res.ok;
      } catch (err) {
        setGitNotice({ ok: false, text: String(err) });
        return false;
      }
    },
    [addLog, refreshGitStatus, reloadOpenTabsAfterGitSync]
  );

  const handleGitStashApply = useCallback(
    async (stashRef: string, pop = false): Promise<void> => {
      const root = projectRef.current?.rootPath;
      if (!root) return;
      setGitNotice(null);
      suppressAgentTrackingUntilRef.current = Date.now() + 15000;
      try {
        const res = await window.ideApi.gitStashApply(root, stashRef, pop);
        suppressAgentTrackingUntilRef.current = Date.now() + 1500;
        setGitNotice({ ok: res.ok, text: res.message });
        addLog(res.ok ? 'info' : 'error', res.message);
        if (res.ok) {
          await reloadOpenTabsAfterGitSync();
        }
        await refreshGitStatus();
      } catch (err) {
        setGitNotice({ ok: false, text: String(err) });
      }
    },
    [addLog, refreshGitStatus, reloadOpenTabsAfterGitSync]
  );

  const handleGitStashDrop = useCallback(
    async (stashRef: string): Promise<void> => {
      const root = projectRef.current?.rootPath;
      if (!root) return;
      if (!window.confirm(`Удалить ${stashRef}? Это действие нельзя отменить.`)) return;
      setGitNotice(null);
      try {
        const res = await window.ideApi.gitStashDrop(root, stashRef);
        setGitNotice({ ok: res.ok, text: res.message });
        addLog(res.ok ? 'info' : 'error', res.message);
        await refreshGitStatus();
      } catch (err) {
        setGitNotice({ ok: false, text: String(err) });
      }
    },
    [addLog, refreshGitStatus]
  );

  const handleGitFetch = useCallback(
    async (prune: boolean): Promise<void> => {
      const root = projectRef.current?.rootPath;
      if (!root || gitRemoteBusy) return;
      const op = prune ? 'fetch-prune' : 'fetch';
      setGitRemoteBusy(op);
      setGitNotice(null);
      const taskId = `git-${op}-${Date.now()}`;
      beginTask(taskId, prune ? 'Git: fetch --prune' : 'Git: fetch');
      let ok = false;
      let msg = '';
      try {
        const res = await window.ideApi.gitFetch(root, prune);
        ok = res.ok;
        msg = res.message;
        setGitNotice({ ok: res.ok, text: res.message });
        addLog(res.ok ? 'info' : 'error', res.message);
        await refreshGitStatus();
      } catch (err) {
        msg = String(err);
        setGitNotice({ ok: false, text: msg });
      } finally {
        setGitRemoteBusy(null);
        endTask(taskId, ok, msg || 'Git: fetch');
      }
    },
    [addLog, beginTask, endTask, gitRemoteBusy, refreshGitStatus]
  );

  const handleGitPull = useCallback(
    async (rebase: boolean): Promise<void> => {
      const root = projectRef.current?.rootPath;
      if (!root || gitRemoteBusy) return;
      const op = rebase ? 'pull-rebase' : 'pull';
      setGitRemoteBusy(op);
      setGitNotice(null);
      suppressAgentTrackingUntilRef.current = Date.now() + 60000;
      const taskId = `git-${op}-${Date.now()}`;
      beginTask(taskId, rebase ? 'Git: pull --rebase' : 'Git: pull');
      let ok = false;
      let msg = '';
      try {
        const res = await window.ideApi.gitPull(root, rebase);
        ok = res.ok;
        msg = res.message;
        suppressAgentTrackingUntilRef.current = Date.now() + 1500;
        setGitNotice({ ok: res.ok, text: res.message });
        addLog(res.ok ? 'info' : 'error', res.message);
        if (res.ok) {
          setAgentChanges([]);
          await reloadOpenTabsAfterGitSync();
          void loadProjectPath(root);
        }
        await refreshGitStatus();
      } catch (err) {
        msg = String(err);
        setGitNotice({ ok: false, text: msg });
      } finally {
        suppressAgentTrackingUntilRef.current = Date.now() + 1500;
        setGitRemoteBusy(null);
        endTask(taskId, ok, msg || 'Git: pull');
      }
    },
    [addLog, beginTask, endTask, gitRemoteBusy, loadProjectPath, refreshGitStatus, reloadOpenTabsAfterGitSync]
  );

  const handleGitPush = useCallback(
    async (forceMode: 'none' | 'force' | 'force-with-lease'): Promise<void> => {
      const root = projectRef.current?.rootPath;
      if (!root || gitRemoteBusy) return;
      const op = forceMode === 'none' ? 'push' : 'force-push';
      setGitRemoteBusy(op);
      setGitNotice(null);
      const taskId = `git-${op}-${Date.now()}`;
      beginTask(
        taskId,
        forceMode === 'force'
          ? 'Git: push -f'
          : forceMode === 'force-with-lease'
            ? 'Git: push --force-with-lease'
            : 'Git: push'
      );
      let ok = false;
      let msg = '';
      try {
        const res = await window.ideApi.gitPush(root, forceMode);
        ok = res.ok;
        msg = res.message;
        setGitNotice({ ok: res.ok, text: res.message });
        addLog(res.ok ? 'info' : 'error', res.message);
        await refreshGitStatus();
      } catch (err) {
        msg = String(err);
        setGitNotice({ ok: false, text: msg });
      } finally {
        setGitRemoteBusy(null);
        endTask(taskId, ok, msg || 'Git: push');
      }
    },
    [addLog, beginTask, endTask, gitRemoteBusy, refreshGitStatus]
  );

  const handleGitSetRemote = useCallback(
    async (url: string): Promise<boolean> => {
      const root = projectRef.current?.rootPath;
      if (!root) return false;
      setGitNotice(null);
      try {
        const res = await window.ideApi.gitSetRemote(root, url);
        setGitNotice({ ok: res.ok, text: res.message });
        addLog(res.ok ? 'info' : 'error', res.message);
        await refreshGitStatus();
        return res.ok;
      } catch (err) {
        setGitNotice({ ok: false, text: String(err) });
        return false;
      }
    },
    [addLog, refreshGitStatus]
  );

  const handleGitSaveCredentials = useCallback(
    async (remoteUrl: string, username: string, password: string): Promise<{ ok: boolean; message: string }> => {
      const root = projectRef.current?.rootPath;
      if (!root) return { ok: false, message: 'Проект не открыт.' };
      try {
        const res = await window.ideApi.gitSaveCredentials(root, remoteUrl, username, password);
        setGitNotice({ ok: res.ok, text: res.message });
        addLog(res.ok ? 'info' : 'error', res.message);
        if (res.ok) {
          void window.ideApi.gitGetAccount(root).then(setGitAccount).catch(() => undefined);
        }
        return res;
      } catch (err) {
        const msg = String(err);
        setGitNotice({ ok: false, text: msg });
        return { ok: false, message: msg };
      }
    },
    [addLog]
  );

  const handleGitEraseCredentials = useCallback(
    async (remoteUrl: string): Promise<{ ok: boolean; message: string }> => {
      const root = projectRef.current?.rootPath;
      if (!root) return { ok: false, message: 'Проект не открыт.' };
      try {
        const res = await window.ideApi.gitEraseCredentials(root, remoteUrl);
        setGitNotice({ ok: res.ok, text: res.message });
        addLog(res.ok ? 'info' : 'error', res.message);
        if (res.ok) {
          void window.ideApi.gitGetAccount(root).then(setGitAccount).catch(() => undefined);
        }
        return res;
      } catch (err) {
        const msg = String(err);
        setGitNotice({ ok: false, text: msg });
        return { ok: false, message: msg };
      }
    },
    [addLog]
  );

  const refreshGitAccount = useCallback(async () => {
    try {
      const acc = await window.ideApi.gitGetAccount(projectRef.current?.rootPath ?? null);
      setGitAccount(acc);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void refreshGitAccount();
  }, [project?.rootPath, refreshGitAccount]);

  const treeChangedFiles = useMemo(() => {
    const byNorm = new Map<string, { absPath: string; status: 'M' | 'A' | 'D' | 'R' | 'U' }>();
    for (const c of gitStatus?.changes ?? []) {
      byNorm.set(c.absPath.replace(/\\/g, '/').toLowerCase(), {
        absPath: c.absPath,
        status: c.status,
      });
    }
    for (const ac of agentChanges) {
      const k = ac.filePath.replace(/\\/g, '/').toLowerCase();
      if (!byNorm.has(k)) {
        byNorm.set(k, { absPath: ac.filePath, status: 'M' });
      }
    }
    return [...byNorm.values()];
  }, [gitStatus?.changes, agentChanges]);

  const handleSaveGitAccount = useCallback(
    async (payload: {
      userName?: string;
      userEmail?: string;
      host?: string;
      login?: string;
      token?: string;
    }) => {
      const res = await window.ideApi.gitSaveAccount(projectRef.current?.rootPath ?? null, payload);
      if (res.account) setGitAccount(res.account);
      else void refreshGitAccount();
      addLog(res.ok ? 'info' : 'error', res.message);
      return res;
    },
    [addLog, refreshGitAccount]
  );

  const handleSignOutGitAccount = useCallback(
    async (host: string) => {
      const res = await window.ideApi.gitSignOutAccount(projectRef.current?.rootPath ?? null, host);
      if (res.account) setGitAccount(res.account);
      else void refreshGitAccount();
      addLog(res.ok ? 'info' : 'error', res.message);
      return res;
    },
    [addLog, refreshGitAccount]
  );

  const handleGitInit = useCallback(async () => {
    const root = projectRef.current?.rootPath;
    if (!root) return;
    const res = await window.ideApi.gitInit(root);
    addLog(res.ok ? 'info' : 'error', res.message);
    await refreshGitStatus();
  }, [addLog, refreshGitStatus]);

  const handleGitStage = useCallback(
    async (relPath: string) => {
      const root = projectRef.current?.rootPath;
      if (!root) return;
      setGitNotice(null);
      const res = await window.ideApi.gitStageFile(root, relPath);
      if (!res.ok) {
        const msg = res.message || `Не удалось проиндексировать ${relPath}`;
        setGitNotice({ ok: false, text: msg });
        addLog('error', msg);
      }
      await refreshGitStatus();
    },
    [addLog, refreshGitStatus]
  );

  const handleGitUnstage = useCallback(
    async (relPath: string) => {
      const root = projectRef.current?.rootPath;
      if (!root) return;
      setGitNotice(null);
      const res = await window.ideApi.gitUnstageFile(root, relPath);
      if (!res.ok) {
        const msg = res.message || `Не удалось убрать из индекса ${relPath}`;
        setGitNotice({ ok: false, text: msg });
        addLog('error', msg);
      }
      await refreshGitStatus();
    },
    [addLog, refreshGitStatus]
  );

  const handleGitDiscard = useCallback(
    async (file: GitChangedFile) => {
      const root = projectRef.current?.rootPath;
      if (!root) return;
      if (!window.confirm(`Откатить изменения в файле «${file.relPath}»?`)) return;
      setGitNotice(null);
      const res = await window.ideApi.gitDiscardFile(root, file.relPath, file.status === 'U', file.staged);
      if (res.ok) {
        setGitNotice({ ok: true, text: `Откачено: ${file.relPath}` });
        addLog('info', `Откачены изменения: ${file.relPath}`);
      } else {
        const msg = res.message || `Ошибка отката ${file.relPath}`;
        setGitNotice({ ok: false, text: msg });
        addLog('error', msg);
      }
      await refreshGitStatus();
    },
    [addLog, refreshGitStatus]
  );

  const handleGitDiscardAll = useCallback(async () => {
    const root = projectRef.current?.rootPath;
    if (!root) return;
    if (!window.confirm('Сбросить ВСЕ незафиксированные изменения и удалить неотслеживаемые файлы в репозитории?')) return;
    setGitNotice(null);
    const res = await window.ideApi.gitDiscardAll(root);
    setGitNotice({ ok: res.ok, text: res.message });
    addLog(res.ok ? 'info' : 'error', res.message);
    await refreshGitStatus();
  }, [addLog, refreshGitStatus]);

  const handleOpenGitConsole = useCallback(async (shell: "powershell" | "cmd" | "bash") => {
    const root = projectRef.current?.rootPath;
    if (!root) return;
    const res = await window.ideApi.openTerminalInFolder(root, shell);
    if (!res.ok && res.message) {
      addLog('error', `Не удалось открыть консоль: ${res.message}`);
    }
  }, [addLog]);

  const handleGitCommit = useCallback(
    async (message: string, stageAll?: boolean): Promise<boolean> => {
      const root = projectRef.current?.rootPath;
      if (!root) return false;
      setGitNotice(null);
      beginTask('git-commit', stageAll ? 'Индексация всех файлов и коммит...' : 'Создание коммита Git...');
      let ok = false;
      let msg = 'Коммит создан';
      try {
        const res = await window.ideApi.gitCommit(root, message, stageAll);
        ok = res.ok;
        msg = res.ok ? `Коммит создан: ${message}` : res.message;
        setGitNotice({ ok: res.ok, text: msg });
        addLog(res.ok ? 'info' : 'error', res.message);
        await refreshGitStatus();
        return res.ok;
      } finally {
        endTask('git-commit', ok, msg);
      }
    },
    [addLog, refreshGitStatus, beginTask, endTask]
  );

  const handleRestoreCommitFile = useCallback(
    async (hash: string, relPath: string) => {
      const root = projectRef.current?.rootPath;
      if (!root) return;
      if (
        !window.confirm(
          `Восстановить файл «${relPath}» к состоянию коммита ${hash.slice(0, 7)}?\nТекущие несохранённые изменения в этом файле будут заменены.`
        )
      ) {
        return;
      }
      setGitNotice(null);
      const res = await window.ideApi.gitRestoreFileFromCommit(root, hash, relPath);
      setGitNotice({ ok: res.ok, text: res.message });
      addLog(res.ok ? 'info' : 'error', res.message);
      await refreshGitStatus();
    },
    [addLog, refreshGitStatus]
  );

  const handleOpenWorkingDiff = useCallback(async (file: GitChangedFile) => {
    const root = projectRef.current?.rootPath;
    if (!root) return;
    const mode = file.staged ? 'staged' : 'unstaged';
    const diff = await window.ideApi.gitGetWorkingDiff(root, file.relPath, mode);
    const id = `diff:work:${mode}:${file.relPath}`;
    const shortName = file.relPath.split('/').pop() || file.relPath;
    setTabs((prev) => {
      const exists = prev.find((t) => t.id === id);
      if (exists) return prev.map((t) => (t.id === id ? { ...t, diffPayload: diff } : t));
      return [
        ...prev,
        {
          id,
          kind: 'diff',
          title: `${file.staged ? "Индекс" : "Diff"}: ${shortName}`,
          subtitle: file.relPath,
          filePath: file.absPath,
          content: '',
          savedContent: '',
          diffPayload: diff,
          isLocked: false,
          editUnlocked: true,
          hasBom: false,
        },
      ];
    });
    setActiveTabId(id);
  }, []);

  const handleOpenCommitFileDiff = useCallback(async (hash: string, relPath: string) => {
    const root = projectRef.current?.rootPath;
    if (!root) return;
    const diff = await window.ideApi.gitGetCommitFileDiff(root, hash, relPath);
    const id = `diff:${hash.slice(0, 7)}:${relPath}`;
    const shortName = relPath.split('/').pop() || relPath;
    setTabs((prev) => {
      const exists = prev.find((t) => t.id === id);
      if (exists) return prev.map((t) => (t.id === id ? { ...t, diffPayload: diff } : t));
      return [
        ...prev,
        {
          id,
          kind: 'diff',
          title: `${hash.slice(0, 7)}: ${shortName}`,
          subtitle: relPath,
          filePath: relPath,
          content: '',
          savedContent: '',
          diffPayload: diff,
          isLocked: false,
          editUnlocked: true,
          hasBom: false,
        },
      ];
    });
    setActiveTabId(id);
  }, []);

  const startResizeLeft = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = leftWidth;
    const maxAllowed = Math.min(
      700,
      Math.max(220, window.innerWidth - (rightPanelCollapsed ? 44 : rightWidth) - 420)
    );
    document.body.style.cursor = 'col-resize';
    const onMove = (ev: MouseEvent) => {
      const next = Math.min(maxAllowed, Math.max(200, startW + (ev.clientX - startX)));
      setLeftWidth(next);
    };
    const onUp = (ev: MouseEvent) => {
      document.body.style.cursor = '';
      const finalW = Math.min(maxAllowed, Math.max(200, startW + (ev.clientX - startX)));
      try {
        localStorage.setItem('nexo_bsl_left_w', String(finalW));
      } catch {
        // ignore
      }
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [leftWidth, rightWidth, rightPanelCollapsed]);

  const startResizeRight = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightWidth;
    const maxAllowed = Math.min(760, Math.max(220, window.innerWidth - leftWidth - 420));
    document.body.style.cursor = 'col-resize';
    const onMove = (ev: MouseEvent) => {
      const next = Math.min(maxAllowed, Math.max(220, startW - (ev.clientX - startX)));
      setRightWidth(next);
    };
    const onUp = (ev: MouseEvent) => {
      document.body.style.cursor = '';
      const finalW = Math.min(maxAllowed, Math.max(220, startW - (ev.clientX - startX)));
      try {
        localStorage.setItem('nexo_bsl_right_w', String(finalW));
      } catch {
        // ignore
      }
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [rightWidth, leftWidth]);

  const handleMainConfigAction = useCallback(
    async (action: MainConfigActionKind) => {
      setConfigMenuOpen(false);
      if (!oneCSettings.platformExePath.trim()) {
        addLog('warn', 'Сначала укажите путь к 1cv8.exe и базе в Настройках 1С.');
        setSettingsOpen(true);
        return;
      }
      let dirPath: string | undefined;
      if (action === 'dump-xml') {
        const picked = await window.ideApi.pickDirectory('Выберите папку для выгрузки конфигурации (XML)');
        if (!picked) return;
        dirPath = picked;
      } else if (action === 'load-xml') {
        const picked = await window.ideApi.pickDirectory('Выберите папку с XML-файлами конфигурации');
        if (!picked) return;
        dirPath = picked;
      }

      const labels: Record<MainConfigActionKind, string> = {
        'update-db-cfg': 'Обновление конфигурации БД (F7)...',
        'dump-xml': 'Выгрузка конфигурации в файлы (XML)...',
        'load-xml': 'Загрузка конфигурации из файлов (XML)...',
        'check-config': 'Проверка конфигурации (1cv8)...',
      };
      beginTask(`cfg_${action}`, labels[action]);
      setBottomOpen(true);
      setBottomTab('logs');
      let ok = false;
      let msg = 'Готово';
      try {
        const res = await window.ideApi.runMainConfigAction(oneCSettings, action, dirPath);
        ok = res.ok;
        msg = res.message;
        addLog(res.ok ? 'info' : 'error', res.message + (res.log ? `\n${res.log}` : ''));
        if (res.ok && action === 'dump-xml') {
          if (dirPath) {
            await loadProjectPath(dirPath);
          } else if (project) {
            await loadProjectPath(project.rootPath);
          }
        }
      } finally {
        endTask(`cfg_${action}`, ok, msg);
      }
    },
    [oneCSettings, project, addLog, beginTask, endTask, loadProjectPath]
  );

  useEffect(() => {
    if (!configMenuOpen && !fileMenuOpen && !debugMenuOpen) return;
    const close = () => {
      setConfigMenuOpen(false);
      setFileMenuOpen(false);
      setDebugMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfigMenuOpen(false);
        setFileMenuOpen(false);
        setDebugMenuOpen(false);
      }
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [configMenuOpen, fileMenuOpen, debugMenuOpen]);

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === 'KeyS') {
        const curTab = tabsRef.current.find((t) => t.id === activeTabId);
        if (curTab) {
          e.preventDefault();
          void handleSaveTab(curTab);
        }
        return;
      }
      if (e.key === 'F7' && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        void handleMainConfigAction('update-db-cfg');
      } else if (e.ctrlKey && e.shiftKey && e.code === 'KeyC') {
        e.preventDefault();
        setLeftActivity('tree');
      } else if (e.key === 'F5' && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        if (debugSessionRef.current.status === 'paused') {
          void handleDebugStep('Continue');
        } else if (debugSessionRef.current.status === 'idle' || debugSessionRef.current.status === 'error') {
          void handleStartDebug(true);
        }
      } else if (e.key === 'F5' && e.shiftKey && !e.ctrlKey && !e.altKey) {
        if (debugSessionRef.current.status !== 'idle') {
          e.preventDefault();
          void handleStopDebug();
        }
      } else if (e.key === 'F5' && e.ctrlKey && e.shiftKey && !e.altKey) {
        e.preventDefault();
        void handleRestartDebug();
      } else if (e.key === 'F10' && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        if (debugSessionRef.current.status === 'paused') {
          e.preventDefault();
          void handleDebugStep('Step');
        }
      } else if (e.key === 'F11' && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        if (debugSessionRef.current.status === 'paused') {
          e.preventDefault();
          void handleDebugStep('StepIn');
        }
      } else if (e.key === 'F11' && e.shiftKey && !e.ctrlKey && !e.altKey) {
        if (debugSessionRef.current.status === 'paused') {
          e.preventDefault();
          void handleDebugStep('StepOut');
        }
      } else if (e.key === 'F9' && e.altKey && !e.ctrlKey && !e.shiftKey) {
        e.preventDefault();
        setBreakpointsModalOpen((o) => !o);
      } else if (e.key === 'F9' && e.shiftKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setEvaluateModal({ open: true, expr: '' });
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [
    activeTabId,
    handleMainConfigAction,
    handleSaveTab,
    handleStartDebug,
    handleStopDebug,
    handleRestartDebug,
    handleDebugStep,
  ]);

  const startResizeBottom = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = bottomHeight;
    document.body.style.cursor = 'row-resize';
    const onMove = (ev: MouseEvent) => {
      const next = Math.min(480, Math.max(110, startH - (ev.clientY - startY)));
      setBottomHeight(next);
    };
    const onUp = () => {
      document.body.style.cursor = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [bottomHeight]);

  const listAttr = listEditor && activeTab?.id === listEditor.tabId
    ? activeTab.formModel?.attributes.find(a => a.uid === listEditor.uid) : undefined;
  const list = listAttr?.dynamicList;
  const listLocked = propertyTarget?.source !== 'form' || propertyTarget.readOnly || listAttr?.fromBase;

  if (startupMode !== 'editor') {
    return (
      <div className={`launcher-shell ${themeMode === 'light' ? 'theme-light' : 'theme-dark'}`}>
        {startupMode === 'launcher' && (
          <ProjectPickerModal
            open={true}
            standalone={true}
            hasActiveProject={false}
            recentProjects={recentProjects}
            autoOpenLast={autoOpenLastProject}
            onToggleAutoOpenLast={(next) => {
              setAutoOpenLastProject(next);
              try {
                localStorage.setItem(STARTUP_AUTO_OPEN_KEY, next ? '1' : '0');
              } catch {
                // ignore
              }
            }}
            onPickFolder={() => {
              void (async () => {
                const dir = await window.ideApi.pickProjectFolder();
                if (dir) {
                  await window.ideApi.setWindowMode('editor').catch(() => {});
                  setStartupMode('editor');
                  await loadProjectPath(dir);
                }
              })();
            }}
            onOpenRecent={(projectPath) => {
              void (async () => {
                await window.ideApi.setWindowMode('editor').catch(() => {});
                setStartupMode('editor');
                await loadProjectPath(projectPath);
              })();
            }}
            onRemoveRecent={(projectPath) => {
              setRecentProjects((prev) => {
                const norm = projectPath.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
                const next = prev.filter((x) => x.path.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase() !== norm);
                saveRecentProjects(next);
                return next;
              });
            }}
            onClose={() => {
              void window.ideApi.setWindowMode('editor').catch(() => {});
              setStartupMode('editor');
            }}
          />
        )}
        <WindowResizeGrip />
      </div>
    );
  }

  return (
    <div className={`ide-shell ${themeMode === 'light' ? 'theme-light' : 'theme-dark'}`}>
      {listEditor && list && listAttr && (
        <div className="modal-backdrop list-backdrop" onKeyDown={e => {
          e.stopPropagation();
          if (e.key === 'Escape' && !e.defaultPrevented) {
            setListEditor(listEditor.builder ? { ...listEditor, builder: false } : null);
          }
        }}>
          <div className="modal-card list-dialog" role="dialog" aria-modal="true" aria-label="Динамический список">
            {listEditor.builder ? (
              <QueryBuilderModal open inline mode="query-only" sessionKey={listEditor.uid}
                initialQueryText={listEditor.text} categoriesBySet={categoriesBySet}
                detailsCache={detailsCache} onLoadObjectDetails={handleExpandObject}
                onClose={() => setListEditor({ ...listEditor, builder: false })}
                onConfirm={text => setListEditor({ ...listEditor, text: listLocked ? listEditor.text : text, builder: false })}
              />
            ) : (
              <>
                <div className="modal-header">
                  Динамический список · {listAttr.name}{listLocked ? ' (только чтение)' : ''}
                  <button className="btn-secondary-sm" onClick={() => setListEditor(null)} aria-label="Закрыть">×</button>
                </div>
                <div className="list-tab"><span>Запрос</span></div>
                {list.fields.length > 0 && (
                  <div className="list-fields">
                    <table><thead><tr><th>Поле</th><th>Путь к данным</th></tr></thead>
                      <tbody>{list.fields.map((field, i) => (
                        <tr key={i}><td>{field.field}</td><td>{field.path}</td></tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
                <div className="list-tools">
                  <label htmlFor="dynamic-query">Текст запроса</label>
                  {listEditor.text !== list.query && <span>Поля показаны по сохранённым настройкам списка</span>}
                  <button className="btn-secondary-sm" onClick={() => setListEditor({ ...listEditor, builder: true })}>
                    Конструктор запроса…
                  </button>
                </div>
                <textarea id="dynamic-query" autoFocus spellCheck={false} wrap="off"
                  readOnly={Boolean(listLocked)} value={listEditor.text}
                  placeholder="Произвольный запрос не задан"
                  onChange={e => setListEditor({ ...listEditor, text: e.target.value })} />
                <div className="list-tools">
                  <span>Основная таблица · {list.mainTable || 'Не задана'}</span>
                  <div>
                    {!listLocked && <button className="btn-primary-sm" disabled={!listEditor.text.trim()}
                      onClick={() => {
                        if (propertyTarget?.source === 'form' && listEditor.text !== list.query) {
                          propertyTarget.onUpdateAttr(listAttr.uid, {
                            dynamicList: { ...list, query: listEditor.text, manual: true },
                          });
                        }
                        setListEditor(null);
                      }}>ОК</button>}
                    <button className="btn-secondary-sm" onClick={() => setListEditor(null)}>
                      {listLocked ? 'Закрыть' : 'Отмена'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {branchSwitchPrompt && (
        <div className="modal-backdrop" onClick={() => setBranchSwitchPrompt(null)}>
          <div className="settings-modal" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="settings-head">
              <span>Незафиксированные изменения перед переключением ветки</span>
            </div>
            <div className="settings-body" style={{ gap: 10 }}>
              <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.45 }}>
                На ветке <strong>{branchSwitchPrompt.currentBranch}</strong> есть изменённые файлы (
                {branchSwitchPrompt.changedCount}). Выберите действие перед переходом на{' '}
                <strong>{branchSwitchPrompt.targetBranch}</strong>:
              </p>
              <div className="settings-row">
                <label>Имя Stash (если оставить пустым — имя ветки + дата и время)</label>
                <input
                  type="text"
                  autoFocus
                  value={branchSwitchPrompt.stashName}
                  onChange={(e) =>
                    setBranchSwitchPrompt((prev) => (prev ? { ...prev, stashName: e.target.value } : null))
                  }
                  placeholder={`${branchSwitchPrompt.currentBranch} (текущая дата и время)`}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <button
                  type="button"
                  className="btn-primary-sm"
                  style={{ justifyContent: 'center', padding: '7px 12px' }}
                  onClick={() => {
                    const p = branchSwitchPrompt;
                    setBranchSwitchPrompt(null);
                    void executeBranchSwitch(p.targetBranch, false, 'stash', p.stashName);
                  }}
                >
                  Положить в Stash и переключиться
                </button>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  style={{ justifyContent: 'center', padding: '7px 12px' }}
                  onClick={() => {
                    const p = branchSwitchPrompt;
                    setBranchSwitchPrompt(null);
                    void executeBranchSwitch(p.targetBranch, false, 'discard');
                  }}
                >
                  Сбросить изменения и переключиться
                </button>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  style={{ justifyContent: 'center', padding: '7px 12px' }}
                  onClick={() => {
                    const p = branchSwitchPrompt;
                    setBranchSwitchPrompt(null);
                    void executeBranchSwitch(p.targetBranch, false, 'none');
                  }}
                >
                  Переключиться без сброса (оставить правки)
                </button>
              </div>
            </div>
            <div className="settings-foot">
              <button type="button" className="btn-secondary-sm" onClick={() => setBranchSwitchPrompt(null)}>
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="top-menubar">
        <img src="./icon.png" alt="Nexo BSL" className="app-logo-img" title="Nexo BSL" />
        <div className="menu-items">
          <div className="menu-dropdown-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              className={fileMenuOpen ? 'active' : ''}
              onClick={() => {
                setConfigMenuOpen(false);
                setFileMenuOpen((o) => !o);
              }}
            >
              Файл
            </button>
            {fileMenuOpen && (
              <div className="onec-ctx-menu onec-ctx-drop cfg-top-menu">
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    setFileMenuOpen(false);
                    setProjectPickerOpen(true);
                  }}
                >
                  <FolderOpen size={13} />
                  <span>Выбрать проект...</span>
                </div>
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    setFileMenuOpen(false);
                    void handlePickProject();
                  }}
                >
                  <FolderOpen size={13} color="#2563eb" />
                  <span>Открыть папку проекта...</span>
                </div>
                <div
                  className={`onec-ctx-item ${busyTask ? 'disabled' : ''}`}
                  onClick={() => {
                    if (busyTask) return;
                    setFileMenuOpen(false);
                    void handleOpenExternalEpfErf();
                  }}
                >
                  <FileUp size={13} color="#2563eb" />
                  <span>Открыть обработку / отчёт (.epf / .erf)...</span>
                </div>
                {(project?.sourceSets.filter((s) => s.type === 'EXTERNAL') ?? []).map((extSs) => (
                  <div
                    key={extSs.name}
                    className={`onec-ctx-item ${busyTask ? 'disabled' : ''}`}
                    onClick={() => {
                      if (busyTask) return;
                      setFileMenuOpen(false);
                      void handlePackExternalEpfErf(extSs);
                    }}
                  >
                    <FileDown size={13} color="#16a34a" />
                    <span>
                      Собрать «{extSs.configName}» ({extSs.externalKind === 'erf' ? '.erf' : '.epf'})...
                    </span>
                  </div>
                ))}
                <div
                  className={`onec-ctx-item ${!project || indexing ? 'disabled' : ''}`}
                  onClick={() => {
                    if (!project || indexing) return;
                    setFileMenuOpen(false);
                    void loadProjectPath(project.rootPath);
                  }}
                >
                  <RefreshCw size={13} />
                  <span>Обновить (переиндексировать) проект</span>
                </div>
                <div className="onec-ctx-sep" />
                <div
                  className={`onec-ctx-item ${!activeTab || !isTabDirty(activeTab) ? 'disabled' : ''}`}
                  onClick={() => {
                    if (!activeTab || !isTabDirty(activeTab)) return;
                    setFileMenuOpen(false);
                    void handleSaveTab(activeTab);
                  }}
                >
                  <Save size={13} />
                  <span>Сохранить</span>
                  <span className="onec-ctx-key">Ctrl+S</span>
                </div>
                <div className="onec-ctx-sep" />
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    setFileMenuOpen(false);
                    window.ideApi.openLogsFolder().catch(() => {});
                  }}
                >
                  <Terminal size={13} />
                  <span>Открыть папку логов</span>
                </div>
              </div>
            )}
          </div>
          <button onClick={() => activeTab && handleSaveTab(activeTab)}>Сохранить</button>
          <div className="menu-dropdown-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              className={configMenuOpen ? 'active' : ''}
              onClick={() => {
                setFileMenuOpen(false);
                setConfigMenuOpen((o) => !o);
              }}
            >
              Конфигурация
            </button>
            {configMenuOpen && (
              <div className="onec-ctx-menu onec-ctx-drop cfg-top-menu">
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    setConfigMenuOpen(false);
                    handlePickProject();
                  }}
                >
                  <FolderOpen size={13} />
                  <span>Открыть конфигурацию...</span>
                </div>
                <div
                  className={`onec-ctx-item ${!project ? 'disabled' : ''}`}
                  onClick={() => {
                    if (!project) return;
                    setConfigMenuOpen(false);
                    loadProjectPath(project.rootPath);
                  }}
                >
                  <RefreshCw size={13} />
                  <span>Обновить дерево конфигурации</span>
                </div>
                <div
                  className={`onec-ctx-item ${busyTask ? 'disabled' : ''}`}
                  onClick={() => !busyTask && handleMainConfigAction('update-db-cfg')}
                >
                  <Database size={13} color="#3574f0" />
                  <span>Обновить конфигурацию базы данных</span>
                  <span className="onec-ctx-key">F7</span>
                </div>
                <div className="onec-ctx-sep" />
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    setConfigMenuOpen(false);
                    openExtensionsTab();
                  }}
                >
                  <Puzzle size={13} color="#ca8a04" />
                  <span>Расширения конфигурации</span>
                </div>
                <div className="onec-ctx-sep" />
                <div
                  className={`onec-ctx-item ${busyTask ? 'disabled' : ''}`}
                  onClick={() => !busyTask && handleMainConfigAction('dump-xml')}
                >
                  <FolderDown size={13} />
                  <span>Выгрузить конфигурацию из базы 1С в XML</span>
                </div>
                <div
                  className={`onec-ctx-item ${busyTask ? 'disabled' : ''}`}
                  onClick={() => !busyTask && handleMainConfigAction('load-xml')}
                >
                  <FolderUp size={13} />
                  <span>Загрузить конфигурацию из XML в базу 1С</span>
                </div>
                <div
                  className={`onec-ctx-item ${busyTask || !project ? 'disabled' : ''}`}
                  onClick={() => {
                    if (busyTask || !project) return;
                    setConfigMenuOpen(false);
                    void handlePartialLoadChangedFiles();
                  }}
                >
                  <FolderUp size={13} color="#16a34a" />
                  <span>Загрузить изменённые файлы в базу (-listFile)...</span>
                </div>
                <div className="onec-ctx-sep" />
                <div
                  className={`onec-ctx-item ${busyTask ? 'disabled' : ''}`}
                  onClick={() => {
                    if (busyTask) return;
                    setConfigMenuOpen(false);
                    handleSyntaxCheckCurrent();
                  }}
                >
                  <CheckCircle2 size={13} color="#16a34a" />
                  <span>Проверить текущий модуль (BSL)</span>
                </div>
                <div
                  className={`onec-ctx-item ${busyTask ? 'disabled' : ''}`}
                  onClick={() => {
                    if (busyTask) return;
                    setConfigMenuOpen(false);
                    handleSyntaxCheckAll();
                  }}
                >
                  <CheckCircle2 size={13} color="#3b82f6" />
                  <span>Проверить все модули (BSL)</span>
                </div>
                <div
                  className={`onec-ctx-item ${busyTask ? 'disabled' : ''}`}
                  onClick={() => !busyTask && handleMainConfigAction('check-config')}
                >
                  <ShieldAlert size={13} color="#ca8a04" />
                  <span>Проверка конфигурации (1cv8)...</span>
                </div>
                <div className="onec-ctx-sep" />
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    setConfigMenuOpen(false);
                    setQuickSearchOpen(true);
                  }}
                >
                  <Search size={13} />
                  <span>Найти объект метаданных...</span>
                  <span className="onec-ctx-key">Ctrl+P</span>
                </div>
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    setConfigMenuOpen(false);
                    setSymbolSearchOpen(true);
                  }}
                >
                  <Code2 size={13} />
                  <span>Найти метод (процедуру/функцию)...</span>
                  <span className="onec-ctx-key">Ctrl+T</span>
                </div>
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    setConfigMenuOpen(false);
                    setLeftActivity('tree');
                  }}
                >
                  <LayoutTemplate size={13} />
                  <span>Окно конфигурации</span>
                  <span className="onec-ctx-key">Ctrl+Shift+C</span>
                </div>
              </div>
            )}
          </div>
          <div className="menu-dropdown-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              className={debugMenuOpen ? 'active' : ''}
              onClick={() => {
                setFileMenuOpen(false);
                setConfigMenuOpen(false);
                setDebugMenuOpen((o) => !o);
              }}
            >
              Отладка
            </button>
            {debugMenuOpen && (() => {
              const isActive = debugSession.status === 'running' || debugSession.status === 'paused';
              const isPaused = debugSession.status === 'paused';
              const curBsl = getTabBslFilePath(activeTab);
              const anyBpEnabled = breakpoints.some((b) => b.enabled);
              return (
                <div className="onec-ctx-menu onec-ctx-drop cfg-top-menu">
                  <div
                    className="onec-ctx-item"
                    onClick={() => {
                      setDebugMenuOpen(false);
                      if (isPaused) void handleDebugStep('Continue');
                      else void handleStartDebug(true);
                    }}
                  >
                    <Play size={13} color="#16a34a" />
                    <span>{isPaused ? 'Продолжить отладку' : 'Начать отладку'}</span>
                    <span className="onec-ctx-key">F5</span>
                  </div>
                  <div
                    className="onec-ctx-item"
                    onClick={() => {
                      setDebugMenuOpen(false);
                      void handleStartDebug(false);
                    }}
                  >
                    <Link2 size={13} />
                    <span>Подключиться к серверу отладки</span>
                  </div>
                  <div
                    className={`onec-ctx-item ${!isActive ? 'disabled' : ''}`}
                    onClick={() => {
                      if (!isActive) return;
                      setDebugMenuOpen(false);
                      void handleRestartDebug();
                    }}
                  >
                    <RotateCw size={13} />
                    <span>Перезапустить отладку</span>
                    <span className="onec-ctx-key">Ctrl+Shift+F5</span>
                  </div>
                  <div
                    className={`onec-ctx-item ${!isActive ? 'disabled' : ''}`}
                    onClick={() => {
                      if (!isActive) return;
                      setDebugMenuOpen(false);
                      void handleStopDebug();
                    }}
                  >
                    <Square size={12} color="#dc2626" />
                    <span>Завершить отладку</span>
                    <span className="onec-ctx-key">Shift+F5</span>
                  </div>
                  <div
                    className={`onec-ctx-item ${debugSession.status !== 'running' ? 'disabled' : ''}`}
                    onClick={() => {
                      if (debugSession.status !== 'running') return;
                      setDebugMenuOpen(false);
                      void handleDebugPause();
                    }}
                  >
                    <Pause size={13} />
                    <span>Остановить (Пауза)</span>
                  </div>
                  <div
                    className="onec-ctx-item"
                    onClick={() => {
                      setDebugMenuOpen(false);
                      void window.ideApi.debugSetBreakOnError({
                        ...debugSession.breakOnError,
                        stopOnErrors: !debugSession.breakOnError.stopOnErrors,
                      });
                    }}
                  >
                    <AlertOctagon size={13} color={debugSession.breakOnError.stopOnErrors ? '#eab308' : undefined} />
                    <span>
                      Остановка по ошибке {debugSession.breakOnError.stopOnErrors ? '(ВКЛ)' : '(ВЫКЛ)'}
                    </span>
                  </div>
                  <div className="onec-ctx-sep" />
                  <div
                    className={`onec-ctx-item ${!isPaused ? 'disabled' : ''}`}
                    onClick={() => {
                      if (!isPaused) return;
                      setDebugMenuOpen(false);
                      void handleDebugStep('StepIn');
                    }}
                  >
                    <ArrowDownToLine size={13} />
                    <span>Шагнуть в</span>
                    <span className="onec-ctx-key">F11</span>
                  </div>
                  <div
                    className={`onec-ctx-item ${!isPaused ? 'disabled' : ''}`}
                    onClick={() => {
                      if (!isPaused) return;
                      setDebugMenuOpen(false);
                      void handleDebugStep('Step');
                    }}
                  >
                    <CornerDownRight size={13} />
                    <span>Шагнуть через</span>
                    <span className="onec-ctx-key">F10</span>
                  </div>
                  <div
                    className={`onec-ctx-item ${!isPaused ? 'disabled' : ''}`}
                    onClick={() => {
                      if (!isPaused) return;
                      setDebugMenuOpen(false);
                      void handleDebugStep('StepOut');
                    }}
                  >
                    <ArrowUpFromLine size={13} />
                    <span>Шагнуть из</span>
                    <span className="onec-ctx-key">Shift+F11</span>
                  </div>
                  <div
                    className={`onec-ctx-item ${!isPaused || !curBsl ? 'disabled' : ''}`}
                    onClick={() => {
                      if (!isPaused || !curBsl) return;
                      setDebugMenuOpen(false);
                      void window.ideApi.debugRunToCursor(
                        curBsl,
                        cursorPos.line,
                        debugSession.activeTargetId ?? undefined
                      );
                    }}
                  >
                    <span>Идти до курсора</span>
                    <span className="onec-ctx-key">Shift+F10</span>
                  </div>
                  <div
                    className={`onec-ctx-item ${!activeDebugFrame?.filePath ? 'disabled' : ''}`}
                    onClick={() => {
                      if (!activeDebugFrame?.filePath) return;
                      setDebugMenuOpen(false);
                      void navigateToModule(
                        activeDebugFrame.filePath,
                        activeDebugFrame.line,
                        activeDebugFrame.moduleName
                      );
                    }}
                  >
                    <span>Показать текущую строку</span>
                  </div>
                  <div className="onec-ctx-sep" />
                  <div
                    className={`onec-ctx-item ${!curBsl ? 'disabled' : ''}`}
                    onClick={() => {
                      if (!curBsl || !activeTab) return;
                      setDebugMenuOpen(false);
                      const lineText = activeTab.content.split(/\r?\n/)[cursorPos.line - 1]?.trim();
                      toggleBreakpointAt(curBsl, activeTab.title, cursorPos.line, lineText);
                    }}
                  >
                    <span>Точка останова</span>
                    <span className="onec-ctx-key">F9</span>
                  </div>
                  <div
                    className={`onec-ctx-item ${!curBsl ? 'disabled' : ''}`}
                    onClick={() => {
                      if (!curBsl || !activeTab) return;
                      setDebugMenuOpen(false);
                      const lineText = activeTab.content.split(/\r?\n/)[cursorPos.line - 1]?.trim();
                      openEditBreakpointAt(curBsl, activeTab.title, cursorPos.line, lineText);
                    }}
                  >
                    <span>Точка останова с условием...</span>
                    <span className="onec-ctx-key">Ctrl+F9</span>
                  </div>
                  <div
                    className={`onec-ctx-item ${!curBsl ? 'disabled' : ''}`}
                    onClick={() => {
                      if (!curBsl) return;
                      setDebugMenuOpen(false);
                      toggleBreakpointEnabledAt(curBsl, cursorPos.line);
                    }}
                  >
                    <span>Включить/отключить точку останова</span>
                    <span className="onec-ctx-key">Ctrl+Shift+F9</span>
                  </div>
                  <div
                    className="onec-ctx-item"
                    onClick={() => {
                      setDebugMenuOpen(false);
                      setBreakpointsModalOpen(true);
                    }}
                  >
                    <ListChecks size={13} />
                    <span>Список точек останова ({breakpoints.length})...</span>
                    <span className="onec-ctx-key">Alt+F9</span>
                  </div>
                  <div
                    className={`onec-ctx-item ${breakpoints.length === 0 ? 'disabled' : ''}`}
                    onClick={() => {
                      if (breakpoints.length === 0) return;
                      setDebugMenuOpen(false);
                      toggleBreakpointsEnabledMany(
                        breakpoints.map((b) => b.id),
                        !anyBpEnabled
                      );
                    }}
                  >
                    <EyeOff size={13} />
                    <span>{anyBpEnabled ? 'Отключить все точки останова' : 'Включить все точки останова'}</span>
                  </div>
                  <div
                    className={`onec-ctx-item ${breakpoints.length === 0 ? 'disabled' : ''}`}
                    onClick={() => {
                      if (breakpoints.length === 0) return;
                      setDebugMenuOpen(false);
                      removeBreakpointsMany(breakpoints.map((b) => b.id));
                    }}
                  >
                    <Trash2 size={13} color="#dc2626" />
                    <span>Удалить все точки останова</span>
                  </div>
                  <div className="onec-ctx-sep" />
                  <div
                    className="onec-ctx-item"
                    onClick={() => {
                      setDebugMenuOpen(false);
                      setEvaluateModal({ open: true, expr: '' });
                    }}
                  >
                    <Calculator size={13} />
                    <span>Вычислить выражение...</span>
                    <span className="onec-ctx-key">Shift+F9</span>
                  </div>
                  <div
                    className="onec-ctx-item"
                    onClick={() => {
                      setDebugMenuOpen(false);
                      setLeftActivity('debug');
                    }}
                  >
                    <Bug size={13} />
                    <span>Панель отладки (Переменные / Табло / Стек)</span>
                  </div>
                  <div
                    className="onec-ctx-item"
                    onClick={() => {
                      setDebugMenuOpen(false);
                      setDebugSettingsOpen(true);
                    }}
                  >
                    <Settings size={13} />
                    <span>Настройки отладки...</span>
                  </div>
                </div>
              );
            })()}
          </div>
          <button onClick={() => setSettingsOpen(true)}>Настройки 1С</button>
          <button onClick={() => setBottomOpen((o) => !o)}>Окна</button>
          <button onClick={openReleasesTab}>Обновления</button>
        </div>
        <div className="top-title-center">
          {project?.sourceSets[0]?.configSynonym ? `${project.sourceSets[0].configSynonym} — Nexo BSL` : 'Nexo BSL'}
        </div>
      </div>

      <div className="top-toolbar">
        <div className="toolbar-left">
          <button className="tb-btn" onClick={handlePickProject} data-tip="Открыть проект" aria-label="Открыть проект">
            <FolderOpen size={15} strokeWidth={1.75} />
          </button>
          <button
            className="tb-btn"
            disabled={!activeTab || !isTabDirty(activeTab)}
            onClick={() => activeTab && handleSaveTab(activeTab)}
            data-tip="Сохранить (Ctrl+S)"
            aria-label="Сохранить"
          >
            <Save size={15} strokeWidth={1.75} />
          </button>
          <button
            className="tb-btn"
            disabled={!project || indexing}
            onClick={() => project && loadProjectPath(project.rootPath)}
            data-tip="Обновить дерево"
            aria-label="Обновить дерево"
          >
            <RefreshCw size={15} strokeWidth={1.75} className={indexing ? 'spin' : ''} />
          </button>

          <div className="tb-gap" />

          <button
            className="tb-btn tb-run"
            disabled={Boolean(busyTask)}
            onClick={() => handleLaunchOneC('enterprise')}
            data-tip="Запустить 1С:Предприятие"
            aria-label="Запустить 1С:Предприятие"
          >
            <Play size={15} strokeWidth={2} className="ij-run-icon" />
          </button>
          <button
            className={`tb-btn tb-debug ${debugSession.status === 'running' || debugSession.status === 'paused' ? 'active-debug' : ''}`}
            disabled={Boolean(busyTask)}
            onClick={() => {
              if (debugSession.status === 'paused') {
                void handleDebugStep('Continue');
              } else if (debugSession.status === 'running') {
                setLeftActivity('debug');
              } else {
                void handleStartDebug(true);
              }
            }}
            data-tip={
              debugSession.status === 'paused'
                ? 'Продолжить отладку (F5)'
                : debugSession.status === 'running'
                  ? 'Открыть панель отладки'
                  : 'Начать отладку (F5)'
            }
            aria-label="Отладка"
          >
            <Bug size={15} strokeWidth={1.85} className="ij-debug-icon" />
          </button>
          <button
            className="tb-btn"
            disabled={Boolean(busyTask)}
            onClick={handleSyntaxCheckCurrent}
            data-tip="Проверить синтаксис текущего модуля BSL"
            aria-label="Проверить синтаксис текущего модуля"
          >
            <CheckCircle2 size={15} strokeWidth={1.75} className="ij-check-icon" />
          </button>

          <div className="tb-gap" />

          <button
            className="tb-btn"
            disabled={
              !(
                propHistory.past.length > 0 ||
                treeXmlHistory.past.length > 0 ||
                (activeTab?.kind === 'form' &&
                  (formSubViews[activeTab.id] ?? 'design') === 'design' &&
                  Boolean(formHistory[activeTab.id]?.past.length)) ||
                (activeTab?.kind === 'metadata' && Boolean(metaHistory[activeTab.id]?.past.length)) ||
                (activeTab && (activeTab.kind === 'bsl' || activeTab.kind === 'text' || (activeTab.kind === 'form' && (formSubViews[activeTab.id] ?? 'design') === 'module')))
              )
            }
            onClick={() => void handleGlobalUndo()}
            data-tip="Отменить (Ctrl+Z)"
            aria-label="Отменить"
          >
            <Undo2 size={15} strokeWidth={1.75} />
          </button>
          <button
            className="tb-btn"
            disabled={
              !(
                propHistory.future.length > 0 ||
                treeXmlHistory.future.length > 0 ||
                (activeTab?.kind === 'form' &&
                  (formSubViews[activeTab.id] ?? 'design') === 'design' &&
                  Boolean(formHistory[activeTab.id]?.future.length)) ||
                (activeTab?.kind === 'metadata' && Boolean(metaHistory[activeTab.id]?.future.length)) ||
                (activeTab && (activeTab.kind === 'bsl' || activeTab.kind === 'text' || (activeTab.kind === 'form' && (formSubViews[activeTab.id] ?? 'design') === 'module')))
              )
            }
            onClick={() => void handleGlobalRedo()}
            data-tip="Повторить (Ctrl+Y)"
            aria-label="Повторить"
          >
            <Redo2 size={15} strokeWidth={1.75} />
          </button>
        </div>

        <button className="global-search-trigger" title="Найти объект по имени или синониму (Ctrl+P)" onClick={() => setQuickSearchOpen(true)}>
          <Search size={13} strokeWidth={1.8} />
          <span>Найти объект по имени или синониму</span>
          <kbd>Ctrl+P</kbd>
        </button>
        <button
          className="global-search-trigger compact"
          onClick={() => setSymbolSearchOpen(true)}
          title="Поиск процедур и функций по всему проекту (Ctrl+T)"
        >
          <Code2 size={13} strokeWidth={1.8} />
          <span>Методы</span>
          <kbd>Ctrl+T</kbd>
        </button>

        <div className="toolbar-right">
          <button
            className="tb-btn tip-right"
            onClick={() => setSettingsOpen(true)}
            data-tip="Настройки 1С"
            aria-label="Настройки 1С"
          >
            <Settings size={15} strokeWidth={1.75} />
          </button>
          <button
            className="tb-btn tip-right"
            onClick={() => setThemeMode((t) => (t === 'dark' ? 'light' : 'dark'))}
            data-tip={themeMode === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            aria-label="Переключить тему"
          >
            {themeMode === 'dark' ? <Sun size={15} strokeWidth={1.75} /> : <Moon size={15} strokeWidth={1.75} />}
          </button>
        </div>
      </div>

      <div className="ide-main">
        <div className="activity-bar">
          <button
            className={`act-btn ${leftActivity === 'tree' && activeTab?.kind !== 'extensions' ? 'active' : ''}`}
            onClick={() => setLeftActivity('tree')}
            data-tip="Дерево конфигурации"
            aria-label="Дерево конфигурации"
          >
            <LayoutTemplate size={17} strokeWidth={1.8} />
          </button>
          <button
            className={`act-btn ${leftActivity === 'codeSearch' ? 'active' : ''}`}
            onClick={() => setLeftActivity('codeSearch')}
            data-tip="Поиск по коду BSL"
            aria-label="Поиск по коду BSL"
          >
            <Search size={17} strokeWidth={1.8} />
          </button>
          <button
            className={`act-btn ${leftActivity === 'git' ? 'active' : ''}`}
            onClick={() => {
              setLeftActivity('git');
              refreshGitStatus();
            }}
            data-tip="Git — изменения и история"
            aria-label="Git"
          >
            <GitBranch size={17} strokeWidth={1.8} />
            {((gitStatus?.changes.length ?? 0) > 0 || agentChanges.length > 0) && (
              <span className="act-badge">
                {agentChanges.length > 0 ? agentChanges.length : gitStatus!.changes.length}
              </span>
            )}
          </button>
          <button
            className={`act-btn ${leftActivity === 'debug' ? 'active' : ''}`}
            onClick={() => setLeftActivity('debug')}
            data-tip="Отладка и точки останова"
            aria-label="Отладка"
          >
            <Bug size={17} strokeWidth={1.8} />
            {(debugSession.status === 'running' || debugSession.status === 'paused') ? (
              <span
                className={`act-debug-dot ${debugSession.status === 'paused' ? 'amber' : 'green'}`}
              />
            ) : breakpoints.length > 0 ? (
              <span className="act-badge">{breakpoints.length}</span>
            ) : null}
          </button>
          <button
            className={`act-btn ${activeTab?.kind === 'extensions' ? 'active' : ''}`}
            onClick={openExtensionsTab}
            data-tip="Расширения конфигурации"
            aria-label="Расширения конфигурации"
          >
            <Puzzle size={17} strokeWidth={1.8} />
          </button>

          <div className="act-bar-bottom">
            <button
              className="act-account-btn"
              onClick={() => {
                setSettingsInitialSection('gitAccount');
                setSettingsOpen(true);
              }}
              data-tip={
                gitAccount?.userName || gitAccount?.login
                  ? `Аккаунт Git: ${gitAccount.userName || gitAccount.login}${
                      gitAccount.userEmail ? ` (${gitAccount.userEmail})` : ''
                    }`
                  : 'Войти в аккаунт Git'
              }
              aria-label="Аккаунт Git"
            >
              <span
                className={`act-account-avatar ${
                  gitAccount?.avatarUrl ? 'has-img' : gitAccount?.authenticated ? 'is-auth' : ''
                }`}
              >
                {gitAccount?.avatarUrl ? (
                  <img src={gitAccount.avatarUrl} alt="" />
                ) : getAccountInitials(gitAccount?.userName, gitAccount?.login) ? (
                  <span>{getAccountInitials(gitAccount?.userName, gitAccount?.login)}</span>
                ) : (
                  <User size={15} strokeWidth={1.8} />
                )}
              </span>
              {gitAccount?.authenticated && <span className="act-account-dot" />}
            </button>
          </div>
        </div>

        <div className="left-sidebar" style={{ width: leftWidth }}>
          {leftActivity === 'tree' ? (
            <ConfigurationTree
              reveal={treeRequest}
              project={project}
              categoriesBySet={categoriesBySet}
              detailsCache={detailsCache}
              loadingObjectIds={loadingObjectIds}
              onExpandObject={handleExpandObject}
              onSelectMetadataObject={handleSelectMetadataObject}
              onSelectMetadataForm={handleSelectMetadataForm}
              onSelectMetadataAttr={(attr) => {
                setSelectedMetaObj(null);
                setSelectedMetaTs(null);
                setSelectedMetaForm(null);
                setSelectedMetaAttr(attr);
                setSavedMetaAttrJson(JSON.stringify(attr));
                setRightTab('properties');
                toggleRightPanel(false);
              }}
              onOpenBslFile={(fp, t, sub, locked) => openBslFile(fp, t, sub, locked)}
              onOpenForm={(fxml, mod, t, sub, locked) => openFormTab(fxml, mod, t, sub, locked)}
              onOpenTextFile={openTextFile}
              onOpenExtensionsPanel={openExtensionsTab}
              onCreateMetadataObject={handleCreateMetadataObject}
              onOpenMetadataEditor={handleOpenMetadataEditor}
              onOpenObjectModule={handleOpenObjectModuleFromTree}
              onOpenObjectDefaultForm={handleOpenObjectDefaultForm}
              onSearchObjectReferences={handleSearchObjectReferences}
              onDeleteMetadataObject={handleDeleteMetadataObject}
              onDeleteMetadataChildFromTree={handleDeleteMetadataChildFromTree}
              onAddMetadataChildToObj={handleAddMetadataChildToObj}
              extensions={extensionsList}
              onBorrowObjectToExtension={handleBorrowObjectToExtension}
              onRemoveSourceSetFromTree={handleRemoveExtensionFromTree}
              onPackExternalEpfErf={handlePackExternalEpfErf}
              changedFiles={treeChangedFiles}
              onRefreshGit={refreshGitStatus}
              onRunSourceSetExtAction={(ss, action, forcePickDir) => {
                handleRunExtensionAction(
                  {
                    id: ss.absPath,
                    name: ss.configName || ss.name,
                    synonym: ss.configSynonym,
                    version: ss.version,
                    purpose: 'Дополнение',
                    namePrefix: '',
                    xmlPath: ss.absPath,
                    relPath: ss.path,
                    inDatabase: false,
                    active: true,
                    safeMode: false,
                    unsafeActionProtection: false,
                    scope: 'Информационная база',
                  },
                  action,
                  forcePickDir
                );
              }}
            />
          ) : leftActivity === 'git' ? (
            <GitPanel
              rootPath={project?.rootPath ?? null}
              status={gitStatus}
              loading={gitLoading}
              switchingBranch={switchingBranch}
              remoteBusy={gitRemoteBusy}
              notice={gitNotice}
              agentChanges={agentChanges}
              onRefresh={refreshGitStatus}
              onBranch={handleBranch}
              onInitRepo={handleGitInit}
              onStageFile={handleGitStage}
              onUnstageFile={handleGitUnstage}
              onDiscardFile={handleGitDiscard}
              onDiscardAll={handleGitDiscardAll}
              onStashPush={handleGitStashPush}
              onStashApply={handleGitStashApply}
              onStashDrop={handleGitStashDrop}
              onFetch={handleGitFetch}
              onPull={handleGitPull}
              onPush={handleGitPush}
              onSetRemote={handleGitSetRemote}
              onSaveCredentials={handleGitSaveCredentials}
              onEraseCredentials={handleGitEraseCredentials}
              onOpenConsole={handleOpenGitConsole}
              onPartialLoadToDb={() => void handlePartialLoadChangedFiles()}
              onCommit={handleGitCommit}
              onOpenWorkingDiff={handleOpenWorkingDiff}
              onEditFile={file => {
                const obj = objectForFile(file.absPath);
                const name = file.relPath.split(/[\\/]/).pop() || file.relPath;
                if (obj) revealObject(obj, file.absPath);
                if (/\.bsl$/i.test(name)) {
                  void navigateToModule(file.absPath, 1, obj?.name || name);
                } else {
                  void openTextFile(file.absPath, name, obj?.isLocked);
                }
              }}
              onOpenCommitFileDiff={handleOpenCommitFileDiff}
              onRestoreCommitFile={handleRestoreCommitFile}
              onOpenAgentDiff={handleOpenAgentDiff}
              onOpenAgentFile={(ch) => {
                if (ch.filePath.toLowerCase().endsWith('.bsl')) {
                  void openBslFile(ch.filePath, ch.title, ch.relPath, false);
                } else {
                  void openTextFile(ch.filePath, ch.title);
                }
              }}
              onAcceptAgentChange={handleAcceptAgentChange}
              onRevertAgentChange={(fp) => void handleRevertAgentChange(fp)}
              onAcceptAllAgentChanges={handleAcceptAllAgentChanges}
              onRevertAllAgentChanges={() => void handleRevertAllAgentChanges()}
            />
          ) : leftActivity === 'debug' ? (
            <DebugSidebar
              session={debugSession}
              breakpoints={breakpoints}
              localVariables={localVariables}
              localsLoading={localsLoading}
              watches={watches}
              onStartDebug={(launch) => void handleStartDebug(launch)}
              onStopDebug={() => void handleStopDebug()}
              onOpenSettings={() => setDebugSettingsOpen(true)}
              onOpenBreakpointsModal={() => setBreakpointsModalOpen(true)}
              onOpenEvaluateModal={(expr) => setEvaluateModal({ open: true, expr: expr || '' })}
              onToggleBreakOnError={(next: DebugBreakOnErrorSettings) =>
                void window.ideApi.debugSetBreakOnError(next)
              }
              onRefreshLocals={() => void refreshLocalVariables()}
              onAddWatch={handleAddWatch}
              onRemoveWatch={handleRemoveWatch}
              onClearWatches={handleClearWatches}
              onRefreshWatches={() => void refreshWatches()}
              onSelectStackFrame={(tid, frame) => void handleSelectStackFrame(tid, frame)}
              onAttachTarget={(tid, att) => void window.ideApi.debugAttachTarget(tid, att)}
              onTerminateTarget={(tid) => void window.ideApi.debugTerminateTarget(tid)}
              onJumpToBreakpoint={(bp) => void handleJumpToBreakpoint(bp)}
              onToggleBreakpointEnabled={(id) => {
                const bp = breakpoints.find((b) => b.id === id);
                if (bp) toggleBreakpointsEnabledMany([id], !bp.enabled);
              }}
              onEditBreakpoint={(bp) => setEditingBreakpoint(bp)}
              onRemoveBreakpoint={(id) => removeBreakpointsMany([id])}
              onToggleModuleBreakpoints={toggleModuleBreakpoints}
              onRemoveModuleBreakpoints={removeModuleBreakpoints}
              onToggleAllBreakpoints={(enable) =>
                toggleBreakpointsEnabledMany(
                  breakpoints.map((b) => b.id),
                  enable
                )
              }
              onRemoveAllBreakpoints={() => removeBreakpointsMany(breakpoints.map((b) => b.id))}
            />
          ) : (
            <div className="sidebar-column">
              <div className="sidebar-header">
                <span>ПОИСК ПО КОДУ</span>
              </div>
              <form className="code-search-form" onSubmit={handleCodeSearch}>
                <input
                  type="text"
                  value={codeQuery}
                  onChange={(e) => setCodeQuery(e.target.value)}
                  placeholder="Строка в BSL модулях..."
                />
                <button type="submit" className="btn-primary-sm" disabled={searchingCode}>
                  {searchingCode ? '...' : 'Найти'}
                </button>
              </form>
              <div className="tree-scroll">
                {codeResults.map((m, idx) => (
                  <div
                    key={`${m.filePath}_${m.line}_${idx}`}
                    className="code-match-item"
                    onClick={() =>
                      navigateToModule(m.filePath, m.line)
                    }
                  >
                    <div className="code-match-file">
                      {m.relativePath} <span className="struct-line">:{m.line}</span>
                    </div>
                    <div className="code-match-preview">{m.preview}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div
          className="panel-resizer-v"
          onMouseDown={startResizeLeft}
          title="Потяните, чтобы изменить ширину панели"
        />

        <div className="center-area">
          <div className={`editor-stage ${splitTab ? 'is-split' : ''}`} ref={editorStageRef}>
            <DebugToolbar
              session={debugSession}
              onContinue={() => void handleDebugStep('Continue')}
              onPause={() => void handleDebugPause()}
              onStepOver={() => void handleDebugStep('Step')}
              onStepInto={() => void handleDebugStep('StepIn')}
              onStepOut={() => void handleDebugStep('StepOut')}
              onRestart={() => void handleRestartDebug()}
              onStop={() => void handleStopDebug()}
              onEvaluate={() => setEvaluateModal({ open: true, expr: '' })}
            />
            <div
              className="editor-pane-primary"
              style={splitTab ? { width: `${splitRatio * 100}%`, flex: 'none' } : { flex: 1 }}
              onDragOver={(e) => {
                if (!dragTabInfo) return;
                e.preventDefault();
                if (!splitTab && dragTabInfo.fromPane === 'left') {
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (e.clientX > rect.left + rect.width * 0.62) {
                    setDragDropZone('right-edge');
                  } else {
                    setDragDropZone('none');
                  }
                } else if (dragTabInfo.fromPane === 'right') {
                  setDragDropZone('left-bar');
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setDragDropZone('none');
                }
              }}
              onDrop={(e) => {
                if (!dragTabInfo) return;
                e.preventDefault();
                if (dragDropZone === 'right-edge' && dragTabInfo.fromPane === 'left') {
                  openTabInSplit(dragTabInfo.tabId, true);
                } else if (dragTabInfo.fromPane === 'right') {
                  moveTabToLeft(dragTabInfo.tabId);
                }
                setDragTabInfo(null);
                setDragDropZone('none');
                setDragOverTab(null);
              }}
            >
              <div
                className="editor-tabs-bar"
                onDragOver={(e) => {
                  if (!dragTabInfo) return;
                  e.preventDefault();
                  if (dragTabInfo.fromPane === 'right') setDragDropZone('left-bar');
                  const last = leftTabs[leftTabs.length - 1];
                  if (last) setDragOverTab({ key: last.id, side: 'right' });
                }}
                onDrop={(e) => {
                  if (!dragTabInfo) return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (dragTabInfo.fromPane === 'right') {
                    moveTabToLeft(dragTabInfo.tabId);
                  }
                  setDragTabInfo(null);
                  setDragDropZone('none');
                  setDragOverTab(null);
                }}
              >
                {leftTabs.map((tab) => {
                  const dirty = isTabDirty(tab);
                  const isAct = tab.id === activeTabId;
                  const dragClass =
                    dragOverTab?.key === tab.id
                      ? dragOverTab.side === 'left'
                        ? 'drag-over-left'
                        : 'drag-over-right'
                      : '';
                  return (
                    <div
                      key={tab.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', tab.id);
                        setDragTabInfo({ tabId: tab.id, fromPane: 'left' });
                      }}
                      onDragEnd={() => {
                        setDragTabInfo(null);
                        setDragDropZone('none');
                        setDragOverTab(null);
                      }}
                      onDragOver={(e) => {
                        if (!dragTabInfo) return;
                        e.preventDefault();
                        e.stopPropagation();
                        const rect = e.currentTarget.getBoundingClientRect();
                        const side = e.clientX < rect.left + rect.width / 2 ? 'left' : 'right';
                        setDragOverTab({ key: tab.id, side });
                      }}
                      onDrop={(e) => {
                        if (!dragTabInfo) return;
                        e.preventDefault();
                        e.stopPropagation();
                        if (dragTabInfo.fromPane === 'left') {
                          reorderTabs(dragTabInfo.tabId, tab.id, 'left');
                        } else {
                          moveTabToLeft(dragTabInfo.tabId);
                          reorderTabs(dragTabInfo.tabId, tab.id, 'left');
                        }
                        setDragTabInfo(null);
                        setDragDropZone('none');
                        setDragOverTab(null);
                      }}
                      className={`editor-tab ${isAct ? 'active' : ''} ${dragClass}`}
                      onMouseDown={(e) => {
                        if (e.button === 1) {
                          e.preventDefault();
                          closeTab(tab.id, e);
                        }
                      }}
                      onAuxClick={(e) => {
                        if (e.button === 1) e.preventDefault();
                      }}
                      onClick={(e) => {
                        if (e.altKey) {
                          openTabInSplit(tab.id, false);
                          return;
                        }
                        setActiveTabId(tab.id);
                        if (tab.kind === 'form' && (formSubViews[tab.id] ?? 'design') === 'design') {
                          setRightTab('properties');
                        } else if (tab.kind === 'bsl') {
                          setRightTab('structure');
                        }
                      }}
                      title={`${tab.filePath}\nПеретащите вкладку вправо для разделения экрана`}
                    >
                      {tab.kind === 'form' ? (
                        <LayoutTemplate size={13} className="accent-blue" />
                      ) : tab.kind === 'extensions' ? (
                        <Puzzle size={13} className="accent-yellow" />
                      ) : tab.kind === 'query-builder' ? (
                        <Database size={13} className="accent-blue" />
                      ) : (
                        <Code2 size={13} className="accent-purple" />
                      )}
                      <span className="tab-title">
                        {tab.title}
                        {dirty && <span className="dirty-dot">●</span>}
                      </span>
                      {revealButton(tab)}
                      <button className="tab-close" onClick={(e) => closeTab(tab.id, e)}>
                        <X size={12} />
                      </button>
                    </div>
                  );
                })}
                {leftTabs.length > 0 && (
                  <button
                    type="button"
                    className={`tabs-split-toggle ${splitTab ? 'active' : ''}`}
                    onClick={handleToggleSplitEditor}
                    title={splitTab ? 'Закрыть разделённый экран (объединить вкладки)' : 'Разделить редактор вправо'}
                  >
                    <Columns2 size={14} />
                  </button>
                )}
              </div>

              {activeTab && activeTab.isLocked && !activeTab.editUnlocked && (
                <div className="support-banner">
                  <div className="support-banner-text">
                    <Lock size={14} />
                    <span>
                      Модуль на поддержке «{project?.sourceSets[0]?.vendor || 'Фирма "1С"'}»: только чтение.
                    </span>
                  </div>
                  <button
                    className="btn-unlock"
                    onClick={() =>
                      setTabs((prev) =>
                        prev.map((t) => (t.id === activeTab.id ? { ...t, editUnlocked: true } : t))
                      )
                    }
                  >
                    <Unlock size={12} /> Разрешить изменение...
                  </button>
                </div>
              )}

              <div className="editor-pane-body">
                {dragDropZone === 'right-edge' && <div className="split-drop-overlay" />}
            {!activeTab ? (
              <div className="welcome-screen">
                <div className="welcome-card" style={{ maxWidth: 540 }}>
                  <h2>Nexo BSL</h2>
                  <p className="muted">
                    Быстрая IDE для разработки на BSL: XML-конфигурации, расширения (CFE), управляемые формы, Конструктор запросов и встроенный Git.
                  </p>
                  <div className="welcome-shortcuts" style={{ gap: 9, lineHeight: 1.45 }}>
                    <div>
                      <b>1. Подключите базу</b> — укажите путь к <code>1cv8.exe</code> и информационной базе в «Настройках 1С».
                    </div>
                    <div>
                      <b>2. Откройте проект или выгрузите XML</b> — откройте папку проекта либо выберите <b>Конфигурация → Выгрузить конфигурацию в файлы</b>. Расширения удобно хранить в отдельных подпапках внутри проекта (<code>ext1</code>, <code>ext2</code>) — редактор найдёт их автоматически.
                    </div>
                    <div>
                      <b>3. Редактируйте и запускайте 1С</b> — изменённые расширения автоматически загрузятся в базу при запуске Предприятия или Отладки.
                    </div>
                  </div>
                  <div className="welcome-btns" style={{ flexWrap: 'wrap' }}>
                    <button className="btn-primary-sm" onClick={handlePickProject}>
                      <FolderOpen size={14} /> Открыть папку проекта
                    </button>
                    <button className="btn-secondary-sm" onClick={() => setSettingsOpen(true)}>
                      <Settings size={14} /> Настройки 1С
                    </button>
                    <button className="btn-secondary-sm" onClick={openExtensionsTab}>
                      <Puzzle size={14} /> Расширения
                    </button>
                  </div>
                </div>
              </div>
            ) : activeTab.kind === 'query-builder' && activeTab.queryBuilderPayload ? (
              <QueryBuilderModal
                open={true}
                inline={true}
                sessionKey={activeTab.id}
                mode={activeTab.queryBuilderPayload.mode}
                initialQueryText={activeTab.content}
                categoriesBySet={categoriesBySet}
                detailsCache={detailsCache}
                onLoadObjectDetails={handleExpandObject}
                onDraftChange={(nextText) => {
                  setTabs((prev) =>
                    prev.map((t) =>
                      t.id === activeTab.id
                        ? { ...t, content: nextText, savedContent: nextText }
                        : t
                    )
                  );
                }}
                onClose={() => {
                  const backId = activeTab.queryBuilderPayload?.sourceTabId ?? null;
                  setTabs((prev) => prev.filter((t) => t.id !== activeTab.id));
                  if (backId && tabs.some((t) => t.id === backId)) {
                    setActiveTabId(backId);
                  } else {
                    const rest = tabs.filter((t) => t.id !== activeTab.id);
                    setActiveTabId(rest[rest.length - 1]?.id ?? null);
                  }
                }}
                onConfirm={(queryText, mode) =>
                  handleConfirmQueryBuilderTab(activeTab, queryText, mode)
                }
              />
            ) : activeTab.kind === 'releases' ? (
              <ReleasesTab
                currentVersion={appVersion || '0.3.0'}
                onHasUpdateDetected={setHasUpdateAvailable}
              />
            ) : activeTab.kind === 'extensions' ? (
              <ExtensionsPanel
                projectRoot={project?.rootPath ?? null}
                settings={oneCSettings}
                extensions={extensionsList}
                onRefreshLocal={handleRefreshLocalExtensions}
                onLoadFromInfobase={handleLoadExtensionsFromDb}
                onOpenExtensionInTree={handleOpenExtensionInTree}
                onSetActiveExtension={(ext) => {
                  const next = {
                    ...oneCSettings,
                    extensionName: ext.name,
                    extensionSourcePath: ext.xmlPath || oneCSettings.extensionSourcePath,
                  };
                  saveSettings(next);
                  addLog('info', `Активное расширение для .cfe и запуска: «${ext.name}»`);
                }}
                onAddExtensionFolder={handleAddExtensionFolder}
                onImportCfeToProject={handleImportCfeToProject}
                onCreateExtension={handleCreateExtension}
                onCheckModules={handleCheckExtensionModules}
                onRunExtensionAction={handleRunExtensionAction}
                onToggleExtensionFlag={handleToggleExtensionFlag}
              />
            ) : activeTab.kind === 'doc' && activeTab.docPayload ? (
              <SymbolDocTab
                doc={activeTab.docPayload}
                onJumpToSource={(fp, line, sourceTabId) => {
                  if (sourceTabId && tabs.some((t) => t.id === sourceTabId)) {
                    setActiveTabId(sourceTabId);
                    setTabs((prev) =>
                      prev.map((t) =>
                        t.id === sourceTabId
                          ? { ...t, scrollToLine: line + Math.random() * 0.0001 }
                          : t
                      )
                    );
                    const existing = tabs.find((t) => t.id === sourceTabId);
                    if (existing?.kind === 'form') {
                      setFormSubViews((p) => ({ ...p, [sourceTabId]: 'module' }));
                    }
                  } else {
                    openBslFile(fp, fp.split(/[\\/]/).slice(-3).join('/'), fp, false, line);
                  }
                }}
                onOpenRelatedSymbol={(sym) => handleOpenSymbolDocTab(sym)}
              />
            ) : activeTab.kind === 'diff' && activeTab.diffPayload ? (
              <DiffViewerPane
                diff={activeTab.diffPayload}
                themeMode={themeMode}
                onRestoreVersion={handleRestoreCommitFile}
                onAcceptAgentChange={handleAcceptAgentChange}
                onRevertAgentChange={(fp) => void handleRevertAgentChange(fp)}
              />
            ) : activeTab.kind === 'metadata' && activeTab.metadataModel ? (
              <MetadataObjectEditor
                model={activeTab.metadataModel}
                dirty={isTabDirty(activeTab)}
                onChangeModel={(nextModel) => {
                  applyMetaModelChange(activeTab.id, nextModel);
                }}
                onSaveModel={() => handleSaveMetadataModel(activeTab)}
                onSelectAttribute={(attr) => {
                  setSelectedMetaTs(null);
                  setSelectedMetaForm(null);
                  setSelectedMetaAttr(attr);
                  setSavedMetaAttrJson(JSON.stringify(attr));
                  setRightTab('properties');
                  toggleRightPanel(false);
                }}
                onSelectTabularSection={(ts) => {
                  setSelectedMetaAttr(null);
                  setSelectedMetaForm(null);
                  setSelectedMetaTs(ts);
                  setSavedMetaTsJson(JSON.stringify(ts));
                  setRightTab('properties');
                  toggleRightPanel(false);
                }}
                onAddChild={(kind, opts) => handleAddMetadataChild(activeTab, kind, opts)}
                onDeleteChild={(kind, uuid, tsName) =>
                  handleDeleteMetadataChild(activeTab, kind, uuid, tsName)
                }
                onOpenForm={(fxml, mod, formName) =>
                  openFormTab(
                    fxml,
                    mod,
                    `${activeTab.metadataModel!.name}.Форма ${formName}`,
                    activeTab.metadataModel!.xmlTag,
                    activeTab.isLocked
                  )
                }
                onOpenModule={(fp, label) =>
                  openBslFile(
                    fp,
                    `${activeTab.metadataModel!.name}: ${label}`,
                    activeTab.metadataModel!.xmlTag,
                    activeTab.isLocked
                  )
                }
                onOpenRawXml={() =>
                  openTextFile(activeTab.filePath, `${activeTab.metadataModel!.name}.xml`)
                }
              />
            ) : activeTab.kind === 'form' && activeTab.formModel ? (
              <FormEditor
                formTitle={activeTab.title}
                model={activeTab.formModel}
                moduleContent={activeTab.content}
                readOnly={activeTab.isLocked && !activeTab.editUnlocked}
                themeMode={themeMode}
                problems={bslAnalysis.problems}
                scrollToLine={activeTab.scrollToLine}
                insertRequest={insertRequest}
                selection={formSelections[activeTab.id] ?? { kind: 'form' }}
                subView={formSubViews[activeTab.id] ?? 'design'}
                onSelect={(sel) => {
                  setSelectedMetaObj(null);
                  setSelectedMetaAttr(null);
                  setSelectedMetaTs(null);
                  setSelectedMetaForm(null);
                  setFormSelections((p) => ({ ...p, [activeTab.id]: sel }));
                  setRightTab('properties');
                }}
                onSubViewChange={(v) => {
                  setFormSubViews((p) => ({ ...p, [activeTab.id]: v }));
                  setRightTab(v === 'module' ? 'structure' : 'properties');
                }}
                onUpdateModel={(nextModel) => applyFormModelChange(activeTab.id, nextModel)}
                onUpdateModuleContent={(nextCode) =>
                  setTabs((prev) =>
                    prev.map((t) => (t.id === activeTab.id ? { ...t, content: nextCode } : t))
                  )
                }
                onCursorChange={(line, column) => setCursorPos({ line, column })}
                onSaveAll={() => handleSaveTab(activeTab)}
                onOpenSyntaxHelp={(word) => {
                  setSyntaxLookup({ word, seq: Date.now() });
                  setRightTab('syntax');
                  toggleRightPanel(false);
                }}
                onCtrlClickSymbol={(sym, owner) => {
                  handleOpenSymbolDocTab(sym, owner);
                }}
                onGoToDefinition={handleGoToDefinition}
                onFindReferences={handleFindReferences}
                interceptExtensions={activeTabIsInExtension ? [] : interceptExtensions}
                onInterceptMethod={handleInterceptMethod}
                onOpenQueryBuilder={openQueryBuilderTab}
                onJumpEventHandler={(handlerName, isServer, paramSig, regionName, bindEvent) => {
                  if (propertyTarget?.source === 'form') {
                    propertyTarget.onJumpHandler(handlerName, isServer, paramSig, regionName, bindEvent);
                  }
                }}
                onOpenPropertiesPanel={() => {
                  setRightTab('properties');
                  toggleRightPanel(false);
                }}
                breakpoints={
                  activeTab.modulePath
                    ? breakpoints.filter((b) => normFileKey(b.filePath) === normFileKey(activeTab.modulePath!))
                    : []
                }
                activeDebugLine={
                  activeDebugFrame?.filePath &&
                  activeTab.modulePath &&
                  normFileKey(activeDebugFrame.filePath) === normFileKey(activeTab.modulePath)
                    ? activeDebugFrame.line
                    : null
                }
                isTopDebugFrame={debugSession.activeFrameLevel === 0}
                isDebugPaused={debugSession.status === 'paused'}
                onToggleBreakpoint={(line, preview) =>
                  activeTab.modulePath && toggleBreakpointAt(activeTab.modulePath, activeTab.title, line, preview)
                }
                onToggleBreakpointEnabled={(line) =>
                  activeTab.modulePath && toggleBreakpointEnabledAt(activeTab.modulePath, line)
                }
                onEditBreakpoint={(line, preview) =>
                  activeTab.modulePath && openEditBreakpointAt(activeTab.modulePath, activeTab.title, line, preview)
                }
                onRemoveBreakpoint={(line) =>
                  activeTab.modulePath && removeBreakpointAt(activeTab.modulePath, line)
                }
                onRunToCursor={(line) =>
                  activeTab.modulePath &&
                  void window.ideApi.debugRunToCursor(
                    activeTab.modulePath,
                    line,
                    debugSession.activeTargetId ?? undefined
                  )
                }
                onEvaluateExpression={(expr) => setEvaluateModal({ open: true, expr })}
                onAddWatch={handleAddWatch}
                onHoverDebugVariable={handleHoverDebugVariable}
              />
            ) : activeTab.kind === 'text' && isSpreadsheetXml(activeTab.content) ? (
              <SpreadsheetViewer
                xmlContent={activeTab.content}
                themeMode={themeMode}
                readOnly={activeTab.isLocked && !activeTab.editUnlocked}
                onChangeXml={(val) =>
                  setTabs((prev) =>
                    prev.map((t) => (t.id === activeTab.id ? { ...t, content: val } : t))
                  )
                }
                onSave={() => void handleSaveTab(activeTab)}
              />
            ) : (
              <BslEditorPane
                filePath={activeTab.filePath}
                value={activeTab.content}
                language={activeTab.kind === 'bsl' ? 'bsl' : textLanguage(activeTab.filePath)}
                themeMode={themeMode}
                readOnly={activeTab.isLocked && !activeTab.editUnlocked}
                scrollToLine={activeTab.scrollToLine}
                problems={activeTab.kind === 'bsl' ? bslAnalysis.problems : []}
                insertRequest={activeTab.kind === 'bsl' ? insertRequest : null}
                onChange={(val) =>
                  setTabs((prev) =>
                    prev.map((t) => (t.id === activeTab.id ? { ...t, content: val } : t))
                  )
                }
                onCursorChange={(line, column) => setCursorPos({ line, column })}
                onSave={() => handleSaveTab(activeTab)}
                onOpenSyntaxHelp={(word) => {
                  setSyntaxLookup({ word, seq: Date.now() });
                  setRightTab('syntax');
                  toggleRightPanel(false);
                }}
                onCtrlClickSymbol={(sym, owner) => {
                  handleOpenSymbolDocTab(sym, owner);
                }}
                onGoToDefinition={handleGoToDefinition}
                onFindReferences={handleFindReferences}
                interceptExtensions={activeTabIsInExtension ? [] : interceptExtensions}
                onInterceptMethod={handleInterceptMethod}
                onOpenQueryBuilder={openQueryBuilderTab}
                diffBaseContent={activeTab.diffBaseContent ?? null}
                externalChanged={Boolean(activeTab.externalChanged)}
                externalConflict={Boolean(activeTab.externalConflictContent !== null && activeTab.externalConflictContent !== undefined)}
                onAcceptExternalDiff={() => handleAcceptAgentChange(activeTab.filePath)}
                onRevertExternalDiff={() => void handleRevertAgentChange(activeTab.filePath)}
                onOpenExternalDiff={() => {
                  const ch = agentChanges.find((c) => c.filePath.toLowerCase() === activeTab.filePath.toLowerCase());
                  if (ch) {
                    handleOpenAgentDiff(ch);
                  } else if (activeTab.externalConflictContent !== null && activeTab.externalConflictContent !== undefined) {
                    handleOpenAgentDiff({
                      filePath: activeTab.filePath,
                      relPath: toProjectRelPath(activeTab.filePath),
                      title: activeTab.title,
                      originalContent: activeTab.content,
                      currentContent: activeTab.externalConflictContent,
                      hasBom: activeTab.hasBom,
                      addedCount: 0,
                      deletedCount: 0,
                      updatedAt: Date.now(),
                    });
                  } else if (activeTab.diffBaseContent !== null && activeTab.diffBaseContent !== undefined) {
                    handleOpenAgentDiff({
                      filePath: activeTab.filePath,
                      relPath: toProjectRelPath(activeTab.filePath),
                      title: activeTab.title,
                      originalContent: activeTab.diffBaseContent,
                      currentContent: activeTab.content,
                      hasBom: activeTab.hasBom,
                      addedCount: 0,
                      deletedCount: 0,
                      updatedAt: Date.now(),
                    });
                  }
                }}
                onReloadExternalConflict={() => {
                  const disk = activeTab.externalConflictContent;
                  if (disk === null || disk === undefined) return;
                  const base = activeTab.diffBaseContent ?? activeTab.savedContent;
                  setTabs((prev) =>
                    prev.map((t) =>
                      t.id === activeTab.id
                        ? {
                            ...t,
                            content: disk,
                            savedContent: disk,
                            diffBaseContent: base,
                            externalChanged: disk !== base,
                            externalConflictContent: null,
                          }
                        : t
                    )
                  );
                  upsertAgentChange(activeTab.filePath, base, disk, activeTab.hasBom, activeTab.title);
                }}
                onDismissExternalConflict={() => {
                  setTabs((prev) =>
                    prev.map((t) => (t.id === activeTab.id ? { ...t, externalConflictContent: null } : t))
                  );
                }}
                breakpoints={
                  activeTab.kind === 'bsl'
                    ? breakpoints.filter((b) => normFileKey(b.filePath) === normFileKey(activeTab.filePath))
                    : []
                }
                activeDebugLine={
                  activeTab.kind === 'bsl' &&
                  activeDebugFrame?.filePath &&
                  normFileKey(activeDebugFrame.filePath) === normFileKey(activeTab.filePath)
                    ? activeDebugFrame.line
                    : null
                }
                isTopDebugFrame={debugSession.activeFrameLevel === 0}
                isDebugPaused={debugSession.status === 'paused'}
                onToggleBreakpoint={(line, preview) =>
                  toggleBreakpointAt(activeTab.filePath, activeTab.title, line, preview)
                }
                onToggleBreakpointEnabled={(line) => toggleBreakpointEnabledAt(activeTab.filePath, line)}
                onEditBreakpoint={(line, preview) =>
                  openEditBreakpointAt(activeTab.filePath, activeTab.title, line, preview)
                }
                onRemoveBreakpoint={(line) => removeBreakpointAt(activeTab.filePath, line)}
                onRunToCursor={(line) =>
                  void window.ideApi.debugRunToCursor(
                    activeTab.filePath,
                    line,
                    debugSession.activeTargetId ?? undefined
                  )
                }
                onEvaluateExpression={(expr) => setEvaluateModal({ open: true, expr })}
                onAddWatch={handleAddWatch}
                onHoverDebugVariable={handleHoverDebugVariable}
              />
            )}
              </div>
            </div>
            {splitTab && (
              <>
                <div
                  className="split-resizer-v"
                  onMouseDown={startResizeSplit}
                  title="Потяните, чтобы изменить ширину панелей"
                />
                <div
                  className="editor-pane-split"
                  onDragOver={(e) => {
                    if (!dragTabInfo) return;
                    e.preventDefault();
                    if (dragTabInfo.fromPane === 'left') setDragDropZone('right-bar');
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                      setDragDropZone('none');
                    }
                  }}
                  onDrop={(e) => {
                    if (!dragTabInfo) return;
                    e.preventDefault();
                    if (dragTabInfo.fromPane === 'left') {
                      openTabInSplit(dragTabInfo.tabId, true);
                    }
                    setDragTabInfo(null);
                    setDragDropZone('none');
                    setDragOverTab(null);
                  }}
                >
                  <div
                    className="editor-tabs-bar"
                    onDragOver={(e) => {
                      if (!dragTabInfo) return;
                      e.preventDefault();
                      const last = splitTabs[splitTabs.length - 1];
                      if (last) setDragOverTab({ key: `split:${last.id}`, side: 'right' });
                    }}
                  >
                    {splitTabs.map((tab) => {
                      const dirty = isTabDirty(tab);
                      const isAct = tab.id === splitTab.id;
                      const splitKey = `split:${tab.id}`;
                      const dragClass =
                        dragOverTab?.key === splitKey
                          ? dragOverTab.side === 'left'
                            ? 'drag-over-left'
                            : 'drag-over-right'
                          : '';
                      return (
                        <div
                          key={tab.id}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', tab.id);
                            setDragTabInfo({ tabId: tab.id, fromPane: 'right' });
                          }}
                          onDragEnd={() => {
                            setDragTabInfo(null);
                            setDragDropZone('none');
                            setDragOverTab(null);
                          }}
                          onDragOver={(e) => {
                            if (!dragTabInfo) return;
                            e.preventDefault();
                            e.stopPropagation();
                            const rect = e.currentTarget.getBoundingClientRect();
                            const side = e.clientX < rect.left + rect.width / 2 ? 'left' : 'right';
                            setDragOverTab({ key: splitKey, side });
                          }}
                          onDrop={(e) => {
                            if (!dragTabInfo) return;
                            e.preventDefault();
                            e.stopPropagation();
                            if (dragTabInfo.fromPane === 'right') {
                              reorderTabs(dragTabInfo.tabId, tab.id, 'right');
                            } else {
                              openTabInSplit(dragTabInfo.tabId, true);
                              reorderTabs(dragTabInfo.tabId, tab.id, 'right');
                            }
                            setDragTabInfo(null);
                            setDragDropZone('none');
                            setDragOverTab(null);
                          }}
                          className={`editor-tab ${isAct ? 'active' : ''} ${dragClass}`}
                          onMouseDown={(e) => {
                            if (e.button === 1) {
                              e.preventDefault();
                              closeTabInSplit(tab.id, e);
                            }
                          }}
                          onAuxClick={(e) => {
                            if (e.button === 1) e.preventDefault();
                          }}
                          onClick={() => setSplitTabId(tab.id)}
                          title={`${tab.filePath}\nПеретащите влево, чтобы вернуть в основную панель`}
                        >
                          {tab.kind === 'form' ? (
                            <LayoutTemplate size={13} className="accent-blue" />
                          ) : tab.kind === 'extensions' ? (
                            <Puzzle size={13} className="accent-yellow" />
                          ) : tab.kind === 'query-builder' ? (
                            <Database size={13} className="accent-blue" />
                          ) : (
                            <Code2 size={13} className="accent-purple" />
                          )}
                          <span className="tab-title">
                            {tab.title}
                            {dirty && <span className="dirty-dot">●</span>}
                          </span>
                          {revealButton(tab)}
                          <button className="tab-close" onClick={(e) => closeTabInSplit(tab.id, e)}>
                            <X size={12} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="split-pane-body">
                    {splitTab.kind === 'diff' && splitTab.diffPayload ? (
                      <DiffViewerPane
                        diff={splitTab.diffPayload}
                        themeMode={themeMode}
                        onRestoreVersion={handleRestoreCommitFile}
                        onAcceptAgentChange={handleAcceptAgentChange}
                        onRevertAgentChange={(fp) => void handleRevertAgentChange(fp)}
                      />
                    ) : splitTab.kind === 'text' && isSpreadsheetXml(splitTab.content) ? (
                      <SpreadsheetViewer
                        xmlContent={splitTab.content}
                        themeMode={themeMode}
                        readOnly={splitTab.isLocked && !splitTab.editUnlocked}
                        onChangeXml={(val) =>
                          setTabs((prev) =>
                            prev.map((t) => (t.id === splitTab.id ? { ...t, content: val } : t))
                          )
                        }
                        onSave={() => void handleSaveTab(splitTab)}
                      />
                    ) : splitTab.kind === 'bsl' || splitTab.kind === 'text' ? (
                      <BslEditorPane
                        filePath={splitTab.filePath}
                        problems={splitTab.kind === 'bsl' ? parseBslStructure(splitTab.content).problems : undefined}
                        value={splitTab.content}
                        language={splitTab.kind === 'bsl' ? 'bsl' : textLanguage(splitTab.filePath)}
                        themeMode={themeMode}
                        readOnly={splitTab.isLocked && !splitTab.editUnlocked}
                        scrollToLine={splitTab.scrollToLine}
                        onChange={(val) =>
                          setTabs((prev) =>
                            prev.map((t) => (t.id === splitTab.id ? { ...t, content: val } : t))
                          )
                        }
                        onSave={() => void handleSaveTab(splitTab)}
                        onGoToDefinition={handleGoToDefinition}
                        onFindReferences={handleFindReferences}
                        diffBaseContent={splitTab.diffBaseContent ?? null}
                        externalChanged={Boolean(splitTab.externalChanged)}
                        onAcceptExternalDiff={() => handleAcceptAgentChange(splitTab.filePath)}
                        onRevertExternalDiff={() => void handleRevertAgentChange(splitTab.filePath)}
                        breakpoints={
                          splitTab.kind === 'bsl'
                            ? breakpoints.filter((b) => normFileKey(b.filePath) === normFileKey(splitTab.filePath))
                            : []
                        }
                        activeDebugLine={
                          splitTab.kind === 'bsl' &&
                          activeDebugFrame?.filePath &&
                          normFileKey(activeDebugFrame.filePath) === normFileKey(splitTab.filePath)
                            ? activeDebugFrame.line
                            : null
                        }
                        isTopDebugFrame={debugSession.activeFrameLevel === 0}
                        isDebugPaused={debugSession.status === 'paused'}
                        onToggleBreakpoint={(line, preview) =>
                          toggleBreakpointAt(splitTab.filePath, splitTab.title, line, preview)
                        }
                        onToggleBreakpointEnabled={(line) => toggleBreakpointEnabledAt(splitTab.filePath, line)}
                        onEditBreakpoint={(line, preview) =>
                          openEditBreakpointAt(splitTab.filePath, splitTab.title, line, preview)
                        }
                        onRemoveBreakpoint={(line) => removeBreakpointAt(splitTab.filePath, line)}
                        onRunToCursor={(line) =>
                          void window.ideApi.debugRunToCursor(
                            splitTab.filePath,
                            line,
                            debugSession.activeTargetId ?? undefined
                          )
                        }
                        onEvaluateExpression={(expr) => setEvaluateModal({ open: true, expr })}
                        onAddWatch={handleAddWatch}
                        onHoverDebugVariable={handleHoverDebugVariable}
                      />
                    ) : (
                      <div className="panel-empty muted">
                        Вкладка «{splitTab.title}» открывается только в основной панели. Выберите BSL-модуль, XML, макет или Diff в списке сверху.
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {bottomOpen && (
            <>
              <div
                className="panel-resizer-h"
                onMouseDown={startResizeBottom}
                title="Потяните, чтобы изменить высоту нижней панели"
              />
              <div className="bottom-panel" style={{ height: bottomHeight }}>
              <div className="bottom-panel-tabs" ref={bottomTabsBarRef}>
                {(() => {
                  const allBottomTabs = [
                    { id: 'problems' as const, label: 'Проблемы', count: totalProblemsCount, estWidth: 108 },
                    { id: 'logs' as const, label: 'Служебные сообщения', count: logs.length, estWidth: 192 },
                    { id: 'debug' as const, label: 'Протокол отладки', count: debugLogs.length, estWidth: 165 },
                    { id: 'search' as const, label: 'Результаты поиска', count: codeResults.length, estWidth: 170 },
                  ];
                  const actionsReserve = 215;
                  const avail = Math.max(0, bottomTabsWidth - actionsReserve);
                  const totalNeeded = allBottomTabs.reduce((acc, t) => acc + t.estWidth, 0);
                  let visibleIds: Set<'problems' | 'logs' | 'search' | 'debug'>;
                  if (totalNeeded <= avail) {
                    visibleIds = new Set(allBottomTabs.map((t) => t.id));
                  } else {
                    const budget = Math.max(0, avail - 36);
                    visibleIds = new Set();
                    let used = 0;
                    const activeItem = allBottomTabs.find((t) => t.id === bottomTab);
                    if (activeItem && activeItem.estWidth <= budget) {
                      visibleIds.add(activeItem.id);
                      used += activeItem.estWidth;
                    }
                    for (const t of allBottomTabs) {
                      if (visibleIds.has(t.id)) continue;
                      if (used + t.estWidth <= budget) {
                        visibleIds.add(t.id);
                        used += t.estWidth;
                      }
                    }
                  }
                  const hasOverflow = visibleIds.size < allBottomTabs.length;
                  return (
                    <div className="bottom-panel-tab-list">
                      {allBottomTabs
                        .filter((t) => visibleIds.has(t.id))
                        .map((t) => (
                          <button
                            key={t.id}
                            className={bottomTab === t.id ? 'active' : ''}
                            onClick={() => setBottomTab(t.id)}
                          >
                            {t.label} <span className="pill-count">{t.count}</span>
                          </button>
                        ))}
                      {hasOverflow && (
                        <button
                          type="button"
                          className={`bottom-overflow-btn ${bottomOverflowMenu ? 'open' : ''}`}
                          title="Другие вкладки панели"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (bottomOverflowMenu) {
                              setBottomOverflowMenu(null);
                            } else {
                              const r = e.currentTarget.getBoundingClientRect();
                              setBottomOverflowMenu({
                                x: Math.min(r.left, window.innerWidth - 220),
                                y: r.bottom + 4,
                              });
                            }
                          }}
                        >
                          <MoreHorizontal size={14} />
                        </button>
                      )}
                      {bottomOverflowMenu && (
                        <div
                          className="onec-ctx-menu bottom-overflow-menu"
                          style={{ left: bottomOverflowMenu.x, top: bottomOverflowMenu.y }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {allBottomTabs.map((t) => (
                            <div
                              key={t.id}
                              className="onec-ctx-item"
                              onClick={() => {
                                setBottomTab(t.id);
                                setBottomOverflowMenu(null);
                              }}
                            >
                              <span style={{ width: 14, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                                {bottomTab === t.id ? <Check size={13} /> : null}
                              </span>
                              <span>{t.label}</span>
                              <span className="pill-count" style={{ marginLeft: 'auto' }}>{t.count}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
                <div className="bottom-panel-actions">
                  {bottomTab === 'logs' && (
                    <button type="button" className="status-btn" disabled={!logs.length}
                      title="Очистить служебные сообщения на экране" onClick={() => setLogs([])}>Очистить</button>
                  )}
                  <button
                    type="button"
                    className="status-btn"
                    style={{ fontSize: 11, padding: '2px 7px' }}
                    title="Сохранить файл лога для отправки разработчику"
                    onClick={async () => {
                      try {
                        const ctx = {
                          projectRoot: project?.rootPath || null,
                          sourceSets: (project?.sourceSets ?? []).map((s) => ({
                            name: s.configName || s.name,
                            type: s.type,
                            absPath: s.absPath,
                          })),
                          dirtyExtensions: Object.values(dirtyExtensions).map((e) => e.name),
                          oneCSettings: {
                            platformExePath: oneCSettings.platformExePath,
                            connectionType: oneCSettings.connectionType,
                            infobasePath: oneCSettings.infobasePath,
                            serverName: oneCSettings.serverName,
                            refName: oneCSettings.refName,
                            hasCustomConnString: Boolean(oneCSettings.customConnString),
                            hasUserName: Boolean(oneCSettings.userName),
                            hasPassword: Boolean(oneCSettings.password),
                            autoLoadToDbBeforeRun: oneCSettings.autoLoadToDbBeforeRun,
                            extraArgs: oneCSettings.extraArgs,
                          },
                        };
                        const saved = await window.ideApi.exportLogFile(ctx);
                        if (saved) addLog('info', `Диагностический лог сохранён: ${saved}`);
                      } catch (err) {
                        addLog('error', `Не удалось сохранить лог: ${String(err)}`);
                      }
                    }}
                  >
                    Сохранить лог
                  </button>
                  <button
                    type="button"
                    className="status-btn"
                    style={{ fontSize: 11, padding: '2px 7px' }}
                    title="Открыть папку с файлом nexo-bsl.log"
                    onClick={() => {
                      window.ideApi.openLogsFolder().catch(() => {});
                    }}
                  >
                    Папка логов
                  </button>
                  <button className="bottom-close" style={{ marginLeft: 2 }} onClick={() => setBottomOpen(false)}>
                    <X size={13} />
                  </button>
                </div>
              </div>
              <div className="bottom-panel-body">
                {bottomTab === 'problems' && (
                  <div className="bottom-list">
                    {activeTab && (activeTab.kind === 'bsl' || (activeTab.kind === 'form' && activeTab.modulePath)) && (
                      <div
                        className="bottom-row"
                        style={{
                          justifyContent: 'space-between',
                          borderBottom: '1px solid var(--border)',
                          paddingBottom: 5,
                          marginBottom: 4,
                        }}
                      >
                        <span className="muted-inline" style={{ fontSize: 11.5 }}>
                          <strong>NexoLint</strong> • {bslAnalysis.problems.length} замечаний •{' '}
                          {bslAnalysis.elapsedMs.toFixed(1)} мс (быстрые исправления: Ctrl+.)
                        </span>
                        {bslAnalysis.problems.some((p) => p.fixes?.some((f) => f.isPreferred)) &&
                          !(activeTab.isLocked && !activeTab.editUnlocked) && (
                            <button
                              type="button"
                              className="btn-secondary-sm"
                              style={{ fontSize: 11, padding: '2px 8px' }}
                              onClick={handleApplyAllPreferredFixes}
                            >
                              <Wrench size={11} /> Исправить всё (
                              {bslAnalysis.problems.filter((p) => p.fixes?.some((f) => f.isPreferred)).length})
                            </button>
                          )}
                      </div>
                    )}
                    {bslAnalysis.problems.map((p, i) => {
                      const preferredFix = p.fixes?.find((f) => f.isPreferred) ?? p.fixes?.[0];
                      return (
                        <div
                          key={`active_${i}`}
                          className="bottom-row clickable"
                          onClick={() =>
                            activeTab &&
                            setTabs((prev) =>
                              prev.map((t) =>
                                t.id === activeTab.id
                                  ? { ...t, scrollToLine: p.line + Math.random() * 0.0001 }
                                  : t
                              )
                            )
                          }
                        >
                          <AlertTriangle
                            size={13}
                            className={p.severity === 'error' ? 'accent-red' : 'accent-yellow'}
                          />
                          {p.code && (
                            <span
                              style={{
                                fontFamily: 'Consolas, monospace',
                                fontSize: 10.5,
                                padding: '0 4px',
                                borderRadius: 3,
                                background: 'var(--bg-panel)',
                                border: '1px solid var(--border)',
                                color: 'var(--text-muted)',
                                flexShrink: 0,
                              }}
                            >
                              {p.code}
                            </span>
                          )}
                          <span style={{ flex: 1 }}>{p.message}</span>
                          {preferredFix && activeTab && !(activeTab.isLocked && !activeTab.editUnlocked) && (
                            <button
                              type="button"
                              className="btn-secondary-sm"
                              style={{ fontSize: 10.5, padding: '1px 7px', flexShrink: 0 }}
                              title={preferredFix.title}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleApplyQuickFix(preferredFix);
                              }}
                            >
                              <Wrench size={10} /> Исправить
                            </button>
                          )}
                          <span className="muted-inline">Стр. {p.line}:{p.column}</span>
                        </div>
                      );
                    })}
                    {folderDiagnostics.map((d, i) => (
                      <div
                        key={`lint_${i}`}
                        className="bottom-row clickable"
                        onClick={() =>
                          openBslFile(
                            d.filePath,
                            d.relativePath.split(/[\\/]/).slice(-3).join('/'),
                            d.relativePath,
                            false,
                            d.line
                          )
                        }
                      >
                        <AlertTriangle
                          size={13}
                          className={d.severity === 'error' ? 'accent-red' : 'accent-yellow'}
                        />
                        {d.code && (
                          <span
                            style={{
                              fontFamily: 'Consolas, monospace',
                              fontSize: 10.5,
                              padding: '0 4px',
                              borderRadius: 3,
                              background: 'var(--bg-panel)',
                              border: '1px solid var(--border)',
                              color: 'var(--text-muted)',
                              flexShrink: 0,
                            }}
                          >
                            {d.code}
                          </span>
                        )}
                        <span>{d.message}</span>
                        <span className="muted-inline">
                          {d.relativePath}:{d.line}
                        </span>
                      </div>
                    ))}
                    {totalProblemsCount === 0 && (
                      <div className="muted-inline">NexoLint: ошибок BSL не обнаружено.</div>
                    )}
                  </div>
                )}

                {bottomTab === 'logs' && (
                  <div className="bottom-list">
                    {logs.map((l) => (
                      <div key={l.id} className="bottom-row">
                        <Terminal size={12} className="muted-icon" />
                        <span className="muted-inline">[{l.time}]</span>
                        <span className={l.level === 'error' ? 'accent-red' : ''} style={{ whiteSpace: 'pre-wrap' }}>
                          {l.message}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {bottomTab === 'debug' && (
                  <div className="bottom-list">
                    {debugLogs.length === 0 ? (
                      <div className="muted-inline">Событий отладки пока нет. Нажмите F5 для запуска отладки.</div>
                    ) : (
                      debugLogs.map((l, idx) => (
                        <div key={`${l.time}_${idx}`} className="bottom-row">
                          <Bug size={12} className="muted-icon" />
                          <span className="muted-inline">[{l.time}]</span>
                          <span
                            className={
                              l.level === 'error'
                                ? 'accent-red'
                                : l.level === 'warn'
                                  ? 'accent-yellow'
                                  : l.level === 'proto'
                                    ? 'muted-inline'
                                    : ''
                            }
                            style={{ whiteSpace: 'pre-wrap' }}
                          >
                            {l.message}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {bottomTab === 'search' && (
                  <div className="bottom-list">
                    {codeResults.map((m, i) => (
                      <div
                        key={i}
                        className="bottom-row clickable"
                        onClick={() =>
                          navigateToModule(m.filePath, m.line)
                        }
                      >
                        <Code2 size={12} className="accent-blue" />
                        <span>{m.relativePath}:{m.line}</span>
                        <span className="muted-inline">{m.preview}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            </>
          )}
        </div>

        {rightPanelCollapsed ? (
          <div className="right-collapsed-bar">
            <button
              className="right-expand-btn"
              onClick={() => toggleRightPanel(false)}
              title="Развернуть правую панель (Свойства / Структура / Синтаксис)"
            >
              <PanelRightOpen size={15} />
            </button>
            <button
              className={`right-collapsed-tab ${rightTab === 'properties' ? 'active' : ''}`}
              onClick={() => {
                setRightTab('properties');
                toggleRightPanel(false);
              }}
              title="Открыть Свойства"
            >
              Свойства
            </button>
            <button
              className={`right-collapsed-tab ${rightTab === 'structure' ? 'active' : ''}`}
              onClick={() => {
                setRightTab('structure');
                toggleRightPanel(false);
              }}
              title="Открыть Структуру"
            >
              Структура
            </button>
            <button
              className={`right-collapsed-tab ${rightTab === 'syntax' ? 'active' : ''}`}
              onClick={() => {
                setRightTab('syntax');
                toggleRightPanel(false);
              }}
              title="Открыть Синтаксис-помощник (F1)"
            >
              Синтаксис
            </button>
          </div>
        ) : (
          <>
            <div
              className="panel-resizer-v"
              onMouseDown={startResizeRight}
              title="Потяните, чтобы изменить ширину правой панели"
            />
            <div className="right-sidebar" style={{ width: rightWidth }}>
              <div className="right-switcher">
                <button
                  className={rightTab === 'properties' ? 'active' : ''}
                  onClick={() => setRightTab('properties')}
                >
                  Свойства
                </button>
                <button
                  className={rightTab === 'structure' ? 'active' : ''}
                  onClick={() => setRightTab('structure')}
                >
                  Структура
                </button>
                <button
                  className={rightTab === 'syntax' ? 'active' : ''}
                  onClick={() => setRightTab('syntax')}
                  title="Синтаксис-помощник BSL (F1)"
                >
                  Синтаксис
                </button>
                <button
                  className="right-collapse-btn"
                  onClick={() => toggleRightPanel(true)}
                  title="Свернуть правую панель"
                >
                  <PanelRightClose size={14} />
                </button>
              </div>
              <div className="right-sidebar-content">
                {rightTab === 'properties' ? (
                  <PropertyPalette
                    target={propertyTarget}
                    onChangeMetadataObj={updateSelectedMetaObj}
                    onSaveMetadataObj={handleSaveSelectedMetaObj}
                    onOpenMetadataObjModule={handleOpenMetadataObjModule}
                    onOpenMetadataObjEditor={() => {
                      if (selectedMetaObjCtx) {
                        handleOpenMetadataEditor(selectedMetaObjCtx.obj, selectedMetaObjCtx.ss);
                      }
                    }}
                    onChangeMetadataAttr={updateSelectedMetaAttr}
                    onSaveMetadataAttr={handleSaveMetaAttr}
                    onChangeMetadataTs={updateSelectedMetaTs}
                    onSaveMetadataTs={handleSaveMetaTs}
                    onChangeMetadataForm={updateSelectedMetaForm}
                    onSaveMetadataForm={handleSaveMetaForm}
                    onOpenMetadataForm={(form) =>
                      openFormTab(
                        form.formXmlPath,
                        form.modulePath,
                        `${form.objectName}.Форма ${form.name}`,
                        `${form.categoryLabel} • ${form.synonym || form.name}`,
                        form.isLocked
                      )
                    }
                    availableRefTypes={availableRefTypes}
                  />
                ) : rightTab === 'syntax' ? (
                  <SyntaxHelperPanel
                    lookupWord={syntaxLookup}
                    canInsert={Boolean(
                      activeTab &&
                        (!activeTab.isLocked || activeTab.editUnlocked) &&
                        (activeTab.kind === 'bsl' ||
                          (activeTab.kind === 'form' && (formSubViews[activeTab.id] ?? 'design') === 'module'))
                    )}
                    onInsertSnippet={(snippet) => setInsertRequest({ text: snippet, seq: Date.now() })}
                  />
                ) : (
                  <StructurePanel
                    nodes={bslAnalysis.nodes}
                    onNavigateLine={(line) => {
                      if (!activeTab) return;
                      setTabs((prev) =>
                        prev.map((t) =>
                          t.id === activeTab.id
                            ? { ...t, scrollToLine: line + Math.random() * 0.0001 }
                            : t
                        )
                      );
                    }}
                  />
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {busyTask && (!taskProgress || taskProgress.done) ? (
        <div className="task-progress-strip">
          <div className="task-progress-track"><div className="task-progress-fill anim" style={{ width: '100%' }} /></div>
          <div className="task-progress-info">
            <span className="task-progress-label" title={busyTask}>{busyTask}</span>
          </div>
        </div>
      ) : taskProgress && (() => {
        const isDone = Boolean(taskProgress.done);
        const elapsedMs = isDone
          ? taskProgress.done!.durationMs
          : Math.max(0, progressNow - taskProgress.startedAt);
        const elapsedSec = (elapsedMs / 1000).toFixed(1);
        const timeText = isDone
          ? `${taskProgress.done!.ok ? 'Готово' : 'Ошибка'} за ${elapsedSec} сек`
          : `Прошло ${elapsedSec} сек`;

        return (
          <div className={`task-progress-strip ${isDone ? (taskProgress.done!.ok ? 'done-ok' : 'done-err') : ''}`}>
            <div className="task-progress-track">
              <div
                className={`task-progress-fill ${!isDone ? 'anim' : ''}`}
                style={{ width: '100%' }}
              />
            </div>
            <div className="task-progress-info">
              <span className="task-progress-label" title={taskProgress.done?.text ?? taskProgress.label}>
                {isDone ? (taskProgress.done!.ok ? '✓ ' : '✗ ') + taskProgress.done!.text : taskProgress.label}
              </span>
              <span className="task-progress-meta">{timeText}</span>
            </div>
          </div>
        );
      })()}

      <div className="status-bar">
        <div className="status-left">
          <span
            className="status-item status-truncate"
            title={project?.sourceSets[0]?.configSynonym || 'Нет проекта'}
          >
            {project?.sourceSets[0]?.configSynonym || 'Нет проекта'}
          </span>
          {(gitStatus?.branch || project?.gitBranch) && (
            <span className="status-item" title={`Ветка Git: ${gitStatus?.branch || project?.gitBranch}`}>
              <GitBranch size={12} /> {gitStatus?.branch || project?.gitBranch}
            </span>
          )}
          <span className="status-item">Объектов: {allObjects.length}</span>
          {oneCSettings.autoLoadToDbBeforeRun && Object.keys(dirtyExtensions).length > 0 && (() => {
            const names = Object.values(dirtyExtensions).map((e) => e.name);
            const label =
              names.length === 1
                ? `К загрузке в 1С: ${names[0]}`
                : `К загрузке в 1С: ${names.length} расш.`;
            return (
              <span
                className="status-item status-truncate status-dirty-ext accent-green"
                onMouseEnter={(e) => setDirtyExtPopoverX(e.currentTarget.getBoundingClientRect().left)}
                onMouseLeave={() => setDirtyExtPopoverX(null)}
              >
                {label}
              </span>
            );
          })()}
          {oneCSettings.autoBuildCfeOnSave && oneCSettings.cfeOutputPath && (
            <span className="status-item accent-green">Авто-.cfe: ВКЛ</span>
          )}
        </div>
        <div className="status-right">
          {activeTab && (
            <>
              <span className="status-item">
                Стр {cursorPos.line}, Кол {cursorPos.column}
              </span>
              <span className="status-item">{activeTab.hasBom ? 'UTF-8 BOM' : 'UTF-8'}</span>
            </>
          )}
          <button
            className="status-btn status-mcp-btn"
            onClick={() => {
              setSettingsInitialSection('mcp');
              setSettingsOpen(true);
            }}
            title={
              mcpStatus?.running
                ? `MCP-сервер запущен: ${mcpStatus.url} (вызовов: ${mcpStatus.toolCallsCount}). Нажмите для настроек и копирования конфига.`
                : mcpStatus?.error
                  ? `Ошибка MCP-сервера: ${mcpStatus.error}`
                  : 'MCP-сервер остановлен. Нажмите, чтобы включить.'
            }
          >
            <span
              className={`status-mcp-dot ${mcpStatus?.running ? 'on' : mcpStatus?.error ? 'err' : ''}`}
            />
            MCP{mcpStatus?.running ? ` :${mcpStatus.port}` : ''}
          </button>
          <button className="status-btn" onClick={() => setBottomOpen((o) => !o)}>
            Консоль ({logs.length})
          </button>
          {appVersion && (
            <button
              className="status-btn status-version-btn"
              onClick={openReleasesTab}
              title="Открыть историю релизов и проверку обновлений"
            >
              v{appVersion}
              {hasUpdateAvailable && <span className="status-upd-dot" title="Доступно обновление" />}
            </button>
          )}
        </div>
      </div>

      {dirtyExtPopoverX !== null && Object.keys(dirtyExtensions).length > 0 && (
        <div
          className="status-dirty-popover"
          style={{ left: Math.max(8, Math.min(dirtyExtPopoverX, window.innerWidth - 280)) }}
        >
          <div className="status-dirty-popover-title">К загрузке в 1С при запуске:</div>
          <ul className="status-dirty-popover-list">
            {Object.values(dirtyExtensions).map((ext) => (
              <li key={ext.name}>
                <span className="status-mcp-dot on" />
                <span>{ext.name}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <QuickSearchModal
        open={quickSearchOpen}
        objects={allObjects}
        onClose={() => setQuickSearchOpen(false)}
        onSelectObject={handleExpandObject}
        onOpenBsl={(fp, t, s, l) => openBslFile(fp, t, s, l)}
        onOpenForm={(fxml, mod, t, s, l) => openFormTab(fxml, mod, t, s, l)}
      />

      <SymbolSearchModal
        open={symbolSearchOpen}
        rootPath={project?.rootPath ?? null}
        onClose={() => setSymbolSearchOpen(false)}
        onSelectSymbol={(entry, inSplit) => void handleSelectProjectSymbol(entry, inSplit)}
      />

      <SettingsModal
        open={settingsOpen}
        settings={oneCSettings}
        extensions={extensionsList}
        mcpStatus={mcpStatus}
        initialSection={settingsInitialSection}
        themeMode={themeMode}
        onChangeTheme={setThemeMode}
        appVersion={appVersion}
        projectName={project?.rootPath?.split(/[\\/]/).pop()}
        gitAccount={gitAccount}
        onSaveGitAccount={handleSaveGitAccount}
        onSignOutGitAccount={handleSignOutGitAccount}
        onClose={() => {
          setSettingsOpen(false);
          setSettingsInitialSection('default');
        }}
        onSave={(next) => {
          const prevExcluded = (oneCSettings.excludedDirs ?? '').trim();
          const nextExcluded = (next.excludedDirs ?? '').trim();
          saveSettings(next);
          if (prevExcluded !== nextExcluded && project?.rootPath) {
            void loadProjectPath(project.rootPath, parseExcludedDirs(next.excludedDirs));
          }
        }}
      />

      <DebugSettingsModal
        open={debugSettingsOpen}
        settings={oneCSettings}
        onClose={() => setDebugSettingsOpen(false)}
        onSave={saveSettings}
      />

      <WindowResizeGrip />

      <ProjectPickerModal
        open={projectPickerOpen}
        hasActiveProject={Boolean(project)}
        recentProjects={recentProjects}
        autoOpenLast={autoOpenLastProject}
        onToggleAutoOpenLast={(next) => {
          setAutoOpenLastProject(next);
          try {
            localStorage.setItem(STARTUP_AUTO_OPEN_KEY, next ? '1' : '0');
          } catch {
            // ignore
          }
        }}
        onPickFolder={() => {
          void (async () => {
            const dir = await window.ideApi.pickProjectFolder();
            if (dir) {
              setProjectPickerOpen(false);
              await loadProjectPath(dir);
            }
          })();
        }}
        onOpenRecent={(projectPath) => {
          setProjectPickerOpen(false);
          void loadProjectPath(projectPath);
        }}
        onRemoveRecent={(projectPath) => {
          setRecentProjects((prev) => {
            const norm = projectPath.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
            const next = prev.filter((x) => x.path.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase() !== norm);
            saveRecentProjects(next);
            return next;
          });
        }}
        onClose={() => setProjectPickerOpen(false)}
      />

      <UpdateModal info={updateInfo} onClose={() => setUpdateInfo(null)} />

      <BreakpointsModal
        open={breakpointsModalOpen}
        breakpoints={breakpoints}
        onClose={() => setBreakpointsModalOpen(false)}
        onJump={(bp) => void handleJumpToBreakpoint(bp)}
        onToggleEnabledMany={toggleBreakpointsEnabledMany}
        onRemoveMany={removeBreakpointsMany}
        onEditBreakpoint={(bp) => setEditingBreakpoint(bp)}
      />

      <BreakpointConditionModal
        breakpoint={editingBreakpoint}
        onClose={() => setEditingBreakpoint(null)}
        onSave={saveEditedBreakpoint}
      />

      <DebugEvaluateModal
        open={evaluateModal.open}
        initialExpression={evaluateModal.expr}
        session={debugSession}
        onClose={() => setEvaluateModal({ open: false, expr: '' })}
        onAddWatch={handleAddWatch}
      />

      <FormWizardModal
        open={Boolean(formWizardCtx)}
        model={formWizardCtx?.model ?? null}
        namePrefix={formWizardCtx?.namePrefix}
        extraExistingNames={formWizardCtx?.extraExistingNames}
        onClose={() => setFormWizardCtx(null)}
        onSubmit={handleFormWizardSubmit}
      />

      <EventHandlerModal
        request={eventCreateReq}
        onCancel={() => setEventCreateReq(null)}
        onConfirm={({ execMode, callType, handlerName }: { execMode: EventExecMode; callType: EventCallType; handlerName: string }) => {
          const req = eventCreateReq;
          setEventCreateReq(null);
          if (!req) return;
          const targetTab = tabsRef.current.find((t) => t.id === req.tabId);
          if (!targetTab) return;

          const prefix = req.extensionPrefix || 'Расш1_';
          const isInterceptor = callType !== 'normal';
          const callSuffix =
            callType === 'before'
              ? 'Перед'
              : callType === 'after'
                ? 'После'
                : callType === 'instead'
                  ? 'Вместо'
                  : '';
          let procName = handlerName;
          if (isInterceptor) {
            if (!procName.startsWith(prefix)) procName = `${prefix}${procName}`;
            if (callSuffix && !procName.endsWith(callSuffix)) procName = `${procName}${callSuffix}`;
          }

          // For form/element events bound in Form.xml (req.bindEvent), 1C binds them via <Events>,
          // NOT via BSL &Перед/&После method interceptors.
          const interceptorLine =
            !req.bindEvent && callType === 'before'
              ? `&Перед("${handlerName}")\n`
              : !req.bindEvent && callType === 'after'
                ? `&После("${handlerName}")\n`
                : !req.bindEvent && callType === 'instead'
                  ? `&Вместо("${handlerName}")\n`
                  : '';

          const mainDirective = execMode === 'server' ? '&НаСервере' : '&НаКлиенте';
          let bodyLine = '\t// Вставить содержимое обработчика.';
          let companionStub = '';

          if (execMode === 'clientAndServerNoContext') {
            const srvName = `${procName}НаСервереБезКонтекста`;
            bodyLine = `\t${srvName}();`;
            companionStub = `\n&НаСервереБезКонтекста\nПроцедура ${srvName}()\n\t// Вставить содержимое обработчика.\nКонецПроцедуры\n`;
          } else if (execMode === 'clientAndServer') {
            const srvName = `${procName}НаСервере`;
            bodyLine = `\t${srvName}();`;
            companionStub = `\n&НаСервере\nПроцедура ${srvName}()\n\t// Вставить содержимое обработчика.\nКонецПроцедуры\n`;
          } else if (!req.bindEvent && callType === 'instead') {
            bodyLine = `\t// ПродолжитьВызов(${req.paramSig});\n\t// Вставить содержимое обработчика.`;
          }

          const stub = `\n${mainDirective}\n${interceptorLine}Процедура ${procName}(${req.paramSig})\n${bodyLine}\nКонецПроцедуры\n${companionStub}`;
          const lines = targetTab.content.split(/\r?\n/);
          const regIdx = lines.findIndex((l) => /#Область\s+/i.test(l) && l.includes(req.regionName));
          let nextCode = targetTab.content;
          let targetLine = lines.length + 2;

          if (regIdx !== -1) {
            const closeIdx = lines.findIndex((l, idx) => idx > regIdx && /^#КонецОбласти(?:\s|$)/i.test(l.trim()));
            if (closeIdx !== -1) {
              lines.splice(closeIdx, 0, stub);
              nextCode = lines.join('\n');
              targetLine = closeIdx + 2;
            } else {
              nextCode = targetTab.content.trimEnd() + `\n${stub}\n`;
              targetLine = lines.length + 2;
            }
          } else {
            nextCode = targetTab.content.trimEnd() + `\n\n#Область ${req.regionName}\n${stub}\n#КонецОбласти\n`;
            targetLine = lines.length + 4;
          }

          const xmlCallType =
            callType === 'before'
              ? 'Before'
              : callType === 'after'
                ? 'After'
                : callType === 'instead'
                  ? 'Instead'
                  : undefined;
          req.bindEvent?.(procName, xmlCallType);

          setTabs((prev) =>
            prev.map((t) =>
              t.id === req.tabId
                ? { ...t, content: nextCode, scrollToLine: targetLine + Math.random() * 0.0001 }
                : t
            )
          );
          setFormSubViews((p) => ({ ...p, [req.tabId]: 'module' }));
          setRightTab('structure');
        }}
      />

      {pendingCloseTab && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ width: 430, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span>Сохранить изменения?</span>
              <button type="button" className="icon-btn" onClick={() => setPendingCloseTab(null)} title="Отмена">
                <X size={15} />
              </button>
            </div>
            <div className="modal-body" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--text-main)' }}>
                Во вкладке <b>«{pendingCloseTab.title}»</b> есть несохранённые изменения. Сохранить их перед закрытием?
              </div>
              <div className="modal-footer" style={{ paddingTop: 4, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn-primary-sm"
                  onClick={async () => {
                    const tabToClose = pendingCloseTab;
                    setPendingCloseTab(null);
                    await handleSaveTab(tabToClose);
                    forceCloseTab(tabToClose.id);
                  }}
                >
                  Сохранить
                </button>
                <button
                  type="button"
                  className="btn-danger-sm"
                  onClick={() => {
                    const id = pendingCloseTab.id;
                    setPendingCloseTab(null);
                    forceCloseTab(id);
                  }}
                >
                  Не сохранять
                </button>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => setPendingCloseTab(null)}
                >
                  Отмена
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {fileDropActive && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(2px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              padding: '24px 36px',
              borderRadius: 12,
              border: '2px dashed #3b82f6',
              background: 'var(--bg-panel)',
              color: 'var(--text-main)',
              fontSize: 15,
              fontWeight: 600,
              boxShadow: '0 12px 32px rgba(0,0,0,0.28)',
            }}
          >
            Отпустите файл .epf / .erf, чтобы открыть в Nexo BSL
          </div>
        </div>
      )}
    </div>
  );
};
