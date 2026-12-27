import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calculator,
  Calendar,
  CheckSquare,
  ChevronRight,
  ClipboardCheck,
  Code2,
  Copy,
  FileCode2,
  FileText,
  Folder,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  List,
  MousePointerClick,
  Plus,
  Save,
  Search,
  Table2,
  Terminal,
  Trash2,
  Type,
  X,
  Zap,
} from 'lucide-react';
import { IconAttributePill } from './MetaIcons';
import { FormPreviewFrame } from './FormPreviewFrame';
import {
  BslProblem,
  DebugBreakpoint,
  FormAttributeNode,
  FormCommandNode,
  FormItemNode,
  FormModel,
  FormParameterNode,
  FormSelection,
} from '../types';
import {
  BslEditorPane,
  EditorInsertRequest,
  EnclosingBslMethod,
  InterceptMode,
  QueryBuilderOpenRequest,
} from './BslEditorPane';

interface FormEditorProps {
  formTitle: string;
  model: FormModel;
  moduleContent: string;
  readOnly: boolean;
  themeMode: 'dark' | 'light';
  problems: BslProblem[];
  scrollToLine?: number;
  insertRequest?: EditorInsertRequest | null;
  selection: FormSelection;
  subView: 'design' | 'module' | 'xml';
  onSelect: (sel: FormSelection) => void;
  onSubViewChange: (view: 'design' | 'module' | 'xml') => void;
  onUpdateModel: (nextModel: FormModel) => void;
  onUpdateModuleContent: (nextCode: string) => void;
  onCursorChange?: (line: number, column: number) => void;
  onSaveAll: () => void;
  onOpenSyntaxHelp?: (wordAtCursor: string) => void;
  onCtrlClickSymbol?: (symbolName: string, ownerName?: string) => void;
  onGoToDefinition?: (symbolName: string, ownerName?: string) => void;
  onFindReferences?: (symbolName: string) => void;
  onOpenQueryBuilder?: (req: QueryBuilderOpenRequest) => void;
  interceptExtensions?: { name: string; absPath: string; namePrefix?: string }[];
  onInterceptMethod?: (
    method: EnclosingBslMethod,
    mode: InterceptMode,
    targetExt: { name: string; absPath: string; namePrefix?: string }
  ) => void;
  onJumpEventHandler?: (
    handler: string,
    isServer: boolean,
    paramSig: string,
    region: string,
    bindEvent?: (finalHandler: string) => void
  ) => void;
  onOpenPropertiesPanel?: () => void;
  // Debugger pass-through for form module
  breakpoints?: DebugBreakpoint[];
  activeDebugLine?: number | null;
  isTopDebugFrame?: boolean;
  isDebugPaused?: boolean;
  onToggleBreakpoint?: (line: number, codePreview?: string) => void;
  onToggleBreakpointEnabled?: (line: number) => void;
  onEditBreakpoint?: (line: number, codePreview?: string) => void;
  onRemoveBreakpoint?: (line: number) => void;
  onRunToCursor?: (line: number) => void;
  onEvaluateExpression?: (expr: string) => void;
  onAddWatch?: (expr: string) => void;
  onHoverDebugVariable?: (expr: string) => Promise<{ typeName: string; value: string } | null>;
}

const ELEMENT_PICKER_OPTIONS: {
  id: string;
  tag: string;
  label: string;
  prefix: string;
  extra?: Partial<FormItemNode>;
}[] = [
  { id: 'UsualGroup', tag: 'UsualGroup', label: 'Группа - Обычная группа', prefix: 'Группа', extra: { groupDirection: 'Vertical', showTitle: true } },
  { id: 'UsualGroupNoTitle', tag: 'UsualGroup', label: 'Группа - Обычная группа без отображения', prefix: 'Группа', extra: { groupDirection: 'Horizontal', showTitle: false } },
  { id: 'Pages', tag: 'Pages', label: 'Группа - Страницы', prefix: 'Страницы' },
  { id: 'Page', tag: 'Page', label: 'Группа - Страница', prefix: 'Страница' },
  { id: 'CommandBar', tag: 'CommandBar', label: 'Группа - Командная панель', prefix: 'КоманднаяПанель' },
  { id: 'InputField', tag: 'InputField', label: 'Поле - Поле ввода', prefix: 'Поле' },
  { id: 'LabelField', tag: 'LabelField', label: 'Поле - Поле надписи', prefix: 'НадписьПоле' },
  { id: 'CheckBoxField', tag: 'CheckBoxField', label: 'Поле - Поле флажка', prefix: 'Флажок' },
  { id: 'Button', tag: 'Button', label: 'Кнопка', prefix: 'Кнопка' },
  { id: 'Table', tag: 'Table', label: 'Таблица', prefix: 'Таблица' },
  { id: 'LabelDecoration', tag: 'LabelDecoration', label: 'Декорация - Надпись', prefix: 'Декорация' },
  { id: 'PictureDecoration', tag: 'PictureDecoration', label: 'Декорация - Картинка', prefix: 'Картинка' },
];

const FORM_QUICK_EVENTS: { name: string; label: string; server: boolean; sig: string }[] = [
  { name: 'OnCreateAtServer', label: 'ПриСозданииНаСервере', server: true, sig: 'Отказ, СтандартнаяОбработка' },
  { name: 'OnOpen', label: 'ПриОткрытии', server: false, sig: 'Отказ' },
  { name: 'BeforeClose', label: 'ПередЗакрытием', server: false, sig: 'Отказ, ЗавершениеРаботы, ТекстПредупреждения, СтандартнаяОбработка' },
  { name: 'OnClose', label: 'ПриЗакрытии', server: false, sig: 'ЗавершениеРаботы' },
  { name: 'ChoiceProcessing', label: 'ОбработкаВыбора', server: false, sig: 'ВыбранноеЗначение, ИсточникВыбора' },
  { name: 'NotificationProcessing', label: 'ОбработкаОповещения', server: false, sig: 'ИмяСобытия, Параметр, Источник' },
  { name: 'FillCheckProcessingAtServer', label: 'ОбработкаПроверкиЗаполненияНаСервере', server: true, sig: 'Отказ, ПроверяемыеРеквизиты' },
  { name: 'OnReadAtServer', label: 'ПриЧтенииНаСервере', server: true, sig: 'ТекущийОбъект' },
  { name: 'BeforeWriteAtServer', label: 'ПередЗаписьюНаСервере', server: true, sig: 'Отказ, ТекущийОбъект, ПараметрыЗаписи' },
  { name: 'OnWriteAtServer', label: 'ПриЗаписиНаСервере', server: true, sig: 'Отказ, ТекущийОбъект, ПараметрыЗаписи' },
  { name: 'AfterWrite', label: 'ПослеЗаписи', server: false, sig: 'ПараметрыЗаписи' },
];

const ITEM_QUICK_EVENTS: Record<string, { name: string; label: string; sig: string }[]> = {
  InputField: [
    { name: 'OnChange', label: 'ПриИзменении', sig: 'Элемент' },
    { name: 'StartChoice', label: 'НачалоВыбора', sig: 'Элемент, ДанныеВыбора, СтандартнаяОбработка' },
    { name: 'Clearing', label: 'Очистка', sig: 'Элемент, СтандартнаяОбработка' },
    { name: 'Opening', label: 'Открытие', sig: 'Элемент, СтандартнаяОбработка' },
  ],
  CheckBoxField: [{ name: 'OnChange', label: 'ПриИзменении', sig: 'Элемент' }],
  LabelField: [
    { name: 'Click', label: 'Нажатие', sig: 'Элемент' },
    { name: 'URLProcessing', label: 'ОбработкаНавигационнойСсылки', sig: 'Элемент, НавигационнаяСсылка, СтандартнаяОбработка' },
  ],
  LabelDecoration: [
    { name: 'Click', label: 'Нажатие', sig: 'Элемент' },
    { name: 'URLProcessing', label: 'ОбработкаНавигационнойСсылки', sig: 'Элемент, НавигационнаяСсылка, СтандартнаяОбработка' },
  ],
  Button: [{ name: 'Click', label: 'Нажатие', sig: 'Элемент' }],
  Table: [
    { name: 'Selection', label: 'Выбор', sig: 'Элемент, ВыбраннаяСтрока, Поле, СтандартнаяОбработка' },
    { name: 'OnActivateRow', label: 'ПриАктивизацииСтроки', sig: 'Элемент' },
    { name: 'BeforeAddRow', label: 'ПередНачаломДобавления', sig: 'Элемент, Отказ, Копирование, Родитель, Группа, Параметр' },
    { name: 'BeforeDeleteRow', label: 'ПередУдалением', sig: 'Элемент, Отказ' },
    { name: 'OnChange', label: 'ПриИзменении', sig: 'Элемент' },
  ],
  Pages: [{ name: 'OnCurrentPageChange', label: 'ПриСменеСтраницы', sig: 'Элемент, ТекущаяСтраница' }],
};

const STANDARD_BTN_TITLES: Record<string, string> = {
  ФормаЗаписатьИЗакрыть: 'Записать и закрыть',
  ФормаПровестиИЗакрыть: 'Провести и закрыть',
  ФормаЗаписать: 'Записать',
  ФормаПровести: 'Провести',
  ФормаСоздать: 'Создать',
  ФормаСкопировать: 'Скопировать',
  ФормаУдалить: 'Удалить',
  ФормаЗакрыть: 'Закрыть',
  ФормаСправка: '?',
};

function humanize1CName(raw: string): string {
  const cleaned = raw.replace(/^Форма/, '').replace(/^[А-Яа-яA-Za-z]+_/, '');
  const spaced = cleaned.replace(/([а-яёa-z0-9])([А-ЯЁA-Z])/g, '$1 $2');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}

