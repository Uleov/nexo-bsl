import React, { useMemo, useState } from 'react';
import {
  ArrowDownAZ,
  ChevronDown,
  ChevronRight,
  FolderTree,
  Save,
  Search,
  Zap,
} from 'lucide-react';
import {
  FormAttributeNode,
  FormCommandNode,
  FormItemNode,
  FormModel,
  FormParameterNode,
  FormSelection,
  MetadataAttributeProps,
  MetadataObjectModel,
  MetadataTabularSectionProps,
} from '../types';

export type PropertyTarget =
  | {
      source: 'metadata-obj';
      model: MetadataObjectModel;
      dirty: boolean;
      loading?: boolean;
    }
  | {
      source: 'metadata-attr';
      attr: MetadataAttributeProps;
      dirty: boolean;
    }
  | {
      source: 'metadata-ts';
      ts: MetadataTabularSectionProps;
      dirty: boolean;
    }
  | {
      source: 'form';
      selection: FormSelection;
      model: FormModel;
      readOnly: boolean;
      onUpdateItem: (uid: string, patch: Partial<FormItemNode>) => void;
      onUpdateAttr: (uid: string, patch: Partial<FormAttributeNode>) => void;
      onUpdateCmd: (uid: string, patch: Partial<FormCommandNode>) => void;
      onUpdateParam: (uid: string, patch: Partial<FormParameterNode>) => void;
      onJumpHandler: (handler: string, isServer: boolean, paramSig: string, region: string) => void;
    }
  | null;

interface PropertyPaletteProps {
  target: PropertyTarget;
  onChangeMetadataObj?: (next: MetadataObjectModel) => void;
  onSaveMetadataObj?: () => void;
  onOpenMetadataObjModule?: (model: MetadataObjectModel, filePath: string, label: string, exists: boolean, kind: string) => void;
  onOpenMetadataObjEditor?: (model: MetadataObjectModel) => void;
  onChangeMetadataAttr?: (next: MetadataAttributeProps) => void;
  onSaveMetadataAttr?: () => void;
  onChangeMetadataTs?: (next: MetadataTabularSectionProps) => void;
  onSaveMetadataTs?: () => void;
  availableRefTypes?: { value: string; label: string }[];
}

const EVENT_HINTS: Record<string, string[]> = {
  InputField: ['OnChange', 'StartChoice', 'Clearing', 'Opening'],
  CheckBoxField: ['OnChange'],
  LabelField: ['URLProcessing', 'Click'],
  Button: ['Click'],
  Table: ['Selection', 'OnActivateRow', 'BeforeAddRow', 'BeforeDeleteRow', 'OnChange'],
  Pages: ['OnCurrentPageChange'],
};

const EVENT_RU: Record<string, string> = {
  OnChange: 'ПриИзменении',
  StartChoice: 'НачалоВыбора',
  Clearing: 'Очистка',
  Opening: 'Открытие',
  URLProcessing: 'ОбработкаНавигационнойСсылки',
  Click: 'Нажатие',
  Selection: 'Выбор',
  OnActivateRow: 'ПриАктивизацииСтроки',
  BeforeAddRow: 'ПередНачаломДобавления',
  BeforeDeleteRow: 'ПередУдалением',
  OnCurrentPageChange: 'ПриСменеСтраницы',
};

function findFormItem(items: FormItemNode[], uid: string): FormItemNode | null {
  for (const it of items) {
    if (it.uid === uid) return it;
    const found = findFormItem(it.children, uid);
    if (found) return found;
  }
  return null;
}

export const PropertyPalette: React.FC<PropertyPaletteProps> = ({
  target,
  onChangeMetadataObj,
  onSaveMetadataObj,
  onOpenMetadataObjModule,
  onOpenMetadataObjEditor,
  onChangeMetadataAttr,
  onSaveMetadataAttr,
  onChangeMetadataTs,
  onSaveMetadataTs,
  availableRefTypes = [],
}) => {
  const [search, setSearch] = useState('');
  const [groupByCategory, setGroupByCategory] = useState(true);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    main: true,
    view: true,
    usage: true,
    events: true,
  });

  const toggleGroup = (k: string) => setOpenGroups((p) => ({ ...p, [k]: !p[k] }));
  const q = search.trim().toLowerCase();
  const matchesSearch = (label: string) => !q || label.toLowerCase().includes(q);

  const titleName = useMemo(() => {
    if (!target) return 'Свойства';
    if (target.source === 'metadata-obj') return `Свойства: ${target.model.name}`;
    if (target.source === 'metadata-attr') return `Свойства: ${target.attr.name}`;
    if (target.source === 'metadata-ts') return `Свойства: ${target.ts.name}`;
    const { selection, model } = target;
    if (!selection || selection.kind === 'form') return 'Свойства: Форма';
    if (selection.kind === 'item') {
      const it =
        model.autoCommandBar?.uid === selection.uid
          ? model.autoCommandBar
          : model.autoCommandBar
            ? findFormItem(model.autoCommandBar.children, selection.uid) ??
              findFormItem(model.childItems, selection.uid)
            : findFormItem(model.childItems, selection.uid);
      return `Свойства: ${it?.name ?? 'Элемент'}`;
    }
    if (selection.kind === 'attribute') {
      const a = model.attributes.find((x) => x.uid === selection.uid);
      return `Свойства: ${a?.name ?? 'Реквизит'}`;
    }
    if (selection.kind === 'command') {
      const c = model.commands.find((x) => x.uid === selection.uid);
      return `Свойства: ${c?.name ?? 'Команда'}`;
    }
    if (selection.kind === 'parameter') {
      const p = model.parameters.find((x) => x.uid === selection.uid);
      return `Свойства: ${p?.name ?? 'Параметр'}`;
    }
    return 'Свойства';
  }, [target]);

  if (!target) {
    return (
      <div className="sidebar-column">
        <div className="sidebar-header">
          <span>СВОЙСТВА</span>
        </div>
        <div className="panel-empty muted">
          Выберите реквизит объекта в дереве слева или элемент в редакторе формы.
        </div>
      </div>
    );
  }

  return (
    <div className="sidebar-column prop-palette">
      {/* Classic 1C Property Palette Title */}
      <div className="sidebar-header">
        <span className="prop-palette-title" title={titleName}>
          {titleName}
        </span>
        {target.source === 'metadata-obj' && target.dirty && !target.model.isLocked && (
          <button
            className="btn-primary-xs"
            onClick={onSaveMetadataObj}
            title="Сохранить изменения объекта метаданных в XML"
          >
            <Save size={11} /> Сохранить
          </button>
        )}
        {target.source === 'metadata-attr' && target.dirty && !target.attr.isLocked && (
          <button
            className="btn-primary-xs"
            onClick={onSaveMetadataAttr}
            title="Сохранить изменения реквизита в XML"
          >
            <Save size={11} /> Сохранить
          </button>
        )}
        {target.source === 'metadata-ts' && target.dirty && !target.ts.isLocked && (
          <button
            className="btn-primary-xs"
            onClick={onSaveMetadataTs}
            title="Сохранить изменения табличной части в XML"
          >
            <Save size={11} /> Сохранить
          </button>
        )}
      </div>

      {/* 1C Toolbar: A-Z / Categories + Search */}
      <div className="prop-toolbar">
        <button
          className={`prop-tb-btn ${!groupByCategory ? 'active' : ''}`}
          onClick={() => setGroupByCategory(false)}
          title="По алфавиту"
        >
          <ArrowDownAZ size={14} />
        </button>
        <button
          className={`prop-tb-btn ${groupByCategory ? 'active' : ''}`}
          onClick={() => setGroupByCategory(true)}
          title="По категориям"
        >
          <FolderTree size={14} />
        </button>
        <div className="prop-search-box">
          <Search size={12} className="muted-icon" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск (Ctrl+Alt+I)"
          />
          {search && (
            <button className="clear-btn" onClick={() => setSearch('')}>
              ×
            </button>
          )}
        </div>
      </div>

      {/* Property Grid */}
      <div className="tree-scroll prop-grid-scroll">
        {target.source === 'metadata-obj' && (
          <MetadataObjProperties
            model={target.model}
            openGroups={openGroups}
            toggleGroup={toggleGroup}
            matchesSearch={matchesSearch}
            onChange={(next) => onChangeMetadataObj?.(next)}
            onOpenModule={(filePath, label, exists, kind) =>
              onOpenMetadataObjModule?.(target.model, filePath, label, exists, kind)
            }
            onOpenEditor={() => onOpenMetadataObjEditor?.(target.model)}
          />
        )}

        {target.source === 'metadata-attr' && (
          <MetadataAttrProperties
            attr={target.attr}
            groupByCategory={groupByCategory}
            openGroups={openGroups}
            toggleGroup={toggleGroup}
            matchesSearch={matchesSearch}
            availableRefTypes={availableRefTypes}
            onChange={(next) => onChangeMetadataAttr?.(next)}
          />
        )}

        {target.source === 'metadata-ts' && (
          <MetadataTsProperties
            ts={target.ts}
            openGroups={openGroups}
            toggleGroup={toggleGroup}
            matchesSearch={matchesSearch}
            onChange={(next) => onChangeMetadataTs?.(next)}
          />
        )}

        {target.source === 'form' && (
          <FormSelectionProperties
            target={target}
            openGroups={openGroups}
            toggleGroup={toggleGroup}
            matchesSearch={matchesSearch}
          />
        )}
      </div>
    </div>
  );
};

