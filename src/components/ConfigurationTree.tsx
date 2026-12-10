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

interface ConfigurationTreeProps {
  project: ProjectInfo | null;
  categoriesBySet: Record<string, CategorySummary[]>;
  detailsCache: Record<string, ObjectDetails>;
  loadingObjectIds: Record<string, boolean>;
  onExpandObject: (obj: IndexedObject) => Promise<ObjectDetails> | void;
  onSelectMetadataObject?: (obj: IndexedObject, ss: SourceSetInfo) => void;
  onSelectMetadataAttr: (attr: MetadataAttributeProps) => void;
  onOpenBslFile: (filePath: string, title: string, subtitle: string, isLocked: boolean) => void;
  onOpenForm: (
    formXmlPath: string,
    modulePath: string,
    title: string,
    subtitle: string,
    isLocked: boolean
  ) => void;
  onOpenTextFile: (filePath: string, title: string) => void;
  onRunSourceSetExtAction?: (ss: SourceSetInfo, action: ExtensionActionKind, forcePickDir?: boolean) => void;
  onOpenExtensionsPanel?: () => void;
  onCreateMetadataObject?: (ss: SourceSetInfo, category: MetadataCategoryKey) => void;
  onOpenMetadataEditor?: (obj: IndexedObject, ss: SourceSetInfo) => void;
  onDeleteMetadataObject?: (obj: IndexedObject, ss: SourceSetInfo) => void;
  onAddMetadataChildToObj?: (
    obj: IndexedObject,
    ss: SourceSetInfo,
    kind: 'Attribute' | 'TabularSection' | 'Form'
  ) => void;
  extensions?: ExtensionListEntry[];
  onBorrowObjectToExtension?: (
    obj: IndexedObject,
    targetExt: { name: string; absPath: string },
    formName?: string
  ) => void;
  onRemoveSourceSetFromTree?: (ss: SourceSetInfo) => void;
}