function nextId(model: FormModel): string {
  let maxId = 100;
  const walk = (items: FormItemNode[]) => {
    for (const it of items) {
      const n = Number(it.id);
      if (!Number.isNaN(n) && n > maxId) maxId = n;
      walk(it.children);
    }
  };
  if (model.autoCommandBar) walk([model.autoCommandBar]);
  walk(model.childItems);
  for (const a of model.attributes) {
    const n = Number(a.id);
    if (!Number.isNaN(n) && n > maxId) maxId = n;
  }
  for (const c of model.commands) {
    const n = Number(c.id);
    if (!Number.isNaN(n) && n > maxId) maxId = n;
  }
  return String(maxId + 1);
}

function deleteItemByUid(items: FormItemNode[], uid: string): FormItemNode[] {
  return items
    .filter((it) => it.uid !== uid)
    .map((it) => ({
      ...it,
      children: deleteItemByUid(it.children, uid),
    }));
}

function moveItemByUid(items: FormItemNode[], uid: string, delta: -1 | 1): FormItemNode[] {
  const idx = items.findIndex((it) => it.uid === uid);
  if (idx !== -1) {
    const target = idx + delta;
    if (target < 0 || target >= items.length) return items;
    const copy = [...items];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed);
    return copy;
  }
  return items.map((it) => ({
    ...it,
    children: moveItemByUid(it.children, uid, delta),
  }));
}

function insertChildByUid(
  items: FormItemNode[],
  parentUid: string | null,
  newItem: FormItemNode
): FormItemNode[] {
  if (!parentUid) return [...items, newItem];
  let inserted = false;
  const walk = (list: FormItemNode[]): FormItemNode[] =>
    list.map((it) => {
      if (
        it.uid === parentUid &&
        ['UsualGroup', 'Pages', 'Page', 'Table', 'AutoCommandBar', 'CommandBar', 'Popup', 'ButtonGroup'].includes(it.tag)
      ) {
        inserted = true;
        return { ...it, children: [...it.children, newItem] };
      }
      return { ...it, children: walk(it.children) };
    });
  const result = walk(items);
  return inserted ? result : [...result, newItem];
}

const CONTAINER_TAGS = new Set([
  'UsualGroup',
  'Pages',
  'Page',
  'Table',
  'AutoCommandBar',
  'CommandBar',
  'Popup',
  'ButtonGroup',
]);

type DragSourcePayload =
  | {
      kind: 'attr';
      name: string;
      title: string;
      dataPath: string;
      types: string[];
      typeDisplay: string;
      columns?: FormAttributeNode['columns'];
    }
  | {
      kind: 'command';
      name: string;
      title: string;
    };

function ensureUniqueItemName(model: FormModel, baseName: string): string {
  const existing = new Set<string>();
  const walk = (items: FormItemNode[]) => {
    for (const it of items) {
      existing.add(it.name.toLowerCase());
      if (it.children.length > 0) walk(it.children);
    }
  };
  if (model.autoCommandBar) walk([model.autoCommandBar]);
  walk(model.childItems);
  const clean = baseName.replace(/[^A-Za-zА-Яа-яЁё0-9_]/g, '') || 'Элемент';
  if (!existing.has(clean.toLowerCase())) return clean;
  let i = 1;
  while (existing.has(`${clean}${i}`.toLowerCase())) i++;
  return `${clean}${i}`;
}

function insertAtTargetInList(
  items: FormItemNode[],
  targetUid: string,
  mode: 'before' | 'inside' | 'after',
  newItem: FormItemNode
): { list: FormItemNode[]; inserted: boolean } {
  let inserted = false;
  const out: FormItemNode[] = [];
  for (const it of items) {
    if (it.uid === targetUid) {
      inserted = true;
      if (mode === 'before') {
        out.push(newItem, it);
      } else if (mode === 'inside' && CONTAINER_TAGS.has(it.tag)) {
        out.push({ ...it, children: [...it.children, newItem] });
      } else {
        out.push(it, newItem);
      }
      continue;
    }
    if (it.children.length > 0) {
      const sub = insertAtTargetInList(it.children, targetUid, mode, newItem);
      if (sub.inserted) {
        inserted = true;
        out.push({ ...it, children: sub.list });
        continue;
      }
    }
    out.push(it);
  }
  return { list: out, inserted };
}

function insertDroppedItemInModel(
  model: FormModel,
  targetUid: string | null,
  mode: 'before' | 'inside' | 'after',
  newItem: FormItemNode
): FormModel {
  if (!targetUid || targetUid === '__root__') {
    return { ...model, childItems: [...model.childItems, newItem] };
  }
  if (model.autoCommandBar) {
    if (model.autoCommandBar.uid === targetUid) {
      if (mode === 'after') {
        return { ...model, childItems: [newItem, ...model.childItems] };
      }
      return {
        ...model,
        autoCommandBar: {
          ...model.autoCommandBar,
          children: [...model.autoCommandBar.children, newItem],
        },
      };
    }
    const acbRes = insertAtTargetInList(model.autoCommandBar.children, targetUid, mode, newItem);
    if (acbRes.inserted) {
      return {
        ...model,
        autoCommandBar: { ...model.autoCommandBar, children: acbRes.list },
      };
    }
  }
  const childRes = insertAtTargetInList(model.childItems, targetUid, mode, newItem);
  if (childRes.inserted) {
    return { ...model, childItems: childRes.list };
  }
  return { ...model, childItems: [...model.childItems, newItem] };
}

function insertChildInModel(
  model: FormModel,
  parentUid: string | null,
  newItem: FormItemNode
): FormModel {
  if (parentUid && model.autoCommandBar) {
    if (model.autoCommandBar.uid === parentUid) {
      return {
        ...model,
        autoCommandBar: {
          ...model.autoCommandBar,
          children: [...model.autoCommandBar.children, newItem],
        },
      };
    }
    const containsInAcb = (items: FormItemNode[]): boolean =>
      items.some((it) => it.uid === parentUid || containsInAcb(it.children));
    if (containsInAcb(model.autoCommandBar.children)) {
      return {
        ...model,
        autoCommandBar: {
          ...model.autoCommandBar,
          children: insertChildByUid(model.autoCommandBar.children, parentUid, newItem),
        },
      };
    }
  }
  return {
    ...model,
    childItems: insertChildByUid(model.childItems, parentUid, newItem),
  };
}

function canMoveItemInList(items: FormItemNode[], uid: string, delta: -1 | 1): boolean {
  const idx = items.findIndex((it) => it.uid === uid);
  if (idx !== -1) {
    const target = idx + delta;
    return target >= 0 && target < items.length;
  }
  return items.some((it) => canMoveItemInList(it.children, uid, delta));
}

const TreeToggleIcon: React.FC<{ expanded: boolean }> = ({ expanded }) => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
    <circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1" opacity="0.7" />
    <line x1="3.5" y1="6" x2="8.5" y2="6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    {!expanded && (
      <line x1="6" y1="3.5" x2="6" y2="8.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    )}
  </svg>
);

const renderAttrIcon = (types: string[], typeDisplay: string) => {
  const joined = `${types.join(' ')} ${typeDisplay}`.toLowerCase();
  if (joined.includes('dynamiclist') || joined.includes('динамическийсписок') || joined.includes('valuelist') || joined.includes('списокзначений')) {
    return <List size={13} color="#2563eb" style={{ flexShrink: 0 }} />;
  }
  if (joined.includes('valuetable') || joined.includes('таблицазначений') || joined.includes('valuetree') || joined.includes('деревозначений') || joined.includes('табличная часть')) {
    return <Table2 size={13} color="#0d9488" style={{ flexShrink: 0 }} />;
  }
  return <IconAttributePill />;
};

function getItemIcon(tag: string) {
  switch (tag) {
    case 'UsualGroup':
    case 'ButtonGroup':
    case 'ColumnGroup':
      return <Folder size={13} color="#d69e2e" />;
    case 'Pages':
    case 'Page':
      return <Layers size={13} color="#3b82f6" />;
    case 'Table':
      return <Table2 size={13} color="#0d9488" />;
    case 'Button':
    case 'Popup':
      return <MousePointerClick size={13} color="#2563eb" />;
    case 'CheckBoxField':
      return <CheckSquare size={13} color="#16a34a" />;
    case 'AutoCommandBar':
    case 'CommandBar':
      return <Terminal size={13} color="#ca8a04" />;
    case 'PictureDecoration':
      return <ImageIcon size={13} color="#8b5cf6" />;
    default:
      return <Type size={13} color="#8b95a5" />;
  }
}