const PropCategory: React.FC<{
  title: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({ title, open, onToggle, children }) => (
  <div className="prop-cat">
    <div className="prop-cat-header" onClick={onToggle}>
      {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
      <span>{title}</span>
    </div>
    {open && <div className="prop-cat-body">{children}</div>}
  </div>
);

const GridRow: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="pg-row">
    <div className="pg-label" title={label}>
      {label}
    </div>
    <div className="pg-value">{children}</div>
  </div>
);

const MetadataAttrProperties: React.FC<{
  attr: MetadataAttributeProps;
  groupByCategory: boolean;
  openGroups: Record<string, boolean>;
  toggleGroup: (k: string) => void;
  matchesSearch: (l: string) => boolean;
  availableRefTypes: { value: string; label: string }[];
  onChange: (next: MetadataAttributeProps) => void;
}> = ({ attr, openGroups, toggleGroup, matchesSearch, availableRefTypes, onChange }) => {
  const ro = attr.isLocked;
  const primaryType = attr.rawTypes[0] || 'xs:string';
  const isString = primaryType === 'xs:string';
  const isNumber = primaryType === 'xs:decimal';
  const isDate = primaryType === 'xs:dateTime';

  const handleTypeSelect = (val: string) => {
    const labelMap: Record<string, string> = {
      'xs:string': 'Строка',
      'xs:decimal': 'Число',
      'xs:dateTime': 'Дата',
      'xs:boolean': 'Булево',
    };
    const refMatch = availableRefTypes.find((r) => r.value === val);
    onChange({
      ...attr,
      rawTypes: [val],
      typeText: labelMap[val] ?? refMatch?.label ?? val,
    });
  };

  return (
    <>
      <PropCategory
        title="Основные:"
        open={Boolean(openGroups.main)}
        onToggle={() => toggleGroup('main')}
      >
        {matchesSearch('Имя') && (
          <GridRow label="Имя">
            <input
              type="text"
              value={attr.name}
              disabled={ro}
              onChange={(e) => onChange({ ...attr, name: e.target.value })}
            />
          </GridRow>
        )}
        {matchesSearch('Синоним') && (
          <GridRow label="Синоним">
            <input
              type="text"
              value={attr.synonym}
              disabled={ro}
              onChange={(e) => onChange({ ...attr, synonym: e.target.value })}
            />
          </GridRow>
        )}
        {matchesSearch('Комментарий') && (
          <GridRow label="Комментарий">
            <input
              type="text"
              value={attr.comment}
              disabled={ro}
              onChange={(e) => onChange({ ...attr, comment: e.target.value })}
            />
          </GridRow>
        )}
        {attr.objectBelonging && matchesSearch('Принадлежность объекта') && (
          <GridRow label="Принадлежность объекта">
            <input type="text" value={attr.objectBelonging === 'Adopted' ? 'Заимствованный' : attr.objectBelonging} disabled />
          </GridRow>
        )}
        {attr.extendedConfigurationObject && matchesSearch('Объект расширяемой конфигурации') && (
          <GridRow label="Объект расширяемой">
            <input type="text" value={attr.name} disabled title={attr.extendedConfigurationObject} />
          </GridRow>
        )}
        {matchesSearch('Тип') && (
          <GridRow label="Тип">
            <select
              value={primaryType}
              disabled={ro}
              onChange={(e) => handleTypeSelect(e.target.value)}
            >
              <option value="xs:string">Строка</option>
              <option value="xs:decimal">Число</option>
              <option value="xs:dateTime">Дата</option>
              <option value="xs:boolean">Булево</option>
              {availableRefTypes.length > 0 && (
                <optgroup label="Ссылки на объекты конфигурации">
                  {availableRefTypes.map((rt) => (
                    <option key={rt.value} value={rt.value}>
                      {rt.label}
                    </option>
                  ))}
                </optgroup>
              )}
              {!['xs:string', 'xs:decimal', 'xs:dateTime', 'xs:boolean'].includes(primaryType) &&
                !availableRefTypes.some((r) => r.value === primaryType) && (
                  <option value={primaryType}>{attr.typeText || primaryType}</option>
                )}
            </select>
          </GridRow>
        )}
        {isString && matchesSearch('Длина') && (
          <GridRow label="Длина">
            <input
              type="number"
              min={0}
              max={1024}
              value={attr.unlimitedLength ? 0 : Number(attr.stringLength ?? 10)}
              disabled={ro || Boolean(attr.unlimitedLength)}
              onChange={(e) => onChange({ ...attr, stringLength: e.target.value, unlimitedLength: false })}
            />
          </GridRow>
        )}
        {isString && matchesSearch('Допустимая длина') && (
          <GridRow label="Допустимая длина">
            <select
              value={attr.allowedLength || 'Variable'}
              disabled={ro}
              onChange={(e) =>
                onChange({ ...attr, allowedLength: e.target.value as 'Variable' | 'Fixed' })
              }
            >
              <option value="Variable">Переменная</option>
              <option value="Fixed">Фиксированная</option>
            </select>
          </GridRow>
        )}
        {isString && matchesSearch('Неограниченная длина') && (
          <GridRow label="Неограниченная длина">
            <input
              type="checkbox"
              checked={Boolean(attr.unlimitedLength)}
              disabled={ro}
              onChange={(e) =>
                onChange({
                  ...attr,
                  unlimitedLength: e.target.checked,
                  stringLength: e.target.checked ? '0' : attr.stringLength === '0' ? '10' : attr.stringLength,
                })
              }
            />
          </GridRow>
        )}
        {isNumber && matchesSearch('Длина') && (
          <GridRow label="Длина">
            <input
              type="number"
              min={1}
              max={38}
              value={Number(attr.numberDigits ?? 10)}
              disabled={ro}
              onChange={(e) => onChange({ ...attr, numberDigits: e.target.value })}
            />
          </GridRow>
        )}
        {isNumber && matchesSearch('Точность') && (
          <GridRow label="Точность">
            <input
              type="number"
              min={0}
              max={10}
              value={Number(attr.numberFraction ?? 0)}
              disabled={ro}
              onChange={(e) => onChange({ ...attr, numberFraction: e.target.value })}
            />
          </GridRow>
        )}
        {isNumber && matchesSearch('Неотрицательное') && (
          <GridRow label="Неотрицательное">
            <input
              type="checkbox"
              checked={Boolean(attr.numberNonNegative)}
              disabled={ro}
              onChange={(e) => onChange({ ...attr, numberNonNegative: e.target.checked })}
            />
          </GridRow>
        )}
        {isDate && matchesSearch('Состав даты') && (
          <GridRow label="Состав даты">
            <select
              value={attr.dateFractions || 'DateTime'}
              disabled={ro}
              onChange={(e) =>
                onChange({ ...attr, dateFractions: e.target.value as 'Date' | 'Time' | 'DateTime' })
              }
            >
              <option value="Date">Дата</option>
              <option value="Time">Время</option>
              <option value="DateTime">Дата и время</option>
            </select>
          </GridRow>
        )}
      </PropCategory>

      <PropCategory
        title="Использование:"
        open={Boolean(openGroups.usage)}
        onToggle={() => toggleGroup('usage')}
      >
        {!attr.tabularSectionName && matchesSearch('Использование') && (
          <GridRow label="Использование">
            <select
              value={attr.use || 'ForItem'}
              disabled={ro}
              onChange={(e) => onChange({ ...attr, use: e.target.value })}
            >
              <option value="ForItem">Для элемента</option>
              <option value="ForFolder">Для группы</option>
              <option value="ForFolderAndItem">Для группы и элемента</option>
            </select>
          </GridRow>
        )}
        {matchesSearch('Индексировать') && (
          <GridRow label="Индексировать">
            <select
              value={attr.indexing}
              disabled={ro}
              onChange={(e) => onChange({ ...attr, indexing: e.target.value })}
            >
              <option value="DontIndex">Не индексировать</option>
              <option value="Index">Индексировать</option>
              <option value="IndexWithAdditionalOrder">Индексировать с доп. упорядочиванием</option>
            </select>
          </GridRow>
        )}
        {matchesSearch('Полнотекстовый поиск') && (
          <GridRow label="Полнотекстовый поиск">
            <select
              value={attr.fullTextSearch || 'Use'}
              disabled={ro}
              onChange={(e) => onChange({ ...attr, fullTextSearch: e.target.value })}
            >
              <option value="Use">Использовать</option>
              <option value="DontUse">Не использовать</option>
            </select>
          </GridRow>
        )}
        {matchesSearch('Проверка заполнения') && (
          <GridRow label="Проверка заполнения">
            <select
              value={attr.fillChecking}
              disabled={ro}
              onChange={(e) => onChange({ ...attr, fillChecking: e.target.value })}
            >
              <option value="DontCheck">Не проверять</option>
              <option value="ShowError">Выдавать ошибку</option>
            </select>
          </GridRow>
        )}
      </PropCategory>

      <PropCategory
        title="Представление:"
        open={Boolean(openGroups.view)}
        onToggle={() => toggleGroup('view')}
      >
        {matchesSearch('Режим пароля') && (
          <GridRow label="Режим пароля">
            <input
              type="checkbox"
              checked={attr.passwordMode}
              disabled={ro}
              onChange={(e) => onChange({ ...attr, passwordMode: e.target.checked })}
            />
          </GridRow>
        )}
        {matchesSearch('Подсказка') && (
          <GridRow label="Подсказка">
            <textarea
              rows={2}
              value={attr.toolTip}
              disabled={ro}
              onChange={(e) => onChange({ ...attr, toolTip: e.target.value })}
            />
          </GridRow>
        )}
        {matchesSearch('Маска') && (
          <GridRow label="Маска">
            <input
              type="text"
              value={attr.mask || ''}
              disabled={ro}
              onChange={(e) => onChange({ ...attr, mask: e.target.value })}
            />
          </GridRow>
        )}
        {matchesSearch('Формат') && (
          <GridRow label="Формат">
            <input
              type="text"
              value={attr.format}
              disabled={ro}
              onChange={(e) => onChange({ ...attr, format: e.target.value })}
            />
          </GridRow>
        )}
        {matchesSearch('Многострочный режим') && (
          <GridRow label="Многострочный режим">
            <input
              type="checkbox"
              checked={attr.multiLine}
              disabled={ro}
              onChange={(e) => onChange({ ...attr, multiLine: e.target.checked })}
            />
          </GridRow>
        )}
        {matchesSearch('Расширенное редактирование') && (
          <GridRow label="Расширенное редактирование">
            <input
              type="checkbox"
              checked={Boolean(attr.extendedEdit)}
              disabled={ro}
              onChange={(e) => onChange({ ...attr, extendedEdit: e.target.checked })}
            />
          </GridRow>
        )}
      </PropCategory>
    </>
  );
};

const MetadataTsProperties: React.FC<{
  ts: MetadataTabularSectionProps;
  openGroups: Record<string, boolean>;
  toggleGroup: (k: string) => void;
  matchesSearch: (l: string) => boolean;
  onChange: (next: MetadataTabularSectionProps) => void;
}> = ({ ts, openGroups, toggleGroup, matchesSearch, onChange }) => {
  const ro = ts.isLocked;
  return (
    <>
      <PropCategory
        title="Основные:"
        open={Boolean(openGroups.main)}
        onToggle={() => toggleGroup('main')}
      >
        {matchesSearch('Имя') && (
          <GridRow label="Имя">
            <input
              type="text"
              value={ts.name}
              disabled={ro}
              onChange={(e) => onChange({ ...ts, name: e.target.value })}
            />
          </GridRow>
        )}
        {matchesSearch('Синоним') && (
          <GridRow label="Синоним">
            <input
              type="text"
              value={ts.synonym}
              disabled={ro}
              onChange={(e) => onChange({ ...ts, synonym: e.target.value })}
            />
          </GridRow>
        )}
        {matchesSearch('Комментарий') && (
          <GridRow label="Комментарий">
            <input
              type="text"
              value={ts.comment}
              disabled={ro}
              onChange={(e) => onChange({ ...ts, comment: e.target.value })}
            />
          </GridRow>
        )}
      </PropCategory>

      <PropCategory
        title="Использование:"
        open={Boolean(openGroups.usage)}
        onToggle={() => toggleGroup('usage')}
      >
        {matchesSearch('Использование') && (
          <GridRow label="Использование">
            <select
              value={ts.use || 'ForItem'}
              disabled={ro}
              onChange={(e) => onChange({ ...ts, use: e.target.value })}
            >
              <option value="ForItem">Для элемента</option>
              <option value="ForFolder">Для группы</option>
              <option value="ForFolderAndItem">Для группы и элемента</option>
            </select>
          </GridRow>
        )}
        {matchesSearch('Проверка заполнения') && (
          <GridRow label="Проверка заполнения">
            <select
              value={ts.fillChecking || 'DontCheck'}
              disabled={ro}
              onChange={(e) => onChange({ ...ts, fillChecking: e.target.value })}
            >
              <option value="DontCheck">Не проверять</option>
              <option value="ShowError">Выдавать ошибку</option>
            </select>
          </GridRow>
        )}
      </PropCategory>

      <PropCategory
        title="Представление:"
        open={Boolean(openGroups.view)}
        onToggle={() => toggleGroup('view')}
      >
        {matchesSearch('Подсказка') && (
          <GridRow label="Подсказка">
            <textarea
              rows={2}
              value={ts.toolTip}
              disabled={ro}
              onChange={(e) => onChange({ ...ts, toolTip: e.target.value })}
            />
          </GridRow>
        )}
      </PropCategory>
    </>
  );
};

const FormSelectionProperties: React.FC<{
  target: Extract<PropertyTarget, { source: 'form' }>;
  openGroups: Record<string, boolean>;
  toggleGroup: (k: string) => void;
  matchesSearch: (l: string) => boolean;
}> = ({ target, openGroups, toggleGroup, matchesSearch }) => {
  const { selection, model, readOnly, onUpdateItem, onUpdateAttr, onUpdateCmd, onJumpHandler } = target;

  if (!selection || selection.kind === 'form') {
    const stdEvents = [
      { name: 'OnCreateAtServer', label: 'ПриСозданииНаСервере', server: true, sig: 'Отказ, СтандартнаяОбработка' },
      { name: 'OnOpen', label: 'ПриОткрытии', server: false, sig: 'Отказ' },
      { name: 'OnReadAtServer', label: 'ПриЧтенииНаСервере', server: true, sig: 'ТекущийОбъект' },
      { name: 'BeforeWriteAtServer', label: 'ПередЗаписьюНаСервере', server: true, sig: 'Отказ, ТекущийОбъект, ПараметрыЗаписи' },
      { name: 'AfterWriteAtServer', label: 'ПослеЗаписиНаСервере', server: true, sig: 'ТекущийОбъект, ПараметрыЗаписи' },
      { name: 'AfterWrite', label: 'ПослеЗаписи', server: false, sig: 'ПараметрыЗаписи' },
      { name: 'OnClose', label: 'ПриЗакрытии', server: false, sig: 'ЗавершениеРаботы' },
    ];
    return (
      <PropCategory
        title="События формы:"
        open={Boolean(openGroups.events)}
        onToggle={() => toggleGroup('events')}
      >
        {stdEvents.map((ev) => {
          const assigned = model.events.find((e) => e.name === ev.name);
          if (!matchesSearch(ev.label)) return null;
          return (
            <GridRow key={ev.name} label={ev.label}>
              <div className="pg-event">
                <span className="pg-event-val">{assigned?.handler || '—'}</span>
                <button
                  className="btn-icon-xs"
                  title="Открыть/создать обработчик в модуле"
                  onClick={() => onJumpHandler(assigned?.handler || ev.label, ev.server, ev.sig, 'ОбработчикиСобытийФормы')}
                >
                  <Zap size={11} />
                </button>
              </div>
            </GridRow>
          );
        })}
      </PropCategory>
    );
  }

  if (selection.kind === 'item') {
    const it =
      model.autoCommandBar?.uid === selection.uid
        ? model.autoCommandBar
        : (model.autoCommandBar ? findFormItem(model.autoCommandBar.children, selection.uid) : null) ??
          findFormItem(model.childItems, selection.uid);
    if (!it) return null;

    return (
      <>
        <PropCategory title="Основные:" open={Boolean(openGroups.main)} onToggle={() => toggleGroup('main')}>
          {matchesSearch('Имя') && (
            <GridRow label="Имя">
              <input type="text" value={it.name} disabled={readOnly} onChange={(e) => onUpdateItem(it.uid, { name: e.target.value })} />
            </GridRow>
          )}
          {matchesSearch('Заголовок') && (
            <GridRow label="Заголовок">
              <input type="text" value={it.title} disabled={readOnly} onChange={(e) => onUpdateItem(it.uid, { title: e.target.value })} />
            </GridRow>
          )}
          {matchesSearch('ПутьКДанным') && (
            <GridRow label="ПутьКДанным">
              <input type="text" value={it.dataPath} disabled={readOnly} onChange={(e) => onUpdateItem(it.uid, { dataPath: e.target.value })} />
            </GridRow>
          )}
          {it.tag === 'Button' && matchesSearch('ИмяКоманды') && (
            <GridRow label="ИмяКоманды">
              <input type="text" value={it.commandName} disabled={readOnly} onChange={(e) => onUpdateItem(it.uid, { commandName: e.target.value })} />
            </GridRow>
          )}
          {it.tag === 'UsualGroup' && matchesSearch('Группировка') && (
            <GridRow label="Группировка">
              <select value={it.groupDirection || 'Horizontal'} disabled={readOnly} onChange={(e) => onUpdateItem(it.uid, { groupDirection: e.target.value })}>
                <option value="Horizontal">Горизонтальная</option>
                <option value="AlwaysHorizontal">Горизонтальная всегда</option>
                <option value="Vertical">Вертикальная</option>
              </select>
            </GridRow>
          )}
        </PropCategory>

        <PropCategory title="Использование:" open={Boolean(openGroups.usage)} onToggle={() => toggleGroup('usage')}>
          {matchesSearch('Видимость') && (
            <GridRow label="Видимость">
              <input type="checkbox" checked={it.visible !== false} disabled={readOnly} onChange={(e) => onUpdateItem(it.uid, { visible: e.target.checked })} />
            </GridRow>
          )}
          {matchesSearch('Доступность') && (
            <GridRow label="Доступность">
              <input type="checkbox" checked={it.enabled !== false} disabled={readOnly} onChange={(e) => onUpdateItem(it.uid, { enabled: e.target.checked })} />
            </GridRow>
          )}
          {matchesSearch('ТолькоПросмотр') && (
            <GridRow label="ТолькоПросмотр">
              <input type="checkbox" checked={Boolean(it.readOnly)} disabled={readOnly} onChange={(e) => onUpdateItem(it.uid, { readOnly: e.target.checked })} />
            </GridRow>
          )}
          {matchesSearch('Ширина') && (
            <GridRow label="Ширина">
              <input type="text" value={it.width ?? ''} disabled={readOnly} onChange={(e) => onUpdateItem(it.uid, { width: e.target.value || undefined })} />
            </GridRow>
          )}
        </PropCategory>

        <PropCategory title="События:" open={Boolean(openGroups.events)} onToggle={() => toggleGroup('events')}>
          {(EVENT_HINTS[it.tag] ?? ['OnChange', 'Click']).map((evName) => {
            const ex = it.events.find((x) => x.name === evName);
            const defHandler = `${it.name}${EVENT_RU[evName] ?? evName}`;
            if (!matchesSearch(evName)) return null;
            return (
              <GridRow key={evName} label={EVENT_RU[evName] ?? evName}>
                <div className="pg-event">
                  <input
                    type="text"
                    value={ex?.handler ?? ''}
                    placeholder={defHandler}
                    disabled={readOnly}
                    onChange={(e) => {
                      const val = e.target.value;
                      const next = it.events.filter((x) => x.name !== evName);
                      if (val) next.push({ name: evName, handler: val });
                      onUpdateItem(it.uid, { events: next });
                    }}
                  />
                  <button
                    className="btn-icon-xs"
                    title="Перейти или создать обработчик"
                    onClick={() => {
                      const h = ex?.handler || defHandler;
                      if (!ex && !readOnly) {
                        onUpdateItem(it.uid, { events: [...it.events, { name: evName, handler: h }] });
                      }
                      onJumpHandler(h, false, 'Элемент', 'ОбработчикиСобытийЭлементовШапкиФормы');
                    }}
                  >
                    <Zap size={11} />
                  </button>
                </div>
              </GridRow>
            );
          })}
        </PropCategory>
      </>
    );
  }

  if (selection.kind === 'attribute') {
    const a = model.attributes.find((x) => x.uid === selection.uid);
    if (!a) return null;
    return (
      <PropCategory title="Основные:" open={Boolean(openGroups.main)} onToggle={() => toggleGroup('main')}>
        <GridRow label="Имя">
          <input type="text" value={a.name} disabled={readOnly} onChange={(e) => onUpdateAttr(a.uid, { name: e.target.value })} />
        </GridRow>
        <GridRow label="Заголовок">
          <input type="text" value={a.title} disabled={readOnly} onChange={(e) => onUpdateAttr(a.uid, { title: e.target.value })} />
        </GridRow>
        <GridRow label="Тип">
          <span className="pg-type-badge">{a.typeDisplay}</span>
        </GridRow>
        <GridRow label="Основной реквизит">
          <input type="checkbox" checked={a.mainAttribute} disabled={readOnly} onChange={(e) => onUpdateAttr(a.uid, { mainAttribute: e.target.checked })} />
        </GridRow>
        <GridRow label="Сохраняемые данные">
          <input type="checkbox" checked={a.savedData} disabled={readOnly} onChange={(e) => onUpdateAttr(a.uid, { savedData: e.target.checked })} />
        </GridRow>
      </PropCategory>
    );
  }

  if (selection.kind === 'command') {
    const c = model.commands.find((x) => x.uid === selection.uid);
    if (!c) return null;
    return (
      <PropCategory title="Основные:" open={Boolean(openGroups.main)} onToggle={() => toggleGroup('main')}>
        <GridRow label="Имя">
          <input type="text" value={c.name} disabled={readOnly} onChange={(e) => onUpdateCmd(c.uid, { name: e.target.value })} />
        </GridRow>
        <GridRow label="Заголовок">
          <input type="text" value={c.title} disabled={readOnly} onChange={(e) => onUpdateCmd(c.uid, { title: e.target.value })} />
        </GridRow>
        <GridRow label="Действие">
          <div className="pg-event">
            <input type="text" value={c.action} disabled={readOnly} onChange={(e) => onUpdateCmd(c.uid, { action: e.target.value })} />
            <button
              className="btn-icon-xs"
              title="Перейти к действию в модуле"
              onClick={() => onJumpHandler(c.action || c.name, false, 'Команда', 'ОбработчикиКомандФормы')}
            >
              <Zap size={11} />
            </button>
          </div>
        </GridRow>
      </PropCategory>
    );
  }

  if (selection.kind === 'parameter') {
    const p = model.parameters.find((x) => x.uid === selection.uid);
    if (!p) return null;
    return (
      <PropCategory title="Основные:" open={Boolean(openGroups.main)} onToggle={() => toggleGroup('main')}>
        <GridRow label="Имя">
          <input type="text" value={p.name} disabled />
        </GridRow>
        <GridRow label="Тип">
          <span className="pg-type-badge">{p.typeDisplay}</span>
        </GridRow>
        <GridRow label="Ключевой параметр">
          <input type="checkbox" checked={p.keyParameter} disabled />
        </GridRow>
      </PropCategory>
    );
  }

  return null;
};

const MetadataObjProperties: React.FC<{
  model: MetadataObjectModel;
  openGroups: Record<string, boolean>;
  toggleGroup: (k: string) => void;
  matchesSearch: (s: string) => boolean;
  onChange: (next: MetadataObjectModel) => void;
  onOpenModule: (filePath: string, label: string, exists: boolean, kind: string) => void;
  onOpenEditor: () => void;
}> = ({ model, openGroups, toggleGroup, matchesSearch, onChange, onOpenModule, onOpenEditor }) => {
  const ro = model.isLocked;
  const patch = (p: Partial<MetadataObjectModel>) => {
    if (ro) return;
    onChange({ ...model, ...p });
  };
  const c = model.category;

  const renderModuleLinks = () =>
    model.modules.map((m) =>
      matchesSearch(m.label) ? (
        <GridRow key={m.kind} label={m.label}>
          <button
            type="button"
            className="pg-link-btn"
            onClick={() => onOpenModule(m.filePath, m.label, m.exists, m.kind)}
          >
            {m.exists ? 'Открыть' : ro ? 'Отсутствует' : 'Создать и открыть'}
          </button>
        </GridRow>
      ) : null
    );

  return (
    <>
      <PropCategory title="Основные:" open={openGroups.main ?? true} onToggle={() => toggleGroup('main')}>
        {matchesSearch('Имя') && (
          <GridRow label="Имя">
            <input type="text" value={model.name} disabled={ro} onChange={(e) => patch({ name: e.target.value })} />
          </GridRow>
        )}
        {matchesSearch('Синоним') && (
          <GridRow label="Синоним">
            <input type="text" value={model.synonym} disabled={ro} onChange={(e) => patch({ synonym: e.target.value })} />
          </GridRow>
        )}
        {matchesSearch('Комментарий') && (
          <GridRow label="Комментарий">
            <input type="text" value={model.comment} disabled={ro} onChange={(e) => patch({ comment: e.target.value })} />
          </GridRow>
        )}

        <div className="pg-sep" />

        {/* HTTP-сервис */}
        {c === 'HTTPServices' && (
          <>
            {matchesSearch('Корневой URL') && (
              <GridRow label="Корневой URL">
                <input type="text" value={model.rootURL ?? ''} disabled={ro} onChange={(e) => patch({ rootURL: e.target.value })} />
              </GridRow>
            )}
            {renderModuleLinks()}
            {matchesSearch('Повторное использование сеансов') && (
              <GridRow label="Повторное использование сеансов">
                <select
                  value={model.reuseSessions ?? 'DontUse'}
                  disabled={ro}
                  onChange={(e) => patch({ reuseSessions: e.target.value as MetadataObjectModel['reuseSessions'] })}
                >
                  <option value="DontUse">Не использовать</option>
                  <option value="AutoUse">Использовать автоматически</option>
                  <option value="Use">Использовать</option>
                </select>
              </GridRow>
            )}
            {matchesSearch('Время жизни сеанса') && (
              <GridRow label="Время жизни сеанса">
                <input
                  type="number"
                  min={0}
                  value={model.sessionMaxAge ?? 20}
                  disabled={ro}
                  onChange={(e) => patch({ sessionMaxAge: Number(e.target.value) || 0 })}
                />
              </GridRow>
            )}
            {matchesSearch('Шаблоны URL') && (
              <GridRow label="Шаблоны URL">
                <button type="button" className="pg-link-btn" onClick={onOpenEditor}>
                  Открыть ({model.urlTemplates?.length ?? 0})
                </button>
              </GridRow>
            )}
          </>
        )}

        {/* Web-сервис */}
        {c === 'WebServices' && (
          <>
            {matchesSearch('Пространство имён URI') && (
              <GridRow label="Пространство имён (URI)">
                <input type="text" value={model.namespace ?? ''} disabled={ro} onChange={(e) => patch({ namespace: e.target.value })} />
              </GridRow>
            )}
            {matchesSearch('Имя файла публикации') && (
              <GridRow label="Файл публикации">
                <input
                  type="text"
                  value={model.descriptorFileName ?? ''}
                  disabled={ro}
                  onChange={(e) => patch({ descriptorFileName: e.target.value })}
                />
              </GridRow>
            )}
            {renderModuleLinks()}
            {matchesSearch('Повторное использование сеансов') && (
              <GridRow label="Повторное использование сеансов">
                <select
                  value={model.reuseSessions ?? 'DontUse'}
                  disabled={ro}
                  onChange={(e) => patch({ reuseSessions: e.target.value as MetadataObjectModel['reuseSessions'] })}
                >
                  <option value="DontUse">Не использовать</option>
                  <option value="AutoUse">Использовать автоматически</option>
                  <option value="Use">Использовать</option>
                </select>
              </GridRow>
            )}
            {matchesSearch('Время жизни сеанса') && (
              <GridRow label="Время жизни сеанса">
                <input
                  type="number"
                  min={0}
                  value={model.sessionMaxAge ?? 20}
                  disabled={ro}
                  onChange={(e) => patch({ sessionMaxAge: Number(e.target.value) || 0 })}
                />
              </GridRow>
            )}
            {matchesSearch('Операции') && (
              <GridRow label="Операции">
                <button type="button" className="pg-link-btn" onClick={onOpenEditor}>
                  Открыть ({model.wsOperations?.length ?? 0})
                </button>
              </GridRow>
            )}
          </>
        )}

        {/* Сервис интеграции */}
        {c === 'IntegrationServices' && (
          <>
            {matchesSearch('Адрес внешнего сервиса') && (
              <GridRow label="Адрес внешнего сервиса">
                <input
                  type="text"
                  value={model.externalIntegrationServiceAddress ?? ''}
                  disabled={ro}
                  onChange={(e) => patch({ externalIntegrationServiceAddress: e.target.value })}
                />
              </GridRow>
            )}
            {renderModuleLinks()}
            {matchesSearch('Каналы') && (
              <GridRow label="Каналы">
                <button type="button" className="pg-link-btn" onClick={onOpenEditor}>
                  Открыть ({model.integrationChannels?.length ?? 0})
                </button>
              </GridRow>
            )}
          </>
        )}

        {/* Общий модуль */}
        {c === 'CommonModules' && (
          <>
            {renderModuleLinks()}
            {matchesSearch('Глобальный') && (
              <GridRow label="Глобальный">
                <input type="checkbox" checked={Boolean(model.global)} disabled={ro} onChange={(e) => patch({ global: e.target.checked })} />
              </GridRow>
            )}
            {matchesSearch('Клиент управляемое') && (
              <GridRow label="Клиент (упр. приложение)">
                <input
                  type="checkbox"
                  checked={Boolean(model.clientManagedApplication)}
                  disabled={ro}
                  onChange={(e) => patch({ clientManagedApplication: e.target.checked })}
                />
              </GridRow>
            )}
            {matchesSearch('Сервер') && (
              <GridRow label="Сервер">
                <input type="checkbox" checked={Boolean(model.server)} disabled={ro} onChange={(e) => patch({ server: e.target.checked })} />
              </GridRow>
            )}
            {matchesSearch('Вызов сервера') && (
              <GridRow label="Вызов сервера">
                <input type="checkbox" checked={Boolean(model.serverCall)} disabled={ro} onChange={(e) => patch({ serverCall: e.target.checked })} />
              </GridRow>
            )}
            {matchesSearch('Привилегированный') && (
              <GridRow label="Привилегированный">
                <input type="checkbox" checked={Boolean(model.privileged)} disabled={ro} onChange={(e) => patch({ privileged: e.target.checked })} />
              </GridRow>
            )}
            {matchesSearch('Внешнее соединение') && (
              <GridRow label="Внешнее соединение">
                <input
                  type="checkbox"
                  checked={Boolean(model.externalConnection)}
                  disabled={ro}
                  onChange={(e) => patch({ externalConnection: e.target.checked })}
                />
              </GridRow>
            )}
            {matchesSearch('Клиент обычное') && (
              <GridRow label="Клиент (обычное)">
                <input
                  type="checkbox"
                  checked={Boolean(model.clientOrdinaryApplication)}
                  disabled={ro}
                  onChange={(e) => patch({ clientOrdinaryApplication: e.target.checked })}
                />
              </GridRow>
            )}
            {matchesSearch('Повторное использование') && (
              <GridRow label="Повт. использование">
                <select
                  value={model.returnValuesReuse ?? 'DontUse'}
                  disabled={ro}
                  onChange={(e) => patch({ returnValuesReuse: e.target.value as MetadataObjectModel['returnValuesReuse'] })}
                >
                  <option value="DontUse">Не использовать</option>
                  <option value="DuringRequest">На время вызова</option>
                  <option value="DuringSession">На время сеанса</option>
                </select>
              </GridRow>
            )}
          </>
        )}

        {/* Подписка на событие */}
        {c === 'EventSubscriptions' && (
          <>
            {matchesSearch('Событие') && (
              <GridRow label="Событие">
                <input type="text" value={model.eventName ?? ''} disabled={ro} onChange={(e) => patch({ eventName: e.target.value })} />
              </GridRow>
            )}
            {matchesSearch('Обработчик') && (
              <GridRow label="Обработчик">
                <input type="text" value={model.eventHandler ?? ''} disabled={ro} onChange={(e) => patch({ eventHandler: e.target.value })} />
              </GridRow>
            )}
            {matchesSearch('Источник') && (
              <GridRow label="Источник">
                <button type="button" className="pg-link-btn" onClick={onOpenEditor}>
                  Открыть ({model.eventSourceTypes?.length ?? 0})
                </button>
              </GridRow>
            )}
          </>
        )}

        {/* Регламентное задание */}
        {c === 'ScheduledJobs' && (
          <>
            {matchesSearch('Имя метода') && (
              <GridRow label="Имя метода">
                <input type="text" value={model.methodName ?? ''} disabled={ro} onChange={(e) => patch({ methodName: e.target.value })} />
              </GridRow>
            )}
            {matchesSearch('Ключ') && (
              <GridRow label="Ключ">
                <input type="text" value={model.jobKey ?? ''} disabled={ro} onChange={(e) => patch({ jobKey: e.target.value })} />
              </GridRow>
            )}
            {matchesSearch('Использование') && (
              <GridRow label="Использование">
                <input type="checkbox" checked={Boolean(model.jobUse)} disabled={ro} onChange={(e) => patch({ jobUse: e.target.checked })} />
              </GridRow>
            )}
            {matchesSearch('Предопределённое') && (
              <GridRow label="Предопределённое">
                <input type="checkbox" checked={Boolean(model.jobPredefined)} disabled={ro} onChange={(e) => patch({ jobPredefined: e.target.checked })} />
              </GridRow>
            )}
            {matchesSearch('Повторов при ошибке') && (
              <GridRow label="Повторов при ошибке">
                <input
                  type="number"
                  min={0}
                  value={model.restartCountOnFailure ?? 3}
                  disabled={ro}
                  onChange={(e) => patch({ restartCountOnFailure: Number(e.target.value) || 0 })}
                />
              </GridRow>
            )}
            {matchesSearch('Интервал повтора') && (
              <GridRow label="Интервал повтора (сек)">
                <input
                  type="number"
                  min={0}
                  value={model.restartIntervalOnFailure ?? 10}
                  disabled={ro}
                  onChange={(e) => patch({ restartIntervalOnFailure: Number(e.target.value) || 0 })}
                />
              </GridRow>
            )}
          </>
        )}

        {/* Подсистема */}
        {c === 'Subsystems' && (
          <>
            {matchesSearch('Командный интерфейс') && (
              <GridRow label="Вкл. в командный интерфейс">
                <input
                  type="checkbox"
                  checked={model.includeInCommandInterface !== false}
                  disabled={ro}
                  onChange={(e) => patch({ includeInCommandInterface: e.target.checked })}
                />
              </GridRow>
            )}
            {matchesSearch('Одна команда') && (
              <GridRow label="Использовать одну команду">
                <input
                  type="checkbox"
                  checked={Boolean(model.useOneCommand)}
                  disabled={ro}
                  onChange={(e) => patch({ useOneCommand: e.target.checked })}
                />
              </GridRow>
            )}
            {matchesSearch('Состав') && (
              <GridRow label="Состав">
                <button type="button" className="pg-link-btn" onClick={onOpenEditor}>
                  Открыть ({model.subsystemContent?.length ?? 0})
                </button>
              </GridRow>
            )}
          </>
        )}

        {/* Справочник */}
        {c === 'Catalogs' && (
          <>
            {matchesSearch('Иерархический') && (
              <GridRow label="Иерархический">
                <input type="checkbox" checked={Boolean(model.hierarchical)} disabled={ro} onChange={(e) => patch({ hierarchical: e.target.checked })} />
              </GridRow>
            )}
            {matchesSearch('Длина кода') && (
              <GridRow label="Длина кода">
                <input type="number" value={model.codeLength ?? 9} disabled={ro} onChange={(e) => patch({ codeLength: Number(e.target.value) || 0 })} />
              </GridRow>
            )}
            {matchesSearch('Длина наименования') && (
              <GridRow label="Длина наименования">
                <input
                  type="number"
                  value={model.descriptionLength ?? 25}
                  disabled={ro}
                  onChange={(e) => patch({ descriptionLength: Number(e.target.value) || 0 })}
                />
              </GridRow>
            )}
            {renderModuleLinks()}
          </>
        )}

        {/* Документ */}
        {c === 'Documents' && (
          <>
            {matchesSearch('Длина номера') && (
              <GridRow label="Длина номера">
                <input type="number" value={model.numberLength ?? 9} disabled={ro} onChange={(e) => patch({ numberLength: Number(e.target.value) || 0 })} />
              </GridRow>
            )}
            {matchesSearch('Периодичность') && (
              <GridRow label="Периодичность">
                <select
                  value={model.numberPeriodicity ?? 'Nonperiodical'}
                  disabled={ro}
                  onChange={(e) => patch({ numberPeriodicity: e.target.value as MetadataObjectModel['numberPeriodicity'] })}
                >
                  <option value="Nonperiodical">Непериодический</option>
                  <option value="Year">В пределах года</option>
                  <option value="Quarter">В пределах квартала</option>
                  <option value="Month">В пределах месяца</option>
                  <option value="Day">В пределах дня</option>
                </select>
              </GridRow>
            )}
            {matchesSearch('Проведение') && (
              <GridRow label="Проведение">
                <select
                  value={model.posting ?? 'Allow'}
                  disabled={ro}
                  onChange={(e) => patch({ posting: e.target.value as 'Allow' | 'Deny' })}
                >
                  <option value="Allow">Разрешить</option>
                  <option value="Deny">Запретить</option>
                </select>
              </GridRow>
            )}
            {matchesSearch('Оперативное проведение') && (
              <GridRow label="Оперативное проведение">
                <select
                  value={model.realTimePosting ?? 'Allow'}
                  disabled={ro}
                  onChange={(e) => patch({ realTimePosting: e.target.value as 'Allow' | 'Deny' })}
                >
                  <option value="Allow">Разрешить</option>
                  <option value="Deny">Запретить</option>
                </select>
              </GridRow>
            )}
            {matchesSearch('Движения') && (
              <GridRow label="Движения">
                <button type="button" className="pg-link-btn" onClick={onOpenEditor}>
                  Открыть ({model.registerRecords?.length ?? 0})
                </button>
              </GridRow>
            )}
            {renderModuleLinks()}
          </>
        )}

        {/* Регистры сведений / накопления / бухгалтерии / расчета */}
        {c === 'InformationRegisters' && (
          <>
            {matchesSearch('Периодичность') && (
              <GridRow label="Периодичность">
                <select
                  value={model.periodicity ?? 'Nonperiodical'}
                  disabled={ro}
                  onChange={(e) => patch({ periodicity: e.target.value as MetadataObjectModel['periodicity'] })}
                >
                  <option value="Nonperiodical">Непериодический</option>
                  <option value="Second">В пределах секунды</option>
                  <option value="Day">В пределах дня</option>
                  <option value="Month">В пределах месяца</option>
                  <option value="Quarter">В пределах квартала</option>
                  <option value="Year">В пределах года</option>
                  <option value="RecorderPosition">По позиции регистратора</option>
                </select>
              </GridRow>
            )}
            {matchesSearch('Режим записи') && (
              <GridRow label="Режим записи">
                <select
                  value={model.writeMode ?? 'Independent'}
                  disabled={ro}
                  onChange={(e) => patch({ writeMode: e.target.value as 'Independent' | 'RecorderSubordinate' })}
                >
                  <option value="Independent">Независимый</option>
                  <option value="RecorderSubordinate">Подчинение регистратору</option>
                </select>
              </GridRow>
            )}
            {renderModuleLinks()}
          </>
        )}

        {c === 'AccumulationRegisters' && (
          <>
            {matchesSearch('Вид регистра') && (
              <GridRow label="Вид регистра">
                <select
                  value={model.registerType ?? 'Balance'}
                  disabled={ro}
                  onChange={(e) => patch({ registerType: e.target.value as 'Balance' | 'Turnovers' })}
                >
                  <option value="Balance">Остатки</option>
                  <option value="Turnovers">Обороты</option>
                </select>
              </GridRow>
            )}
            {renderModuleLinks()}
          </>
        )}

        {/* Общие команды / Функциональные опции / XDTO / WS / Языки / Макеты / Прочие */}
        {c === 'CommonCommands' && (
          <>
            {matchesSearch('Группа') && (
              <GridRow label="Группа">
                <input type="text" value={model.commandGroup ?? ''} disabled={ro} onChange={(e) => patch({ commandGroup: e.target.value })} />
              </GridRow>
            )}
            {matchesSearch('Представление') && (
              <GridRow label="Представление">
                <select value={model.representation ?? 'Auto'} disabled={ro} onChange={(e) => patch({ representation: e.target.value })}>
                  <option value="Auto">Авто</option>
                  <option value="Picture">Картинка</option>
                  <option value="Text">Текст</option>
                  <option value="PictureAndText">Картинка и текст</option>
                </select>
              </GridRow>
            )}
            {renderModuleLinks()}
          </>
        )}

        {c === 'FunctionalOptions' && (
          <>
            {matchesSearch('Хранение') && (
              <GridRow label="Хранение">
                <input type="text" value={model.foLocation ?? ''} disabled={ro} onChange={(e) => patch({ foLocation: e.target.value })} />
              </GridRow>
            )}
            {matchesSearch('Привилегированный режим') && (
              <GridRow label="Привилегированный режим">
                <input
                  type="checkbox"
                  checked={model.foPrivilegedGetMode !== false}
                  disabled={ro}
                  onChange={(e) => patch({ foPrivilegedGetMode: e.target.checked })}
                />
              </GridRow>
            )}
          </>
        )}

        {(c === 'Constants' ||
          c === 'SessionParameters' ||
          c === 'DefinedTypes' ||
          c === 'CommonAttributes' ||
          c === 'FilterCriteria') && (
          <>
            {matchesSearch('Тип') && (
              <GridRow label="Тип">
                <button type="button" className="pg-link-btn" onClick={onOpenEditor}>
                  {(model.valueTypes ?? []).slice(0, 2).join(', ') || 'Настроить...'}
                </button>
              </GridRow>
            )}
          </>
        )}

        {c === 'XDTOPackages' && matchesSearch('Пространство имён') && (
          <GridRow label="Пространство имён">
            <input type="text" value={model.namespace ?? ''} disabled={ro} onChange={(e) => patch({ namespace: e.target.value })} />
          </GridRow>
        )}

        {c === 'WSReferences' && matchesSearch('URL') && (
          <GridRow label="URL (WSDL)">
            <input type="text" value={model.locationURL ?? ''} disabled={ro} onChange={(e) => patch({ locationURL: e.target.value })} />
          </GridRow>
        )}

        {c === 'CommonTemplates' && matchesSearch('Тип макета') && (
          <GridRow label="Тип макета">
            <input type="text" value={model.templateType ?? ''} disabled={ro} onChange={(e) => patch({ templateType: e.target.value })} />
          </GridRow>
        )}

        {c === 'Languages' && matchesSearch('Код языка') && (
          <GridRow label="Код языка">
            <input type="text" value={model.languageCode ?? 'ru'} disabled={ro} onChange={(e) => patch({ languageCode: e.target.value })} />
          </GridRow>
        )}

        {/* Модули для остальных объектов, у которых они ещё не выведены */}
        {c !== 'HTTPServices' &&
          c !== 'WebServices' &&
          c !== 'IntegrationServices' &&
          c !== 'CommonModules' &&
          c !== 'Catalogs' &&
          c !== 'Documents' &&
          c !== 'InformationRegisters' &&
          c !== 'AccumulationRegisters' &&
          c !== 'CommonCommands' &&
          renderModuleLinks()}

        {matchesSearch('Окно объекта') && (
          <GridRow label="Редактор объекта">
            <button type="button" className="pg-link-btn" onClick={onOpenEditor}>
              Открыть все настройки...
            </button>
          </GridRow>
        )}
      </PropCategory>

      {model.objectPresentation || model.listPresentation || c === 'Catalogs' || c === 'Documents' ? (
        <PropCategory title="Представления:" open={openGroups.view ?? true} onToggle={() => toggleGroup('view')}>
          {matchesSearch('Представление объекта') && (
            <GridRow label="Представление объекта">
              <input
                type="text"
                value={model.objectPresentation}
                disabled={ro}
                onChange={(e) => patch({ objectPresentation: e.target.value })}
              />
            </GridRow>
          )}
          {matchesSearch('Представление списка') && (
            <GridRow label="Представление списка">
              <input
                type="text"
                value={model.listPresentation}
                disabled={ro}
                onChange={(e) => patch({ listPresentation: e.target.value })}
              />
            </GridRow>
          )}
          {matchesSearch('Пояснение') && (
            <GridRow label="Пояснение">
              <input
                type="text"
                value={model.explanation}
                disabled={ro}
                onChange={(e) => patch({ explanation: e.target.value })}
              />
            </GridRow>
          )}
        </PropCategory>
      ) : null}
    </>
  );
};