export const ConfigurationTree: React.FC<ConfigurationTreeProps> = React.memo(({
  project,
  categoriesBySet,
  detailsCache,
  loadingObjectIds,
  onExpandObject,
  onSelectMetadataObject,
  onSelectMetadataAttr,
  onOpenBslFile,
  onOpenForm,
  onOpenTextFile,
  onRunSourceSetExtAction,
  onOpenExtensionsPanel,
  onCreateMetadataObject,
  onOpenMetadataEditor,
  onDeleteMetadataObject,
  onAddMetadataChildToObj,
  extensions = [],
  onBorrowObjectToExtension,
  onRemoveSourceSetFromTree,
}) => {
  const [filter, setFilter] = useState('');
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
  } | null>(null);
  const [formCtxMenu, setFormCtxMenu] = useState<{
    x: number;
    y: number;
    obj: IndexedObject;
    formName: string;
    borrowSubOpen?: boolean;
  } | null>(null);
  const [focusedCat, setFocusedCat] = useState<{ ss: SourceSetInfo; category: MetadataCategoryKey } | null>(null);
  const [selectedObjId, setSelectedObjId] = useState<string | null>(null);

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
    };
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Insert' && focusedCat && !focusedCat.ss.isSupportLocked && onCreateMetadataObject) {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        e.preventDefault();
        onCreateMetadataObject(focusedCat.ss, focusedCat.category);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusedCat, onCreateMetadataObject]);
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    'set:main': true,
    'files:root': false,
  });

  const toggle = (key: string) => {
    setExpandedNodes((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const q = filter.trim().toLowerCase();

  const filteredBySet = useMemo(() => {
    const out: Record<string, CategorySummary[]> = {};
    for (const [setName, cats] of Object.entries(categoriesBySet)) {
      if (!q) {
        out[setName] = cats;
      } else {
        out[setName] = cats
          .map((c) => ({
            ...c,
            objects: c.objects.filter(
              (o) =>
                o.name.toLowerCase().includes(q) ||
                o.synonym.toLowerCase().includes(q) ||
                c.label.toLowerCase().includes(q)
            ),
          }))
          .filter((c) => c.objects.length > 0);
      }
    }
    return out;
  }, [categoriesBySet, q]);

  const handleToggleObject = async (obj: IndexedObject, e?: React.MouseEvent) => {
    // Ignore the 2nd click of a double-click so opening an object never immediately collapses it
    if (e && e.detail > 1) return;
    // Ignore clicks while this object is currently loading so it never self-collapses
    if (loadingObjectIds[obj.id]) return;

    const key = `obj:${obj.id}`;
    const isCurrentlyOpen = Boolean(expandedNodes[key]);
    if (isCurrentlyOpen) {
      setExpandedNodes((prev) => ({ ...prev, [key]: false }));
      return;
    }

    // If details are not cached yet, load first then expand atomically (no height jitter!)
    if (!detailsCache[obj.id]) {
      await onExpandObject(obj);
    }
    setExpandedNodes((prev) => ({ ...prev, [key]: true }));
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
    <div className="sidebar-column">
      <div className="sidebar-header">
        <span>КОНФИГУРАЦИЯ</span>
      </div>

      <div className="sidebar-search">
        <Search size={13} className="muted-icon" />
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Фильтр дерева..."
        />
        {filter && (
          <button className="clear-btn" onClick={() => setFilter('')} title="Очистить">
            ×
          </button>
        )}
      </div>

      <div className="tree-scroll">
        {project.sourceSets.map((ss: SourceSetInfo) => {
          const setKey = `set:${ss.name}`;
          const isSetOpen = Boolean(expandedNodes[setKey] || q);
          const cats = filteredBySet[ss.name] ?? [];
          const isExt = ss.type === 'EXTENSION';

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
                  <span className="badge-mini">
                    {isExt ? 'CFE' : ss.path}
                  </span>
                </span>
                {ss.isSupportLocked && (
                  <span title="На поддержке">
                    <Lock size={12} className="lock-icon" />
                  </span>
                )}
                {isExt && onRemoveSourceSetFromTree && (
                  <button
                    type="button"
                    className="tree-row-remove-btn"
                    title="Убрать расширение из дерева (файлы на диске сохранятся)"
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
                const isCommonOpen = Boolean(expandedNodes[commonKey] || (q && commonCats.length > 0));
                const commonTotal = commonCats.reduce((sum, c) => sum + c.objects.length, 0);

                const pad = (depth: number): React.CSSProperties => ({ paddingLeft: depth * 14 + 8 });

                const renderCategoryBlock = (cat: CategorySummary, isNestedInCommon: boolean) => {
                  const catKey = `cat:${ss.name}:${cat.key}`;
                  const hasItems = cat.objects.length > 0;
                  const isCatOpen = hasItems && Boolean(expandedNodes[catKey] || q);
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
                        cat.objects.map((obj) => {
                          const objKey = `obj:${obj.id}`;
                          const isObjOpen = Boolean(expandedNodes[objKey]);
                          const details = detailsCache[obj.id];
                          const isLoading = Boolean(loadingObjectIds[obj.id]);

                          return (
                            <div key={obj.id}>
                              <div
                                className={`tree-row ${selectedObjId === obj.id ? 'tree-row-focused' : ''}`}
                                style={pad(objDepth)}
                                onClick={(e) => {
                                  if (e.detail > 1) return;
                                  setSelectedObjId(obj.id);
                                  setFocusedCat(null);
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
                                    x: Math.min(e.clientX, window.innerWidth - 280),
                                    y: Math.min(e.clientY, window.innerHeight - 220),
                                    ss,
                                    obj,
                                  });
                                }}
                                title={`${obj.name} (${obj.synonym})`}
                              >
                                <span
                                  className="tree-chevron"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleToggleObject(obj, e);
                                  }}
                                >
                                  {isObjOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                </span>
                                <IconCategory category={cat.key} isExtension={isExt} />
                                <span className="tree-label">{obj.name}</span>
                                {obj.isLocked && <Lock size={11} className="lock-icon" />}
                              </div>

                              {isObjOpen && details && (() => {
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
                                              onClick={() => toggle(utKey)}
                                              onDoubleClick={() => onOpenMetadataEditor && onOpenMetadataEditor(obj, ss)}
                                              title={`Шаблон: ${ut.template || '/'}`}
                                            >
                                              {ut.methods.length > 0 ? (
                                                isUtOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />
                                              ) : (
                                                <span style={{ display: 'inline-block', width: 12, flexShrink: 0 }} />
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
                                                    style={pad(deepLeafDepth)}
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
                                              onClick={() => {
                                                if (op.parameters.length > 0) toggle(opKey);
                                                else if (primaryModule) {
                                                  onOpenBslFile(
                                                    primaryModule.filePath,
                                                    `${obj.name}: ${primaryModule.label}`,
                                                    `Операция ${op.name} → ${op.procedureName}`,
                                                    obj.isLocked
                                                  );
                                                }
                                              }}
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
                                                isOpOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />
                                              ) : (
                                                <span style={{ display: 'inline-block', width: 12, flexShrink: 0 }} />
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
                                                    style={pad(deepLeafDepth)}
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
                                      onToggle={() => toggle(`intch:${obj.id}`)}
                                      icon={<IconCategory category="IntegrationServices" />}
                                    >
                                      {(details.integrationChannels ?? []).map((ch) => (
                                        <div
                                          key={ch.uuid || ch.name}
                                          className="tree-row tree-leaf clickable"
                                          style={pad(leafDepth)}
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
                                      onToggle={() => toggle(`jcols:${obj.id}`)}
                                      icon={<IconAttributePill />}
                                    >
                                      {(details.journalColumns ?? []).map((col) => (
                                        <div
                                          key={col.uuid || col.name}
                                          className="tree-row tree-leaf clickable"
                                          style={pad(leafDepth)}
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
                                      onToggle={() => toggle(`aflags:${obj.id}`)}
                                      icon={<IconAttributePill />}
                                    >
                                      {(details.accountingFlags ?? []).map((fl) => (
                                        <div key={fl.uuid || fl.name} className="tree-row tree-leaf" style={pad(leafDepth)}>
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
                                      onToggle={() => toggle(`eaflags:${obj.id}`)}
                                      icon={<IconAttributePill />}
                                    >
                                      {(details.extDimensionAccountingFlags ?? []).map((fl) => (
                                        <div key={fl.uuid || fl.name} className="tree-row tree-leaf" style={pad(leafDepth)}>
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
                                      onToggle={() => toggle(`addr:${obj.id}`)}
                                      icon={<IconDimension />}
                                    >
                                      {(details.addressingAttributes ?? []).map((aa) => (
                                        <div
                                          key={aa.name}
                                          className="tree-row tree-leaf clickable"
                                          style={pad(leafDepth)}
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
                                        <div key={cs} className="tree-row tree-leaf" style={pad(leafDepth)}>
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
                                      onToggle={() => toggle(`dim:${obj.id}`)}
                                      icon={<IconDimension />}
                                    >
                                      {details.dimensions.map((d) => (
                                        <div
                                          key={d.name}
                                          className="tree-row tree-leaf clickable"
                                          style={pad(leafDepth)}
                                          onClick={() => onSelectMetadataAttr(d)}
                                          title={`${d.synonym || d.name} — ${d.typeText}`}
                                        >
                                          <IconDimension />
                                          <span className="tree-label">
                                            {d.name}
                                            <span className="type-hint">{d.typeText}</span>
                                          </span>
                                        </div>
                                      ))}
                                    </SubFolder>
                                  )}

                                  {(isReg || details.resources.length > 0) && (
                                    <SubFolder
                                      id={`res:${obj.id}`}
                                      depth={childDepth}
                                      label={details.resources.length > 0 ? `Ресурсы (${details.resources.length})` : 'Ресурсы'}
                                      empty={details.resources.length === 0}
                                      expanded={Boolean(expandedNodes[`res:${obj.id}`])}
                                      onToggle={() => toggle(`res:${obj.id}`)}
                                      icon={<IconResource />}
                                    >
                                      {details.resources.map((r) => (
                                        <div
                                          key={r.name}
                                          className="tree-row tree-leaf clickable"
                                          style={pad(leafDepth)}
                                          onClick={() => onSelectMetadataAttr(r)}
                                          title={`${r.synonym || r.name} — ${r.typeText}`}
                                        >
                                          <IconResource />
                                          <span className="tree-label">
                                            {r.name}
                                            <span className="type-hint">{r.typeText}</span>
                                          </span>
                                        </div>
                                      ))}
                                    </SubFolder>
                                  )}

                                  {(hasStandardAttrs || details.attributes.length > 0) && (
                                    <SubFolder
                                      id={`attr:${obj.id}`}
                                      depth={childDepth}
                                      label={details.attributes.length > 0 ? `Реквизиты (${details.attributes.length})` : 'Реквизиты'}
                                      empty={details.attributes.length === 0}
                                      expanded={Boolean(expandedNodes[`attr:${obj.id}`])}
                                      onToggle={() => toggle(`attr:${obj.id}`)}
                                      icon={<IconAttributePill />}
                                    >
                                      {details.attributes.map((a) => (
                                        <div
                                          key={a.name}
                                          className="tree-row tree-leaf clickable"
                                          style={pad(leafDepth)}
                                          onClick={() => onSelectMetadataAttr(a)}
                                          title={`${a.synonym || a.name} — ${a.typeText}`}
                                        >
                                          <IconAttributePill />
                                          <span className="tree-label">
                                            {a.name}
                                            <span className="type-hint">{a.typeText}</span>
                                          </span>
                                        </div>
                                      ))}
                                    </SubFolder>
                                  )}

                                  {(hasTabularSections || details.tabularSections.length > 0) && (
                                    <SubFolder
                                      id={`ts:${obj.id}`}
                                      depth={childDepth}
                                      label={details.tabularSections.length > 0 ? `Табличные части (${details.tabularSections.length})` : 'Табличные части'}
                                      empty={details.tabularSections.length === 0}
                                      expanded={Boolean(expandedNodes[`ts:${obj.id}`])}
                                      onToggle={() => toggle(`ts:${obj.id}`)}
                                      icon={<IconTabularSection />}
                                    >
                                      {details.tabularSections.map((ts) => (
                                        <div key={ts.name}>
                                          <div
                                            className="tree-row"
                                            style={pad(leafDepth)}
                                            onClick={() => toggle(`ts_item:${obj.id}:${ts.name}`)}
                                          >
                                            {expandedNodes[`ts_item:${obj.id}:${ts.name}`] ?? true ? (
                                              <ChevronDown size={12} />
                                            ) : (
                                              <ChevronRight size={12} />
                                            )}
                                            <IconTabularSection />
                                            <span className="tree-label">{ts.name}</span>
                                          </div>
                                          {(expandedNodes[`ts_item:${obj.id}:${ts.name}`] ?? true) &&
                                            ts.attributes.map((ta) => (
                                              <div
                                                key={ta.name}
                                                className="tree-row tree-leaf clickable"
                                                style={pad(subLeafDepth)}
                                                onClick={() => onSelectMetadataAttr(ta)}
                                                title={ta.typeText}
                                              >
                                                <IconAttributePill />
                                                <span className="tree-label">
                                                  {ta.name}
                                                  <span className="type-hint">{ta.typeText}</span>
                                                </span>
                                              </div>
                                            ))}
                                        </div>
                                      ))}
                                    </SubFolder>
                                  )}

                                  {(isEnum || (details.enumValues && details.enumValues.length > 0)) && (
                                    <SubFolder
                                      id={`enum:${obj.id}`}
                                      depth={childDepth}
                                      label={details.enumValues && details.enumValues.length > 0 ? `Значения (${details.enumValues.length})` : 'Значения'}
                                      empty={!details.enumValues || details.enumValues.length === 0}
                                      expanded={expandedNodes[`enum:${obj.id}`] ?? true}
                                      onToggle={() => toggle(`enum:${obj.id}`)}
                                      icon={<IconAttributePill />}
                                    >
                                      {(details.enumValues ?? []).map((ev) => (
                                        <div key={ev.name} className="tree-row tree-leaf" style={pad(leafDepth)} title={ev.synonym}>
                                          <IconAttributePill />
                                          <span className="tree-label">{ev.name}</span>
                                        </div>
                                      ))}
                                    </SubFolder>
                                  )}

                                  {(hasFormsCmdsTpls || details.forms.length > 0) && (
                                    <SubFolder
                                      id={`forms:${obj.id}`}
                                      depth={childDepth}
                                      label={details.forms.length > 0 ? `Формы (${details.forms.length})` : 'Формы'}
                                      empty={details.forms.length === 0}
                                      expanded={expandedNodes[`forms:${obj.id}`] ?? true}
                                      onToggle={() => toggle(`forms:${obj.id}`)}
                                      icon={<IconFormNode />}
                                    >
                                      {details.forms.map((f) => (
                                        <div
                                          key={f.name}
                                          className="tree-row tree-leaf clickable"
                                          style={pad(leafDepth)}
                                          onClick={() =>
                                            onOpenForm(
                                              f.formXmlPath,
                                              f.modulePath,
                                              `${obj.name}.Форма ${f.name}`,
                                              `${cat.label} • ${f.synonym}`,
                                              obj.isLocked
                                            )
                                          }
                                          onContextMenu={(e) => {
                                            if (ss.type !== 'CONFIGURATION' || !onBorrowObjectToExtension) return;
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setExtCtxMenu(null);
                                            setCatCtxMenu(null);
                                            setObjCtxMenu(null);
                                            setFormCtxMenu({
                                              x: Math.min(e.clientX, window.innerWidth - 320),
                                              y: Math.min(e.clientY, window.innerHeight - 180),
                                              obj,
                                              formName: f.name,
                                              borrowSubOpen: true,
                                            });
                                          }}
                                          title={`Открыть форму и модуль (${f.synonym})`}
                                        >
                                          <IconFormNode isExtension={isExt} />
                                          <span className="tree-label">{f.name}</span>
                                        </div>
                                      ))}
                                    </SubFolder>
                                  )}

                                  {(hasFormsCmdsTpls || details.commands.length > 0) && (
                                    <SubFolder
                                      id={`cmds:${obj.id}`}
                                      depth={childDepth}
                                      label={details.commands.length > 0 ? `Команды (${details.commands.length})` : 'Команды'}
                                      empty={details.commands.length === 0}
                                      expanded={Boolean(expandedNodes[`cmds:${obj.id}`])}
                                      onToggle={() => toggle(`cmds:${obj.id}`)}
                                      icon={<IconCommandNode />}
                                    >
                                      {details.commands.map((cm) => (
                                        <div
                                          key={cm.name}
                                          className={`tree-row tree-leaf ${cm.modulePath ? 'clickable' : ''}`}
                                          style={pad(leafDepth)}
                                          onClick={() => {
                                            if (cm.modulePath) {
                                              onOpenBslFile(
                                                cm.modulePath,
                                                `${obj.name}.Команда ${cm.name}`,
                                                `${cat.label} • Модуль команды`,
                                                obj.isLocked
                                              );
                                            }
                                          }}
                                        >
                                          <IconCommandNode isExtension={isExt} />
                                          <span className="tree-label">{cm.name}</span>
                                        </div>
                                      ))}
                                    </SubFolder>
                                  )}

                                  {(hasFormsCmdsTpls || details.templates.length > 0) && (
                                    <SubFolder
                                      id={`tpl:${obj.id}`}
                                      depth={childDepth}
                                      label={details.templates.length > 0 ? `Макеты (${details.templates.length})` : 'Макеты'}
                                      empty={details.templates.length === 0}
                                      expanded={Boolean(expandedNodes[`tpl:${obj.id}`])}
                                      onToggle={() => toggle(`tpl:${obj.id}`)}
                                      icon={<IconTemplateNode />}
                                    >
                                      {details.templates.map((tp) => (
                                        <div key={tp.name} className="tree-row tree-leaf" style={pad(leafDepth)}>
                                          <IconTemplateNode />
                                          <span className="tree-label">{tp.name}</span>
                                        </div>
                                      ))}
                                    </SubFolder>
                                  )}

                                  {details.modules.map((m) => (
                                    <div
                                      key={m.filePath}
                                      className="tree-row tree-leaf clickable"
                                      style={pad(childDepth)}
                                      onClick={() =>
                                        m.filePath.toLowerCase().endsWith('.xml')
                                          ? onOpenTextFile(m.filePath, `${obj.name}: ${m.label}`)
                                          : onOpenBslFile(
                                              m.filePath,
                                              `${obj.name}: ${m.label}`,
                                              `${cat.label} • ${obj.synonym}`,
                                              obj.isLocked
                                            )
                                      }
                                    >
                                      <IconModuleNode />
                                      <span className="tree-label">{m.label}</span>
                                    </div>
                                  ))}

                                  {!hasAnyContent && !hasFormsCmdsTpls && (
                                    <div
                                      className="tree-row tree-leaf clickable"
                                      style={pad(childDepth)}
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
                  <X size={13} color="#dc2626" /> Убрать из дерева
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

      {objCtxMenu && (
        <div
          className="onec-ctx-menu"
          style={{ left: objCtxMenu.x, top: objCtxMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          {onOpenMetadataEditor && (
            <div
              className="onec-ctx-item"
              onClick={() => {
                const { obj, ss } = objCtxMenu;
                setObjCtxMenu(null);
                onOpenMetadataEditor(obj, ss);
              }}
            >
              <Settings2 size={13} color="#3b82f6" /> Открыть окно редактирования объекта
            </div>
          )}
          {onBorrowObjectToExtension && objCtxMenu.ss.type === 'CONFIGURATION' && (
            <>
              <div className="onec-ctx-sep" />
              <div
                className="onec-ctx-item"
                onMouseEnter={() => setObjCtxMenu((m) => (m ? { ...m, borrowSubOpen: true } : null))}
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
            </>
          )}
          {onAddMetadataChildToObj &&
            !objCtxMenu.obj.isLocked &&
            objCtxMenu.obj.category !== 'CommonModules' &&
            objCtxMenu.obj.category !== 'Constants' && (
              <>
                <div className="onec-ctx-sep" />
                {objCtxMenu.obj.category !== 'Enums' && (
                  <div
                    className="onec-ctx-item"
                    onClick={() => {
                      const { obj, ss } = objCtxMenu;
                      setObjCtxMenu(null);
                      onAddMetadataChildToObj(obj, ss, 'Attribute');
                    }}
                  >
                    <Plus size={13} color="#16a34a" /> Добавить реквизит
                  </div>
                )}
                {(objCtxMenu.obj.category === 'Catalogs' ||
                  objCtxMenu.obj.category === 'Documents' ||
                  objCtxMenu.obj.category === 'DataProcessors' ||
                  objCtxMenu.obj.category === 'Reports') && (
                  <div
                    className="onec-ctx-item"
                    onClick={() => {
                      const { obj, ss } = objCtxMenu;
                      setObjCtxMenu(null);
                      onAddMetadataChildToObj(obj, ss, 'TabularSection');
                    }}
                  >
                    <Plus size={13} color="#16a34a" /> Добавить табличную часть
                  </div>
                )}
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    const { obj, ss } = objCtxMenu;
                    setObjCtxMenu(null);
                    onAddMetadataChildToObj(obj, ss, 'Form');
                  }}
                >
                  <LayoutTemplate size={13} color="#3b82f6" /> Добавить форму
                </div>
              </>
            )}
          {onDeleteMetadataObject && !objCtxMenu.obj.isLocked && (
            <>
              <div className="onec-ctx-sep" />
              <div
                className="onec-ctx-item"
                onClick={() => {
                  const { obj, ss } = objCtxMenu;
                  setObjCtxMenu(null);
                  onDeleteMetadataObject(obj, ss);
                }}
              >
                <Trash2 size={13} color="#dc2626" /> Удалить объект
              </div>
            </>
          )}
        </div>
      )}

      {formCtxMenu && onBorrowObjectToExtension && (
        <div
          className="onec-ctx-menu"
          style={{ left: formCtxMenu.x, top: formCtxMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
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
                        const { obj, formName } = formCtxMenu;
                        setFormCtxMenu(null);
                        onBorrowObjectToExtension(obj, ext, formName);
                      }}
                    >
                      <IconConfigRoot isExtension={true} /> {ext.name}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});

interface SubFolderProps {
  id: string;
  depth: number;
  label: string;
  empty?: boolean;
  expanded: boolean;
  onToggle: () => void;
  icon?: React.ReactNode;
  children: React.ReactNode;
}

const SubFolder: React.FC<SubFolderProps> = ({ depth, label, empty, expanded, onToggle, icon, children }) => (
  <div>
    <div
      className={`tree-row ${empty ? 'tree-leaf muted' : ''}`}
      onDoubleClick={empty ? undefined : onToggle}
      style={{
        paddingLeft: depth * 14 + 8,
        ...(empty ? { cursor: 'default', opacity: 0.72 } : {}),
      }}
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
    </div>
    {!empty && expanded && children}
  </div>
);