export const FormEditor: React.FC<FormEditorProps> = ({
  formTitle,
  model,
  moduleContent,
  readOnly,
  themeMode,
  problems,
  scrollToLine,
  insertRequest,
  selection,
  subView,
  onSelect,
  onSubViewChange,
  onUpdateModel,
  onUpdateModuleContent,
  onCursorChange,
  onSaveAll,
  onOpenSyntaxHelp,
  onCtrlClickSymbol,
  onGoToDefinition,
  onFindReferences,
  onOpenQueryBuilder,
  interceptExtensions,
  onInterceptMethod,
  onJumpEventHandler,
  onOpenPropertiesPanel,
  breakpoints,
  activeDebugLine,
  isTopDebugFrame,
  isDebugPaused,
  onToggleBreakpoint,
  onToggleBreakpointEnabled,
  onEditBreakpoint,
  onRemoveBreakpoint,
  onRunToCursor,
  onEvaluateExpression,
  onAddWatch,
  onHoverDebugVariable,
}) => {
  const [leftPaneTab, setLeftPaneTab] = useState<'elements' | 'cmdInterface'>('elements');
  const [rightPaneTab, setRightPaneTab] = useState<'attrs' | 'cmds' | 'params'>('attrs');
  const [collapsedTree, setCollapsedTree] = useState<Record<string, boolean>>({});
  const [expandedAttrs, setExpandedAttrs] = useState<Record<string, boolean>>({});
  const [attrColWidths, setAttrColWidths] = useState<{ name: number; save: number; useAlways: number; type: number }>({
    name: 215,
    save: 34,
    useAlways: 84,
    type: 170,
  });
  const [activePages, setActivePages] = useState<Record<string, string>>({});

  const startResizeAttrCol = (
    col: 'name' | 'save' | 'useAlways' | 'type',
    e: React.MouseEvent
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = attrColWidths[col];
    const minW = col === 'save' ? 28 : col === 'useAlways' ? 60 : 80;
    const onMove = (ev: MouseEvent) => {
      const next = Math.max(minW, Math.min(600, startW + (ev.clientX - startX)));
      setAttrColWidths((prev) => ({ ...prev, [col]: next }));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
    };
    document.body.style.cursor = 'col-resize';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };
  const [elemCtxMenu, setElemCtxMenu] = useState<{
    x: number;
    y: number;
    targetKind: 'form' | 'item';
    item?: FormItemNode;
    eventsSubOpen?: boolean;
  } | null>(null);
  const [elementPickerOpen, setElementPickerOpen] = useState(false);
  const [elementPickerParentUid, setElementPickerParentUid] = useState<string | null>(null);
  const [elementPickerSelected, setElementPickerSelected] = useState<string>('UsualGroup');
  const [dragPayload, setDragPayload] = useState<DragSourcePayload | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<{
    uid: string;
    mode: 'before' | 'inside' | 'after';
  } | null>(null);

  useEffect(() => {
    if (!elemCtxMenu) return;
    const close = () => setElemCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setElemCtxMenu(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [elemCtxMenu]);

  // Lookup maps for resolving authentic 1C captions & types
  const { cmdMap, attrMap, usedDataPaths } = useMemo(() => {
    const cMap = new Map<string, FormCommandNode>();
    for (const c of model.commands) cMap.set(c.name, c);
    const aMap = new Map<string, { title: string; types: string[] }>();
    for (const a of model.attributes) {
      aMap.set(a.name, { title: a.title || a.name, types: a.types });
      for (const col of a.columns) {
        aMap.set(`${a.name}.${col.name}`, { title: col.title || col.name, types: col.types });
        aMap.set(col.name, { title: col.title || col.name, types: col.types });
      }
    }
    const used = new Set<string>();
    const collectPaths = (items: FormItemNode[]) => {
      for (const it of items) {
        if (it.dataPath) used.add(it.dataPath);
        if (it.children.length > 0) collectPaths(it.children);
      }
    };
    collectPaths(model.childItems);
    if (model.autoCommandBar) collectPaths(model.autoCommandBar.children);
    return { cmdMap: cMap, attrMap: aMap, usedDataPaths: used };
  }, [model.commands, model.attributes, model.childItems, model.autoCommandBar]);

  const resolveCommand = (commandName: string): FormCommandNode | undefined => {
    if (!commandName || commandName === '0') return undefined;
    const key = commandName.replace(/^Form\.Command\./, '');
    return cmdMap.get(key);
  };

  const resolveCaption = (node: FormItemNode): string => {
    if (node.title) return node.title;
    if (node.tag === 'Button') {
      if (STANDARD_BTN_TITLES[node.name]) return STANDARD_BTN_TITLES[node.name];
      const cmd = resolveCommand(node.commandName);
      if (cmd?.title) return cmd.title;
      if (node.commandName && node.commandName !== '0') {
        return humanize1CName(node.commandName.split('.').pop() ?? node.commandName);
      }
    }
    if (node.dataPath && node.dataPath !== '0') {
      const attrHit = attrMap.get(node.dataPath);
      if (attrHit?.title) return attrHit.title;
      if (node.dataPath.startsWith('Объект.')) {
        const rel = node.dataPath.slice('Объект.'.length);
        if (model.objectSynonyms?.[rel]) return model.objectSynonyms[rel];
        const last = rel.split('.').pop() ?? rel;
        if (model.objectSynonyms?.[last]) return model.objectSynonyms[last];
      }
    }
    return humanize1CName(node.name);
  };

  const resolveFieldKind = (node: FormItemNode): 'date' | 'number' | 'ref' | 'text' => {
    const dp = node.dataPath;
    let types: string[] = [];
    if (dp && dp !== '0') {
      const attrHit = attrMap.get(dp);
      if (attrHit) types = attrHit.types;
      else if (dp.startsWith('Объект.') && model.objectTypes) {
        const rel = dp.slice('Объект.'.length);
        types = model.objectTypes[rel] ?? [];
      }
    }
    if (types.some((t) => t === 'xs:dateTime')) return 'date';
    if (types.some((t) => t === 'xs:decimal')) return 'number';
    if (types.some((t) => t.includes('Ref.') || t.includes('CatalogRef') || t.includes('EnumRef'))) return 'ref';
    if (node.name.includes('Дата') || node.name.includes('НачалоДействия') || node.name.includes('КонецДействия')) {
      return 'date';
    }
    if (node.name.includes('Количество') || node.name.includes('Процент') || node.name.includes('Цена') || node.name.includes('Сумма')) {
      return 'number';
    }
    if (node.name === 'Родитель' || node.name.includes('Номенклатура') || node.name.includes('Характеристика') || node.name.includes('Упаковка') || node.name.includes('Статус')) {
      return 'ref';
    }
    return 'text';
  };

  const createElementByPickerId = (pickerId: string, parentUid: string | null) => {
    if (readOnly) return;
    const opt = ELEMENT_PICKER_OPTIONS.find((o) => o.id === pickerId) ?? ELEMENT_PICKER_OPTIONS[0];
    const id = nextId(model);
    const name = `${opt.prefix}${id}`;
    const newItem: FormItemNode = {
      uid: `new_${id}_${Date.now()}`,
      tag: opt.tag,
      name,
      id,
      title: name,
      dataPath: '',
      commandName: '',
      representation: '',
      groupDirection: opt.extra?.groupDirection ?? (opt.tag === 'UsualGroup' ? 'Horizontal' : ''),
      showTitle: opt.extra?.showTitle,
      events: [],
      children: [],
    };
    onUpdateModel(insertChildInModel(model, parentUid, newItem));
    onSelect({ kind: 'item', uid: newItem.uid });
  };

  const handleDropPayloadToElements = (
    targetUid: string | null,
    mode: 'before' | 'inside' | 'after',
    rawJson?: string
  ) => {
    if (readOnly) return;
    let payload = dragPayload;
    if (!payload && rawJson) {
      try {
        payload = JSON.parse(rawJson) as DragSourcePayload;
      } catch {
        payload = null;
      }
    }
    if (!payload) return;

    const baseIdNum = Number(nextId(model));
    let idCounter = Number.isNaN(baseIdNum) ? 200 : baseIdNum;
    const allocId = () => String(idCounter++);
    const now = Date.now();

    let newItem: FormItemNode;
    if (payload.kind === 'command') {
      const id = allocId();
      const name = ensureUniqueItemName(model, payload.name);
      newItem = {
        uid: `drop_${id}_${now}`,
        tag: 'Button',
        name,
        id,
        title: payload.title || payload.name,
        dataPath: '',
        commandName: `Form.Command.${payload.name}`,
        representation: '',
        groupDirection: '',
        events: [],
        children: [],
      };
    } else {
      const id = allocId();
      const joined = `${payload.types.join(' ')} ${payload.typeDisplay}`.toLowerCase();
      const isTable =
        joined.includes('dynamiclist') ||
        joined.includes('динамическийсписок') ||
        joined.includes('valuetable') ||
        joined.includes('таблицазначений') ||
        joined.includes('valuetree') ||
        joined.includes('деревозначений') ||
        joined.includes('табличная часть');
      const isBool = payload.types.includes('xs:boolean') && payload.types.length === 1;
      const tag = isTable ? 'Table' : isBool ? 'CheckBoxField' : 'InputField';
      const name = ensureUniqueItemName(model, payload.name.split('.').pop() || payload.name);
      const children: FormItemNode[] = isTable && payload.columns && payload.columns.length > 0
        ? payload.columns.slice(0, 20).map((col, idx) => {
            const cId = allocId();
            const cBool = col.types.includes('xs:boolean') && col.types.length === 1;
            return {
              uid: `drop_${cId}_${now}_${idx}`,
              tag: cBool ? 'CheckBoxField' : 'InputField',
              name: ensureUniqueItemName(model, `${name}${col.name}`),
              id: cId,
              title: col.title || col.name,
              dataPath: `${payload.dataPath}.${col.name}`,
              commandName: '',
              representation: '',
              groupDirection: '',
              events: [],
              children: [],
            };
          })
        : [];
      newItem = {
        uid: `drop_${id}_${now}`,
        tag,
        name,
        id,
        title: payload.title || payload.name,
        dataPath: payload.dataPath,
        commandName: '',
        representation: '',
        groupDirection: '',
        events: [],
        children,
      };
    }

    onUpdateModel(insertDroppedItemInModel(model, targetUid, mode, newItem));
    onSelect({ kind: 'item', uid: newItem.uid });
    setDragPayload(null);
    setDragOverTarget(null);
  };

  const handleTriggerFormEvent = (ev: { name: string; label: string; server: boolean; sig: string }) => {
    const existing = model.events.find((e) => e.name === ev.name);
    const hName = existing?.handler || ev.label;
    const bindEvent = (finalHandler: string) => {
      if (readOnly) return;
      const nextEvents = [
        ...model.events.filter((e) => e.name !== ev.name),
        { name: ev.name, handler: finalHandler },
      ];
      onUpdateModel({ ...model, events: nextEvents });
    };
    onJumpEventHandler?.(
      hName,
      ev.server,
      ev.sig,
      'ОбработчикиСобытийФормы',
      existing?.handler ? undefined : bindEvent
    );
  };

  const handleTriggerItemEvent = (item: FormItemNode, ev: { name: string; label: string; sig: string }) => {
    const existing = item.events.find((e) => e.name === ev.name);
    const hName = existing?.handler || `${item.name}${ev.label}`;
    const bindEvent = (finalHandler: string) => {
      if (readOnly) return;
      const patchEvents = (items: FormItemNode[]): FormItemNode[] =>
        items.map((it) => {
          if (it.uid === item.uid) {
            return {
              ...it,
              events: [...it.events.filter((e) => e.name !== ev.name), { name: ev.name, handler: finalHandler }],
            };
          }
          if (it.children.length > 0) return { ...it, children: patchEvents(it.children) };
          return it;
        });
      onUpdateModel({
        ...model,
        autoCommandBar: model.autoCommandBar
          ? { ...model.autoCommandBar, children: patchEvents(model.autoCommandBar.children) }
          : null,
        childItems: patchEvents(model.childItems),
      });
    };
    const region =
      item.tag === 'Table' ? 'ОбработчикиСобытийЭлементовТаблицы' : 'ОбработчикиСобытийЭлементовШапкиФормы';
    onJumpEventHandler?.(hName, false, ev.sig, region, existing?.handler ? undefined : bindEvent);
  };

  const handleAddItem = () => {
    if (readOnly) return;
    setElementPickerParentUid(selection?.kind === 'item' ? selection.uid : null);
    setElementPickerSelected('UsualGroup');
    setElementPickerOpen(true);
  };

  const isMovableItemSelected =
    selection?.kind === 'item' && selection.uid !== model.autoCommandBar?.uid;

  const canMoveUp =
    isMovableItemSelected &&
    !readOnly &&
    (canMoveItemInList(model.childItems, selection.uid, -1) ||
      Boolean(model.autoCommandBar && canMoveItemInList(model.autoCommandBar.children, selection.uid, -1)));

  const canMoveDown =
    isMovableItemSelected &&
    !readOnly &&
    (canMoveItemInList(model.childItems, selection.uid, 1) ||
      Boolean(model.autoCommandBar && canMoveItemInList(model.autoCommandBar.children, selection.uid, 1)));

  const handleDeleteSelectedItem = () => {
    if (!isMovableItemSelected || readOnly) return;
    const uid = selection.uid;
    onUpdateModel({
      ...model,
      autoCommandBar: model.autoCommandBar
        ? { ...model.autoCommandBar, children: deleteItemByUid(model.autoCommandBar.children, uid) }
        : null,
      childItems: deleteItemByUid(model.childItems, uid),
    });
    onSelect({ kind: 'form' });
  };

  const handleMoveSelected = (delta: -1 | 1) => {
    if (!isMovableItemSelected || readOnly) return;
    const uid = selection.uid;
    onUpdateModel({
      ...model,
      autoCommandBar: model.autoCommandBar
        ? { ...model.autoCommandBar, children: moveItemByUid(model.autoCommandBar.children, uid, delta) }
        : null,
      childItems: moveItemByUid(model.childItems, uid, delta),
    });
  };

  const handleDeleteSelectedRight = () => {
    if (readOnly || !selection) return;
    if (selection.kind === 'attribute') {
      const targetAttr = model.attributes.find((a) => a.uid === selection.uid);
      if (!targetAttr || targetAttr.mainAttribute) return;
      onUpdateModel({
        ...model,
        attributes: model.attributes.filter((a) => a.uid !== selection.uid),
      });
      onSelect({ kind: 'form' });
    } else if (selection.kind === 'command') {
      onUpdateModel({
        ...model,
        commands: model.commands.filter((c) => c.uid !== selection.uid),
      });
      onSelect({ kind: 'form' });
    } else if (selection.kind === 'parameter') {
      onUpdateModel({
        ...model,
        parameters: model.parameters.filter((p) => p.uid !== selection.uid),
      });
      onSelect({ kind: 'form' });
    }
  };

  const canDeleteRightSelection =
    !readOnly &&
    ((selection?.kind === 'attribute' &&
      !model.attributes.find((a) => a.uid === selection.uid)?.mainAttribute) ||
      selection?.kind === 'command' ||
      selection?.kind === 'parameter');

  const handleAddAttribute = () => {
    if (readOnly) return;
    const id = nextId(model);
    const attr: FormAttributeNode = {
      uid: `attr_${id}_${Date.now()}`,
      name: `Реквизит${id}`,
      id,
      title: `Реквизит ${id}`,
      types: ['xs:string'],
      typeDisplay: 'Строка',
      mainAttribute: false,
      useAlways: false,
      savedData: false,
      columns: [],
    };
    onUpdateModel({ ...model, attributes: [...model.attributes, attr] });
    onSelect({ kind: 'attribute', uid: attr.uid });
  };

  const handleAddCommand = () => {
    if (readOnly) return;
    const id = nextId(model);
    const cmd: FormCommandNode = {
      uid: `cmd_${id}_${Date.now()}`,
      name: `Команда${id}`,
      id,
      title: `Команда ${id}`,
      toolTip: '',
      action: `Команда${id}`,
      modifiesSavedData: false,
    };
    onUpdateModel({ ...model, commands: [...model.commands, cmd] });
    onSelect({ kind: 'command', uid: cmd.uid });
  };

  const renderElementTree = (node: FormItemNode, depth = 1) => {
    const isSel = selection?.kind === 'item' && selection.uid === node.uid;
    const isCollapsed = Boolean(collapsedTree[node.uid]);
    const hasChildren = node.children.length > 0;
    const isDragOver = dragOverTarget?.uid === node.uid;
    const dragCls = isDragOver
      ? dragOverTarget.mode === 'before'
        ? 'drag-over-before'
        : dragOverTarget.mode === 'inside'
          ? 'drag-over-inside'
          : 'drag-over-after'
      : '';

    return (
      <div key={node.uid}>
        <div
          className={`onec-tree-row ${isSel ? 'selected' : ''} ${dragCls}`}
          style={{ paddingLeft: `${6 + depth * 15}px` }}
          onClick={() => onSelect({ kind: 'item', uid: node.uid })}
          onDragOver={(e) => {
            if (readOnly || !dragPayload) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = 'copy';
            const rect = e.currentTarget.getBoundingClientRect();
            const relY = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
            let mode: 'before' | 'inside' | 'after';
            if (CONTAINER_TAGS.has(node.tag)) {
              mode = relY < 0.25 ? 'before' : relY > 0.75 ? 'after' : 'inside';
            } else {
              mode = relY < 0.5 ? 'before' : 'after';
            }
            if (dragOverTarget?.uid !== node.uid || dragOverTarget.mode !== mode) {
              setDragOverTarget({ uid: node.uid, mode });
            }
          }}
          onDrop={(e) => {
            if (readOnly) return;
            e.preventDefault();
            e.stopPropagation();
            const mode = dragOverTarget?.uid === node.uid ? dragOverTarget.mode : 'after';
            handleDropPayloadToElements(node.uid, mode, e.dataTransfer.getData('application/x-nexo-form-item'));
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onSelect({ kind: 'item', uid: node.uid });
            setElemCtxMenu({
              x: Math.min(e.clientX, window.innerWidth - 265),
              y: Math.min(e.clientY, window.innerHeight - 280),
              targetKind: 'item',
              item: node,
            });
          }}
        >
          {hasChildren ? (
            <span
              className="onec-tree-box"
              onClick={(e) => {
                e.stopPropagation();
                setCollapsedTree((p) => ({ ...p, [node.uid]: !p[node.uid] }));
              }}
            >
              <TreeToggleIcon expanded={!isCollapsed} />
            </span>
          ) : (
            <span className="onec-tree-spacer" />
          )}
          {getItemIcon(node.tag)}
          <span className="onec-tree-label">{node.name}</span>
        </div>
        {hasChildren && !isCollapsed && node.children.map((ch) => renderElementTree(ch, depth + 1))}
      </div>
    );
  };

  const renderCommandBarItems = (items: FormItemNode[], isTopFormBar = false) => {
    const mainItems: FormItemNode[] = [];
    let hasAdditional = false;

    for (const it of items) {
      if (it.visible === false) continue;
      if (it.locationInCommandBar === 'InAdditionalSubmenu') {
        hasAdditional = true;
        continue;
      }
      // In 1C Configurator design preview, empty runtime-filled submenus (СоздатьНаОсновании, Печать, Заполнить, Отчеты) are hidden
      if (it.tag === 'Popup' && it.children.length === 0 && it.name.startsWith('Подменю')) {
        hasAdditional = true;
        continue;
      }
      if (isTopFormBar && it.name === 'ФормаСправка') {
        continue;
      }
      mainItems.push(it);
    }

    return (
      <>
        {mainItems.map((it) => renderPreviewItem(it))}
        {(hasAdditional || isTopFormBar) && (
          <button
            className="taxi-btn"
            style={isTopFormBar ? { marginLeft: 'auto' } : undefined}
          >
            Еще ▾
          </button>
        )}
      </>
    );
  };

  const mapFlexAlign = (val?: string | boolean): React.CSSProperties['alignItems'] | undefined => {
    const s = String(val ?? '');
    if (s === 'Left' || s === 'Top') return 'flex-start';
    if (s === 'Center') return 'center';
    if (s === 'Right' || s === 'Bottom') return 'flex-end';
    if (s === 'SpaceBetween') return 'space-between';
    return undefined;
  };

  const buildItemPlacementStyle = (node: FormItemNode, parentHoriz = false): React.CSSProperties => {
    const st: React.CSSProperties = {};
    const hAlign = String(node.rawProps?.HorizontalAlignInGroup ?? node.rawProps?.HorizontalAlign ?? '');
    const vAlign = String(node.rawProps?.VerticalAlignInGroup ?? '');
    const hStretch = String(node.rawProps?.HorizontalStretch ?? '');
    const vStretch = String(node.rawProps?.VerticalStretch ?? '');

    if (parentHoriz) {
      if (hAlign === 'Right') st.marginLeft = 'auto';
      else if (hAlign === 'Center') {
        st.marginLeft = 'auto';
        st.marginRight = 'auto';
      }
      const va = mapFlexAlign(vAlign);
      if (va) st.alignSelf = va;
      if (hStretch === 'true') st.flexGrow = 1;
    } else {
      const ha = mapFlexAlign(hAlign);
      if (ha) st.alignSelf = ha;
      if (hStretch === 'true') st.width = '100%';
    }
    if (vStretch === 'true') st.flexGrow = 1;
    return st;
  };

  const renderPreviewItem = (node: FormItemNode, parentHoriz = false): React.ReactNode => {
    if (node.visible === false) return null;
    if (
      node.tag === 'SearchStringAddition' ||
      node.tag === 'ViewStatusAddition' ||
      node.tag === 'SearchControlAddition' ||
      node.tag === 'ContextMenu'
    ) {
      return null;
    }

    const isSel = selection?.kind === 'item' && selection.uid === node.uid;
    const selClass = isSel ? 'taxi-selected' : '';
    const onPick = (e: React.MouseEvent) => {
      e.stopPropagation();
      onSelect({ kind: 'item', uid: node.uid });
    };

    if (node.tag === 'ButtonGroup') {
      return (
        <React.Fragment key={node.uid}>
          {renderCommandBarItems(node.children, false)}
        </React.Fragment>
      );
    }

    if (node.tag === 'CommandBar') {
      return (
        <div key={node.uid} className={`taxi-inline-cmdbar ${selClass}`} onClick={onPick}>
          {renderCommandBarItems(node.children, false)}
        </div>
      );
    }

    if (node.tag === 'UsualGroup') {
      const isHoriz =
        node.groupDirection === 'Horizontal' ||
        node.groupDirection === 'AlwaysHorizontal' ||
        node.groupDirection === 'HorizontalIfPossible';
      const isCollapsible = node.behavior === 'Collapsible';
      const hasVisibleBox =
        node.showTitle !== false && node.representation !== 'None' && Boolean(node.title);

      const groupPlacement = buildItemPlacementStyle(node, parentHoriz);
      const gHAlign = mapFlexAlign(node.rawProps?.GroupHorizontalAlign);
      const gVAlign = mapFlexAlign(node.rawProps?.GroupVerticalAlign);
      const bodyStyle: React.CSSProperties = isHoriz
        ? {
            ...(gHAlign ? { justifyContent: gHAlign } : {}),
            ...(gVAlign ? { alignItems: gVAlign } : {}),
          }
        : {
            ...(gHAlign ? { alignItems: gHAlign } : {}),
            ...(gVAlign ? { justifyContent: gVAlign } : {}),
          };

      return (
        <div
          key={node.uid}
          className={`taxi-group ${hasVisibleBox ? 'taxi-group-boxed' : ''} ${selClass}`}
          style={groupPlacement}
          onClick={onPick}
        >
          {(hasVisibleBox || isCollapsible) && (
            <div className="taxi-group-header">
              {isCollapsible && <span className="taxi-collapse-btn">⌄</span>}
              {hasVisibleBox && <span className="taxi-group-title">{node.title}</span>}
            </div>
          )}
          <div className={isHoriz ? 'taxi-row-flex' : 'taxi-col-flex'} style={bodyStyle}>
            {node.children.map((ch) => renderPreviewItem(ch, isHoriz))}
          </div>
        </div>
      );
    }

    if (node.tag === 'Pages') {
      const pages = node.children.filter((c) => c.tag === 'Page');
      const activeUid = activePages[node.uid] ?? pages[0]?.uid;
      const activePage = pages.find((p) => p.uid === activeUid) ?? pages[0];
      const hideTabs = node.pagesRepresentation === 'None';

      return (
        <div key={node.uid} className={`taxi-pages ${selClass}`} onClick={onPick}>
          {!hideTabs && (
            <div className="taxi-pages-tabs">
              {pages.map((p) => (
                <button
                  key={p.uid}
                  className={`taxi-page-tab ${p.uid === activePage?.uid ? 'active' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActivePages((prev) => ({ ...prev, [node.uid]: p.uid }));
                    onSelect({ kind: 'item', uid: p.uid });
                  }}
                >
                  {p.title || humanize1CName(p.name)}
                </button>
              ))}
            </div>
          )}
          {activePage && (
            <div className={`taxi-page-body ${hideTabs ? 'no-border' : ''}`}>
              {activePage.children.map((ch) => renderPreviewItem(ch, false))}
            </div>
          )}
        </div>
      );
    }

    if (node.tag === 'Page') {
      return (
        <div key={node.uid} className={`taxi-col-flex ${selClass}`} onClick={onPick}>
          {node.children.map((ch) => renderPreviewItem(ch, false))}
        </div>
      );
    }

    if (node.tag === 'Table') {
      const flattenCols = (list: FormItemNode[]): FormItemNode[] => {
        const res: FormItemNode[] = [];
        for (const c of list) {
          if (
            c.tag === 'ContextMenu' ||
            c.tag === 'AutoCommandBar' ||
            c.tag === 'SearchStringAddition' ||
            c.tag === 'ViewStatusAddition' ||
            c.tag === 'SearchControlAddition'
          ) {
            continue;
          }
          if (c.tag === 'ColumnGroup') res.push(...flattenCols(c.children));
          else res.push(c);
        }
        return res;
      };
      const cols = flattenCols(node.children);
      const tblCmdBar = node.children.find((c) => c.tag === 'AutoCommandBar');
      const hasSearchString = node.children.some((c) => c.tag === 'SearchStringAddition');
      const customCmdButtons = tblCmdBar?.children ?? [];

      return (
        <div key={node.uid} className={`taxi-table ${selClass}`} onClick={onPick}>
          <div className="taxi-table-cmdbar">
            {tblCmdBar?.autofill !== false && (
              <>
                <button className="taxi-btn">Добавить</button>
                <div className="taxi-btn-pair">
                  <button className="taxi-btn taxi-btn-icon">↑</button>
                  <button className="taxi-btn taxi-btn-icon">↓</button>
                </div>
                <button className="taxi-btn taxi-btn-icon" title="Скопировать">
                  <Copy size={12} color="#3b82f6" />
                </button>
              </>
            )}
            {customCmdButtons.map((cb) => renderPreviewItem(cb))}
            <button className="taxi-btn" style={{ marginLeft: 'auto' }}>
              Еще ▾
            </button>
          </div>

          {hasSearchString && (
            <div className="taxi-filter-pills">
              <span className="taxi-filter-pill">Поле1: Значение1 ⊗</span>
              <span className="taxi-filter-pill">Поле2: Значение2 ⊗</span>
            </div>
          )}

          <div className="taxi-table-grid">
            <div className="taxi-th-row">
              {cols.slice(0, 10).map((c) => (
                <div
                  key={c.uid}
                  className={`taxi-th ${selection?.kind === 'item' && selection.uid === c.uid ? 'taxi-selected' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect({ kind: 'item', uid: c.uid });
                  }}
                >
                  {resolveCaption(c)}
                </div>
              ))}
              {cols.length === 0 && <div className="taxi-th">(нет колонок)</div>}
            </div>
            <div className="taxi-tr taxi-tr-incomplete">
              {cols.slice(0, 10).map((c) => (
                <div key={c.uid} className="taxi-td" />
              ))}
            </div>
            <div className="taxi-tr">
              {cols.slice(0, 10).map((c) => (
                <div key={c.uid} className="taxi-td" />
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (node.tag === 'Button') {
      const isPrimary = Boolean(
        node.defaultButton ||
          node.name === 'ФормаЗаписатьИЗакрыть' ||
          node.name === 'ФормаПровестиИЗакрыть'
      );
      const cmd = resolveCommand(node.commandName);
      const pic = node.pictureRef || cmd?.pictureRef;
      const isCompactIcon = Boolean(
        (node.width && Number(node.width) <= 3) ||
          node.representation === 'Picture' ||
          node.name === 'ПроверитьЗаполнение' ||
          node.name === 'КомандаПереключательПериода'
      );

      if (node.name === 'ФормаСправка') {
        return (
          <button key={node.uid} className={`taxi-btn taxi-btn-icon ${selClass}`} onClick={onPick}>
            <HelpCircle size={13} />
          </button>
        );
      }

      if (isCompactIcon && pic) {
        return (
          <button
            key={node.uid}
            className={`taxi-btn taxi-btn-icon ${selClass}`}
            onClick={onPick}
            title={resolveCaption(node)}
          >
            <ClipboardCheck size={13} color="#3b6ea5" />
          </button>
        );
      }

      return (
        <button
          key={node.uid}
          className={`taxi-btn ${isPrimary ? 'taxi-btn-primary' : ''} ${selClass}`}
          onClick={onPick}
        >
          {resolveCaption(node)}
        </button>
      );
    }

    if (node.tag === 'Popup') {
      return (
        <button key={node.uid} className={`taxi-btn ${selClass}`} onClick={onPick}>
          {resolveCaption(node)} ▾
        </button>
      );
    }

    if (node.tag === 'PictureDecoration') {
      // In 1C Configurator, runtime-empty decorations aren't noisy placeholders
      if (!node.pictureRef) return null;
      return (
        <span key={node.uid} className={`taxi-pic-deco ${selClass}`} onClick={onPick} title={node.title || node.name}>
          <ImageIcon size={14} color="#4b7ec2" />
        </span>
      );
    }

    if (node.tag === 'LabelDecoration') {
      if (!node.title) return null;
      return (
        <span key={node.uid} className={`taxi-label-deco ${selClass}`} onClick={onPick}>
          {node.title}
        </span>
      );
    }

    if (node.tag === 'RadioButtonField') {
      const placement = buildItemPlacementStyle(node, parentHoriz);
      const choices = node.choiceList ?? [];
      if (choices.length > 0) {
        return (
          <div key={node.uid} className={`taxi-field ${selClass}`} style={placement} onClick={onPick}>
            {node.titleLocation !== 'None' && <span className="taxi-caption">{resolveCaption(node)}:</span>}
            <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              {choices.map((cl, idx) => (
                <label key={idx} className="taxi-radio" style={{ pointerEvents: 'none' }}>
                  <input type="radio" readOnly checked={idx === 0} />
                  <span>{cl.presentation || cl.value}</span>
                </label>
              ))}
            </div>
          </div>
        );
      }
      return (
        <div key={node.uid} className={`taxi-radio ${selClass}`} style={placement} onClick={onPick}>
          <input type="radio" readOnly checked={false} />
          <span>{resolveCaption(node)}</span>
        </div>
      );
    }

    if (node.tag === 'CheckBoxField') {
      const placement = buildItemPlacementStyle(node, parentHoriz);
      return (
        <div key={node.uid} className={`taxi-checkbox ${selClass}`} style={placement} onClick={onPick}>
          <input type="checkbox" readOnly checked={false} />
          <span>{resolveCaption(node)}</span>
        </div>
      );
    }

    if (node.tag === 'LabelField') {
      if (!node.title && node.name.startsWith('Надпись')) return null;
      const placement = buildItemPlacementStyle(node, parentHoriz);
      return (
        <div key={node.uid} className={`taxi-field ${selClass}`} style={placement} onClick={onPick}>
          {node.titleLocation !== 'None' && (
            <span className="taxi-caption">{resolveCaption(node)}:</span>
          )}
          <span className="taxi-link">{node.dataPath || resolveCaption(node)}</span>
        </div>
      );
    }

    // Authentic 1C InputField by data type
    const caption = resolveCaption(node);
    const kind = resolveFieldKind(node);
    const hasChoiceList = Boolean(node.choiceList && node.choiceList.length > 0);
    const widthCh = node.width && Number(node.width) > 0
      ? Math.min(Math.max(Number(node.width), 6), 50)
      : node.maxWidth
        ? Math.min(Math.max(Number(node.maxWidth), 6), 40)
        : kind === 'number'
          ? 10
          : 22;
    const isRequired = Boolean(
      node.autoMarkIncomplete ||
        node.name === 'Наименование' ||
        node.name === 'ОсновноеИзделиеВидНоменклатуры' ||
        node.name === 'ОсновноеИзделиеНоменклатура'
    );
    const fieldPlacement = buildItemPlacementStyle(node, parentHoriz);
    const titleLocStyle: React.CSSProperties =
      node.titleLocation === 'Top'
        ? { flexDirection: 'column', alignItems: 'flex-start' }
        : node.titleLocation === 'Right'
          ? { flexDirection: 'row-reverse' }
          : node.titleLocation === 'Bottom'
            ? { flexDirection: 'column-reverse', alignItems: 'flex-start' }
            : {};

    return (
      <div
        key={node.uid}
        className={`taxi-field ${selClass}`}
        style={{ ...fieldPlacement, ...titleLocStyle }}
        onClick={onPick}
        title={
          hasChoiceList
            ? `Список выбора (${node.choiceList!.length}): ${node.choiceList!.map((c) => c.presentation || c.value).join(', ')}`
            : undefined
        }
      >
        {node.titleLocation !== 'None' && <span className="taxi-caption">{caption}:</span>}
        <div className="taxi-input-wrap">
          <div
            className={`taxi-input ${isRequired ? 'taxi-required' : ''} ${kind === 'number' ? 'taxi-num' : ''}`}
            style={{ width: `${widthCh}ch` }}
          >
            {hasChoiceList ? (
              <span
                style={{
                  fontSize: 11.5,
                  color: '#555',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {node.choiceList![0].presentation || node.choiceList![0].value}
                {node.choiceList!.length > 1 ? ` (+${node.choiceList!.length - 1})` : ''}
              </span>
            ) : (
              <>
                {kind === 'date' && <span className="taxi-date-mask">. &nbsp; .</span>}
                {kind === 'number' && <span className="taxi-num-val">0</span>}
              </>
            )}
          </div>
          {hasChoiceList && (
            <button className="taxi-field-btn" tabIndex={-1} title="Список выбора">▾</button>
          )}
          {!hasChoiceList && kind === 'ref' && (
            <>
              <button className="taxi-field-btn" tabIndex={-1}>▾</button>
              <button className="taxi-field-btn" tabIndex={-1}>❐</button>
            </>
          )}
          {!hasChoiceList && kind === 'date' && (
            <>
              <button className="taxi-field-btn" tabIndex={-1}>
                <Calendar size={11} />
              </button>
              <button className="taxi-field-btn" tabIndex={-1}>×</button>
            </>
          )}
          {!hasChoiceList && kind === 'number' && node.spinButton !== false && (
            <button className="taxi-field-btn" tabIndex={-1}>
              <Calculator size={11} />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="form-editor-root"
      tabIndex={-1}
      style={{ outline: 'none' }}
      onKeyDown={(e) => {
        if (subView !== 'design' || readOnly || e.key !== 'Delete') return;
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (selection?.kind === 'item' && isMovableItemSelected) {
          e.preventDefault();
          handleDeleteSelectedItem();
        } else if (canDeleteRightSelection) {
          e.preventDefault();
          handleDeleteSelectedRight();
        }
      }}
    >
      {subView === 'module' && (
        <div className="form-main-stage">
          <BslEditorPane
            filePath={model.modulePath}
            value={moduleContent}
            language="bsl"
            themeMode={themeMode}
            readOnly={readOnly}
            scrollToLine={scrollToLine}
            problems={problems}
            insertRequest={insertRequest}
            onChange={onUpdateModuleContent}
            onCursorChange={onCursorChange}
            onSave={onSaveAll}
            onOpenSyntaxHelp={onOpenSyntaxHelp}
            onCtrlClickSymbol={onCtrlClickSymbol}
            onGoToDefinition={onGoToDefinition}
            onFindReferences={onFindReferences}
            onOpenQueryBuilder={onOpenQueryBuilder}
            interceptExtensions={interceptExtensions}
            onInterceptMethod={onInterceptMethod}
            breakpoints={breakpoints}
            activeDebugLine={activeDebugLine}
            isTopDebugFrame={isTopDebugFrame}
            isDebugPaused={isDebugPaused}
            onToggleBreakpoint={onToggleBreakpoint}
            onToggleBreakpointEnabled={onToggleBreakpointEnabled}
            onEditBreakpoint={onEditBreakpoint}
            onRemoveBreakpoint={onRemoveBreakpoint}
            onRunToCursor={onRunToCursor}
            onEvaluateExpression={onEvaluateExpression}
            onAddWatch={onAddWatch}
            onHoverDebugVariable={onHoverDebugVariable}
          />
        </div>
      )}

      {subView === 'xml' && (
        <div className="form-main-stage">
          <BslEditorPane
            value={model.rawXml}
            language="xml"
            themeMode={themeMode}
            readOnly={true}
            onChange={() => {}}
          />
        </div>
      )}

      {subView === 'design' && (
        <div className="onec-form-layout">
          {/* TOP HALF */}
          <div className="onec-form-top-split">
            <div className="onec-pane">
              <div className="onec-pane-toolbar">
                <button
                  type="button"
                  onClick={handleAddItem}
                  disabled={readOnly}
                  title="Добавить элемент (Ins)"
                >
                  <Plus size={14} color="#16a34a" />
                </button>
                <button
                  type="button"
                  onClick={handleDeleteSelectedItem}
                  disabled={readOnly || !isMovableItemSelected}
                  title="Удалить элемент (Del)"
                >
                  <Trash2 size={13} color="var(--danger-text)" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveSelected(-1)}
                  disabled={!canMoveUp}
                  title="Переместить вверх (Ctrl+Shift+Up)"
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveSelected(1)}
                  disabled={!canMoveDown}
                  title="Переместить вниз (Ctrl+Shift+Down)"
                >
                  <ArrowDown size={13} />
                </button>
              </div>

              <div
                className={`onec-pane-body ${dragOverTarget?.uid === '__root__' ? 'drag-over-root' : ''}`}
                tabIndex={0}
                onDragOver={(e) => {
                  if (readOnly || !dragPayload || leftPaneTab !== 'elements') return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'copy';
                  if (dragOverTarget?.uid !== '__root__') {
                    setDragOverTarget({ uid: '__root__', mode: 'inside' });
                  }
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setDragOverTarget(null);
                  }
                }}
                onDrop={(e) => {
                  if (readOnly || leftPaneTab !== 'elements') return;
                  e.preventDefault();
                  handleDropPayloadToElements('__root__', 'inside', e.dataTransfer.getData('application/x-nexo-form-item'));
                }}
                onKeyDown={(e) => {
                  if (leftPaneTab !== 'elements') return;
                  if (e.key === 'Delete' && isMovableItemSelected && !readOnly) {
                    e.preventDefault();
                    handleDeleteSelectedItem();
                  } else if (e.key === 'Insert' && !readOnly) {
                    e.preventDefault();
                    setElementPickerParentUid(selection?.kind === 'item' ? selection.uid : null);
                    setElementPickerSelected('InputField');
                    setElementPickerOpen(true);
                  } else if (e.ctrlKey && e.shiftKey && e.key === 'ArrowUp' && canMoveUp) {
                    e.preventDefault();
                    handleMoveSelected(-1);
                  } else if (e.ctrlKey && e.shiftKey && e.key === 'ArrowDown' && canMoveDown) {
                    e.preventDefault();
                    handleMoveSelected(1);
                  } else if (e.altKey && e.key === 'Enter') {
                    e.preventDefault();
                    onOpenPropertiesPanel?.();
                  }
                }}
              >
                {leftPaneTab === 'elements' ? (
                  <div>
                    <div
                      className={`onec-tree-row ${selection?.kind === 'form' ? 'selected' : ''} ${
                        dragOverTarget?.uid === '__root__' ? 'drag-over-inside' : ''
                      }`}
                      onClick={() => onSelect({ kind: 'form' })}
                      onDragOver={(e) => {
                        if (readOnly || !dragPayload) return;
                        e.preventDefault();
                        e.stopPropagation();
                        e.dataTransfer.dropEffect = 'copy';
                        if (dragOverTarget?.uid !== '__root__') {
                          setDragOverTarget({ uid: '__root__', mode: 'inside' });
                        }
                      }}
                      onDrop={(e) => {
                        if (readOnly) return;
                        e.preventDefault();
                        e.stopPropagation();
                        handleDropPayloadToElements('__root__', 'inside', e.dataTransfer.getData('application/x-nexo-form-item'));
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onSelect({ kind: 'form' });
                        setElemCtxMenu({
                          x: Math.min(e.clientX, window.innerWidth - 265),
                          y: Math.min(e.clientY, window.innerHeight - 280),
                          targetKind: 'form',
                        });
                      }}
                    >
                      <LayoutTemplate size={13} color="#2563eb" />
                      <span className="onec-tree-label">
                        <strong>Форма</strong>
                      </span>
                    </div>
                    {model.autoCommandBar && renderElementTree(model.autoCommandBar, 1)}
                    {model.childItems.map((it) => renderElementTree(it, 1))}
                  </div>
                ) : (
                  <div className="onec-empty-msg">
                    Командный интерфейс ({model.commands.length} команд)
                  </div>
                )}
              </div>

              <div className="onec-pane-tabs">
                <button
                  className={leftPaneTab === 'elements' ? 'active' : ''}
                  onClick={() => setLeftPaneTab('elements')}
                >
                  Элементы
                </button>
                <button
                  className={leftPaneTab === 'cmdInterface' ? 'active' : ''}
                  onClick={() => setLeftPaneTab('cmdInterface')}
                >
                  Командный интерфейс
                </button>
              </div>
            </div>

            <div className="onec-pane">
              <div className="onec-pane-toolbar">
                {rightPaneTab === 'attrs' && (
                  <button onClick={handleAddAttribute} disabled={readOnly}>
                    <Plus size={14} color="#16a34a" /> Добавить реквизит
                  </button>
                )}
                {rightPaneTab === 'cmds' && (
                  <button onClick={handleAddCommand} disabled={readOnly}>
                    <Plus size={14} color="#16a34a" /> Добавить команду
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDeleteSelectedRight}
                  disabled={!canDeleteRightSelection}
                  title="Удалить выбранный реквизит / команду (Del)"
                >
                  <Trash2 size={13} color="var(--danger-text)" />
                </button>
                <button
                  style={{ marginLeft: 'auto' }}
                  onClick={onSaveAll}
                  disabled={readOnly}
                  title="Сохранить Form.xml и модуль (Ctrl+S)"
                >
                  <Save size={13} color="#2563eb" /> Сохранить
                </button>
              </div>

              <div className="onec-pane-body">
                {rightPaneTab === 'attrs' && (
                  <table
                    className="onec-grid-table onec-grid-fixed"
                    style={{
                      width:
                        attrColWidths.name +
                        attrColWidths.save +
                        attrColWidths.useAlways +
                        attrColWidths.type,
                    }}
                  >
                    <colgroup>
                      <col style={{ width: attrColWidths.name }} />
                      <col style={{ width: attrColWidths.save }} />
                      <col style={{ width: attrColWidths.useAlways }} />
                      <col style={{ width: attrColWidths.type }} />
                    </colgroup>
                    <thead>
                      <tr>
                        <th className="onec-th-resizable">
                          <span>Реквизит</span>
                          <span
                            className="onec-col-resizer"
                            onMouseDown={(e) => startResizeAttrCol('name', e)}
                            title="Потяните, чтобы изменить ширину столбца"
                          />
                        </th>
                        <th
                          className="onec-th-resizable"
                          style={{ textAlign: 'center' }}
                          title="Отображается на форме (есть элемент с этим ПутьКДанным)"
                        >
                          <LayoutTemplate size={12} style={{ verticalAlign: 'middle', opacity: 0.75 }} />
                          <span
                            className="onec-col-resizer"
                            onMouseDown={(e) => startResizeAttrCol('save', e)}
                          />
                        </th>
                        <th className="onec-th-resizable" style={{ lineHeight: 1.15 }}>
                          <span>Использовать всегда</span>
                          <span
                            className="onec-col-resizer"
                            onMouseDown={(e) => startResizeAttrCol('useAlways', e)}
                          />
                        </th>
                        <th className="onec-th-resizable">
                          <span>Тип</span>
                          <span
                            className="onec-col-resizer"
                            onMouseDown={(e) => startResizeAttrCol('type', e)}
                          />
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {model.attributes.map((a: FormAttributeNode) => {
                        const isSel = selection?.kind === 'attribute' && selection.uid === a.uid;
                        const isExp = Boolean(expandedAttrs[a.uid]);
                        return (
                          <React.Fragment key={a.uid}>
                            <tr
                              className={isSel ? 'selected' : ''}
                              draggable={!readOnly}
                              onDragStart={(e) => {
                                if (readOnly) return;
                                const p: DragSourcePayload = {
                                  kind: 'attr',
                                  name: a.name,
                                  title: a.title || a.name,
                                  dataPath: a.name,
                                  types: a.types,
                                  typeDisplay: a.typeDisplay,
                                  columns: a.columns,
                                };
                                setDragPayload(p);
                                e.dataTransfer.setData('application/x-nexo-form-item', JSON.stringify(p));
                                e.dataTransfer.effectAllowed = 'copy';
                              }}
                              onDragEnd={() => {
                                setDragPayload(null);
                                setDragOverTarget(null);
                              }}
                              onClick={() => onSelect({ kind: 'attribute', uid: a.uid })}
                            >
                              <td title={a.name}>
                                <div className="onec-cell-name">
                                  {a.columns.length > 0 ? (
                                    <span
                                      className="onec-tree-box"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setExpandedAttrs((p) => ({ ...p, [a.uid]: !p[a.uid] }));
                                      }}
                                    >
                                      <TreeToggleIcon expanded={isExp} />
                                    </span>
                                  ) : (
                                    <span className="onec-tree-spacer" />
                                  )}
                                  {renderAttrIcon(a.types, a.typeDisplay)}
                                  <span className={`onec-cell-ellipsis ${a.mainAttribute ? 'font-bold' : ''}`}>
                                    {a.name}
                                  </span>
                                </div>
                              </td>
                              <td className="center-cell">
                                {usedDataPaths.has(a.name) && (
                                  <span className="onec-onform-dot" title={`Выведен на форму (${a.name})`} />
                                )}
                              </td>
                              <td className="center-cell" />
                              <td
                                className={`onec-type-cell ${a.mainAttribute ? 'font-bold' : ''}`}
                                title={a.typeDisplay}
                              >
                                {a.mainAttribute ? `(${a.typeDisplay})` : a.typeDisplay}
                              </td>
                            </tr>
                            {isExp &&
                              a.columns.map((col, ci) => {
                                const fullPath = `${a.name}.${col.name}`;
                                const isOnForm = usedDataPaths.has(fullPath);
                                const isColUseAlways = (a.useAlwaysFields ?? []).includes(fullPath);
                                const isColSel =
                                  selection?.kind === 'attribute-col' &&
                                  selection.attrUid === a.uid &&
                                  selection.colName === col.name;
                                return (
                                  <tr
                                    key={`${a.uid}_col_${ci}`}
                                    className={`sub-row ${isColSel ? 'selected' : ''}`}
                                    draggable={!readOnly}
                                    onDragStart={(e) => {
                                      if (readOnly) return;
                                      const p: DragSourcePayload = {
                                        kind: 'attr',
                                        name: col.name,
                                        title: col.title || col.name,
                                        dataPath: fullPath,
                                        types: col.types,
                                        typeDisplay: col.typeDisplay,
                                      };
                                      setDragPayload(p);
                                      e.dataTransfer.setData('application/x-nexo-form-item', JSON.stringify(p));
                                      e.dataTransfer.effectAllowed = 'copy';
                                    }}
                                    onDragEnd={() => {
                                      setDragPayload(null);
                                      setDragOverTarget(null);
                                    }}
                                    onClick={() =>
                                      onSelect({ kind: 'attribute-col', attrUid: a.uid, colName: col.name })
                                    }
                                  >
                                    <td className="onec-subattr-cell" title={col.name}>
                                      <div className="onec-subattr-inner">
                                        {renderAttrIcon(col.types, col.typeDisplay)}
                                        <span className="onec-cell-ellipsis">{col.name}</span>
                                      </div>
                                    </td>
                                    <td className="center-cell">
                                      {isOnForm && (
                                        <span
                                          className="onec-onform-dot"
                                          title={`Выведен на форму (${fullPath})`}
                                        />
                                      )}
                                    </td>
                                    <td className="center-cell" onClick={(e) => e.stopPropagation()}>
                                      <input
                                        type="checkbox"
                                        className="onec-grid-chk"
                                        disabled={readOnly}
                                        checked={isColUseAlways}
                                        onChange={(e) => {
                                          const prevFields = a.useAlwaysFields ?? [];
                                          const nextFields = e.target.checked
                                            ? [...prevFields.filter((f) => f !== fullPath), fullPath]
                                            : prevFields.filter((f) => f !== fullPath);
                                          onUpdateModel({
                                            ...model,
                                            attributes: model.attributes.map((x) =>
                                              x.uid === a.uid
                                                ? {
                                                    ...x,
                                                    useAlways: nextFields.length > 0,
                                                    useAlwaysFields: nextFields,
                                                  }
                                                : x
                                            ),
                                          });
                                        }}
                                      />
                                    </td>
                                    <td className="onec-type-cell" title={col.typeDisplay}>
                                      {col.typeDisplay}
                                    </td>
                                  </tr>
                                );
                              })}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                )}

                {rightPaneTab === 'cmds' && (
                  <table className="onec-grid-table">
                    <thead>
                      <tr>
                        <th>Команда</th>
                        <th>Заголовок</th>
                        <th>Действие</th>
                      </tr>
                    </thead>
                    <tbody>
                      {model.commands.map((c: FormCommandNode) => (
                        <tr
                          key={c.uid}
                          className={selection?.kind === 'command' && selection.uid === c.uid ? 'selected' : ''}
                          draggable={!readOnly}
                          onDragStart={(e) => {
                            if (readOnly) return;
                            const p: DragSourcePayload = {
                              kind: 'command',
                              name: c.name,
                              title: c.title || c.name,
                            };
                            setDragPayload(p);
                            e.dataTransfer.setData('application/x-nexo-form-item', JSON.stringify(p));
                            e.dataTransfer.effectAllowed = 'copy';
                          }}
                          onDragEnd={() => {
                            setDragPayload(null);
                            setDragOverTarget(null);
                          }}
                          onClick={() => onSelect({ kind: 'command', uid: c.uid })}
                        >
                          <td>{c.name}</td>
                          <td>{c.title}</td>
                          <td className="onec-type-cell">{c.action}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {rightPaneTab === 'params' && (
                  <table className="onec-grid-table">
                    <thead>
                      <tr>
                        <th>Параметр</th>
                        <th>Ключевой</th>
                        <th>Тип</th>
                      </tr>
                    </thead>
                    <tbody>
                      {model.parameters.map((p: FormParameterNode) => (
                        <tr
                          key={p.uid}
                          className={selection?.kind === 'parameter' && selection.uid === p.uid ? 'selected' : ''}
                          onClick={() => onSelect({ kind: 'parameter', uid: p.uid })}
                        >
                          <td>{p.name}</td>
                          <td className="center-cell">
                            <input type="checkbox" readOnly checked={p.keyParameter} />
                          </td>
                          <td className="onec-type-cell">{p.typeDisplay}</td>
                        </tr>
                      ))}
                      {model.parameters.length === 0 && (
                        <tr>
                          <td colSpan={3} className="onec-empty-cell">
                            Параметры формы не заданы
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="onec-pane-tabs">
                <button
                  className={rightPaneTab === 'attrs' ? 'active' : ''}
                  onClick={() => setRightPaneTab('attrs')}
                >
                  Реквизиты
                </button>
                <button
                  className={rightPaneTab === 'cmds' ? 'active' : ''}
                  onClick={() => setRightPaneTab('cmds')}
                >
                  Команды
                </button>
                <button
                  className={rightPaneTab === 'params' ? 'active' : ''}
                  onClick={() => setRightPaneTab('params')}
                >
                  Параметры
                </button>
              </div>
            </div>
          </div>

          {/* BOTTOM HALF: Authentic 1C Configurator Form Preview (BslEdit 1c-preview-core, MIT) */}
          <div className="onec-form-preview-half" style={{ padding: 0, overflow: 'hidden' }}>
            <FormPreviewFrame
              model={model}
              selection={selection}
              onSelect={onSelect}
            />
          </div>
        </div>
      )}

      <div className="onec-bottom-subtabs">
        <button
          className={subView === 'design' ? 'active' : ''}
          onClick={() => onSubViewChange('design')}
        >
          <LayoutTemplate size={12} /> Форма
        </button>
        <button
          className={subView === 'module' ? 'active' : ''}
          onClick={() => onSubViewChange('module')}
        >
          <Code2 size={12} /> Модуль формы
        </button>
        <button
          className={subView === 'xml' ? 'active' : ''}
          onClick={() => onSubViewChange('xml')}
        >
          <FileCode2 size={12} /> XML
        </button>
      </div>

      {/* Right-click context menu for Form root & Elements tree */}
      {elemCtxMenu && (() => {
        const isFormRoot = elemCtxMenu.targetKind === 'form';
        const item = elemCtxMenu.item;
        const itemEvents = item ? ITEM_QUICK_EVENTS[item.tag] ?? ITEM_QUICK_EVENTS.InputField : [];
        const isAcb = Boolean(item && model.autoCommandBar?.uid === item.uid);

        return (
          <div
            className="onec-ctx-menu"
            style={{ left: elemCtxMenu.x, top: elemCtxMenu.y }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`onec-ctx-item ${readOnly ? 'disabled' : ''}`}
              onClick={() => {
                if (readOnly) return;
                setElementPickerParentUid(isFormRoot ? null : item?.uid ?? null);
                setElementPickerSelected('UsualGroup');
                setElemCtxMenu(null);
                setElementPickerOpen(true);
              }}
            >
              <Plus size={13} color="#16a34a" />
              <span>Добавить</span>
              <span className="onec-ctx-key">Ins</span>
            </div>

            {!isFormRoot && (
              <>
                <div
                  className={`onec-ctx-item ${readOnly || isAcb ? 'disabled' : ''}`}
                  onClick={() => {
                    if (readOnly || isAcb) return;
                    setElemCtxMenu(null);
                    handleDeleteSelectedItem();
                  }}
                >
                  <Trash2 size={13} color="var(--danger-text)" />
                  <span>Удалить</span>
                  <span className="onec-ctx-key">Del</span>
                </div>
                <div
                  className={`onec-ctx-item ${readOnly || isAcb ? 'disabled' : ''}`}
                  onClick={() => {
                    if (readOnly || isAcb) return;
                    setElemCtxMenu(null);
                    handleMoveSelected(-1);
                  }}
                >
                  <ArrowUp size={13} />
                  <span>Переместить вверх</span>
                  <span className="onec-ctx-key">Ctrl+Shift+Up</span>
                </div>
                <div
                  className={`onec-ctx-item ${readOnly || isAcb ? 'disabled' : ''}`}
                  onClick={() => {
                    if (readOnly || isAcb) return;
                    setElemCtxMenu(null);
                    handleMoveSelected(1);
                  }}
                >
                  <ArrowDown size={13} />
                  <span>Переместить вниз</span>
                  <span className="onec-ctx-key">Ctrl+Shift+Down</span>
                </div>
              </>
            )}

            <div className="onec-ctx-sep" />

            <div
              className="onec-ctx-item"
              onMouseEnter={() => setElemCtxMenu((m) => (m ? { ...m, eventsSubOpen: true } : null))}
            >
              <Zap size={13} color="#d97706" />
              <span>События</span>
              <ChevronRight size={13} style={{ marginLeft: 'auto' }} />
              {elemCtxMenu.eventsSubOpen && (
                <div className="onec-ctx-menu onec-ctx-submenu">
                  {isFormRoot
                    ? FORM_QUICK_EVENTS.map((ev) => {
                        const assigned = model.events.find((e) => e.name === ev.name);
                        return (
                          <div
                            key={ev.name}
                            className="onec-ctx-item"
                            onClick={() => {
                              setElemCtxMenu(null);
                              handleTriggerFormEvent(ev);
                            }}
                          >
                            <span>{assigned?.handler || `<${ev.label}>`}</span>
                          </div>
                        );
                      })
                    : itemEvents.map((ev) => {
                        const assigned = item?.events.find((e) => e.name === ev.name);
                        return (
                          <div
                            key={ev.name}
                            className="onec-ctx-item"
                            onClick={() => {
                              setElemCtxMenu(null);
                              if (item) handleTriggerItemEvent(item, ev);
                            }}
                          >
                            <span>{assigned?.handler || `<${ev.label}>`}</span>
                          </div>
                        );
                      })}
                </div>
              )}
            </div>

            <div className="onec-ctx-sep" />

            <div
              className="onec-ctx-item"
              onClick={() => {
                setElemCtxMenu(null);
                onSelect(isFormRoot ? { kind: 'form' } : { kind: 'item', uid: item!.uid });
                onOpenPropertiesPanel?.();
              }}
            >
              <FileText size={13} className="muted-icon" />
              <span>Свойства</span>
              <span className="onec-ctx-key">Alt+Enter</span>
            </div>
          </div>
        );
      })()}

      {/* 1C "Тип элемента" Picker Modal (when clicking Добавить from context menu) */}
      {elementPickerOpen && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ width: 390 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span>Тип элемента</span>
              <button className="icon-btn" onClick={() => setElementPickerOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body" style={{ padding: 10 }}>
              <div className="elem-picker-list">
                {ELEMENT_PICKER_OPTIONS.map((opt) => (
                  <div
                    key={opt.id}
                    className={`elem-picker-row ${elementPickerSelected === opt.id ? 'selected' : ''}`}
                    onClick={() => setElementPickerSelected(opt.id)}
                    onDoubleClick={() => {
                      createElementByPickerId(opt.id, elementPickerParentUid);
                      setElementPickerOpen(false);
                    }}
                  >
                    {getItemIcon(opt.tag)}
                    <span>{opt.label}</span>
                  </div>
                ))}
              </div>
              <div className="modal-footer" style={{ paddingTop: 8 }}>
                <button
                  type="button"
                  className="btn-primary-sm"
                  onClick={() => {
                    createElementByPickerId(elementPickerSelected, elementPickerParentUid);
                    setElementPickerOpen(false);
                  }}
                >
                  ОК
                </button>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => setElementPickerOpen(false)}
                >
                  Отмена
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
