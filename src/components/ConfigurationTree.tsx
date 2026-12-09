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
} from 'lucide-react';
import {
  CategorySummary,
  ExtensionActionKind,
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
  IconConfigRoot,
  IconDimension,
  IconFormNode,
  IconModuleNode,
  IconResource,
  IconTabularSection,
  IconTemplateNode,
} from './MetaIcons';

const CREATABLE_CATEGORIES: { key: MetadataCategoryKey; label: string }[] = [
  { key: 'Catalogs', label: 'Справочник' },
  { key: 'Documents', label: 'Документ' },
  { key: 'CommonModules', label: 'Общий модуль' },
  { key: 'InformationRegisters', label: 'Регистр сведений' },
  { key: 'AccumulationRegisters', label: 'Регистр накопления' },
  { key: 'Enums', label: 'Перечисление' },
  { key: 'Constants', label: 'Константа' },
  { key: 'DataProcessors', label: 'Обработка' },
  { key: 'Reports', label: 'Отчёт' },
];

const CREATABLE_SET = new Set<MetadataCategoryKey>(CREATABLE_CATEGORIES.map((c) => c.key));

interface ConfigurationTreeProps {
  project: ProjectInfo | null;
  categoriesBySet: Record<string, CategorySummary[]>;
  detailsCache: Record<string, ObjectDetails>;
  loadingObjectIds: Record<string, boolean>;
  onExpandObject: (obj: IndexedObject) => Promise<ObjectDetails> | void;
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
}

