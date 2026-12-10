import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calculator,
  Calendar,
  CheckSquare,
  ClipboardCheck,
  Code2,
  Copy,
  FileCode2,
  Folder,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  MousePointerClick,
  Plus,
  Save,
  Search,
  Table2,
  Terminal,
  Trash2,
  Type,
} from 'lucide-react';
import {
  BslProblem,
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
  onOpenQueryBuilder?: (req: QueryBuilderOpenRequest) => void;
}

const NEW_ITEM_TEMPLATES: { tag: string; label: string; prefix: string }[] = [
  { tag: 'InputField', label: 'Поле ввода', prefix: 'Поле' },
  { tag: 'LabelField', label: 'Поле надписи', prefix: 'Надпись' },
  { tag: 'CheckBoxField', label: 'Флажок', prefix: 'Флажок' },
  { tag: 'UsualGroup', label: 'Обычная группа', prefix: 'Группа' },
  { tag: 'Pages', label: 'Группа страниц', prefix: 'Страницы' },
  { tag: 'Page', label: 'Страница', prefix: 'Страница' },
  { tag: 'Table', label: 'Таблица', prefix: 'Таблица' },
  { tag: 'Button', label: 'Кнопка', prefix: 'Кнопка' },
];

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
  onOpenQueryBuilder,
}) => {
  const [leftPaneTab, setLeftPaneTab] = useState<'elements' | 'cmdInterface'>('elements');
  const [rightPaneTab, setRightPaneTab] = useState<'attrs' | 'cmds' | 'params'>('attrs');
  const [collapsedTree, setCollapsedTree] = useState<Record<string, boolean>>({});
  const [expandedAttrs, setExpandedAttrs] = useState<Record<string, boolean>>({});
  const [activePages, setActivePages] = useState<Record<string, string>>({});
  const [addTag, setAddTag] = useState<string>('InputField');

  // Lookup maps for resolving authentic 1C captions & types
  const { cmdMap, attrMap } = useMemo(() => {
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
    return { cmdMap: cMap, attrMap: aMap };
  }, [model.commands, model.attributes]);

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

  const handleAddItem = () => {
    if (readOnly) return;
    const tpl = NEW_ITEM_TEMPLATES.find((t) => t.tag === addTag) ?? NEW_ITEM_TEMPLATES[0];
    const id = nextId(model);
    const name = `${tpl.prefix}${id}`;
    const newItem: FormItemNode = {
      uid: `new_${id}_${Date.now()}`,
      tag: tpl.tag,
      name,
      id,
      title: name,
      dataPath: '',
      commandName: '',
      representation: '',
      groupDirection: tpl.tag === 'UsualGroup' ? 'Horizontal' : '',
      events: [],
      children: [],
    };
    const parentUid = selection?.kind === 'item' ? selection.uid : null;
    onUpdateModel({
      ...model,
      childItems: insertChildByUid(model.childItems, parentUid, newItem),
    });
    onSelect({ kind: 'item', uid: newItem.uid });
  };

  const handleDeleteSelectedItem = () => {
    if (selection?.kind !== 'item' || readOnly) return;
    if (model.autoCommandBar?.uid === selection.uid) return;
    onUpdateModel({
      ...model,
      childItems: deleteItemByUid(model.childItems, selection.uid),
    });
    onSelect({ kind: 'form' });
  };

  const handleMoveSelected = (delta: -1 | 1) => {
    if (selection?.kind !== 'item' || readOnly) return;
    onUpdateModel({
      ...model,
      childItems: moveItemByUid(model.childItems, selection.uid, delta),
    });
  };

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

    return (
      <div key={node.uid}>
        <div
          className={`onec-tree-row ${isSel ? 'selected' : ''}`}
          style={{ paddingLeft: `${6 + depth * 15}px` }}
          onClick={() => onSelect({ kind: 'item', uid: node.uid })}
        >
          {hasChildren ? (
            <span
              className="onec-tree-box"
              onClick={(e) => {
                e.stopPropagation();
                setCollapsedTree((p) => ({ ...p, [node.uid]: !p[node.uid] }));
              }}
            >
              {isCollapsed ? '+' : '−'}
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

  const renderPreviewItem = (node: FormItemNode): React.ReactNode => {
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

      return (
        <div
          key={node.uid}
          className={`taxi-group ${hasVisibleBox ? 'taxi-group-boxed' : ''} ${selClass}`}
          onClick={onPick}
        >
          {(hasVisibleBox || isCollapsible) && (
            <div className="taxi-group-header">
              {isCollapsible && <span className="taxi-collapse-btn">⌄</span>}
              {hasVisibleBox && <span className="taxi-group-title">{node.title}</span>}
            </div>
          )}
          <div className={isHoriz ? 'taxi-row-flex' : 'taxi-col-flex'}>
            {node.children.map(renderPreviewItem)}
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
              {activePage.children.map(renderPreviewItem)}
            </div>
          )}
        </div>
      );
    }

    if (node.tag === 'Page') {
      return (
        <div key={node.uid} className={`taxi-col-flex ${selClass}`} onClick={onPick}>
          {node.children.map(renderPreviewItem)}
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
      return (
        <div key={node.uid} className={`taxi-radio ${selClass}`} onClick={onPick}>
          <input type="radio" readOnly checked={false} />
          <span>{resolveCaption(node)}</span>
        </div>
      );
    }

    if (node.tag === 'CheckBoxField') {
      return (
        <div key={node.uid} className={`taxi-checkbox ${selClass}`} onClick={onPick}>
          <input type="checkbox" readOnly checked={false} />
          <span>{resolveCaption(node)}</span>
        </div>
      );
    }

    if (node.tag === 'LabelField') {
      if (!node.title && node.name.startsWith('Надпись')) return null;
      return (
        <div key={node.uid} className={`taxi-field ${selClass}`} onClick={onPick}>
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
    const widthCh = node.maxWidth ? Math.min(Math.max(Number(node.maxWidth), 6), 40) : kind === 'number' ? 10 : 22;
    const isRequired = Boolean(
      node.autoMarkIncomplete ||
        node.name === 'Наименование' ||
        node.name === 'ОсновноеИзделиеВидНоменклатуры' ||
        node.name === 'ОсновноеИзделиеНоменклатура'
    );

    return (
      <div key={node.uid} className={`taxi-field ${selClass}`} onClick={onPick}>
        {node.titleLocation !== 'None' && <span className="taxi-caption">{caption}:</span>}
        <div className="taxi-input-wrap">
          <div
            className={`taxi-input ${isRequired ? 'taxi-required' : ''} ${kind === 'number' ? 'taxi-num' : ''}`}
            style={{ width: `${widthCh}ch` }}
          >
            {kind === 'date' && <span className="taxi-date-mask">. &nbsp; .</span>}
            {kind === 'number' && <span className="taxi-num-val">0</span>}
          </div>
          {kind === 'ref' && (
            <>
              <button className="taxi-field-btn" tabIndex={-1}>▾</button>
              <button className="taxi-field-btn" tabIndex={-1}>❐</button>
            </>
          )}
          {kind === 'date' && (
            <>
              <button className="taxi-field-btn" tabIndex={-1}>
                <Calendar size={11} />
              </button>
              <button className="taxi-field-btn" tabIndex={-1}>×</button>
            </>
          )}
          {kind === 'number' && node.spinButton !== false && (
            <button className="taxi-field-btn" tabIndex={-1}>
              <Calculator size={11} />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="form-editor-root">
      {subView === 'module' && (
        <div className="form-main-stage">
          <BslEditorPane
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
            onOpenQueryBuilder={onOpenQueryBuilder}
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
                <select
                  value={addTag}
                  onChange={(e) => setAddTag(e.target.value)}
                  disabled={readOnly}
                  className="onec-select"
                >
                  {NEW_ITEM_TEMPLATES.map((t) => (
                    <option key={t.tag} value={t.tag}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <button onClick={handleAddItem} disabled={readOnly} title="Добавить элемент">
                  <Plus size={14} color="#16a34a" />
                </button>
                <button onClick={handleDeleteSelectedItem} disabled={readOnly} title="Удалить">
                  <Trash2 size={13} color="#dc2626" />
                </button>
                <button onClick={() => handleMoveSelected(-1)} disabled={readOnly} title="Вверх">
                  <ArrowUp size={13} />
                </button>
                <button onClick={() => handleMoveSelected(1)} disabled={readOnly} title="Вниз">
                  <ArrowDown size={13} />
                </button>
              </div>

              <div className="onec-pane-body">
                {leftPaneTab === 'elements' ? (
                  <div>
                    <div
                      className={`onec-tree-row ${selection?.kind === 'form' ? 'selected' : ''}`}
                      onClick={() => onSelect({ kind: 'form' })}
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
                  <table className="onec-grid-table">
                    <thead>
                      <tr>
                        <th>Реквизит</th>
                        <th style={{ width: 92 }}>Использовать всегда</th>
                        <th style={{ width: 76 }}>Сохранение</th>
                        <th>Тип</th>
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
                              onClick={() => onSelect({ kind: 'attribute', uid: a.uid })}
                            >
                              <td>
                                <div className="onec-cell-name">
                                  {a.columns.length > 0 ? (
                                    <span
                                      className="onec-tree-box"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setExpandedAttrs((p) => ({ ...p, [a.uid]: !p[a.uid] }));
                                      }}
                                    >
                                      {isExp ? '−' : '+'}
                                    </span>
                                  ) : (
                                    <span className="onec-tree-spacer" />
                                  )}
                                  <span className={`dot-attr ${a.mainAttribute ? 'main-attr' : ''}`} />
                                  <span className={a.mainAttribute ? 'font-bold' : ''}>{a.name}</span>
                                </div>
                              </td>
                              <td className="center-cell">
                                <input type="checkbox" readOnly checked={a.useAlways} />
                              </td>
                              <td className="center-cell">
                                <input type="checkbox" readOnly checked={a.savedData} />
                              </td>
                              <td className="onec-type-cell">{a.typeDisplay}</td>
                            </tr>
                            {isExp &&
                              a.columns.map((col, ci) => (
                                <tr key={`${a.uid}_col_${ci}`} className="sub-row">
                                  <td style={{ paddingLeft: 28 }}>{col.name}</td>
                                  <td />
                                  <td />
                                  <td className="onec-type-cell">{col.typeDisplay}</td>
                                </tr>
                              ))}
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

          {/* BOTTOM HALF: Authentic 1C Configurator Form Preview */}
          <div className="onec-form-preview-half">
            <div className="taxi-canvas">
              <div className="taxi-window">
                <div className="taxi-win-titlebar" onClick={() => onSelect({ kind: 'form' })}>
                  <span>{formTitle}</span>
                </div>
                {model.autoCommandBar && (
                  <div
                    className={`taxi-cmdbar ${selection?.kind === 'item' && selection.uid === model.autoCommandBar.uid ? 'taxi-selected' : ''}`}
                    onClick={() => onSelect({ kind: 'item', uid: model.autoCommandBar!.uid })}
                  >
                    {renderCommandBarItems(model.autoCommandBar.children, true)}
                  </div>
                )}
                <div className="taxi-body">
                  {model.childItems.map(renderPreviewItem)}
                </div>
              </div>
            </div>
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
    </div>
  );
};
