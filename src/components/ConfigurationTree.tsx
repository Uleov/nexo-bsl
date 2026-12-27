import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Code2,
  FileDown,
  FileText,
  FileUp,
  FolderDown,
  FolderUp,
  GitBranch,
  LayoutTemplate,
  Lock,
  Plus,
  Puzzle,
  Search,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import {
  CategorySummary,
  ExtensionActionKind,
  ExtensionListEntry,
  IndexedObject,
  MetadataAttributeProps,
  MetadataCategoryKey,
  MetadataXmlChildDiff,
  ObjectDetails,
  ProjectInfo,
  SourceSetInfo,
} from '../types';
import {
  IconAttributePill,
  IconCategory,
  IconCommandNode,
  IconCommonFolder,
  IconConfigRoot,
  IconDimension,
  IconFormNode,
  IconModuleNode,
  IconResource,
  IconTabularSection,
  IconTemplateNode,
} from './MetaIcons';

const COMMON_CATEGORY_SET = new Set<MetadataCategoryKey>([
  'Subsystems',
  'CommonModules',
  'SessionParameters',
  'Roles',
  'CommonAttributes',
  'ExchangePlans',
  'FilterCriteria',
  'EventSubscriptions',
  'ScheduledJobs',
  'Bots',
  'FunctionalOptions',
  'FunctionalOptionsParameters',
  'DefinedTypes',
  'SettingsStorages',
  'CommonCommands',
  'CommandGroups',
  'CommonForms',
  'CommonTemplates',
  'CommonPictures',
  'XDTOPackages',
  'WebServices',
  'HTTPServices',
  'WSReferences',
  'WebSocketClients',
  'IntegrationServices',
  'PaletteColors',
  'StyleItems',
  'Styles',
  'Languages',
]);

const CREATABLE_CATEGORIES: { key: MetadataCategoryKey; label: string }[] = [
  { key: 'Subsystems', label: 'Подсистема' },
  { key: 'CommonModules', label: 'Общий модуль' },
  { key: 'Roles', label: 'Роль' },
  { key: 'SessionParameters', label: 'Параметр сеанса' },
  { key: 'CommonAttributes', label: 'Общий реквизит' },
  { key: 'ExchangePlans', label: 'План обмена' },
  { key: 'EventSubscriptions', label: 'Подписка на событие' },
  { key: 'ScheduledJobs', label: 'Регламентное задание' },
  { key: 'FunctionalOptions', label: 'Функциональная опция' },
  { key: 'DefinedTypes', label: 'Определяемый тип' },
  { key: 'CommonCommands', label: 'Общая команда' },
  { key: 'CommonForms', label: 'Общая форма' },
  { key: 'HTTPServices', label: 'HTTP-сервис' },
  { key: 'WebServices', label: 'Web-сервис' },
  { key: 'Constants', label: 'Константа' },
  { key: 'Catalogs', label: 'Справочник' },
  { key: 'Documents', label: 'Документ' },
  { key: 'DocumentJournals', label: 'Журнал документов' },
  { key: 'Enums', label: 'Перечисление' },
  { key: 'Reports', label: 'Отчёт' },
  { key: 'DataProcessors', label: 'Обработка' },
  { key: 'ChartsOfCharacteristicTypes', label: 'План видов характеристик' },
  { key: 'ChartsOfAccounts', label: 'План счетов' },
  { key: 'ChartsOfCalculationTypes', label: 'План видов расчета' },
  { key: 'InformationRegisters', label: 'Регистр сведений' },
  { key: 'AccumulationRegisters', label: 'Регистр накопления' },
  { key: 'AccountingRegisters', label: 'Регистр бухгалтерии' },
  { key: 'CalculationRegisters', label: 'Регистр расчета' },
  { key: 'BusinessProcesses', label: 'Бизнес-процесс' },
  { key: 'Tasks', label: 'Задача' },
  { key: 'ExternalDataSources', label: 'Внешний источник данных' },
];

export type TreeChildAddKind =
  | 'Attribute'
  | 'Dimension'
  | 'Resource'
  | 'TabularSection'
  | 'EnumValue'
  | 'Form'
  | 'Command'
  | 'Template'
  | 'URLTemplate'
  | 'Operation'
  | 'IntegrationServiceChannel'
  | 'Column'
  | 'AccountingFlag'
  | 'ExtDimensionAccountingFlag'
  | 'AddressingAttribute';

interface ConfigurationTreeProps {
  reveal?: { object: IndexedObject; filePath?: string };
  project: ProjectInfo | null;
  categoriesBySet: Record<string, CategorySummary[]>;
  detailsCache: Record<string, ObjectDetails>;
  loadingObjectIds: Record<string, boolean>;
  onExpandObject: (obj: IndexedObject) => Promise<ObjectDetails> | void;
  onSelectMetadataObject?: (obj: IndexedObject, ss: SourceSetInfo) => void;
  onSelectMetadataForm?: (
    obj: IndexedObject,
    form: { name: string; synonym: string; formXmlPath: string; modulePath: string },
    ss: SourceSetInfo
  ) => void;
  onSelectMetadataAttr: (attr: MetadataAttributeProps) => void;
  onOpenBslFile: (filePath: string, title: string, subtitle: string, isLocked: boolean) => void;
  onOpenForm: (
    formXmlPath: string,
    modulePath: string,
    title: string,
    subtitle: string,
    isLocked: boolean
  ) => void;
  onOpenTextFile: (filePath: string, title: string, locked?: boolean) => void;
  onRunSourceSetExtAction?: (ss: SourceSetInfo, action: ExtensionActionKind, forcePickDir?: boolean) => void;
  onOpenExtensionsPanel?: () => void;
  onCreateMetadataObject?: (ss: SourceSetInfo, category: MetadataCategoryKey) => void;
  onOpenMetadataEditor?: (obj: IndexedObject, ss: SourceSetInfo) => void;
  onOpenObjectModule?: (obj: IndexedObject, ss: SourceSetInfo, moduleKind: string, label: string) => void;
  onOpenObjectDefaultForm?: (obj: IndexedObject, ss: SourceSetInfo, role: 'object' | 'list' | 'choice') => void;
  onSearchObjectReferences?: (obj: IndexedObject) => void;
  onDeleteMetadataObject?: (obj: IndexedObject, ss: SourceSetInfo) => void;
  onDeleteMetadataChildFromTree?: (
    obj: IndexedObject,
    ss: SourceSetInfo,
    kind: 'Attribute' | 'Dimension' | 'Resource' | 'TabularSection' | 'EnumValue' | 'Form',
    name: string,
    uuid?: string,
    tabularSectionName?: string
  ) => void;
  onAddMetadataChildToObj?: (
    obj: IndexedObject,
    ss: SourceSetInfo,
    kind: TreeChildAddKind,
    options?: { tabularSectionName?: string }
  ) => void;
  extensions?: ExtensionListEntry[];
  onBorrowObjectToExtension?: (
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
  ) => void;
  onRemoveSourceSetFromTree?: (ss: SourceSetInfo) => void;
  onPackExternalEpfErf?: (ss: SourceSetInfo) => void;
  changedFiles?: { absPath: string; status: 'M' | 'A' | 'D' | 'R' | 'U' }[];
  onRefreshGit?: () => void;
}

function TreeFilter({ onQuery }: { onQuery: (query: string) => void }) {
  const [filter, setFilter] = useState('');
  function update(value: string) {
    setFilter(value);
    React.startTransition(() => onQuery(value.trim().toLowerCase()));
  }
  return (
    <div className="sidebar-search">
      <Search size={13} className="muted-icon" />
      <input
        type="text"
        value={filter}
        onChange={(e) => update(e.target.value)}
        placeholder="Фильтр дерева..."
      />
      {filter && (
        <button className="clear-btn" onClick={() => update('')} title="Очистить">
          ×
        </button>
      )}
    </div>
  );
}