export const ConfigurationTree: React.FC<ConfigurationTreeProps> = React.memo(({
  project,
  categoriesBySet,
  detailsCache,
  loadingObjectIds,
  onExpandObject,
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
  } | null>(null);
  const [focusedCat, setFocusedCat] = useState<{ ss: SourceSetInfo; category: MetadataCategoryKey } | null>(null);

  useEffect(() => {
    const close = () => {
      setExtCtxMenu(null);
      setCatCtxMenu(null);
      setObjCtxMenu(null);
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

  const handleOpenObjectDoubleClick = async (obj: IndexedObject, catLabel: string) => {
    const key = `obj:${obj.id}`;
    // Always keep expanded on double-click
    setExpandedNodes((prev) => ({ ...prev, [key]: true }));
    let det = detailsCache[obj.id];
    if (!det) {
      const loaded = await onExpandObject(obj);
      if (loaded) det = loaded;
    }
    if (obj.category === 'CommonForms' && det?.forms[0]) {
      const f = det.forms[0];
      onOpenForm(f.formXmlPath, f.modulePath, `${obj.name}`, `${catLabel} • ${obj.synonym}`, obj.isLocked);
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
                onClick={() => toggle(setKey)}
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
                {isSetOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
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
              </div>

              {isSetOpen &&
                cats.map((cat) => {
                  const catKey = `cat:${ss.name}:${cat.key}`;
                  const isCatOpen = Boolean(expandedNodes[catKey] || q);
                  return (
                    <div key={cat.key}>
                      <div
                        className={`tree-row indent-1 ${
                          focusedCat?.ss.name === ss.name && focusedCat?.category === cat.key ? 'tree-row-focused' : ''
                        }`}
                        onClick={() => {
                          if (CREATABLE_SET.has(cat.key)) setFocusedCat({ ss, category: cat.key });
                          toggle(catKey);
                        }}
                        onContextMenu={(e) => {
                          if (!CREATABLE_SET.has(cat.key) || !onCreateMetadataObject) return;
                          e.preventDefault();
                          e.stopPropagation();
                          setExtCtxMenu(null);
                          setObjCtxMenu(null);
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
                        {isCatOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                        <IconCategory category={cat.key} />
                        <span className="tree-label">
                          {cat.label} <span className="count-muted">({cat.objects.length})</span>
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
                                className="tree-row indent-2"
                                onClick={(e) => handleToggleObject(obj, e)}
                                onDoubleClick={() => handleOpenObjectDoubleClick(obj, cat.label)}
                                onContextMenu={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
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
                                {isObjOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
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
                                const hasTabularSections = hasStandardAttrs && !isReg;
                                const isEnum = obj.category === 'Enums';
                                const hasFormsCmdsTpls = hasStandardAttrs || isEnum;
                                const hasAnyContent =
                                  details.dimensions.length > 0 ||
                                  details.resources.length > 0 ||
                                  details.attributes.length > 0 ||
                                  details.tabularSections.length > 0 ||
                                  details.forms.length > 0 ||
                                  details.commands.length > 0 ||
                                  details.templates.length > 0 ||
                                  details.modules.length > 0 ||
                                  (details.enumValues?.length ?? 0) > 0;

                                return (
                                <div className="obj-children">
                                  {(isReg || details.dimensions.length > 0) && (
                                    <SubFolder
                                      id={`dim:${obj.id}`}
                                      label={details.dimensions.length > 0 ? `Измерения (${details.dimensions.length})` : 'Измерения'}
                                      empty={details.dimensions.length === 0}
                                      expanded={Boolean(expandedNodes[`dim:${obj.id}`])}
                                      onToggle={() => toggle(`dim:${obj.id}`)}
                                      icon={<IconDimension />}
                                    >
                                      {details.dimensions.map((d) => (
                                        <div
                                          key={d.name}
                                          className="tree-row indent-4 tree-leaf clickable"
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
                                      label={details.resources.length > 0 ? `Ресурсы (${details.resources.length})` : 'Ресурсы'}
                                      empty={details.resources.length === 0}
                                      expanded={Boolean(expandedNodes[`res:${obj.id}`])}
                                      onToggle={() => toggle(`res:${obj.id}`)}
                                      icon={<IconResource />}
                                    >
                                      {details.resources.map((r) => (
                                        <div
                                          key={r.name}
                                          className="tree-row indent-4 tree-leaf clickable"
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
                                      label={details.attributes.length > 0 ? `Реквизиты (${details.attributes.length})` : 'Реквизиты'}
                                      empty={details.attributes.length === 0}
                                      expanded={Boolean(expandedNodes[`attr:${obj.id}`])}
                                      onToggle={() => toggle(`attr:${obj.id}`)}
                                      icon={<IconAttributePill />}
                                    >
                                      {details.attributes.map((a) => (
                                        <div
                                          key={a.name}
                                          className="tree-row indent-4 tree-leaf clickable"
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
                                      label={details.tabularSections.length > 0 ? `Табличные части (${details.tabularSections.length})` : 'Табличные части'}
                                      empty={details.tabularSections.length === 0}
                                      expanded={Boolean(expandedNodes[`ts:${obj.id}`])}
                                      onToggle={() => toggle(`ts:${obj.id}`)}
                                      icon={<IconTabularSection />}
                                    >
                                      {details.tabularSections.map((ts) => (
                                        <div key={ts.name}>
                                          <div
                                            className="tree-row indent-4"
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
                                                className="tree-row indent-5 tree-leaf clickable"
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
                                      label={details.enumValues && details.enumValues.length > 0 ? `Значения (${details.enumValues.length})` : 'Значения'}
                                      empty={!details.enumValues || details.enumValues.length === 0}
                                      expanded={expandedNodes[`enum:${obj.id}`] ?? true}
                                      onToggle={() => toggle(`enum:${obj.id}`)}
                                      icon={<IconAttributePill />}
                                    >
                                      {(details.enumValues ?? []).map((ev) => (
                                        <div key={ev.name} className="tree-row indent-4 tree-leaf" title={ev.synonym}>
                                          <IconAttributePill />
                                          <span className="tree-label">{ev.name}</span>
                                        </div>
                                      ))}
                                    </SubFolder>
                                  )}

                                  {(hasFormsCmdsTpls || details.forms.length > 0) && (
                                    <SubFolder
                                      id={`forms:${obj.id}`}
                                      label={details.forms.length > 0 ? `Формы (${details.forms.length})` : 'Формы'}
                                      empty={details.forms.length === 0}
                                      expanded={expandedNodes[`forms:${obj.id}`] ?? true}
                                      onToggle={() => toggle(`forms:${obj.id}`)}
                                      icon={<IconFormNode />}
                                    >
                                      {details.forms.map((f) => (
                                        <div
                                          key={f.name}
                                          className="tree-row indent-4 tree-leaf clickable"
                                          onClick={() =>
                                            onOpenForm(
                                              f.formXmlPath,
                                              f.modulePath,
                                              `${obj.name}.Форма ${f.name}`,
                                              `${cat.label} • ${f.synonym}`,
                                              obj.isLocked
                                            )
                                          }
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
                                      label={details.commands.length > 0 ? `Команды (${details.commands.length})` : 'Команды'}
                                      empty={details.commands.length === 0}
                                      expanded={Boolean(expandedNodes[`cmds:${obj.id}`])}
                                      onToggle={() => toggle(`cmds:${obj.id}`)}
                                      icon={<IconCommandNode />}
                                    >
                                      {details.commands.map((cm) => (
                                        <div
                                          key={cm.name}
                                          className={`tree-row indent-4 tree-leaf ${cm.modulePath ? 'clickable' : ''}`}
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
                                      label={details.templates.length > 0 ? `Макеты (${details.templates.length})` : 'Макеты'}
                                      empty={details.templates.length === 0}
                                      expanded={Boolean(expandedNodes[`tpl:${obj.id}`])}
                                      onToggle={() => toggle(`tpl:${obj.id}`)}
                                      icon={<IconTemplateNode />}
                                    >
                                      {details.templates.map((tp) => (
                                        <div key={tp.name} className="tree-row indent-4 tree-leaf">
                                          <IconTemplateNode />
                                          <span className="tree-label">{tp.name}</span>
                                        </div>
                                      ))}
                                    </SubFolder>
                                  )}

                                  {details.modules.map((m) => (
                                    <div
                                      key={m.filePath}
                                      className="tree-row indent-3 tree-leaf clickable"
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
                                      className="tree-row indent-3 tree-leaf clickable"
                                      onClick={() => onOpenTextFile(obj.xmlPath, `${obj.name}.xml`)}
                                      title={`Открыть XML-описание объекта (${obj.xmlPath})`}
                                    >
                                      <FileText size={13} className="muted-icon" />
                                      <span className="tree-label muted">Открыть XML объекта</span>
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
                })}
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
    </div>
  );
});

interface SubFolderProps {
  id: string;
  label: string;
  empty?: boolean;
  expanded: boolean;
  onToggle: () => void;
  icon?: React.ReactNode;
  children: React.ReactNode;
}

const SubFolder: React.FC<SubFolderProps> = ({ label, empty, expanded, onToggle, icon, children }) => (
  <div>
    <div
      className={`tree-row indent-3 ${empty ? 'tree-leaf muted' : ''}`}
      onClick={empty ? undefined : onToggle}
      style={empty ? { cursor: 'default', opacity: 0.72 } : undefined}
    >
      {!empty && (expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />)}
      {icon}
      <span className="tree-label">{label}</span>
    </div>
    {!empty && expanded && children}
  </div>
);