// Keep offscreen matches out of the DOM. Remember the measured height
// because expanded objects can have an arbitrary number of child rows.
function MatchBlock({ objects, render }: {
  objects: IndexedObject[];
  render: (obj: IndexedObject) => React.ReactNode;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const height = React.useRef(0);
  useEffect(() => {
    const node = ref.current!;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting && node.childElementCount) {
        height.current = entry.boundingClientRect.height;
      }
      setVisible(entry.isIntersecting);
    }, { root: node.closest('.tree-scroll'), rootMargin: '400px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} style={visible ? undefined : { height: height.current || objects.length * 22 }}>
      {visible && objects.map(render)}
    </div>
  );
}

function renderObjects(objects: IndexedObject[], query: string, render: (obj: IndexedObject) => React.ReactNode) {
  if (!query) return objects.map(render);
  const blocks = [];
  const size = 40;
  for (let i = 0; i < objects.length; i += size) {
    blocks.push(<MatchBlock key={i} objects={objects.slice(i, i + size)} render={render} />);
  }
  return blocks;
}

export const ConfigurationTree: React.FC<ConfigurationTreeProps> = React.memo(({
  project,
  reveal,
  categoriesBySet,
  detailsCache,
  loadingObjectIds,
  onExpandObject,
  onSelectMetadataObject,
  onSelectMetadataForm,
  onSelectMetadataAttr,
  onOpenBslFile,
  onOpenForm,
  onOpenTextFile,
  onRunSourceSetExtAction,
  onOpenExtensionsPanel,
  onCreateMetadataObject,
  onOpenMetadataEditor,
  onOpenObjectModule,
  onOpenObjectDefaultForm,
  onSearchObjectReferences,
  onDeleteMetadataObject,
  onDeleteMetadataChildFromTree,
  onAddMetadataChildToObj,
  extensions = [],
  onBorrowObjectToExtension,
  onRemoveSourceSetFromTree,
  onPackExternalEpfErf,
  changedFiles = [],
  onRefreshGit,
}) => {
  const [q, setQuery] = useState('');
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [xmlDiffCache, setXmlDiffCache] = useState<Record<string, MetadataXmlChildDiff>>({});
  const xmlDiffInFlight = React.useRef<Set<string>>(new Set());
  const scrollRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    if (scrollRef.current && q) scrollRef.current.scrollTop = 0;
  }, [q]);
  const [extCtxMenu, setExtCtxMenu] = useState<{
    x: number;
    y: number;
    ss: SourceSetInfo;
    addSubOpen?: boolean;
  } | null>(null);
  const [catCtxMenu, setCatCtxMenu] = useState<{
    x: number;
    y: number;
    ss: SourceSetInfo;
    category: MetadataCategoryKey;
    label: string;
  } | null>(null);
  const [objCtxMenu, setObjCtxMenu] = useState<{
    x: number;
    y: number;
    ss: SourceSetInfo;
    obj: IndexedObject;
    borrowSubOpen?: boolean;
    addSubOpen?: boolean;
  } | null>(null);
  const [formCtxMenu, setFormCtxMenu] = useState<{
    x: number;
    y: number;
    ss: SourceSetInfo;
    obj: IndexedObject;
    form: ObjectDetails['forms'][number];
    catLabel: string;
    borrowSubOpen?: boolean;
  } | null>(null);
  const [childCtxMenu, setChildCtxMenu] = useState<{
    x: number;
    y: number;
    ss: SourceSetInfo;
    obj: IndexedObject;
    kind: 'Attribute' | 'Dimension' | 'Resource' | 'TabularSection' | 'EnumValue' | 'Command' | 'Template';
    name: string;
    uuid?: string;
    tabularSectionName?: string;
    borrowSubOpen?: boolean;
  } | null>(null);
  const [focusedCat, setFocusedCat] = useState<{ ss: SourceSetInfo; category: MetadataCategoryKey } | null>(null);
  const [focusedSubFolder, setFocusedSubFolder] = useState<{
    id: string;
    ss: SourceSetInfo;
    obj: IndexedObject;
    kind: TreeChildAddKind;
    tabularSectionName?: string;
  } | null>(null);
  const [subFolderCtxMenu, setSubFolderCtxMenu] = useState<{
    x: number;
    y: number;
    ss: SourceSetInfo;
    obj: IndexedObject;
    kind: TreeChildAddKind;
    tabularSectionName?: string;
    label: string;
  } | null>(null);
  const [selectedObjId, setSelectedObjId] = useState<string | null>(null);
  const [selectedFormKey, setSelectedFormKey] = useState<string | null>(null);
  const [selectedLeafKey, setSelectedLeafKey] = useState<string | null>(null);
  const [selectedTreeChild, setSelectedTreeChild] = useState<{
    key: string;
    ss: SourceSetInfo;
    obj: IndexedObject;
    kind: 'Attribute' | 'Dimension' | 'Resource' | 'TabularSection' | 'EnumValue' | 'Form';
    name: string;
    uuid?: string;
    tabularSectionName?: string;
  } | null>(null);

  const borrowableExtensions = useMemo(() => {
    const map = new Map<string, { name: string; absPath: string }>();
    for (const ss of project?.sourceSets ?? []) {
      if (ss.type === 'EXTENSION') {
        map.set(ss.absPath.toLowerCase(), { name: ss.configName || ss.name, absPath: ss.absPath });
      }
    }
    for (const ext of extensions) {
      if (ext.xmlPath) {
        const key = ext.xmlPath.toLowerCase();
        if (!map.has(key)) {
          map.set(key, { name: ext.name, absPath: ext.xmlPath });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  }, [project, extensions]);

  useEffect(() => {
    const close = () => {
      setExtCtxMenu(null);
      setCatCtxMenu(null);
      setObjCtxMenu(null);
      setFormCtxMenu(null);
      setChildCtxMenu(null);
      setSubFolderCtxMenu(null);
    };
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Insert') return;
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (focusedSubFolder && !focusedSubFolder.obj.isLocked && onAddMetadataChildToObj) {
        e.preventDefault();
        onAddMetadataChildToObj(
          focusedSubFolder.obj,
          focusedSubFolder.ss,
          focusedSubFolder.kind,
          focusedSubFolder.tabularSectionName ? { tabularSectionName: focusedSubFolder.tabularSectionName } : undefined
        );
      } else if (focusedCat && !focusedCat.ss.isSupportLocked && onCreateMetadataObject) {
        e.preventDefault();
        onCreateMetadataObject(focusedCat.ss, focusedCat.category);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusedCat, focusedSubFolder, onCreateMetadataObject, onAddMetadataChildToObj]);
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    'set:main': true,
    'files:root': false,
  });

  const [filterKey, resetFilter] = useState(0);
  const selectedRow = React.useRef<HTMLDivElement>(null);
  const previousQuery = React.useRef('');
  const lastReveal = React.useRef<typeof reveal>(undefined);
  const pendingScroll = React.useRef(false);
  React.useLayoutEffect(() => {
    const isNewReveal = Boolean(reveal && reveal !== lastReveal.current);
    const requested = isNewReveal ? reveal!.object : undefined;
    const requestedFile = isNewReveal ? reveal!.filePath : undefined;
    const cleared = previousQuery.current && !q;
    previousQuery.current = q;
    lastReveal.current = reveal;
    if (!requested && !cleared) return;
    let obj = requested;
    if (!obj && selectedObjId) {
      for (const cats of Object.values(categoriesBySet)) {
        for (const cat of cats) {
          obj = cat.objects.find(o => o.id === selectedObjId);
          if (obj) break;
        }
        if (obj) break;
      }
    }
    if (!obj) {
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
      return;
    }

    const extraExpanded: Record<string, boolean> = {};
    if (requested) {
      resetFilter(k => k + 1);
      setQuery('');
      setSelectedTreeChild(null);
      setFocusedCat(null);
      setFocusedSubFolder(null);

      // Determine exact child node (Form / Template / Command / Module) from filePath
      const normFile = (requestedFile || '').replace(/\\/g, '/');
      const formMatch = normFile.match(/\/forms\/([^/]+)\//i);
      const tplMatch = !formMatch ? normFile.match(/\/templates\/([^/]+)\//i) : null;
      const cmdMatch = !formMatch && !tplMatch ? normFile.match(/\/commands\/([^/]+)\//i) : null;
      const modMatch = !formMatch && !tplMatch && !cmdMatch ? normFile.match(/\/ext\/[^/]+\.bsl$/i) : null;

      if (formMatch) {
        const fKey = `form:${obj.id}:${formMatch[1]}`;
        setSelectedObjId(null);
        setSelectedFormKey(fKey);
        setSelectedLeafKey(null);
        extraExpanded[`obj:${obj.id}`] = true;
        extraExpanded[`forms:${obj.id}`] = true;
        if (!detailsCache[obj.id]) void onExpandObject(obj);
      } else if (tplMatch) {
        const tKey = `tpl:${obj.id}:${tplMatch[1]}`;
        setSelectedObjId(null);
        setSelectedFormKey(null);
        setSelectedLeafKey(tKey);
        extraExpanded[`obj:${obj.id}`] = true;
        extraExpanded[`tpl:${obj.id}`] = true;
        if (!detailsCache[obj.id]) void onExpandObject(obj);
      } else if (cmdMatch) {
        const cKey = `cmd:${obj.id}:${cmdMatch[1]}`;
        setSelectedObjId(null);
        setSelectedFormKey(null);
        setSelectedLeafKey(cKey);
        extraExpanded[`obj:${obj.id}`] = true;
        extraExpanded[`cmds:${obj.id}`] = true;
        if (!detailsCache[obj.id]) void onExpandObject(obj);
      } else if (modMatch && requestedFile) {
        const mKey = `mod:${obj.id}:${requestedFile.replace(/\\/g, '/').toLowerCase()}`;
        setSelectedObjId(null);
        setSelectedFormKey(null);
        setSelectedLeafKey(mKey);
        extraExpanded[`obj:${obj.id}`] = true;
        if (!detailsCache[obj.id]) void onExpandObject(obj);
      } else {
        setSelectedObjId(obj.id);
        setSelectedFormKey(null);
        setSelectedLeafKey(null);
      }
    }
    pendingScroll.current = true;
    const name = obj.sourceSetName;
    setExpandedNodes(prev => ({
      ...prev,
      [`set:${name}`]: true,
      [`cat:${name}:${obj.category}`]: true,
      ...(COMMON_CATEGORY_SET.has(obj.category) ? { [`common:${name}`]: true } : {}),
      ...extraExpanded,
    }));
  }, [q, reveal, selectedObjId, categoriesBySet, detailsCache, onExpandObject]);

  React.useLayoutEffect(() => {
    if (!q && pendingScroll.current && selectedRow.current) {
      selectedRow.current.scrollIntoView({ block: 'center', inline: 'nearest' });
      pendingScroll.current = false;
    }
  }, [expandedNodes, q, selectedObjId, selectedFormKey, selectedLeafKey, detailsCache]);

  const toggle = (key: string) => {
    setExpandedNodes((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const searchIndex = useMemo(() => {
    const index = new Map<IndexedObject, string>();
    for (const cats of Object.values(categoriesBySet)) {
      for (const cat of cats) {
        for (const obj of cat.objects) {
          index.set(obj, obj.name.toLowerCase() + '\n' + obj.synonym.toLowerCase());
        }
      }
    }
    return index;
  }, [categoriesBySet]);

  const objectPathIndex = useMemo(() => {
    const map = new Map<string, { obj: IndexedObject; setName: string; catKey: MetadataCategoryKey }>();
    for (const [setName, cats] of Object.entries(categoriesBySet)) {
      for (const cat of cats) {
        for (const obj of cat.objects) {
          const normXml = obj.xmlPath.replace(/\\/g, '/').toLowerCase();
          const normDir = normXml.replace(/\.xml$/i, '');
          const entry = { obj, setName, catKey: cat.key };
          map.set(normXml, entry);
          map.set(normDir, entry);
        }
      }
    }
    return map;
  }, [categoriesBySet]);

  const changedMeta = useMemo(() => {
    type GitSt = 'M' | 'A' | 'D' | 'R' | 'U';
    const objStatus = new Map<string, GitSt>();
    const catCount = new Map<string, number>();
    const setCount = new Map<string, number>();
    const fileStatus = new Map<string, GitSt>();
    const formStatus = new Map<string, GitSt>();
    const cmdStatus = new Map<string, GitSt>();
    const tplStatus = new Map<string, GitSt>();
    const objDetailsList = new Map<string, Set<string>>();
    const objXmlById = new Map<string, string>();
    const dirPrefixes: { prefix: string; status: GitSt }[] = [];
    if (!changedFiles.length || objectPathIndex.size === 0) {
      return {
        objStatus,
        catCount,
        setCount,
        fileStatus,
        formStatus,
        cmdStatus,
        tplStatus,
        objDetailsList,
        objXmlById,
        dirPrefixes,
        totalObjects: 0,
      };
    }
    const statusPriority: Record<GitSt, number> = {
      M: 4,
      A: 3,
      U: 2,
      R: 2,
      D: 1,
    };
    const putStatus = (map: Map<string, GitSt>, key: string, st: GitSt) => {
      const prev = map.get(key);
      if (!prev || statusPriority[st] > statusPriority[prev]) map.set(key, st);
    };
    const addDetail = (objId: string, text: string) => {
      let s = objDetailsList.get(objId);
      if (!s) {
        s = new Set<string>();
        objDetailsList.set(objId, s);
      }
      s.add(text);
    };
    const moduleRussianName = (fileName: string): string => {
      const low = fileName.toLowerCase();
      if (low === 'objectmodule.bsl') return 'Модуль объекта';
      if (low === 'managermodule.bsl') return 'Модуль менеджера';
      if (low === 'recordsetmodule.bsl') return 'Модуль набора записей';
      if (low === 'valuemanagermodule.bsl') return 'Модуль менеджера значения';
      if (low === 'module.bsl') return 'Модуль';
      if (low === 'commandmodule.bsl') return 'Модуль команды';
      return fileName;
    };
    for (const cf of changedFiles) {
      const norm = cf.absPath.replace(/\\/g, '/').toLowerCase();
      if (norm.endsWith('/') || !/\.[a-z0-9]{1,8}$/i.test(norm)) {
        dirPrefixes.push({ prefix: norm.endsWith('/') ? norm : `${norm}/`, status: cf.status });
      }
      putStatus(fileStatus, norm, cf.status);
      let matched = objectPathIndex.get(norm);
      if (!matched) {
        let cur = norm;
        for (let i = 0; i < 6; i++) {
          const slash = cur.lastIndexOf('/');
          if (slash <= 0) break;
          cur = cur.slice(0, slash);
          matched = objectPathIndex.get(cur);
          if (matched) break;
        }
      }
      if (!matched) continue;
      const { obj, setName, catKey } = matched;
      const prev = objStatus.get(obj.id);
      if (!prev) {
        objStatus.set(obj.id, cf.status);
        objXmlById.set(obj.id, obj.xmlPath);
        const cKey = `${setName}:${catKey}`;
        catCount.set(cKey, (catCount.get(cKey) ?? 0) + 1);
        setCount.set(setName, (setCount.get(setName) ?? 0) + 1);
      } else if (statusPriority[cf.status] > statusPriority[prev]) {
        objStatus.set(obj.id, cf.status);
      }

      const normObjXml = obj.xmlPath.replace(/\\/g, '/').toLowerCase();
      const origNorm = cf.absPath.replace(/\\/g, '/');
      const formMatch = origNorm.match(/\/forms\/([^/]+)(?:\/|\.xml$)/i);
      const cmdMatch = origNorm.match(/\/commands\/([^/]+)(?:\/|\.xml$)/i);
      const tplMatch = origNorm.match(/\/templates\/([^/]+)(?:\/|\.xml$)/i);
      if (formMatch) {
        const fName = formMatch[1].replace(/\.xml$/i, '');
        putStatus(formStatus, `${obj.id}:${fName.toLowerCase()}`, cf.status);
        addDetail(obj.id, `Форма: ${fName}`);
      } else if (cmdMatch) {
        const cName = cmdMatch[1].replace(/\.xml$/i, '');
        putStatus(cmdStatus, `${obj.id}:${cName.toLowerCase()}`, cf.status);
        addDetail(obj.id, `Команда: ${cName}`);
      } else if (tplMatch) {
        const tName = tplMatch[1].replace(/\.xml$/i, '');
        putStatus(tplStatus, `${obj.id}:${tName.toLowerCase()}`, cf.status);
        addDetail(obj.id, `Макет: ${tName}`);
      } else if (norm === normObjXml) {
        addDetail(obj.id, 'Свойства / структура (XML)');
      } else {
        const base = origNorm.split('/').pop() || '';
        if (base) addDetail(obj.id, moduleRussianName(base));
      }
    }
    return {
      objStatus,
      catCount,
      setCount,
      fileStatus,
      formStatus,
      cmdStatus,
      tplStatus,
      objDetailsList,
      objXmlById,
      dirPrefixes,
      totalObjects: objStatus.size,
    };
  }, [objectPathIndex, changedFiles]);

  const getPathGitStatus = (filePath?: string): 'M' | 'A' | 'D' | 'R' | 'U' | undefined => {
    if (!onlyChanged || !filePath) return undefined;
    const norm = filePath.replace(/\\/g, '/').toLowerCase();
    const direct = changedMeta.fileStatus.get(norm);
    if (direct) return direct;
    for (const dp of changedMeta.dirPrefixes) {
      if (norm.startsWith(dp.prefix)) return dp.status;
    }
    return undefined;
  };

  useEffect(() => {
    setXmlDiffCache({});
    xmlDiffInFlight.current.clear();
  }, [changedFiles, detailsCache]);

  useEffect(() => {
    const rootPath = project?.rootPath;
    if (!onlyChanged || !rootPath || changedMeta.objXmlById.size === 0) return;
    let cancelled = false;
    for (const [key, isOpen] of Object.entries(expandedNodes)) {
      if (!isOpen || !key.startsWith('obj:')) continue;
      const objId = key.slice(4);
      const xmlPath = changedMeta.objXmlById.get(objId);
      if (!xmlPath || xmlDiffCache[objId] || xmlDiffInFlight.current.has(objId)) continue;
      xmlDiffInFlight.current.add(objId);
      void window.ideApi
        .gitGetMetadataXmlChildDiff(rootPath, xmlPath)
        .then((diff) => {
          if (cancelled) return;
          setXmlDiffCache((prev) => ({ ...prev, [objId]: diff }));
        })
        .catch(() => {
          // ignore
        })
        .finally(() => {
          xmlDiffInFlight.current.delete(objId);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [onlyChanged, expandedNodes, changedMeta, project?.rootPath, xmlDiffCache]);

  const gitStatusLabel = (st: 'M' | 'A' | 'D' | 'R' | 'U') => {
    switch (st) {
      case 'M':
        return 'Изменён (M)';
      case 'U':
        return 'Новый файл, не в Git (U)';
      case 'A':
        return 'Новый файл в индексе Git (A)';
      case 'D':
        return 'Удалён (D)';
      case 'R':
        return 'Переименован (R)';
    }
  };

  const filteredBySet = useMemo(() => {
    if (!q && !onlyChanged) return categoriesBySet;
    const out: Record<string, CategorySummary[]> = {};
    for (const [setName, cats] of Object.entries(categoriesBySet)) {
      out[setName] = cats
        .map((c) => {
          const baseObjs = onlyChanged
            ? c.objects.filter((obj) => changedMeta.objStatus.has(obj.id))
            : c.objects;
          if (!q) return { ...c, objects: baseObjs };
          if (c.label.toLowerCase().includes(q)) return { ...c, objects: baseObjs };
          return {
            ...c,
            objects: baseObjs.filter((obj) => searchIndex.get(obj)!.includes(q)),
          };
        })
        .filter((c) => c.objects.length > 0);
    }
    return out;
  }, [categoriesBySet, searchIndex, q, onlyChanged, changedMeta]);

  const handleToggleObject = async (obj: IndexedObject) => {
    const key = `obj:${obj.id}`;
    const isCurrentlyOpen = Boolean(expandedNodes[key]);
    if (isCurrentlyOpen) {
      setExpandedNodes((prev) => ({ ...prev, [key]: false }));
      return;
    }

    setExpandedNodes((prev) => ({ ...prev, [key]: true }));
    if (!detailsCache[obj.id] && !loadingObjectIds[obj.id]) {
      try {
        await onExpandObject(obj);
      } catch {
        // handled by UI retry row if needed
      }
    }
  };

  const handleOpenObjectDoubleClick = async (obj: IndexedObject, ss: SourceSetInfo, catLabel: string) => {
    const key = `obj:${obj.id}`;
    // Always keep expanded on double-click
    setExpandedNodes((prev) => ({ ...prev, [key]: true }));
    let det = detailsCache[obj.id];
    if (!det) {
      const loaded = await onExpandObject(obj);
      if (loaded) det = loaded;
    }
    const openEditorFirst = new Set<MetadataCategoryKey>([
      'HTTPServices',
      'WebServices',
      'IntegrationServices',
      'EventSubscriptions',
      'ScheduledJobs',
      'Subsystems',
      'FunctionalOptions',
      'FunctionalOptionsParameters',
      'SessionParameters',
      'DefinedTypes',
      'CommonAttributes',
      'FilterCriteria',
      'DocumentJournals',
      'Constants',
      'XDTOPackages',
      'WSReferences',
      'StyleItems',
      'Languages',
      'CommandGroups',
      'Bots',
    ]);
    if (obj.category === 'CommonForms' && det?.forms[0]) {
      const f = det.forms[0];
      onOpenForm(f.formXmlPath, f.modulePath, `${obj.name}`, `${catLabel} • ${obj.synonym}`, obj.isLocked);
    } else if (openEditorFirst.has(obj.category) && onOpenMetadataEditor) {
      onOpenMetadataEditor(obj, ss);
    } else if (det?.modules[0]) {
      const m = det.modules[0];
      if (m.filePath.toLowerCase().endsWith('.xml')) {
        onOpenTextFile(m.filePath, `${obj.name}: ${m.label}`);
      } else {
        onOpenBslFile(m.filePath, `${obj.name}: ${m.label}`, `${catLabel} • ${obj.synonym}`, obj.isLocked);
      }
    } else if (det?.forms[0]) {
      const f = det.forms[0];
      onOpenForm(f.formXmlPath, f.modulePath, `${obj.name}.Форма ${f.name}`, `${catLabel} • ${f.synonym}`, obj.isLocked);
    } else if (onOpenMetadataEditor) {
      onOpenMetadataEditor(obj, ss);
    } else {
      onOpenTextFile(obj.xmlPath, `${obj.name}.xml`);
    }
  };

  if (!project) {
    return (
      <div className="panel-empty">
        <p>Конфигурация не открыта.</p>
        <p className="muted">Нажмите «Открыть» в верхней панели.</p>
      </div>
    );
  }

  return (
    <div
      className="sidebar-column"
      tabIndex={-1}
      style={{ outline: 'none' }}
      onKeyDown={(e) => {
        if (e.key !== 'Delete' || !project) return;
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (selectedTreeChild && !selectedTreeChild.obj.isLocked && onDeleteMetadataChildFromTree) {
          e.preventDefault();
          e.stopPropagation();
          onDeleteMetadataChildFromTree(
            selectedTreeChild.obj,
            selectedTreeChild.ss,
            selectedTreeChild.kind,
            selectedTreeChild.name,
            selectedTreeChild.uuid,
            selectedTreeChild.tabularSectionName
          );
          return;
        }
        if (!selectedObjId || !onDeleteMetadataObject) return;
        for (const ss of project.sourceSets) {
          const cats = categoriesBySet[ss.name] ?? [];
          for (const cat of cats) {
            const found = cat.objects.find((o) => o.id === selectedObjId);
            if (found) {
              if (!found.isLocked) {
                e.preventDefault();
                e.stopPropagation();
                onDeleteMetadataObject(found, ss);
              }
              return;
            }
          }
        }
      }}
    >
      <div className="sidebar-header tree-sidebar-header">
        <span>КОНФИГУРАЦИЯ</span>
        <button
          type="button"
          className={`tree-changed-toggle ${onlyChanged ? 'active' : ''}`}
          onClick={() => {
            const next = !onlyChanged;
            setOnlyChanged(next);
            if (next && onRefreshGit) onRefreshGit();
          }}
          title={
            onlyChanged
              ? 'Показать все объекты дерева метаданных'
              : `Показать только изменённые (незакоммиченные) объекты метаданных (${changedMeta.totalObjects})`
          }
        >
          <GitBranch size={12} />
          <span>Изм.</span>
          {changedMeta.totalObjects > 0 && (
            <span className="tree-changed-count">{changedMeta.totalObjects}</span>
          )}
        </button>
      </div>

      <TreeFilter key={filterKey} onQuery={setQuery} />

      <div className="tree-scroll" ref={scrollRef}>
        {onlyChanged && changedMeta.totalObjects === 0 && (
          <div className="tree-changed-empty">
            <div>Нет незакоммиченных изменений в метаданных</div>
            <button
              type="button"
              className="btn-secondary-sm"
              onClick={() => setOnlyChanged(false)}
            >
              Показать всё дерево
            </button>
          </div>
        )}
        {project.sourceSets.map((ss: SourceSetInfo) => {
          const setKey = `set:${ss.name}`;
          const cats = filteredBySet[ss.name] ?? [];
          if (onlyChanged && cats.length === 0) return null;
          const isSetOpen = Boolean(expandedNodes[setKey] || q || onlyChanged);
          const isExt = ss.type === 'EXTENSION';
          const setChangedCount = changedMeta.setCount.get(ss.name) ?? 0;

          return (
            <div key={ss.name} className="tree-group">
              <div
                className="tree-row tree-row-root"
                onDoubleClick={() => toggle(setKey)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setCatCtxMenu(null);
                  setObjCtxMenu(null);
                  setExtCtxMenu({
                    x: Math.min(e.clientX, window.innerWidth - 310),
                    y: Math.min(e.clientY, window.innerHeight - 280),
                    ss,
                    addSubOpen: false,
                  });
                }}
                title={isExt ? `${ss.configSynonym} (ПКМ — загрузить/выгрузить расширение)` : ss.configSynonym}
              >
                <span
                  className="tree-chevron"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle(setKey);
                  }}
                >
                  {isSetOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </span>
                <IconConfigRoot isExtension={isExt} />
                <span className="tree-label" title={ss.configSynonym}>
                  {ss.configName || ss.name}
                </span>
                {(isExt || ss.type === 'EXTERNAL' || (ss.path && ss.path !== '.')) && (
                  <span className="badge-mini" style={{ flexShrink: 0, marginLeft: 0 }}>
                    {isExt
                      ? 'CFE'
                      : ss.type === 'EXTERNAL'
                      ? (ss.externalKind === 'erf' ? 'ERF' : 'EPF')
                      : ss.path}
                  </span>
                )}
                {onlyChanged && setChangedCount > 0 && (
                  <span
                    className="tree-git-set-badge"
                    title={`Незакоммиченных объектов: ${setChangedCount}`}
                  >
                    {setChangedCount}
                  </span>
                )}
                {ss.isSupportLocked && (
                  <span title="На поддержке">
                    <Lock size={12} className="lock-icon" />
                  </span>
                )}
                {(isExt || ss.type === 'EXTERNAL') && onRemoveSourceSetFromTree && (
                  <button
                    type="button"
                    className="tree-row-remove-btn"
                    title={
                      ss.type === 'EXTERNAL'
                        ? 'Убрать внешнюю обработку/отчёт из дерева (файлы на диске сохранятся)'
                        : 'Убрать расширение из дерева (файлы на диске сохранятся)'
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveSourceSetFromTree(ss);
                    }}
                  >
                    <X size={14} strokeWidth={2} />
                  </button>
                )}
              </div>

              {isSetOpen && (() => {
                const commonCats = cats.filter((c) => COMMON_CATEGORY_SET.has(c.key));
                const mainCats = cats.filter((c) => !COMMON_CATEGORY_SET.has(c.key));
                const commonKey = `common:${ss.name}`;
                const isCommonOpen = Boolean(expandedNodes[commonKey] || ((q || onlyChanged) && commonCats.length > 0));
                const commonTotal = commonCats.reduce((sum, c) => sum + c.objects.length, 0);

                const pad = (depth: number): React.CSSProperties => ({ paddingLeft: depth * 16 + 8 });
                const leafPad = (depth: number): React.CSSProperties => ({ paddingLeft: depth * 16 + 8 + 20 });

                const openSubCtx = (
                  e: React.MouseEvent,
                  obj: IndexedObject,
                  folderId: string,
                  kind: TreeChildAddKind,
                  label: string,
                  tabularSectionName?: string
                ) => {
                  if (!onAddMetadataChildToObj) return;
                  e.preventDefault();
                  e.stopPropagation();
                  setExtCtxMenu(null);
                  setCatCtxMenu(null);
                  setObjCtxMenu(null);
                  setFormCtxMenu(null);
                  setFocusedCat(null);
                  setSelectedObjId(null);
                  setSelectedFormKey(null);
                  setSelectedLeafKey(null);
                  setSelectedTreeChild(null);
                  setFocusedSubFolder({ id: folderId, ss, obj, kind, tabularSectionName });
                  setSubFolderCtxMenu({
                    x: Math.min(e.clientX, window.innerWidth - 240),
                    y: Math.min(e.clientY, window.innerHeight - 100),
                    ss,
                    obj,
                    kind,
                    tabularSectionName,
                    label,
                  });
                };

                const selectSub = (
                  obj: IndexedObject,
                  folderId: string,
                  kind: TreeChildAddKind,
                  tabularSectionName?: string
                ) => {
                  setFocusedCat(null);
                  setSelectedObjId(null);
                  setSelectedFormKey(null);
                  setSelectedLeafKey(null);
                  setSelectedTreeChild(null);
                  setFocusedSubFolder({ id: folderId, ss, obj, kind, tabularSectionName });
                };

                const renderCategoryBlock = (cat: CategorySummary, isNestedInCommon: boolean) => {
                  const catKey = `cat:${ss.name}:${cat.key}`;
                  const hasItems = cat.objects.length > 0;
                  const isCatOpen = hasItems && Boolean(expandedNodes[catKey] || q || onlyChanged);
                  const catChangedCount = changedMeta.catCount.get(`${ss.name}:${cat.key}`) ?? 0;
                  const catDepth = isNestedInCommon ? 2 : 1;
                  const objDepth = catDepth + 1;
                  const childDepth = objDepth + 1;
                  const leafDepth = childDepth + 1;
                  const subLeafDepth = leafDepth + 1;
                  const deepLeafDepth = subLeafDepth + 1;

                  return (
                    <div key={cat.key}>
                      <div
                        className={`tree-row ${
                          focusedCat?.ss.name === ss.name && focusedCat?.category === cat.key ? 'tree-row-focused' : ''
                        }`}
                        style={pad(catDepth)}
                        onClick={() => {
                          setFocusedCat({ ss, category: cat.key });
                          setFocusedSubFolder(null);
                          setSelectedObjId(null);
                          setSelectedFormKey(null);
                          setSelectedLeafKey(null);
                          setSelectedTreeChild(null);
                        }}
                        onDoubleClick={() => {
                          if (hasItems) toggle(catKey);
                        }}
                        onContextMenu={(e) => {
                          if (!onCreateMetadataObject) return;
                          e.preventDefault();
                          e.stopPropagation();
                          setExtCtxMenu(null);
                          setObjCtxMenu(null);
                          setFormCtxMenu(null);
                          setFocusedCat({ ss, category: cat.key });
                          setCatCtxMenu({
                            x: Math.min(e.clientX, window.innerWidth - 240),
                            y: Math.min(e.clientY, window.innerHeight - 100),
                            ss,
                            category: cat.key,
                            label: cat.label,
                          });
                        }}
                      >
                        {hasItems ? (
                          <span
                            className="tree-chevron"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggle(catKey);
                            }}
                          >
                            {isCatOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                          </span>
                        ) : (
                          <span style={{ display: 'inline-block', width: 16, flexShrink: 0 }} />
                        )}
                        <IconCategory category={cat.key} />
                        <span className="tree-label">
                          {cat.label}
                          {hasItems && <span className="count-muted"> ({cat.objects.length})</span>}
                        </span>
                      </div>

                      {isCatOpen &&
                        renderObjects(cat.objects, q, (obj) => {
                          const objKey = `obj:${obj.id}`;
                          const isObjOpen = Boolean(expandedNodes[objKey]);
                          const details = detailsCache[obj.id];
                          const isLoading = Boolean(loadingObjectIds[obj.id]);
                          const objGitStatus = onlyChanged ? changedMeta.objStatus.get(obj.id) : undefined;

                          return (
                            <div key={obj.id}>
                              <div
                                className={`tree-row ${selectedObjId === obj.id ? 'tree-row-focused' : ''}`}
                                ref={selectedObjId === obj.id ? selectedRow : undefined}
                                style={pad(objDepth)}
                                onClick={(e) => {
                                  if (e.detail > 1) return;
                                  setSelectedObjId(obj.id);
                                  setSelectedFormKey(null);
                                  setSelectedLeafKey(null);
                                  setSelectedTreeChild(null);
                                  setFocusedCat(null);
                                  setFocusedSubFolder(null);
                                  onSelectMetadataObject?.(obj, ss);
                                }}
                                onDoubleClick={() => handleOpenObjectDoubleClick(obj, ss, cat.label)}
                                onContextMenu={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setSelectedObjId(obj.id);
                                  setExtCtxMenu(null);
                                  setCatCtxMenu(null);
                                  setObjCtxMenu({
                                    x: Math.min(e.clientX, window.innerWidth - 290),
                                    y: Math.min(e.clientY, window.innerHeight - 360),
                                    ss,
                                    obj,
                                  });
                                  if (!detailsCache[obj.id]) {
                                    void onExpandObject(obj);
                                  }
                                }}
                                title={`${obj.name} (${obj.synonym})`}
                              >
                                <span
                                  className="tree-chevron"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleToggleObject(obj);
                                  }}
                                >
                                  {isObjOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                </span>
                                <IconCategory category={cat.key} isExtension={Boolean(obj.isAdopted)} />
                                <span className="tree-label">{obj.name}</span>
                                {objGitStatus && (() => {
                                  const changedParts = [...(changedMeta.objDetailsList.get(obj.id) ?? [])];
                                  const tip = changedParts.length > 0
                                    ? `${gitStatusLabel(objGitStatus)}\nИзменено: ${changedParts.join(', ')}`
                                    : gitStatusLabel(objGitStatus);
                                  return (
                                    <span
                                      className={`tree-git-badge st-${objGitStatus.toLowerCase()}`}
                                      title={tip}
                                    >
                                      {objGitStatus}
                                    </span>
                                  );
                                })()}
                                {obj.isLocked && <Lock size={11} className="lock-icon" />}
                              </div>

                              {isObjOpen && !details && isLoading && (
                                <div className="tree-row tree-leaf" style={leafPad(childDepth)}>
                                  <span className="tree-label muted">Загрузка...</span>
                                </div>
                              )}

                              {isObjOpen && details && (() => {
                                const xmlDiff = onlyChanged ? xmlDiffCache[obj.id] : undefined;
                                const isReg =
                                  obj.category === 'InformationRegisters' ||
                                  obj.category === 'AccumulationRegisters' ||
                                  obj.category === 'AccountingRegisters' ||
                                  obj.category === 'CalculationRegisters';
                                const hasStandardAttrs =
                                  isReg ||
                                  obj.category === 'Catalogs' ||
                                  obj.category === 'Documents' ||
                                  obj.category === 'Reports' ||
                                  obj.category === 'DataProcessors' ||
                                  obj.category === 'ChartsOfCharacteristicTypes' ||
                                  obj.category === 'ChartsOfAccounts' ||
                                  obj.category === 'ChartsOfCalculationTypes' ||
                                  obj.category === 'BusinessProcesses' ||
                                  obj.category === 'Tasks' ||
                                  obj.category === 'ExchangePlans';
                                const hasTabularSections =
                                  hasStandardAttrs && !isReg && obj.category !== 'ChartsOfAccounts';
                                const isEnum = obj.category === 'Enums';
                                const isHttp = obj.category === 'HTTPServices';
                                const isWs = obj.category === 'WebServices';
                                const isInt = obj.category === 'IntegrationServices';
                                const isJournal = obj.category === 'DocumentJournals';
                                const isCoa = obj.category === 'ChartsOfAccounts';
                                const isTask = obj.category === 'Tasks';
                                const isSubsys = obj.category === 'Subsystems';
                                const hasFormsCmdsTpls = hasStandardAttrs || isEnum || isJournal;
                                const primaryModule = details.modules[0];
                                const hasAnyContent =
                                  details.dimensions.length > 0 ||
                                  details.resources.length > 0 ||
                                  details.attributes.length > 0 ||
                                  details.tabularSections.length > 0 ||
                                  details.forms.length > 0 ||
                                  details.commands.length > 0 ||
                                  details.templates.length > 0 ||
                                  details.modules.length > 0 ||
                                  (details.enumValues?.length ?? 0) > 0 ||
                                  (details.urlTemplates?.length ?? 0) > 0 ||
                                  (details.wsOperations?.length ?? 0) > 0 ||
                                  (details.integrationChannels?.length ?? 0) > 0 ||
                                  (details.journalColumns?.length ?? 0) > 0 ||
                                  (details.accountingFlags?.length ?? 0) > 0 ||
                                  (details.addressingAttributes?.length ?? 0) > 0 ||
                                  (details.childSubsystems?.length ?? 0) > 0;

                                return (
                                <div className="obj-children">
                                  {(isHttp || (details.urlTemplates && details.urlTemplates.length > 0)) && (
                                    <SubFolder
                                      id={`urls:${obj.id}`}
                                      depth={childDepth}
                                      label={
                                        details.urlTemplates && details.urlTemplates.length > 0
                                          ? `Шаблоны URL (${details.urlTemplates.length})`
                                          : 'Шаблоны URL'
                                      }
                                      empty={!details.urlTemplates || details.urlTemplates.length === 0}
                                      expanded={expandedNodes[`urls:${obj.id}`] ?? true}
                                      focused={focusedSubFolder?.id === `urls:${obj.id}`}
                                      onSelect={() => selectSub(obj, `urls:${obj.id}`, 'URLTemplate')}
                                      onContextMenu={(e) => openSubCtx(e, obj, `urls:${obj.id}`, 'URLTemplate', 'Добавить шаблон URL')}
                                      onToggle={() => toggle(`urls:${obj.id}`)}
                                      icon={<IconCategory category="HTTPServices" />}
                                    >
                                      {(details.urlTemplates ?? []).map((ut) => {
                                        const utKey = `ut:${obj.id}:${ut.name}`;
                                        const isUtOpen = expandedNodes[utKey] ?? true;
                                        return (
                                          <div key={ut.uuid || ut.name}>
                                            <div
                                              className="tree-row clickable"
                                              style={pad(leafDepth)}
                                              onDoubleClick={() => onOpenMetadataEditor && onOpenMetadataEditor(obj, ss)}
                                              title={`Шаблон: ${ut.template || '/'}`}
                                            >
                                              {ut.methods.length > 0 ? (
                                                <span
                                                  className="tree-chevron"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    toggle(utKey);
                                                  }}
                                                >
                                                  {isUtOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                                                </span>
                                              ) : (
                                                <span style={{ display: 'inline-block', width: 16, flexShrink: 0 }} />
                                              )}
                                              <IconCommandNode />
                                              <span className="tree-label">
                                                {ut.name}
                                                {ut.template && <span className="type-hint">{ut.template}</span>}
                                              </span>
                                            </div>
                                            {isUtOpen && ut.methods.length > 0 && (
                                              <SubFolder
                                                id={`utm:${obj.id}:${ut.name}`}
                                                depth={subLeafDepth}
                                                label={`Методы (${ut.methods.length})`}
                                                expanded={expandedNodes[`utm:${obj.id}:${ut.name}`] ?? true}
                                                onToggle={() => toggle(`utm:${obj.id}:${ut.name}`)}
                                                icon={<IconModuleNode />}
                                              >
                                                {ut.methods.map((mt) => (
                                                  <div
                                                    key={mt.uuid || mt.name}
                                                    className="tree-row tree-leaf clickable"
                                                    style={leafPad(deepLeafDepth)}
                                                    onClick={() => {
                                                      if (primaryModule) {
                                                        onOpenBslFile(
                                                          primaryModule.filePath,
                                                          `${obj.name}: ${primaryModule.label}`,
                                                          `${ut.template} [${mt.httpMethod}] → ${mt.handler}`,
                                                          obj.isLocked
                                                        );
                                                      }
                                                    }}
                                                    title={`${mt.httpMethod} ${ut.template} → Обработчик: ${mt.handler}`}
                                                  >
                                                    <IconAttributePill />
                                                    <span className="tree-label">
                                                      {mt.name}
                                                      <span className="type-hint">{mt.httpMethod}</span>
                                                    </span>
                                                  </div>
                                                ))}
                                              </SubFolder>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </SubFolder>
                                  )}

                                  {(isWs || (details.wsOperations && details.wsOperations.length > 0)) && (
                                    <SubFolder
                                      id={`wsops:${obj.id}`}
                                      depth={childDepth}
                                      label={
                                        details.wsOperations && details.wsOperations.length > 0
                                          ? `Операции (${details.wsOperations.length})`
                                          : 'Операции'
                                      }
                                      empty={!details.wsOperations || details.wsOperations.length === 0}
                                      expanded={expandedNodes[`wsops:${obj.id}`] ?? true}
                                      focused={focusedSubFolder?.id === `wsops:${obj.id}`}
                                      onSelect={() => selectSub(obj, `wsops:${obj.id}`, 'Operation')}
                                      onContextMenu={(e) => openSubCtx(e, obj, `wsops:${obj.id}`, 'Operation', 'Добавить операцию')}
                                      onToggle={() => toggle(`wsops:${obj.id}`)}
                                      icon={<IconCommandNode />}
                                    >
                                      {(details.wsOperations ?? []).map((op) => {
                                        const opKey = `wsop:${obj.id}:${op.name}`;
                                        const isOpOpen = Boolean(expandedNodes[opKey]);
                                        return (
                                          <div key={op.uuid || op.name}>
                                            <div
                                              className="tree-row clickable"
                                              style={pad(leafDepth)}
                                              onDoubleClick={() => {
                                                if (primaryModule) {
                                                  onOpenBslFile(
                                                    primaryModule.filePath,
                                                    `${obj.name}: ${primaryModule.label}`,
                                                    `Операция ${op.name} → ${op.procedureName}`,
                                                    obj.isLocked
                                                  );
                                                }
                                              }}
                                              title={`Операция ${op.name} (${op.returnType}) → ${op.procedureName}`}
                                            >
                                              {op.parameters.length > 0 ? (
                                                <span
                                                  className="tree-chevron"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    toggle(opKey);
                                                  }}
                                                >
                                                  {isOpOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                                                </span>
                                              ) : (
                                                <span style={{ display: 'inline-block', width: 16, flexShrink: 0 }} />
                                              )}
                                              <IconCommandNode />
                                              <span className="tree-label">
                                                {op.name}
                                                {op.returnType && <span className="type-hint">{op.returnType}</span>}
                                              </span>
                                            </div>
                                            {isOpOpen && op.parameters.length > 0 && (
                                              <SubFolder
                                                id={`wsp:${obj.id}:${op.name}`}
                                                depth={subLeafDepth}
                                                label={`Параметры (${op.parameters.length})`}
                                                expanded={expandedNodes[`wsp:${obj.id}:${op.name}`] ?? true}
                                                onToggle={() => toggle(`wsp:${obj.id}:${op.name}`)}
                                                icon={<IconAttributePill />}
                                              >
                                                {op.parameters.map((pm) => (
                                                  <div
                                                    key={pm.uuid || pm.name}
                                                    className="tree-row tree-leaf"
                                                    style={leafPad(deepLeafDepth)}
                                                    title={`${pm.direction}: ${pm.valueType}`}
                                                  >
                                                    <IconAttributePill />
                                                    <span className="tree-label">
                                                      {pm.name}
                                                      <span className="type-hint">
                                                        {pm.direction} • {pm.valueType}
                                                      </span>
                                                    </span>
                                                  </div>
                                                ))}
                                              </SubFolder>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </SubFolder>
                                  )}

                                  {(isInt || (details.integrationChannels && details.integrationChannels.length > 0)) && (
                                    <SubFolder
                                      id={`intch:${obj.id}`}
                                      depth={childDepth}
                                      label={
                                        details.integrationChannels && details.integrationChannels.length > 0
                                          ? `Каналы (${details.integrationChannels.length})`
                                          : 'Каналы'
                                      }
                                      empty={!details.integrationChannels || details.integrationChannels.length === 0}
                                      expanded={expandedNodes[`intch:${obj.id}`] ?? true}
                                      focused={focusedSubFolder?.id === `intch:${obj.id}`}
                                      onSelect={() => selectSub(obj, `intch:${obj.id}`, 'IntegrationServiceChannel')}
                                      onContextMenu={(e) =>
                                        openSubCtx(e, obj, `intch:${obj.id}`, 'IntegrationServiceChannel', 'Добавить канал')
                                      }
                                      onToggle={() => toggle(`intch:${obj.id}`)}
                                      icon={<IconCategory category="IntegrationServices" />}
                                    >
                                      {(details.integrationChannels ?? []).map((ch) => (
                                        <div
                                          key={ch.uuid || ch.name}
                                          className="tree-row tree-leaf clickable"
                                          style={leafPad(leafDepth)}
                                          onClick={() => {
                                            if (primaryModule) {
                                              onOpenBslFile(
                                                primaryModule.filePath,
                                                `${obj.name}: ${primaryModule.label}`,
                                                `Канал ${ch.name} (${ch.direction})`,
                                                obj.isLocked
                                              );
                                            }
                                          }}
                                          title={`${ch.externalChannelName || ch.name} (${ch.direction})`}
                                        >
                                          <IconAttributePill />
                                          <span className="tree-label">
                                            {ch.name}
                                            <span className="type-hint">{ch.direction}</span>
                                          </span>
                                        </div>
                                      ))}
                                    </SubFolder>
                                  )}

                                  {(isJournal || (details.journalColumns && details.journalColumns.length > 0)) && (
                                    <SubFolder
                                      id={`jcols:${obj.id}`}
                                      depth={childDepth}
                                      label={
                                        details.journalColumns && details.journalColumns.length > 0
                                          ? `Графы (${details.journalColumns.length})`
                                          : 'Графы'
                                      }
                                      empty={!details.journalColumns || details.journalColumns.length === 0}
                                      expanded={expandedNodes[`jcols:${obj.id}`] ?? true}
                                      focused={focusedSubFolder?.id === `jcols:${obj.id}`}
                                      onSelect={() => selectSub(obj, `jcols:${obj.id}`, 'Column')}
                                      onContextMenu={(e) => openSubCtx(e, obj, `jcols:${obj.id}`, 'Column', 'Добавить графу')}
                                      onToggle={() => toggle(`jcols:${obj.id}`)}
                                      icon={<IconAttributePill />}
                                    >
                                      {(details.journalColumns ?? []).map((col) => (
                                        <div
                                          key={col.uuid || col.name}
                                          className="tree-row tree-leaf clickable"
                                          style={leafPad(leafDepth)}
                                          onClick={() => onOpenMetadataEditor && onOpenMetadataEditor(obj, ss)}
                                          title={`${col.synonym || col.name} (${col.references.length} ссылок)`}
                                        >
                                          <IconAttributePill />
                                          <span className="tree-label">
                                            {col.name}
                                            {col.references.length > 0 && (
                                              <span className="type-hint">{col.references.length} рекв.</span>
                                            )}
                                          </span>
                                        </div>
                                      ))}
                                    </SubFolder>
                                  )}

                                  {(isCoa || (details.accountingFlags && details.accountingFlags.length > 0)) && (
                                    <SubFolder
                                      id={`aflags:${obj.id}`}
                                      depth={childDepth}
                                      label={
                                        details.accountingFlags && details.accountingFlags.length > 0
                                          ? `Признаки учета (${details.accountingFlags.length})`
                                          : 'Признаки учета'
                                      }
                                      empty={!details.accountingFlags || details.accountingFlags.length === 0}
                                      expanded={Boolean(expandedNodes[`aflags:${obj.id}`])}
                                      focused={focusedSubFolder?.id === `aflags:${obj.id}`}
                                      onSelect={() => selectSub(obj, `aflags:${obj.id}`, 'AccountingFlag')}
                                      onContextMenu={(e) => openSubCtx(e, obj, `aflags:${obj.id}`, 'AccountingFlag', 'Добавить признак учета')}
                                      onToggle={() => toggle(`aflags:${obj.id}`)}
                                      icon={<IconAttributePill />}
                                    >
                                      {(details.accountingFlags ?? []).map((fl) => (
                                        <div key={fl.uuid || fl.name} className="tree-row tree-leaf" style={leafPad(leafDepth)}>
                                          <IconAttributePill />
                                          <span className="tree-label">{fl.name}</span>
                                        </div>
                                      ))}
                                    </SubFolder>
                                  )}

                                  {(isCoa || (details.extDimensionAccountingFlags && details.extDimensionAccountingFlags.length > 0)) && (
                                    <SubFolder
                                      id={`eaflags:${obj.id}`}
                                      depth={childDepth}
                                      label={
                                        details.extDimensionAccountingFlags && details.extDimensionAccountingFlags.length > 0
                                          ? `Признаки учета субконто (${details.extDimensionAccountingFlags.length})`
                                          : 'Признаки учета субконто'
                                      }
                                      empty={!details.extDimensionAccountingFlags || details.extDimensionAccountingFlags.length === 0}
                                      expanded={Boolean(expandedNodes[`eaflags:${obj.id}`])}
                                      focused={focusedSubFolder?.id === `eaflags:${obj.id}`}
                                      onSelect={() => selectSub(obj, `eaflags:${obj.id}`, 'ExtDimensionAccountingFlag')}
                                      onContextMenu={(e) =>
                                        openSubCtx(e, obj, `eaflags:${obj.id}`, 'ExtDimensionAccountingFlag', 'Добавить признак субконто')
                                      }
                                      onToggle={() => toggle(`eaflags:${obj.id}`)}
                                      icon={<IconAttributePill />}
                                    >
                                      {(details.extDimensionAccountingFlags ?? []).map((fl) => (
                                        <div key={fl.uuid || fl.name} className="tree-row tree-leaf" style={leafPad(leafDepth)}>
                                          <IconAttributePill />
                                          <span className="tree-label">{fl.name}</span>
                                        </div>
                                      ))}
                                    </SubFolder>
                                  )}

                                  {(isTask || (details.addressingAttributes && details.addressingAttributes.length > 0)) && (
                                    <SubFolder
                                      id={`addr:${obj.id}`}
                                      depth={childDepth}
                                      label={
                                        details.addressingAttributes && details.addressingAttributes.length > 0
                                          ? `Реквизиты адресации (${details.addressingAttributes.length})`
                                          : 'Реквизиты адресации'
                                      }
                                      empty={!details.addressingAttributes || details.addressingAttributes.length === 0}
                                      expanded={Boolean(expandedNodes[`addr:${obj.id}`])}
                                      focused={focusedSubFolder?.id === `addr:${obj.id}`}
                                      onSelect={() => selectSub(obj, `addr:${obj.id}`, 'AddressingAttribute')}
                                      onContextMenu={(e) =>
                                        openSubCtx(e, obj, `addr:${obj.id}`, 'AddressingAttribute', 'Добавить реквизит адресации')
                                      }
                                      onToggle={() => toggle(`addr:${obj.id}`)}
                                      icon={<IconDimension />}
                                    >
                                      {(details.addressingAttributes ?? []).map((aa) => (
                                        <div
                                          key={aa.name}
                                          className="tree-row tree-leaf clickable"
                                          style={leafPad(leafDepth)}
                                          onClick={() => onSelectMetadataAttr(aa)}
                                          title={`${aa.synonym || aa.name} — ${aa.typeText}`}
                                        >
                                          <IconDimension />
                                          <span className="tree-label">
                                            {aa.name}
                                            <span className="type-hint">{aa.typeText}</span>
                                          </span>
                                        </div>
                                      ))}
                                    </SubFolder>
                                  )}

                                  {isSubsys && details.childSubsystems && details.childSubsystems.length > 0 && (
                                    <SubFolder
                                      id={`csub:${obj.id}`}
                                      depth={childDepth}
                                      label={`Подсистемы (${details.childSubsystems.length})`}
                                      expanded={expandedNodes[`csub:${obj.id}`] ?? true}
                                      onToggle={() => toggle(`csub:${obj.id}`)}
                                      icon={<IconCategory category="Subsystems" />}
                                    >
                                      {details.childSubsystems.map((cs) => (
                                        <div key={cs} className="tree-row tree-leaf" style={leafPad(leafDepth)}>
                                          <IconCategory category="Subsystems" />
                                          <span className="tree-label">{cs}</span>
                                        </div>
                                      ))}
                                    </SubFolder>
                                  )}

                                  {(isReg || details.dimensions.length > 0) && (
                                    <SubFolder
                                      id={`dim:${obj.id}`}
                                      depth={childDepth}
                                      label={details.dimensions.length > 0 ? `Измерения (${details.dimensions.length})` : 'Измерения'}
                                      empty={details.dimensions.length === 0}
                                      expanded={Boolean(expandedNodes[`dim:${obj.id}`])}
                                      focused={focusedSubFolder?.id === `dim:${obj.id}`}
                                      hasDot={Boolean(xmlDiff && Object.keys(xmlDiff.dimensions).length > 0)}
                                      onSelect={() => selectSub(obj, `dim:${obj.id}`, 'Dimension')}
                                      onContextMenu={(e) => openSubCtx(e, obj, `dim:${obj.id}`, 'Dimension', 'Добавить')}
                                      onToggle={() => toggle(`dim:${obj.id}`)}
                                      icon={<IconDimension />}
                                    >
                                      {details.dimensions.map((d) => {
                                        const cKey = `dim:${obj.id}:${d.name}`;
                                        const dimGitSt = xmlDiff?.dimensions[d.name];
                                        return (
                                          <div
                                            key={d.name}
                                            className={`tree-row tree-leaf clickable ${
                                              selectedTreeChild?.key === cKey ? 'tree-row-focused' : ''
                                            }`}
                                            style={leafPad(leafDepth)}
                                              onClick={() => {
                                                setFocusedCat(null);
                                                setFocusedSubFolder(null);
                                                setSelectedObjId(null);
                                                setSelectedFormKey(null);
                                                setSelectedLeafKey(null);
                                                setSelectedTreeChild({
                                                  key: cKey,
                                                  ss,
                                                  obj,
                                                  kind: 'Dimension',
                                                  name: d.name,
                                                  uuid: d.uuid,
                                                });
                                                onSelectMetadataAttr(d);
                                              }}
                                              onContextMenu={(e) => {
                                                if (!(ss.type === 'CONFIGURATION' && onBorrowObjectToExtension) && (obj.isLocked || !onDeleteMetadataChildFromTree)) return;
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setFocusedCat(null);
                                                setFocusedSubFolder(null);
                                                setSelectedObjId(null);
                                                setSelectedFormKey(null);
                                                setExtCtxMenu(null);
                                                setCatCtxMenu(null);
                                                setObjCtxMenu(null);
                                                setFormCtxMenu(null);
                                                setSubFolderCtxMenu(null);
                                                setSelectedTreeChild({
                                                  key: cKey,
                                                  ss,
                                                  obj,
                                                  kind: 'Dimension',
                                                  name: d.name,
                                                  uuid: d.uuid,
                                                });
                                                setChildCtxMenu({
                                                  x: Math.min(e.clientX, window.innerWidth - 220),
                                                  y: Math.min(e.clientY, window.innerHeight - 100),
                                                  ss,
                                                  obj,
                                                  kind: 'Dimension',
                                                  name: d.name,
                                                  uuid: d.uuid,
                                                });
                                              }}
                                            title={`${d.synonym || d.name} — ${d.typeText}`}
                                          >
                                            <IconDimension isExtension={d.objectBelonging === 'Adopted'} />
                                            <span className="tree-label">
                                              {d.name}
                                              <span className="type-hint">{d.typeText}</span>
                                            </span>
                                            {dimGitSt && (
                                              <span
                                                className={`tree-git-badge st-${dimGitSt.toLowerCase()}`}
                                                title={`Измерение «${d.name}»: ${gitStatusLabel(dimGitSt)}`}
                                              >
                                                {dimGitSt}
                                              </span>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </SubFolder>
                                  )}

                                  {(isReg || details.resources.length > 0) && (
                                    <SubFolder
                                      id={`res:${obj.id}`}
                                      depth={childDepth}
                                      label={details.resources.length > 0 ? `Ресурсы (${details.resources.length})` : 'Ресурсы'}
                                      empty={details.resources.length === 0}
                                      expanded={Boolean(expandedNodes[`res:${obj.id}`])}
                                      focused={focusedSubFolder?.id === `res:${obj.id}`}
                                      hasDot={Boolean(xmlDiff && Object.keys(xmlDiff.resources).length > 0)}
                                      onSelect={() => selectSub(obj, `res:${obj.id}`, 'Resource')}
                                      onContextMenu={(e) => openSubCtx(e, obj, `res:${obj.id}`, 'Resource', 'Добавить')}
                                      onToggle={() => toggle(`res:${obj.id}`)}
                                      icon={<IconResource />}
                                    >
                                      {details.resources.map((r) => {
                                        const cKey = `res:${obj.id}:${r.name}`;
                                        const resGitSt = xmlDiff?.resources[r.name];
                                        return (
                                          <div
                                            key={r.name}
                                            className={`tree-row tree-leaf clickable ${
                                              selectedTreeChild?.key === cKey ? 'tree-row-focused' : ''
                                            }`}
                                            style={leafPad(leafDepth)}
                                              onClick={() => {
                                                setFocusedCat(null);
                                                setFocusedSubFolder(null);
                                                setSelectedObjId(null);
                                                setSelectedFormKey(null);
                                                setSelectedLeafKey(null);
                                                setSelectedTreeChild({
                                                  key: cKey,
                                                  ss,
                                                  obj,
                                                  kind: 'Resource',
                                                  name: r.name,
                                                  uuid: r.uuid,
                                                });
                                                onSelectMetadataAttr(r);
                                              }}
                                              onContextMenu={(e) => {
                                                if (!(ss.type === 'CONFIGURATION' && onBorrowObjectToExtension) && (obj.isLocked || !onDeleteMetadataChildFromTree)) return;
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setFocusedCat(null);
                                                setFocusedSubFolder(null);
                                                setSelectedObjId(null);
                                                setSelectedFormKey(null);
                                                setExtCtxMenu(null);
                                                setCatCtxMenu(null);
                                                setObjCtxMenu(null);
                                                setFormCtxMenu(null);
                                                setSubFolderCtxMenu(null);
                                                setSelectedTreeChild({
                                                  key: cKey,
                                                  ss,
                                                  obj,
                                                  kind: 'Resource',
                                                  name: r.name,
                                                  uuid: r.uuid,
                                                });
                                                setChildCtxMenu({
                                                  x: Math.min(e.clientX, window.innerWidth - 220),
                                                  y: Math.min(e.clientY, window.innerHeight - 100),
                                                  ss,
                                                  obj,
                                                  kind: 'Resource',
                                                  name: r.name,
                                                  uuid: r.uuid,
                                                });
                                              }}
                                            title={`${r.synonym || r.name} — ${r.typeText}`}
                                          >
                                            <IconResource isExtension={r.objectBelonging === 'Adopted'} />
                                            <span className="tree-label">
                                              {r.name}
                                              <span className="type-hint">{r.typeText}</span>
                                            </span>
                                            {resGitSt && (
                                              <span
                                                className={`tree-git-badge st-${resGitSt.toLowerCase()}`}
                                                title={`Ресурс «${r.name}»: ${gitStatusLabel(resGitSt)}`}
                                              >
                                                {resGitSt}
                                              </span>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </SubFolder>
                                  )}

                                  {(hasStandardAttrs || details.attributes.length > 0) && (
                                    <SubFolder
                                      id={`attr:${obj.id}`}
                                      depth={childDepth}
                                      label={details.attributes.length > 0 ? `Реквизиты (${details.attributes.length})` : 'Реквизиты'}
                                      empty={details.attributes.length === 0}
                                      expanded={Boolean(expandedNodes[`attr:${obj.id}`])}
                                      focused={focusedSubFolder?.id === `attr:${obj.id}`}
                                      hasDot={Boolean(xmlDiff && Object.keys(xmlDiff.attributes).length > 0)}
                                      onSelect={() => selectSub(obj, `attr:${obj.id}`, 'Attribute')}
                                      onContextMenu={(e) => openSubCtx(e, obj, `attr:${obj.id}`, 'Attribute', 'Добавить')}
                                      onToggle={() => toggle(`attr:${obj.id}`)}
                                      icon={<IconAttributePill />}
                                    >
                                      {details.attributes.map((a) => {
                                        const cKey = `attr:${obj.id}:${a.name}`;
                                        const attrGitSt = xmlDiff?.attributes[a.name];
                                        return (
                                          <div
                                            key={a.name}
                                            className={`tree-row tree-leaf clickable ${
                                              selectedTreeChild?.key === cKey ? 'tree-row-focused' : ''
                                            }`}
                                            style={leafPad(leafDepth)}
                                              onClick={() => {
                                                setFocusedCat(null);
                                                setFocusedSubFolder(null);
                                                setSelectedObjId(null);
                                                setSelectedFormKey(null);
                                                setSelectedLeafKey(null);
                                                setSelectedTreeChild({
                                                  key: cKey,
                                                  ss,
                                                  obj,
                                                  kind: 'Attribute',
                                                  name: a.name,
                                                  uuid: a.uuid,
                                                });
                                                onSelectMetadataAttr(a);
                                              }}
                                              onContextMenu={(e) => {
                                                if (!(ss.type === 'CONFIGURATION' && onBorrowObjectToExtension) && (obj.isLocked || !onDeleteMetadataChildFromTree)) return;
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setFocusedCat(null);
                                                setFocusedSubFolder(null);
                                                setSelectedObjId(null);
                                                setSelectedFormKey(null);
                                                setExtCtxMenu(null);
                                                setCatCtxMenu(null);
                                                setObjCtxMenu(null);
                                                setFormCtxMenu(null);
                                                setSubFolderCtxMenu(null);
                                                setSelectedTreeChild({
                                                  key: cKey,
                                                  ss,
                                                  obj,
                                                  kind: 'Attribute',
                                                  name: a.name,
                                                  uuid: a.uuid,
                                                });
                                                setChildCtxMenu({
                                                  x: Math.min(e.clientX, window.innerWidth - 220),
                                                  y: Math.min(e.clientY, window.innerHeight - 100),
                                                  ss,
                                                  obj,
                                                  kind: 'Attribute',
                                                  name: a.name,
                                                  uuid: a.uuid,
                                                });
                                              }}
                                            title={`${a.synonym || a.name} — ${a.typeText}`}
                                          >
                                            <IconAttributePill isExtension={a.objectBelonging === 'Adopted'} />
                                            <span className="tree-label">
                                              {a.name}
                                              <span className="type-hint">{a.typeText}</span>
                                            </span>
                                            {attrGitSt && (
                                              <span
                                                className={`tree-git-badge st-${attrGitSt.toLowerCase()}`}
                                                title={`Реквизит «${a.name}»: ${gitStatusLabel(attrGitSt)}`}
                                              >
                                                {attrGitSt}
                                              </span>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </SubFolder>
                                  )}

                                  {(hasTabularSections || details.tabularSections.length > 0) && (
                                    <SubFolder
                                      id={`ts:${obj.id}`}
                                      depth={childDepth}
                                      label={details.tabularSections.length > 0 ? `Табличные части (${details.tabularSections.length})` : 'Табличные части'}
                                      empty={details.tabularSections.length === 0}
                                      expanded={Boolean(expandedNodes[`ts:${obj.id}`])}
                                      focused={focusedSubFolder?.id === `ts:${obj.id}`}
                                      hasDot={Boolean(xmlDiff && Object.keys(xmlDiff.tabularSections).length > 0)}
                                      onSelect={() => selectSub(obj, `ts:${obj.id}`, 'TabularSection')}
                                      onContextMenu={(e) => openSubCtx(e, obj, `ts:${obj.id}`, 'TabularSection', 'Добавить')}
                                      onToggle={() => toggle(`ts:${obj.id}`)}
                                      icon={<IconTabularSection />}
                                    >
                                      {details.tabularSections.map((ts) => {
                                        const tsGitSt = xmlDiff?.tabularSections[ts.name];
                                        return (
                                        <div key={ts.name}>
                                          <div
                                            className={`tree-row ${
                                              focusedSubFolder?.id === `ts_item:${obj.id}:${ts.name}` ||
                                              selectedTreeChild?.key === `ts_item:${obj.id}:${ts.name}`
                                                ? 'tree-row-focused'
                                                : ''
                                            }`}
                                            style={pad(leafDepth)}
                                            onClick={() => {
                                              selectSub(obj, `ts_item:${obj.id}:${ts.name}`, 'Attribute', ts.name);
                                              setSelectedTreeChild({
                                                key: `ts_item:${obj.id}:${ts.name}`,
                                                ss,
                                                obj,
                                                kind: 'TabularSection',
                                                name: ts.name,
                                              });
                                            }}
                                            onDoubleClick={() => toggle(`ts_item:${obj.id}:${ts.name}`)}
                                            onContextMenu={(e) => {
                                              if (ss.type === 'CONFIGURATION' && onBorrowObjectToExtension) {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setExtCtxMenu(null);
                                                setCatCtxMenu(null);
                                                setObjCtxMenu(null);
                                                setFormCtxMenu(null);
                                                setSubFolderCtxMenu(null);
                                                setSelectedTreeChild({
                                                  key: `ts_item:${obj.id}:${ts.name}`,
                                                  ss,
                                                  obj,
                                                  kind: 'TabularSection',
                                                  name: ts.name,
                                                });
                                                setChildCtxMenu({
                                                  x: Math.min(e.clientX, window.innerWidth - 260),
                                                  y: Math.min(e.clientY, window.innerHeight - 120),
                                                  ss,
                                                  obj,
                                                  kind: 'TabularSection',
                                                  name: ts.name,
                                                  borrowSubOpen: false,
                                                });
                                                return;
                                              }
                                              openSubCtx(e, obj, `ts_item:${obj.id}:${ts.name}`, 'Attribute', 'Добавить реквизит', ts.name);
                                            }}
                                          >
                                            {ts.attributes.length > 0 ? (
                                              <span
                                                className="tree-chevron"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  toggle(`ts_item:${obj.id}:${ts.name}`);
                                                }}
                                              >
                                                {expandedNodes[`ts_item:${obj.id}:${ts.name}`] ?? true ? (
                                                  <ChevronDown size={12} />
                                                ) : (
                                                  <ChevronRight size={12} />
                                                )}
                                              </span>
                                            ) : (
                                              <span style={{ display: 'inline-block', width: 16, flexShrink: 0 }} />
                                            )}
                                            <IconTabularSection isExtension={Boolean(ts.isAdopted)} />
                                            <span className="tree-label">{ts.name}</span>
                                            {tsGitSt && (
                                              <span
                                                className={`tree-git-badge st-${tsGitSt.toLowerCase()}`}
                                                title={`Табличная часть «${ts.name}»: ${gitStatusLabel(tsGitSt)}`}
                                              >
                                                {tsGitSt}
                                              </span>
                                            )}
                                          </div>
                                          {(expandedNodes[`ts_item:${obj.id}:${ts.name}`] ?? true) &&
                                            ts.attributes.map((ta) => {
                                              const cKey = `ts_attr:${obj.id}:${ts.name}:${ta.name}`;
                                              const taGitSt = xmlDiff?.tabularAttrs[`${ts.name}::${ta.name}`];
                                              return (
                                                <div
                                                  key={ta.name}
                                                  className={`tree-row tree-leaf clickable ${
                                                    selectedTreeChild?.key === cKey ? 'tree-row-focused' : ''
                                                  }`}
                                                  style={leafPad(subLeafDepth)}
                                                    onClick={() => {
                                                      setFocusedCat(null);
                                                      setFocusedSubFolder(null);
                                                      setSelectedObjId(null);
                                                      setSelectedFormKey(null);
                                                      setSelectedLeafKey(null);
                                                      setSelectedTreeChild({
                                                        key: cKey,
                                                        ss,
                                                        obj,
                                                        kind: 'Attribute',
                                                        name: ta.name,
                                                        uuid: ta.uuid,
                                                        tabularSectionName: ts.name,
                                                      });
                                                      onSelectMetadataAttr(ta);
                                                    }}
                                                    onContextMenu={(e) => {
                                                      if (!(ss.type === 'CONFIGURATION' && onBorrowObjectToExtension) && (obj.isLocked || !onDeleteMetadataChildFromTree)) return;
                                                      e.preventDefault();
                                                      e.stopPropagation();
                                                      setFocusedCat(null);
                                                      setFocusedSubFolder(null);
                                                      setSelectedObjId(null);
                                                      setSelectedFormKey(null);
                                                      setExtCtxMenu(null);
                                                      setCatCtxMenu(null);
                                                      setObjCtxMenu(null);
                                                      setFormCtxMenu(null);
                                                      setSubFolderCtxMenu(null);
                                                      setSelectedTreeChild({
                                                        key: cKey,
                                                        ss,
                                                        obj,
                                                        kind: 'Attribute',
                                                        name: ta.name,
                                                        uuid: ta.uuid,
                                                        tabularSectionName: ts.name,
                                                      });
                                                      setChildCtxMenu({
                                                        x: Math.min(e.clientX, window.innerWidth - 220),
                                                        y: Math.min(e.clientY, window.innerHeight - 100),
                                                        ss,
                                                        obj,
                                                        kind: 'Attribute',
                                                        name: ta.name,
                                                        uuid: ta.uuid,
                                                        tabularSectionName: ts.name,
                                                      });
                                                    }}
                                                  title={ta.typeText}
                                                >
                                                  <IconAttributePill isExtension={ta.objectBelonging === 'Adopted'} />
                                                  <span className="tree-label">
                                                    {ta.name}
                                                    <span className="type-hint">{ta.typeText}</span>
                                                  </span>
                                                  {taGitSt && (
                                                    <span
                                                      className={`tree-git-badge st-${taGitSt.toLowerCase()}`}
                                                      title={`Реквизит ТЧ «${ta.name}»: ${gitStatusLabel(taGitSt)}`}
                                                    >
                                                      {taGitSt}
                                                    </span>
                                                  )}
                                                </div>
                                              );
                                            })}
                                        </div>
                                        );
                                      })}
                                    </SubFolder>
                                  )}

                                  {(isEnum || (details.enumValues && details.enumValues.length > 0)) && (
                                    <SubFolder
                                      id={`enum:${obj.id}`}
                                      depth={childDepth}
                                      label={details.enumValues && details.enumValues.length > 0 ? `Значения (${details.enumValues.length})` : 'Значения'}
                                      empty={!details.enumValues || details.enumValues.length === 0}
                                      expanded={expandedNodes[`enum:${obj.id}`] ?? true}
                                      focused={focusedSubFolder?.id === `enum:${obj.id}`}
                                      hasDot={Boolean(xmlDiff && Object.keys(xmlDiff.enumValues).length > 0)}
                                      onSelect={() => selectSub(obj, `enum:${obj.id}`, 'EnumValue')}
                                      onContextMenu={(e) => openSubCtx(e, obj, `enum:${obj.id}`, 'EnumValue', 'Добавить')}
                                      onToggle={() => toggle(`enum:${obj.id}`)}
                                      icon={<IconAttributePill />}
                                    >
                                      {(details.enumValues ?? []).map((ev) => {
                                        const cKey = `ev:${obj.id}:${ev.name}`;
                                        const evGitSt = xmlDiff?.enumValues[ev.name];
                                        return (
                                          <div
                                            key={ev.name}
                                            className={`tree-row tree-leaf clickable ${
                                              selectedTreeChild?.key === cKey ? 'tree-row-focused' : ''
                                            }`}
                                            style={leafPad(leafDepth)}
                                            title={ev.synonym}
                                              onClick={() => {
                                                setFocusedCat(null);
                                                setFocusedSubFolder(null);
                                                setSelectedObjId(null);
                                                setSelectedFormKey(null);
                                                setSelectedLeafKey(null);
                                                setSelectedTreeChild({
                                                  key: cKey,
                                                  ss,
                                                  obj,
                                                  kind: 'EnumValue',
                                                  name: ev.name,
                                                });
                                              }}
                                              onContextMenu={(e) => {
                                                if (!(ss.type === 'CONFIGURATION' && onBorrowObjectToExtension) && (obj.isLocked || !onDeleteMetadataChildFromTree)) return;
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setFocusedCat(null);
                                                setFocusedSubFolder(null);
                                                setSelectedObjId(null);
                                                setSelectedFormKey(null);
                                                setExtCtxMenu(null);
                                                setCatCtxMenu(null);
                                                setObjCtxMenu(null);
                                                setFormCtxMenu(null);
                                                setSubFolderCtxMenu(null);
                                                setSelectedTreeChild({
                                                  key: cKey,
                                                  ss,
                                                  obj,
                                                  kind: 'EnumValue',
                                                  name: ev.name,
                                                });
                                                setChildCtxMenu({
                                                  x: Math.min(e.clientX, window.innerWidth - 220),
                                                  y: Math.min(e.clientY, window.innerHeight - 100),
                                                  ss,
                                                  obj,
                                                  kind: 'EnumValue',
                                                  name: ev.name,
                                                });
                                              }}
                                          >
                                            <IconAttributePill isExtension={Boolean(ev.isAdopted)} />
                                            <span className="tree-label">{ev.name}</span>
                                            {evGitSt && (
                                              <span
                                                className={`tree-git-badge st-${evGitSt.toLowerCase()}`}
                                                title={`Значение «${ev.name}»: ${gitStatusLabel(evGitSt)}`}
                                              >
                                                {evGitSt}
                                              </span>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </SubFolder>
                                  )}

                                  {(hasFormsCmdsTpls || details.forms.length > 0) && (
                                    <SubFolder
                                      id={`forms:${obj.id}`}
                                      depth={childDepth}
                                      label={details.forms.length > 0 ? `Формы (${details.forms.length})` : 'Формы'}
                                      empty={details.forms.length === 0}
                                      expanded={expandedNodes[`forms:${obj.id}`] ?? true}
                                      focused={focusedSubFolder?.id === `forms:${obj.id}`}
                                      hasDot={
                                        onlyChanged &&
                                        details.forms.some(
                                          (f) =>
                                            changedMeta.formStatus.has(`${obj.id}:${f.name.toLowerCase()}`) ||
                                            Boolean(getPathGitStatus(f.formXmlPath) || getPathGitStatus(f.modulePath))
                                        )
                                      }
                                      onSelect={() => selectSub(obj, `forms:${obj.id}`, 'Form')}
                                      onContextMenu={(e) => openSubCtx(e, obj, `forms:${obj.id}`, 'Form', 'Добавить')}
                                      onToggle={() => toggle(`forms:${obj.id}`)}
                                      icon={<IconFormNode />}
                                    >
                                      {details.forms.map((f) => {
                                        const fKey = `form:${obj.id}:${f.name}`;
                                        const isFormFocused = selectedFormKey?.toLowerCase() === fKey.toLowerCase();
                                        const formGitSt = onlyChanged
                                          ? changedMeta.formStatus.get(`${obj.id}:${f.name.toLowerCase()}`) ||
                                            getPathGitStatus(f.formXmlPath) ||
                                            getPathGitStatus(f.modulePath)
                                          : undefined;
                                        return (
                                          <div
                                            key={f.name}
                                            ref={isFormFocused ? selectedRow : undefined}
                                            className={`tree-row tree-leaf clickable ${
                                              isFormFocused ? 'tree-row-focused' : ''
                                            }`}
                                            style={leafPad(leafDepth)}
                                              onClick={(e) => {
                                                if (e.detail > 1) return;
                                                setSelectedFormKey(fKey);
                                                setSelectedLeafKey(null);
                                                setSelectedObjId(null);
                                                setSelectedTreeChild({
                                                  key: fKey,
                                                  ss,
                                                  obj,
                                                  kind: 'Form',
                                                  name: f.name,
                                                });
                                                setFocusedCat(null);
                                                setFocusedSubFolder(null);
                                                onSelectMetadataForm?.(obj, f, ss);
                                              }}
                                              onDoubleClick={() =>
                                                onOpenForm(
                                                  f.formXmlPath,
                                                  f.modulePath,
                                                  `${obj.name}.Форма ${f.name}`,
                                                  `${cat.label} • ${f.synonym}`,
                                                  obj.isLocked
                                                )
                                              }
                                              onContextMenu={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setSelectedFormKey(fKey);
                                                setSelectedObjId(null);
                                                setSelectedTreeChild({
                                                  key: fKey,
                                                  ss,
                                                  obj,
                                                  kind: 'Form',
                                                  name: f.name,
                                                });
                                                setFocusedCat(null);
                                                setFocusedSubFolder(null);
                                                setExtCtxMenu(null);
                                                setCatCtxMenu(null);
                                                setObjCtxMenu(null);
                                                setChildCtxMenu(null);
                                                setSubFolderCtxMenu(null);
                                                setFormCtxMenu({
                                                  x: Math.min(e.clientX, window.innerWidth - 320),
                                                  y: Math.min(e.clientY, window.innerHeight - 200),
                                                  ss,
                                                  obj,
                                                  form: f,
                                                  catLabel: cat.label,
                                                  borrowSubOpen: false,
                                                });
                                              }}
                                            title={`Свойства формы «${f.name}» (двойной клик — открыть форму)`}
                                          >
                                            <IconFormNode isExtension={Boolean(f.isAdopted)} />
                                            <span className="tree-label">{f.name}</span>
                                            {formGitSt && (
                                              <span
                                                className={`tree-git-badge st-${formGitSt.toLowerCase()}`}
                                                title={`Форма «${f.name}»: ${gitStatusLabel(formGitSt)}`}
                                              >
                                                {formGitSt}
                                              </span>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </SubFolder>
                                  )}

                                  {(hasFormsCmdsTpls || details.commands.length > 0) && (
                                    <SubFolder
                                      id={`cmds:${obj.id}`}
                                      depth={childDepth}
                                      label={details.commands.length > 0 ? `Команды (${details.commands.length})` : 'Команды'}
                                      empty={details.commands.length === 0}
                                      expanded={Boolean(expandedNodes[`cmds:${obj.id}`])}
                                      focused={focusedSubFolder?.id === `cmds:${obj.id}`}
                                      hasDot={
                                        onlyChanged &&
                                        details.commands.some(
                                          (cm) =>
                                            changedMeta.cmdStatus.has(`${obj.id}:${cm.name.toLowerCase()}`) ||
                                            Boolean(getPathGitStatus(cm.modulePath))
                                        )
                                      }
                                      onSelect={() => selectSub(obj, `cmds:${obj.id}`, 'Command')}
                                      onContextMenu={(e) => openSubCtx(e, obj, `cmds:${obj.id}`, 'Command', 'Добавить')}
                                      onToggle={() => toggle(`cmds:${obj.id}`)}
                                      icon={<IconCommandNode />}
                                    >
                                      {details.commands.map((cm) => {
                                        const cKey = `cmd:${obj.id}:${cm.name}`;
                                        const isCmdFocused = selectedLeafKey?.toLowerCase() === cKey.toLowerCase();
                                        const cmdGitSt = onlyChanged
                                          ? changedMeta.cmdStatus.get(`${obj.id}:${cm.name.toLowerCase()}`) ||
                                            getPathGitStatus(cm.modulePath)
                                          : undefined;
                                        return (
                                        <div
                                          key={cm.name}
                                          ref={isCmdFocused ? selectedRow : undefined}
                                          className={`tree-row tree-leaf ${cm.modulePath ? 'clickable' : ''} ${isCmdFocused ? 'tree-row-focused' : ''}`}
                                          style={leafPad(leafDepth)}
                                          onClick={() => {
                                            setSelectedLeafKey(cKey);
                                            setSelectedObjId(null);
                                            setSelectedFormKey(null);
                                            setFocusedCat(null);
                                            setFocusedSubFolder(null);
                                            setSelectedTreeChild(null);
                                            if (cm.modulePath) {
                                              onOpenBslFile(
                                                cm.modulePath,
                                                `${obj.name}.Команда ${cm.name}`,
                                                `${cat.label} • Модуль команды`,
                                                obj.isLocked
                                              );
                                            }
                                          }}
                                          onContextMenu={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setChildCtxMenu({
                                              x: Math.min(e.clientX, window.innerWidth - 260),
                                              y: Math.min(e.clientY, window.innerHeight - 120),
                                              ss,
                                              obj,
                                              kind: 'Command',
                                              name: cm.name,
                                              borrowSubOpen: false,
                                            });
                                          }}
                                        >
                                          <IconCommandNode isExtension={Boolean(cm.isAdopted)} />
                                          <span className="tree-label">{cm.name}</span>
                                          {cmdGitSt && (
                                            <span
                                              className={`tree-git-badge st-${cmdGitSt.toLowerCase()}`}
                                              title={`Команда «${cm.name}»: ${gitStatusLabel(cmdGitSt)}`}
                                            >
                                              {cmdGitSt}
                                            </span>
                                          )}
                                        </div>
                                        );
                                      })}
                                    </SubFolder>
                                  )}

                                  {(hasFormsCmdsTpls || details.templates.length > 0) && (
                                    <SubFolder
                                      id={`tpl:${obj.id}`}
                                      depth={childDepth}
                                      label={details.templates.length > 0 ? `Макеты (${details.templates.length})` : 'Макеты'}
                                      empty={details.templates.length === 0}
                                      expanded={Boolean(expandedNodes[`tpl:${obj.id}`])}
                                      focused={focusedSubFolder?.id === `tpl:${obj.id}`}
                                      hasDot={
                                        onlyChanged &&
                                        details.templates.some(
                                          (tp) =>
                                            changedMeta.tplStatus.has(`${obj.id}:${tp.name.toLowerCase()}`) ||
                                            Boolean(getPathGitStatus(tp.filePath))
                                        )
                                      }
                                      onSelect={() => selectSub(obj, `tpl:${obj.id}`, 'Template')}
                                      onContextMenu={(e) => openSubCtx(e, obj, `tpl:${obj.id}`, 'Template', 'Добавить')}
                                      onToggle={() => toggle(`tpl:${obj.id}`)}
                                      icon={<IconTemplateNode />}
                                    >
                                      {details.templates.map((tp) => {
                                        const tKey = `tpl:${obj.id}:${tp.name}`;
                                        const isTplFocused = selectedLeafKey?.toLowerCase() === tKey.toLowerCase();
                                        const tplGitSt = onlyChanged
                                          ? changedMeta.tplStatus.get(`${obj.id}:${tp.name.toLowerCase()}`) ||
                                            getPathGitStatus(tp.filePath)
                                          : undefined;
                                        return (
                                        <div
                                          key={tp.name}
                                          ref={isTplFocused ? selectedRow : undefined}
                                          className={`tree-row tree-leaf ${tp.filePath ? 'clickable' : ''} ${isTplFocused ? 'tree-row-focused' : ''}`}
                                          style={leafPad(leafDepth)}
                                          onClick={() => {
                                            setSelectedLeafKey(tKey);
                                            setSelectedObjId(null);
                                            setSelectedFormKey(null);
                                            setFocusedCat(null);
                                            setFocusedSubFolder(null);
                                            setSelectedTreeChild(null);
                                            if (tp.filePath) {
                                              onOpenTextFile(tp.filePath, `${obj.name}.Макет ${tp.name}`);
                                            }
                                          }}
                                          onContextMenu={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setChildCtxMenu({
                                              x: Math.min(e.clientX, window.innerWidth - 260),
                                              y: Math.min(e.clientY, window.innerHeight - 120),
                                              ss,
                                              obj,
                                              kind: 'Template',
                                              name: tp.name,
                                              borrowSubOpen: false,
                                            });
                                          }}
                                        >
                                          <IconTemplateNode isExtension={Boolean(tp.isAdopted)} />
                                          <span className="tree-label">{tp.name}</span>
                                          {tplGitSt && (
                                            <span
                                              className={`tree-git-badge st-${tplGitSt.toLowerCase()}`}
                                              title={`Макет «${tp.name}»: ${gitStatusLabel(tplGitSt)}`}
                                            >
                                              {tplGitSt}
                                            </span>
                                          )}
                                        </div>
                                        );
                                      })}
                                    </SubFolder>
                                  )}

                                  {details.modules.map((m) => {
                                    const normModPath = m.filePath.replace(/\\/g, '/').toLowerCase();
                                    const mKey = `mod:${obj.id}:${normModPath}`;
                                    const isModFocused = selectedLeafKey === mKey;
                                    const modGitSt = getPathGitStatus(m.filePath);
                                    return (
                                    <div
                                      key={m.filePath}
                                      ref={isModFocused ? selectedRow : undefined}
                                      className={`tree-row tree-leaf clickable ${isModFocused ? 'tree-row-focused' : ''}`}
                                      style={leafPad(childDepth)}
                                      onClick={() => {
                                        setSelectedLeafKey(mKey);
                                        setSelectedObjId(null);
                                        setSelectedFormKey(null);
                                        setFocusedCat(null);
                                        setFocusedSubFolder(null);
                                        setSelectedTreeChild(null);
                                        if (m.filePath.toLowerCase().endsWith('.xml')) {
                                          onOpenTextFile(m.filePath, `${obj.name}: ${m.label}`);
                                        } else {
                                          onOpenBslFile(
                                            m.filePath,
                                            `${obj.name}: ${m.label}`,
                                            `${cat.label} • ${obj.synonym}`,
                                            obj.isLocked
                                          );
                                        }
                                      }}
                                    >
                                      <IconModuleNode />
                                      <span className="tree-label">{m.label}</span>
                                      {modGitSt && (
                                        <span
                                          className={`tree-git-badge st-${modGitSt.toLowerCase()}`}
                                          title={`${m.label}: ${gitStatusLabel(modGitSt)}`}
                                        >
                                          {modGitSt}
                                        </span>
                                      )}
                                    </div>
                                    );
                                  })}

                                  {!hasAnyContent && !hasFormsCmdsTpls && (
                                    <div
                                      className="tree-row tree-leaf clickable"
                                      style={leafPad(childDepth)}
                                      onClick={() =>
                                        onOpenMetadataEditor
                                          ? onOpenMetadataEditor(obj, ss)
                                          : onOpenTextFile(obj.xmlPath, `${obj.name}.xml`)
                                      }
                                      title={`Открыть настройки объекта (${obj.name})`}
                                    >
                                      <Settings2 size={13} className="muted-icon" />
                                      <span className="tree-label muted">Свойства и настройки...</span>
                                    </div>
                                  )}
                                  </div>
                                );
                              })()}
                            </div>
                          );
                        })}
                    </div>
                  );
                };

                return (
                  <>
                    {commonCats.length > 0 && (
                      <div>
                        <div
                          className="tree-row"
                          style={pad(1)}
                          onDoubleClick={() => toggle(commonKey)}
                        >
                          <span
                            className="tree-chevron"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggle(commonKey);
                            }}
                          >
                            {isCommonOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                          </span>
                          <IconCommonFolder />
                          <span className="tree-label">
                            Общие
                            {commonTotal > 0 && <span className="count-muted"> ({commonTotal})</span>}
                          </span>
                        </div>
                        {isCommonOpen && commonCats.map((cat) => renderCategoryBlock(cat, true))}
                      </div>
                    )}
                    {mainCats.map((cat) => renderCategoryBlock(cat, false))}
                  </>
                );
              })()}
            </div>
          );
        })}
      </div>

      {/* Project root files section */}
      <div className="project-files-section">
        <div
          className="sidebar-sub-header"
          onClick={() => toggle('files:root')}
        >
          {expandedNodes['files:root'] ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          <span>Файлы проекта</span>
        </div>
        {expandedNodes['files:root'] && (
          <div className="project-files-list">
            {project.rootFiles
              .filter((f) => !f.isDir)
              .slice(0, 30)
              .map((f) => (
                <div
                  key={f.path}
                  className="tree-row indent-1 tree-leaf clickable"
                  onClick={() => onOpenTextFile(f.path, f.name)}
                >
                  {f.name.endsWith('.bsl') || f.name.endsWith('.os') ? (
                    <Code2 size={13} className="accent-blue" />
                  ) : (
                    <FileText size={13} className="muted-icon" />
                  )}
                  <span className="tree-label">{f.name}</span>
                </div>
              ))}
          </div>
        )}
      </div>

      {extCtxMenu && (
        <div
          className="onec-ctx-menu"
          style={{ left: extCtxMenu.x, top: extCtxMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          {(extCtxMenu.ss.type === 'CONFIGURATION' || extCtxMenu.ss.type === 'EXTENSION') && (
            <>
              {extCtxMenu.ss.rootModules?.map(mod => (
                <div key={mod.path} className="onec-ctx-item" onClick={async () => {
                  const { ss } = extCtxMenu;
                  setExtCtxMenu(null);
                  try {
                    await window.ideApi.readFile(mod.path);
                  } catch {
                    if (!ss.isSupportLocked) {
                      await window.ideApi.writeFile(mod.path, '', true).catch(() => undefined);
                    }
                  }
                  onOpenBslFile(mod.path, mod.label[0].toUpperCase() + mod.label.slice(1), ss.configName, ss.isSupportLocked);
                }}>
                  <Code2 size={13} /> Открыть {mod.label}
                </div>
              ))}
              <div className="onec-ctx-item" onClick={() => {
                const { ss } = extCtxMenu;
                setExtCtxMenu(null);
                const sep = ss.absPath.includes('\\') ? '\\' : '/';
                onOpenTextFile(ss.absPath + sep + 'Configuration.xml', 'Configuration.xml', ss.isSupportLocked);
              }}>
                <Settings2 size={13} /> {extCtxMenu.ss.type === 'EXTENSION' ? 'Свойства расширения (XML)' : 'Свойства конфигурации (XML)'}
              </div>
              {!extCtxMenu.ss.isSupportLocked && (
                <div className="onec-ctx-sep" />
              )}
            </>
          )}
          {onCreateMetadataObject && !extCtxMenu.ss.isSupportLocked && (
            <div
              className="onec-ctx-item"
              onMouseEnter={() => setExtCtxMenu((m) => (m ? { ...m, addSubOpen: true } : null))}
            >
              <Plus size={13} color="#16a34a" /> Добавить объект метаданных
              <ChevronRight size={13} style={{ marginLeft: 'auto' }} />
              {extCtxMenu.addSubOpen && (
                <div className="onec-ctx-menu onec-ctx-submenu">
                  {CREATABLE_CATEGORIES.map((c) => (
                    <div
                      key={c.key}
                      className="onec-ctx-item"
                      onClick={() => {
                        const target = extCtxMenu.ss;
                        setExtCtxMenu(null);
                        setExpandedNodes((p) => ({
                          ...p,
                          [`set:${target.name}`]: true,
                          [`cat:${target.name}:${c.key}`]: true,
                        }));
                        onCreateMetadataObject(target, c.key);
                      }}
                    >
                      <IconCategory category={c.key} /> {c.label}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {extCtxMenu.ss.type === 'EXTENSION' && onRunSourceSetExtAction && (
            <>
              {onCreateMetadataObject && !extCtxMenu.ss.isSupportLocked && <div className="onec-ctx-sep" />}
              <div
                className="onec-ctx-item"
                onClick={() => {
                  const target = extCtxMenu.ss;
                  setExtCtxMenu(null);
                  onRunSourceSetExtAction(target, 'load-xml', false);
                }}
              >
                <FolderUp size={13} color="#2563eb" /> Применить в базу (из текущей папки)
              </div>
              <div className="onec-ctx-sep" />
              <div
                className="onec-ctx-item"
                onClick={() => {
                  const target = extCtxMenu.ss;
                  setExtCtxMenu(null);
                  onRunSourceSetExtAction(target, 'load-cfe');
                }}
              >
                <FileUp size={13} /> Загрузить расширение из файла (.cfe)...
              </div>
              <div
                className="onec-ctx-item"
                onClick={() => {
                  const target = extCtxMenu.ss;
                  setExtCtxMenu(null);
                  onRunSourceSetExtAction(target, 'load-and-dump-cfe');
                }}
              >
                <FileDown size={13} /> Выгрузить расширение в файл (.cfe)...
              </div>
              <div className="onec-ctx-sep" />
              <div
                className="onec-ctx-item"
                onClick={() => {
                  const target = extCtxMenu.ss;
                  setExtCtxMenu(null);
                  onRunSourceSetExtAction(target, 'load-xml', true);
                }}
              >
                <FolderUp size={13} /> Загрузить расширение из файлов (XML)...
              </div>
              <div
                className="onec-ctx-item"
                onClick={() => {
                  const target = extCtxMenu.ss;
                  setExtCtxMenu(null);
                  onRunSourceSetExtAction(target, 'dump-xml');
                }}
              >
                <FolderDown size={13} /> Выгрузить расширение в файлы (XML)...
              </div>
            </>
          )}
          {extCtxMenu.ss.type === 'EXTERNAL' && (
            <>
              {onPackExternalEpfErf && (
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    const target = extCtxMenu.ss;
                    setExtCtxMenu(null);
                    onPackExternalEpfErf(target);
                  }}
                >
                  <FileDown size={13} color="#2563eb" /> Собрать в файл (
                  {extCtxMenu.ss.externalKind === 'erf' ? '.erf' : '.epf'})...
                </div>
              )}
              {onRemoveSourceSetFromTree && (
                <>
                  <div className="onec-ctx-sep" />
                  <div
                    className="onec-ctx-item"
                    onClick={() => {
                      const target = extCtxMenu.ss;
                      setExtCtxMenu(null);
                      onRemoveSourceSetFromTree(target);
                    }}
                  >
                    <X size={13} color="var(--danger-text)" /> Убрать из дерева
                  </div>
                </>
              )}
            </>
          )}
          {onOpenExtensionsPanel && extCtxMenu.ss.type === 'EXTENSION' && (
            <>
              <div className="onec-ctx-sep" />
              <div
                className="onec-ctx-item"
                onClick={() => {
                  setExtCtxMenu(null);
                  onOpenExtensionsPanel();
                }}
              >
                <Puzzle size={13} color="#ca8a04" /> Все расширения конфигурации...
              </div>
              {onRemoveSourceSetFromTree && (
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    const target = extCtxMenu.ss;
                    setExtCtxMenu(null);
                    onRemoveSourceSetFromTree(target);
                  }}
                >
                  <X size={13} color="var(--danger-text)" /> Убрать из дерева
                </div>
              )}
            </>
          )}
        </div>
      )}

      {catCtxMenu && onCreateMetadataObject && (
        <div
          className="onec-ctx-menu"
          style={{ left: catCtxMenu.x, top: catCtxMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className={`onec-ctx-item ${catCtxMenu.ss.isSupportLocked ? 'disabled' : ''}`}
            onClick={() => {
              if (catCtxMenu.ss.isSupportLocked) return;
              const { ss, category } = catCtxMenu;
              setCatCtxMenu(null);
              setExpandedNodes((p) => ({ ...p, [`cat:${ss.name}:${category}`]: true }));
              onCreateMetadataObject(ss, category);
            }}
          >
            <Plus size={13} color="#16a34a" />
            <span>Добавить</span>
            <span className="onec-ctx-key">Ins</span>
          </div>
        </div>
      )}

      {objCtxMenu && (() => {
        const cat = objCtxMenu.obj.category;
        const hasObjectMod =
          cat === 'Catalogs' ||
          cat === 'Documents' ||
          cat === 'DataProcessors' ||
          cat === 'Reports' ||
          cat === 'ChartsOfCharacteristicTypes' ||
          cat === 'ChartsOfAccounts' ||
          cat === 'ChartsOfCalculationTypes' ||
          cat === 'ExchangePlans' ||
          cat === 'BusinessProcesses' ||
          cat === 'Tasks';
        const hasRecordSetMod =
          cat === 'InformationRegisters' ||
          cat === 'AccumulationRegisters' ||
          cat === 'AccountingRegisters' ||
          cat === 'CalculationRegisters';
        const hasSingleMod =
          cat === 'CommonModules' ||
          cat === 'HTTPServices' ||
          cat === 'WebServices' ||
          cat === 'Bots' ||
          cat === 'IntegrationServices';
        const hasValueMgrMod = cat === 'Constants';
        const hasCmdMod = cat === 'CommonCommands';
        const hasManagerMod =
          hasObjectMod ||
          hasRecordSetMod ||
          cat === 'Enums' ||
          cat === 'DocumentJournals' ||
          cat === 'FilterCriteria' ||
          cat === 'ExternalDataSources';
        const hasFormsCmdsTpls =
          hasObjectMod || hasRecordSetMod || cat === 'Enums' || cat === 'DocumentJournals';
        const hasObjectFormRole =
          hasObjectMod || cat === 'InformationRegisters' || cat === 'Constants';
        const hasListFormRole =
          hasObjectMod || hasRecordSetMod || cat === 'Enums' || cat === 'DocumentJournals';
        const hasChoiceFormRole =
          cat === 'Catalogs' ||
          cat === 'Documents' ||
          cat === 'Enums' ||
          cat === 'ChartsOfCharacteristicTypes' ||
          cat === 'ChartsOfAccounts' ||
          cat === 'ChartsOfCalculationTypes' ||
          cat === 'ExchangePlans' ||
          cat === 'BusinessProcesses' ||
          cat === 'Tasks';
        const ctxDetails = detailsCache[objCtxMenu.obj.id];
        const ctxForms = ctxDetails?.forms ?? [];
        const canOpenObjForm =
          hasObjectFormRole &&
          (!ctxDetails ||
            ctxForms.some(
              (f) =>
                !/списк|выбор/i.test(f.name) ||
                /^форма(документа|элемента|записи|объекта)?$/i.test(f.name)
            ));
        const canOpenListForm =
          hasListFormRole &&
          (!ctxDetails || ctxForms.some((f) => /списк/i.test(f.name)));
        const canOpenChoiceForm =
          hasChoiceFormRole &&
          (!ctxDetails || ctxForms.some((f) => /выбор/i.test(f.name)));
        const canAddChildren =
          Boolean(onAddMetadataChildToObj) &&
          !objCtxMenu.obj.isLocked &&
          cat !== 'CommonModules' &&
          cat !== 'Constants';

        return (
        <div
          className="onec-ctx-menu"
          style={{ left: objCtxMenu.x, top: objCtxMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          {onOpenObjectModule && hasObjectMod && (
            <div
              className="onec-ctx-item"
              onClick={() => {
                const { obj, ss } = objCtxMenu;
                setObjCtxMenu(null);
                onOpenObjectModule(obj, ss, 'ObjectModule', 'Модуль объекта');
              }}
            >
              <Code2 size={13} color="#3b82f6" /> Открыть модуль объекта
            </div>
          )}
          {onOpenObjectModule && hasRecordSetMod && (
            <div
              className="onec-ctx-item"
              onClick={() => {
                const { obj, ss } = objCtxMenu;
                setObjCtxMenu(null);
                onOpenObjectModule(obj, ss, 'RecordSetModule', 'Модуль набора записей');
              }}
            >
              <Code2 size={13} color="#3b82f6" /> Открыть модуль набора записей
            </div>
          )}
          {onOpenObjectModule && hasSingleMod && (
            <div
              className="onec-ctx-item"
              onClick={() => {
                const { obj, ss } = objCtxMenu;
                setObjCtxMenu(null);
                onOpenObjectModule(obj, ss, 'Module', 'Модуль');
              }}
            >
              <Code2 size={13} color="#3b82f6" /> Открыть модуль
            </div>
          )}
          {onOpenObjectModule && hasValueMgrMod && (
            <div
              className="onec-ctx-item"
              onClick={() => {
                const { obj, ss } = objCtxMenu;
                setObjCtxMenu(null);
                onOpenObjectModule(obj, ss, 'ValueManagerModule', 'Модуль менеджера значения');
              }}
            >
              <Code2 size={13} color="#3b82f6" /> Открыть модуль менеджера значения
            </div>
          )}
          {onOpenObjectModule && hasCmdMod && (
            <div
              className="onec-ctx-item"
              onClick={() => {
                const { obj, ss } = objCtxMenu;
                setObjCtxMenu(null);
                onOpenObjectModule(obj, ss, 'CommandModule', 'Модуль команды');
              }}
            >
              <Code2 size={13} color="#3b82f6" /> Открыть модуль команды
            </div>
          )}
          {onOpenObjectModule && hasManagerMod && (
            <div
              className="onec-ctx-item"
              onClick={() => {
                const { obj, ss } = objCtxMenu;
                setObjCtxMenu(null);
                onOpenObjectModule(obj, ss, 'ManagerModule', 'Модуль менеджера');
              }}
            >
              <Code2 size={13} color="#8b5cf6" /> Открыть модуль менеджера
            </div>
          )}

          {onOpenObjectDefaultForm && (hasObjectFormRole || hasListFormRole || hasChoiceFormRole) && (
            <>
              <div className="onec-ctx-sep" />
              {hasObjectFormRole && (
                <div
                  className={`onec-ctx-item ${!canOpenObjForm ? 'disabled' : ''}`}
                  onClick={() => {
                    if (!canOpenObjForm) return;
                    const { obj, ss } = objCtxMenu;
                    setObjCtxMenu(null);
                    onOpenObjectDefaultForm(obj, ss, 'object');
                  }}
                >
                  <LayoutTemplate size={13} className="muted-icon" /> Открыть основную форму объекта
                </div>
              )}
              {hasListFormRole && (
                <div
                  className={`onec-ctx-item ${!canOpenListForm ? 'disabled' : ''}`}
                  onClick={() => {
                    if (!canOpenListForm) return;
                    const { obj, ss } = objCtxMenu;
                    setObjCtxMenu(null);
                    onOpenObjectDefaultForm(obj, ss, 'list');
                  }}
                >
                  <LayoutTemplate size={13} className="muted-icon" /> Открыть основную форму списка
                </div>
              )}
              {hasChoiceFormRole && (
                <div
                  className={`onec-ctx-item ${!canOpenChoiceForm ? 'disabled' : ''}`}
                  onClick={() => {
                    if (!canOpenChoiceForm) return;
                    const { obj, ss } = objCtxMenu;
                    setObjCtxMenu(null);
                    onOpenObjectDefaultForm(obj, ss, 'choice');
                  }}
                >
                  <LayoutTemplate size={13} className="muted-icon" /> Открыть основную форму для выбора
                </div>
              )}
            </>
          )}

          <div className="onec-ctx-sep" />

          {canAddChildren && (
            <div
              className="onec-ctx-item"
              onMouseEnter={() =>
                setObjCtxMenu((m) => (m ? { ...m, addSubOpen: true, borrowSubOpen: false } : null))
              }
            >
              <Plus size={13} color="#16a34a" /> Добавить
              <ChevronRight size={13} style={{ marginLeft: 'auto' }} />
              {objCtxMenu.addSubOpen && (
                <div className="onec-ctx-menu onec-ctx-submenu">
                  {hasRecordSetMod && (
                    <>
                      <div
                        className="onec-ctx-item"
                        onClick={() => {
                          const { obj, ss } = objCtxMenu;
                          setObjCtxMenu(null);
                          onAddMetadataChildToObj!(obj, ss, 'Dimension');
                        }}
                      >
                        <IconDimension /> Измерение
                      </div>
                      <div
                        className="onec-ctx-item"
                        onClick={() => {
                          const { obj, ss } = objCtxMenu;
                          setObjCtxMenu(null);
                          onAddMetadataChildToObj!(obj, ss, 'Resource');
                        }}
                      >
                        <IconResource /> Ресурс
                      </div>
                    </>
                  )}
                  {cat === 'Enums' && (
                    <div
                      className="onec-ctx-item"
                      onClick={() => {
                        const { obj, ss } = objCtxMenu;
                        setObjCtxMenu(null);
                        onAddMetadataChildToObj!(obj, ss, 'EnumValue');
                      }}
                    >
                      <IconAttributePill /> Значение перечисления
                    </div>
                  )}
                  {cat !== 'Enums' && (
                    <div
                      className="onec-ctx-item"
                      onClick={() => {
                        const { obj, ss } = objCtxMenu;
                        setObjCtxMenu(null);
                        onAddMetadataChildToObj!(obj, ss, 'Attribute');
                      }}
                    >
                      <IconAttributePill /> Реквизит
                    </div>
                  )}
                  {(cat === 'Catalogs' ||
                    cat === 'Documents' ||
                    cat === 'DataProcessors' ||
                    cat === 'Reports' ||
                    cat === 'ChartsOfCharacteristicTypes' ||
                    cat === 'ExchangePlans' ||
                    cat === 'BusinessProcesses' ||
                    cat === 'Tasks') && (
                    <div
                      className="onec-ctx-item"
                      onClick={() => {
                        const { obj, ss } = objCtxMenu;
                        setObjCtxMenu(null);
                        onAddMetadataChildToObj!(obj, ss, 'TabularSection');
                      }}
                    >
                      <IconTabularSection /> Табличная часть
                    </div>
                  )}
                  {hasFormsCmdsTpls && (
                    <>
                      <div
                        className="onec-ctx-item"
                        onClick={() => {
                          const { obj, ss } = objCtxMenu;
                          setObjCtxMenu(null);
                          onAddMetadataChildToObj!(obj, ss, 'Form');
                        }}
                      >
                        <IconFormNode /> Форма
                      </div>
                      <div
                        className="onec-ctx-item"
                        onClick={() => {
                          const { obj, ss } = objCtxMenu;
                          setObjCtxMenu(null);
                          onAddMetadataChildToObj!(obj, ss, 'Command');
                        }}
                      >
                        <IconCommandNode /> Команда
                      </div>
                      <div
                        className="onec-ctx-item"
                        onClick={() => {
                          const { obj, ss } = objCtxMenu;
                          setObjCtxMenu(null);
                          onAddMetadataChildToObj!(obj, ss, 'Template');
                        }}
                      >
                        <IconTemplateNode /> Макет
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {onOpenMetadataEditor && (
            <div
              className="onec-ctx-item"
              onClick={() => {
                const { obj, ss } = objCtxMenu;
                setObjCtxMenu(null);
                onOpenMetadataEditor(obj, ss);
              }}
            >
              <Settings2 size={13} color="#16a34a" />
              <span>Изменить</span>
              <span className="onec-ctx-key">F2</span>
            </div>
          )}

          {onDeleteMetadataObject && !objCtxMenu.obj.isLocked && (
            <div
              className="onec-ctx-item"
              onClick={() => {
                const { obj, ss } = objCtxMenu;
                setObjCtxMenu(null);
                onDeleteMetadataObject(obj, ss);
              }}
            >
              <Trash2 size={13} color="var(--danger-text)" />
              <span>Удалить</span>
              <span className="onec-ctx-key">Del</span>
            </div>
          )}

          {(onSearchObjectReferences || (onBorrowObjectToExtension && objCtxMenu.ss.type === 'CONFIGURATION')) && (
            <div className="onec-ctx-sep" />
          )}

          {onSearchObjectReferences && (
            <div
              className="onec-ctx-item"
              onClick={() => {
                const { obj } = objCtxMenu;
                setObjCtxMenu(null);
                onSearchObjectReferences(obj);
              }}
            >
              <Search size={13} color="#3b82f6" /> Поиск ссылок на объект
            </div>
          )}

          {onBorrowObjectToExtension && objCtxMenu.ss.type === 'CONFIGURATION' && (
            <div
              className="onec-ctx-item"
              onMouseEnter={() =>
                setObjCtxMenu((m) => (m ? { ...m, borrowSubOpen: true, addSubOpen: false } : null))
              }
            >
              <Puzzle size={13} color="#ca8a04" /> Добавить в расширение
              <ChevronRight size={13} style={{ marginLeft: 'auto' }} />
              {objCtxMenu.borrowSubOpen && (
                <div className="onec-ctx-menu onec-ctx-submenu">
                  {borrowableExtensions.length === 0 ? (
                    <div className="onec-ctx-item disabled">Нет локальных расширений</div>
                  ) : (
                    borrowableExtensions.map((ext) => (
                      <div
                        key={ext.absPath}
                        className="onec-ctx-item"
                        onClick={() => {
                          const { obj } = objCtxMenu;
                          setObjCtxMenu(null);
                          onBorrowObjectToExtension(obj, ext);
                        }}
                      >
                        <IconConfigRoot isExtension={true} /> {ext.name}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {onSelectMetadataObject && (
            <>
              <div className="onec-ctx-sep" />
              <div
                className="onec-ctx-item"
                onClick={() => {
                  const { obj, ss } = objCtxMenu;
                  setObjCtxMenu(null);
                  onSelectMetadataObject(obj, ss);
                }}
              >
                <FileText size={13} className="muted-icon" />
                <span>Свойства</span>
                <span className="onec-ctx-key">Alt+Enter</span>
              </div>
            </>
          )}
        </div>
        );
      })()}

      {formCtxMenu && (
        <div
          className="onec-ctx-menu"
          style={{ left: formCtxMenu.x, top: formCtxMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="onec-ctx-item"
            onClick={() => {
              const { obj, form, catLabel } = formCtxMenu;
              setFormCtxMenu(null);
              onOpenForm(
                form.formXmlPath,
                form.modulePath,
                `${obj.name}.Форма ${form.name}`,
                `${catLabel} • ${form.synonym}`,
                obj.isLocked
              );
            }}
          >
            <IconFormNode isExtension={formCtxMenu.ss.type === 'EXTENSION'} /> Открыть форму
          </div>
          {onSelectMetadataForm && (
            <div
              className="onec-ctx-item"
              onClick={() => {
                const { obj, form, ss } = formCtxMenu;
                setFormCtxMenu(null);
                onSelectMetadataForm(obj, form, ss);
              }}
            >
              <Settings2 size={13} /> Свойства
            </div>
          )}
          {formCtxMenu.ss.type === 'CONFIGURATION' && onBorrowObjectToExtension && (
            <div
              className="onec-ctx-item"
              onMouseEnter={() => setFormCtxMenu((m) => (m ? { ...m, borrowSubOpen: true } : null))}
            >
              <Puzzle size={13} color="#ca8a04" /> Добавить форму в расширение
              <ChevronRight size={13} style={{ marginLeft: 'auto' }} />
              {formCtxMenu.borrowSubOpen && (
                <div className="onec-ctx-menu onec-ctx-submenu">
                  {borrowableExtensions.length === 0 ? (
                    <div className="onec-ctx-item disabled">Нет локальных расширений</div>
                  ) : (
                    borrowableExtensions.map((ext) => (
                      <div
                        key={ext.absPath}
                        className="onec-ctx-item"
                        onClick={() => {
                          const { obj, form } = formCtxMenu;
                          setFormCtxMenu(null);
                          onBorrowObjectToExtension(obj, ext, form.name);
                        }}
                      >
                        <IconConfigRoot isExtension={true} /> {ext.name}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
          {onDeleteMetadataChildFromTree && !formCtxMenu.obj.isLocked && (
            <>
              <div className="onec-ctx-sep" />
              <div
                className="onec-ctx-item"
                style={{ color: 'var(--danger-text)' }}
                onClick={() => {
                  const { obj, ss, form } = formCtxMenu;
                  setFormCtxMenu(null);
                  onDeleteMetadataChildFromTree(obj, ss, 'Form', form.name);
                }}
              >
                <Trash2 size={13} /> Удалить
                <span className="onec-ctx-key">Del</span>
              </div>
            </>
          )}
        </div>
      )}
      {childCtxMenu &&
        ((childCtxMenu.ss.type === 'CONFIGURATION' && onBorrowObjectToExtension) ||
          (onDeleteMetadataChildFromTree &&
            !childCtxMenu.obj.isLocked &&
            childCtxMenu.kind !== 'Command' &&
            childCtxMenu.kind !== 'Template')) && (
        <div
          className="onec-ctx-menu"
          style={{ left: childCtxMenu.x, top: childCtxMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          {childCtxMenu.ss.type === 'CONFIGURATION' && onBorrowObjectToExtension && (
            <div
              className="onec-ctx-item"
              onMouseEnter={() => setChildCtxMenu((m) => (m ? { ...m, borrowSubOpen: true } : null))}
            >
              <Puzzle size={13} color="#ca8a04" /> Добавить в расширение
              <ChevronRight size={13} style={{ marginLeft: 'auto' }} />
              {childCtxMenu.borrowSubOpen && (
                <div className="onec-ctx-menu onec-ctx-submenu">
                  {borrowableExtensions.length === 0 ? (
                    <div className="onec-ctx-item disabled">Нет локальных расширений</div>
                  ) : (
                    borrowableExtensions.map((ext) => (
                      <div
                        key={ext.absPath}
                        className="onec-ctx-item"
                        onClick={() => {
                          const { obj, kind, name, tabularSectionName } = childCtxMenu;
                          setChildCtxMenu(null);
                          const borrowKind =
                            kind === 'Attribute' && tabularSectionName
                              ? 'TabularSectionAttribute'
                              : kind;
                          onBorrowObjectToExtension(obj, ext, undefined, {
                            kind: borrowKind,
                            name,
                            tabularSectionName,
                          });
                        }}
                      >
                        <IconConfigRoot isExtension={true} /> {ext.name}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
          {onDeleteMetadataChildFromTree &&
            !childCtxMenu.obj.isLocked &&
            childCtxMenu.kind !== 'Command' &&
            childCtxMenu.kind !== 'Template' && (
              <>
                {childCtxMenu.ss.type === 'CONFIGURATION' && onBorrowObjectToExtension && (
                  <div className="onec-ctx-sep" />
                )}
                <div
                  className="onec-ctx-item"
                  style={{ color: 'var(--danger-text)' }}
                  onClick={() => {
                    const { obj, ss, kind, name, uuid, tabularSectionName } = childCtxMenu;
                    setChildCtxMenu(null);
                    if (kind === 'Command' || kind === 'Template') return;
                    onDeleteMetadataChildFromTree(obj, ss, kind, name, uuid, tabularSectionName);
                  }}
                >
                  <Trash2 size={13} /> Удалить
                  <span className="onec-ctx-key">Del</span>
                </div>
              </>
            )}
        </div>
      )}
      {subFolderCtxMenu && onAddMetadataChildToObj && (
        <div
          className="onec-ctx-menu"
          style={{ left: subFolderCtxMenu.x, top: subFolderCtxMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className={`onec-ctx-item ${subFolderCtxMenu.obj.isLocked ? 'disabled' : ''}`}
            onClick={() => {
              if (subFolderCtxMenu.obj.isLocked) return;
              const { obj, ss, kind, tabularSectionName } = subFolderCtxMenu;
              setSubFolderCtxMenu(null);
              const folderKeyPrefix: Partial<Record<TreeChildAddKind, string>> = {
                Attribute: tabularSectionName ? `ts_item:${obj.id}:${tabularSectionName}` : `attr:${obj.id}`,
                Dimension: `dim:${obj.id}`,
                Resource: `res:${obj.id}`,
                TabularSection: `ts:${obj.id}`,
                EnumValue: `enum:${obj.id}`,
                Form: `forms:${obj.id}`,
                Command: `cmds:${obj.id}`,
                Template: `tpl:${obj.id}`,
                URLTemplate: `urls:${obj.id}`,
                Operation: `wsops:${obj.id}`,
                IntegrationServiceChannel: `intch:${obj.id}`,
                Column: `jcols:${obj.id}`,
                AccountingFlag: `aflags:${obj.id}`,
                ExtDimensionAccountingFlag: `eaflags:${obj.id}`,
                AddressingAttribute: `addr:${obj.id}`,
              };
              const fk = folderKeyPrefix[kind];
              if (fk) setExpandedNodes((p) => ({ ...p, [fk]: true }));
              onAddMetadataChildToObj(
                obj,
                ss,
                kind,
                tabularSectionName ? { tabularSectionName } : undefined
              );
            }}
          >
            <Plus size={13} color="#16a34a" />
            <span>{subFolderCtxMenu.label}</span>
            <span className="onec-ctx-key">Ins</span>
          </div>
          {subFolderCtxMenu.tabularSectionName &&
            onDeleteMetadataChildFromTree &&
            !subFolderCtxMenu.obj.isLocked && (
              <>
                <div className="onec-ctx-sep" />
                <div
                  className="onec-ctx-item"
                  style={{ color: 'var(--danger-text)' }}
                  onClick={() => {
                    const { obj, ss, tabularSectionName } = subFolderCtxMenu;
                    setSubFolderCtxMenu(null);
                    if (tabularSectionName) {
                      onDeleteMetadataChildFromTree(obj, ss, 'TabularSection', tabularSectionName);
                    }
                  }}
                >
                  <Trash2 size={13} /> Удалить табличную часть
                  <span className="onec-ctx-key">Del</span>
                </div>
              </>
            )}
        </div>
      )}
    </div>
  );
}, (prev, next) =>
  prev.project === next.project &&
  prev.reveal === next.reveal &&
  prev.categoriesBySet === next.categoriesBySet &&
  prev.detailsCache === next.detailsCache &&
  prev.loadingObjectIds === next.loadingObjectIds &&
  prev.extensions === next.extensions &&
  prev.changedFiles === next.changedFiles
);

interface SubFolderProps {
  id: string;
  depth: number;
  label: string;
  empty?: boolean;
  expanded: boolean;
  focused?: boolean;
  hasDot?: boolean;
  onSelect?: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  onToggle: () => void;
  icon?: React.ReactNode;
  children: React.ReactNode;
}

const SubFolder: React.FC<SubFolderProps> = ({
  depth,
  label,
  empty,
  expanded,
  focused,
  hasDot,
  onSelect,
  onContextMenu,
  onToggle,
  icon,
  children,
}) => (
  <div>
    <div
      className={`tree-row ${focused ? 'tree-row-focused' : ''}`}
      onClick={onSelect}
      onDoubleClick={empty ? undefined : onToggle}
      onContextMenu={onContextMenu}
      style={{ paddingLeft: depth * 16 + 8 }}
    >
      {empty ? (
        <span style={{ display: 'inline-block', width: 16, flexShrink: 0 }} />
      ) : (
        <span
          className="tree-chevron"
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
        >
          {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </span>
      )}
      {icon}
      <span className="tree-label">{label}</span>
      {hasDot && <span className="tree-git-dot" title="Есть незакоммиченные изменения" />}
    </div>
    {!empty && expanded && children}
  </div>
);
