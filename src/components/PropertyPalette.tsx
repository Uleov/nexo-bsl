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
  MetadataFormProps,
  MetadataObjectModel,
  MetadataTabularSectionProps,
} from '../types';
import { MetadataObjProperties } from './MetadataObjProperties';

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
      source: 'metadata-form';
      form: MetadataFormProps;
      dirty: boolean;
    }
  | {
      source: 'form';
      selection: FormSelection;
      model: FormModel;
      readOnly: boolean;
      onUpdateFormProps: (patch: Record<string, string | boolean>) => void;
      onUpdateFormEvent: (eventName: string, handler: string, callType?: string) => void;
      onUpdateItem: (uid: string, patch: Partial<FormItemNode>) => void;
      onOpenList: (attr: FormAttributeNode) => void;
      onUpdateAttr: (uid: string, patch: Partial<FormAttributeNode>) => void;
      onUpdateCmd: (uid: string, patch: Partial<FormCommandNode>) => void;
      onUpdateParam: (uid: string, patch: Partial<FormParameterNode>) => void;
      onJumpHandler: (
        handler: string,
        isServer: boolean,
        paramSig: string,
        region: string,
        bindEvent?: (finalHandler: string, callType?: 'Before' | 'After' | 'Instead') => void
      ) => void;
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
  onChangeMetadataForm?: (next: MetadataFormProps) => void;
  onSaveMetadataForm?: () => void;
  onOpenMetadataForm?: (form: MetadataFormProps) => void;
  availableRefTypes?: { value: string; label: string }[];
}

const EVENT_HINTS: Record<string, string[]> = {
  InputField: [
    'OnChange',
    'StartChoice',
    'StartListChoice',
    'Clearing',
    'Tuning',
    'Opening',
    'Creating',
    'ChoiceProcessing',
    'EditTextChange',
    'AutoComplete',
    'TextEditEnd',
    'CommandCreationProcessing',
    'MultipleValuesAdd',
    'MultipleValuesDelete',
    'MultipleValueOpen',
    'MultipleValueURLProcessing',
  ],
  CheckBoxField: ['OnChange'],
  LabelField: ['URLProcessing', 'Click'],
  LabelDecoration: ['URLProcessing', 'Click'],
  PictureDecoration: ['Click'],
  Button: ['Click'],
  Table: [
    'Selection',
    'OnActivateRow',
    'BeforeAddRow',
    'BeforeRowChange',
    'BeforeDeleteRow',
    'OnStartEdit',
    'BeforeEditEnd',
    'OnEditEnd',
    'AfterDeleteRow',
    'OnChange',
    'OnActivateField',
    'OnActivateCell',
    'DragStart',
    'DragCheck',
    'Drag',
    'DragEnd',
  ],
  Pages: ['OnCurrentPageChange'],
};

const EVENT_RU: Record<string, string> = {
  OnChange: 'ПриИзменении',
  StartChoice: 'НачалоВыбора',
  StartListChoice: 'НачалоВыбораИзСписка',
  Clearing: 'Очистка',
  Tuning: 'Регулирование',
  Opening: 'Открытие',
  Creating: 'Создание',
  ChoiceProcessing: 'ОбработкаВыбора',
  EditTextChange: 'ИзменениеТекстаРедактирования',
  AutoComplete: 'АвтоПодбор',
  TextEditEnd: 'ОкончаниеВводаТекста',
  CommandCreationProcessing: 'ОбработкаФормированияКоманд',
  MultipleValuesAdd: 'ДобавлениеМножественныхЗначений',
  MultipleValuesDelete: 'УдалениеМножественныхЗначений',
  MultipleValueOpen: 'ОткрытиеМножественногоЗначения',
  MultipleValueURLProcessing: 'ОбработкаНавигационнойСсылкиМножественногоЗначения',
  URLProcessing: 'ОбработкаНавигационнойСсылки',
  Click: 'Нажатие',
  Selection: 'Выбор',
  OnActivateRow: 'ПриАктивизацииСтроки',
  BeforeAddRow: 'ПередНачаломДобавления',
  BeforeRowChange: 'ПередНачаломИзменения',
  BeforeDeleteRow: 'ПередУдалением',
  OnStartEdit: 'ПриНачалеРедактирования',
  BeforeEditEnd: 'ПередОкончаниемРедактирования',
  OnEditEnd: 'ПриОкончанииРедактирования',
  AfterDeleteRow: 'ПослеУдаления',
  OnActivateField: 'ПриАктивизацииПоля',
  OnActivateCell: 'ПриАктивизацииЯчейки',
  DragStart: 'НачалоПеретаскивания',
  DragCheck: 'ПроверкаПеретаскивания',
  Drag: 'Перетаскивание',
  DragEnd: 'ОкончаниеПеретаскивания',
  OnCurrentPageChange: 'ПриСменеСтраницы',
};

const EVENT_SIG: Record<string, string> = {
  OnChange: 'Элемент',
  StartChoice: 'Элемент, ДанныеВыбора, СтандартнаяОбработка',
  StartListChoice: 'Элемент, СтандартнаяОбработка',
  Clearing: 'Элемент, СтандартнаяОбработка',
  Tuning: 'Элемент, Направление, СтандартнаяОбработка',
  Opening: 'Элемент, СтандартнаяОбработка',
  Creating: 'Элемент, СтандартнаяОбработка',
  ChoiceProcessing: 'Элемент, ВыбранноеЗначение, СтандартнаяОбработка',
  EditTextChange: 'Элемент, Текст, СтандартнаяОбработка',
  AutoComplete: 'Элемент, Текст, ДанныеВыбора, ПараметрыПолученияДанных, Ожидание, СтандартнаяОбработка',
  TextEditEnd: 'Элемент, Текст, Значение, СтандартнаяОбработка',
  CommandCreationProcessing: 'Элемент, Команды',
  MultipleValuesAdd: 'Элемент, Значение, СтандартнаяОбработка',
  MultipleValuesDelete: 'Элемент, Значение, СтандартнаяОбработка',
  MultipleValueOpen: 'Элемент, Значение, СтандартнаяОбработка',
  MultipleValueURLProcessing: 'Элемент, Значение, НавигационнаяСсылка, СтандартнаяОбработка',
  URLProcessing: 'Элемент, НавигационнаяСсылка, СтандартнаяОбработка',
  Click: 'Элемент',
  Selection: 'Элемент, ВыбраннаяСтрока, Поле, СтандартнаяОбработка',
  OnActivateRow: 'Элемент',
  BeforeAddRow: 'Элемент, Отказ, Копирование, Родитель, Группа, Параметр',
  BeforeRowChange: 'Элемент, Отказ',
  BeforeDeleteRow: 'Элемент, Отказ',
  OnStartEdit: 'Элемент, НоваяСтрока, Копирование',
  BeforeEditEnd: 'Элемент, НоваяСтрока, ОтменаРедактирования, Отказ',
  OnEditEnd: 'Элемент, НоваяСтрока, ОтменаРедактирования',
  AfterDeleteRow: 'Элемент',
  OnActivateField: 'Элемент',
  OnActivateCell: 'Элемент',
  OnCurrentPageChange: 'Элемент, ТекущаяСтраница',
};

const ITEM_TAG_RU: Record<string, string> = {
  InputField: 'Поле ввода',
  LabelField: 'Поле надписи',
  CheckBoxField: 'Поле флажка',
  RadioButtonField: 'Поле переключателя',
  PictureField: 'Поле картинки',
  TextDocumentField: 'Поле текстового документа',
  SpreadsheetDocumentField: 'Поле табличного документа',
  HTMLDocumentField: 'Поле HTML документа',
  UsualGroup: 'Обычная группа',
  Pages: 'Страницы',
  Page: 'Страница',
  CommandBar: 'Командная панель',
  AutoCommandBar: 'Командная панель формы',
  Button: 'Кнопка',
  Popup: 'Подменю',
  ButtonGroup: 'Группа кнопок',
  Table: 'Таблица',
  LabelDecoration: 'Декорация - Надпись',
  PictureDecoration: 'Декорация - Картинка',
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
  onChangeMetadataForm,
  onSaveMetadataForm,
  onOpenMetadataForm,
  availableRefTypes = [],
}) => {
  const [search, setSearch] = useState('');
  const [groupByCategory, setGroupByCategory] = useState(true);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    main: true,
    data: true,
    hierarchy: true,
    view: true,
    usage: true,
    appearance: true,
    layout: true,
    help: true,
    events: true,
  });
  const [hintText, setHintText] = useState<string>('Имя объекта метаданных');

  const toggleGroup = (k: string) => setOpenGroups((p) => ({ ...p, [k]: !(p[k] ?? true) }));
  const q = search.trim().toLowerCase();
  const matchesSearch = (label: string) => !q || label.toLowerCase().includes(q);

  const titleName = useMemo(() => {
    if (!target) return 'Свойства';
    if (target.source === 'metadata-obj') return `Свойства: ${target.model.name}`;
    if (target.source === 'metadata-attr') return `Свойства: ${target.attr.name}`;
    if (target.source === 'metadata-ts') return `Свойства: ${target.ts.name}`;
    if (target.source === 'metadata-form') return `Свойства: ${target.form.name}`;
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
    if (selection.kind === 'attribute-col') {
      const a = model.attributes.find((x) => x.uid === selection.attrUid);
      return a ? `Свойства: ${a.name}.${selection.colName}` : `Свойства: ${selection.colName}`;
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
        {target.source === 'metadata-form' && target.dirty && !target.form.isLocked && (
          <button
            className="btn-primary-xs"
            onClick={onSaveMetadataForm}
            title="Сохранить свойства формы в XML"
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
            groupByCategory={groupByCategory}
            openGroups={openGroups}
            toggleGroup={toggleGroup}
            matchesSearch={matchesSearch}
            onHoverHint={setHintText}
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

        {target.source === 'metadata-form' && (
          <MetadataFormProperties
            form={target.form}
            openGroups={openGroups}
            toggleGroup={toggleGroup}
            matchesSearch={matchesSearch}
            onHoverHint={setHintText}
            onChange={(next) => onChangeMetadataForm?.(next)}
            onOpenForm={() => onOpenMetadataForm?.(target.form)}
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
      {(target.source === 'metadata-obj' || target.source === 'metadata-form') && (
        <div className="pg-hint-footer">{hintText}</div>
      )}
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

const MetadataFormProperties: React.FC<{
  form: MetadataFormProps;
  openGroups: Record<string, boolean>;
  toggleGroup: (k: string) => void;
  matchesSearch: (l: string) => boolean;
  onHoverHint: (hint: string) => void;
  onChange: (next: MetadataFormProps) => void;
  onOpenForm: () => void;
}> = ({ form, openGroups, toggleGroup, matchesSearch, onHoverHint, onChange, onOpenForm }) => {
  const ro = form.isLocked;
  return (
    <>
      <PropCategory
        title="Основные:"
        open={Boolean(openGroups.main)}
        onToggle={() => toggleGroup('main')}
      >
        {matchesSearch('Имя') && (
          <div onMouseEnter={() => onHoverHint('Имя формы объекта метаданных')}>
            <GridRow label="Имя">
              <input
                type="text"
                value={form.name}
                disabled={ro}
                onChange={(e) => onChange({ ...form, name: e.target.value })}
              />
            </GridRow>
          </div>
        )}
        {matchesSearch('Синоним') && (
          <div onMouseEnter={() => onHoverHint('Представление формы для пользователя')}>
            <GridRow label="Синоним">
              <input
                type="text"
                value={form.synonym}
                disabled={ro}
                onChange={(e) => onChange({ ...form, synonym: e.target.value })}
              />
            </GridRow>
          </div>
        )}
        {matchesSearch('Комментарий') && (
          <div onMouseEnter={() => onHoverHint('Произвольный комментарий разработчика')}>
            <GridRow label="Комментарий">
              <input
                type="text"
                value={form.comment}
                disabled={ro}
                onChange={(e) => onChange({ ...form, comment: e.target.value })}
              />
            </GridRow>
          </div>
        )}

        <div className="pg-divider" />

        {matchesSearch('Форма') && (
          <div onMouseEnter={() => onHoverHint('Открыть визуальный редактор и модуль формы')}>
            <GridRow label="Форма">
              <button
                type="button"
                className="pg-link-btn"
                onClick={onOpenForm}
                title="Открыть редактор управляемой формы"
              >
                Открыть
              </button>
            </GridRow>
          </div>
        )}
        {matchesSearch('Тип формы') && (
          <div onMouseEnter={() => onHoverHint('Тип формы: Управляемая или Обычная')}>
            <GridRow label="Тип формы">
              <select
                value={form.formType || 'Managed'}
                disabled={ro}
                onChange={(e) => onChange({ ...form, formType: e.target.value })}
              >
                <option value="Managed">Управляемая</option>
                <option value="Ordinary">Обычная</option>
              </select>
            </GridRow>
          </div>
        )}
        {matchesSearch('Расширенное представление') && (
          <div onMouseEnter={() => onHoverHint('Расширенное представление формы')}>
            <GridRow label="Расширенное представление">
              <input
                type="text"
                value={form.extendedPresentation}
                disabled={ro}
                onChange={(e) => onChange({ ...form, extendedPresentation: e.target.value })}
              />
            </GridRow>
          </div>
        )}
        {matchesSearch('Пояснение') && (
          <div onMouseEnter={() => onHoverHint('Пояснение к форме')}>
            <GridRow label="Пояснение">
              <textarea
                rows={2}
                value={form.explanation}
                disabled={ro}
                onChange={(e) => onChange({ ...form, explanation: e.target.value })}
              />
            </GridRow>
          </div>
        )}
      </PropCategory>

      <PropCategory
        title="Справочная информация:"
        open={Boolean(openGroups.help)}
        onToggle={() => toggleGroup('help')}
      >
        {matchesSearch('Включать в содержание справки') && (
          <div onMouseEnter={() => onHoverHint('Включать форму в содержание справочной информации')}>
            <GridRow label="Включать в содержание справки">
              <input
                type="checkbox"
                checked={form.includeHelpInContents}
                disabled={ro}
                onChange={(e) => onChange({ ...form, includeHelpInContents: e.target.checked })}
              />
            </GridRow>
          </div>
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
  const {
    selection,
    model,
    readOnly,
    onUpdateFormProps,
    onUpdateFormEvent,
    onUpdateItem,
    onUpdateAttr,
    onUpdateCmd,
    onJumpHandler,
  } = target;

  if (!selection || selection.kind === 'form') {
    const fp = model.formProps ?? {};
    const strProp = (k: string, def = '') => (typeof fp[k] === 'string' ? (fp[k] as string) : def);
    const boolProp = (k: string, def: boolean) =>
      typeof fp[k] === 'boolean' ? (fp[k] as boolean) : def;

    const stdEvents: { name: string; label: string; server: boolean; sig: string }[] = [
      { name: 'OnCreateAtServer', label: 'ПриСозданииНаСервере', server: true, sig: 'Отказ, СтандартнаяОбработка' },
      { name: 'OnOpen', label: 'ПриОткрытии', server: false, sig: 'Отказ' },
      { name: 'OnReopen', label: 'ПриПовторномОткрытии', server: false, sig: '' },
      { name: 'BeforeClose', label: 'ПередЗакрытием', server: false, sig: 'Отказ, ЗавершениеРаботы, ТекстПредупреждения, СтандартнаяОбработка' },
      { name: 'OnClose', label: 'ПриЗакрытии', server: false, sig: 'ЗавершениеРаботы' },
      { name: 'ChoiceProcessing', label: 'ОбработкаВыбора', server: false, sig: 'ВыбранноеЗначение, ИсточникВыбора' },
      { name: 'NotificationProcessing', label: 'ОбработкаОповещения', server: false, sig: 'ИмяСобытия, Параметр, Источник' },
      { name: 'ActivationProcessing', label: 'ОбработкаАктивизации', server: false, sig: '' },
      { name: 'NewWriteProcessing', label: 'ОбработкаЗаписиНового', server: false, sig: 'Объект, Источник, СтандартнаяОбработка' },
      { name: 'FillCheckProcessingAtServer', label: 'ОбработкаПроверкиЗаполненияНаСервере', server: true, sig: 'Отказ, ПроверяемыеРеквизиты' },
      { name: 'ExternalEvent', label: 'ВнешнееСобытие', server: false, sig: 'Источник, Событие, Данные' },
      { name: 'OnSaveDataInSettingsAtServer', label: 'ПриСохраненииДанныхВНастройкахНаСервере', server: true, sig: 'Настройки' },
      { name: 'BeforeLoadDataFromSettingsAtServer', label: 'ПередЗагрузкойДанныхИзНастроекНаСервере', server: true, sig: 'Настройки' },
      { name: 'OnLoadDataFromSettingsAtServer', label: 'ПриЗагрузкеДанныхИзНастроекНаСервере', server: true, sig: 'Настройки' },
      { name: 'URLProcessing', label: 'ОбработкаНавигационнойСсылки', server: false, sig: 'ДанныеНавигационнойСсылки, СтандартнаяОбработка' },
      { name: 'OnReadAtServer', label: 'ПриЧтенииНаСервере', server: true, sig: 'ТекущийОбъект' },
      { name: 'BeforeWrite', label: 'ПередЗаписью', server: false, sig: 'Отказ, ПараметрыЗаписи' },
      { name: 'BeforeWriteAtServer', label: 'ПередЗаписьюНаСервере', server: true, sig: 'Отказ, ТекущийОбъект, ПараметрыЗаписи' },
      { name: 'OnWriteAtServer', label: 'ПриЗаписиНаСервере', server: true, sig: 'Отказ, ТекущийОбъект, ПараметрыЗаписи' },
      { name: 'AfterWriteAtServer', label: 'ПослеЗаписиНаСервере', server: true, sig: 'ТекущийОбъект, ПараметрыЗаписи' },
      { name: 'AfterWrite', label: 'ПослеЗаписи', server: false, sig: 'ПараметрыЗаписи' },
    ];

    return (
      <>
        <PropCategory title="Основные:" open={Boolean(openGroups.main)} onToggle={() => toggleGroup('main')}>
          {matchesSearch('Заголовок') && (
            <GridRow label="Заголовок">
              <input
                type="text"
                value={strProp('Title')}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ Title: e.target.value })}
              />
            </GridRow>
          )}
          {matchesSearch('АвтоЗаголовок') && (
            <GridRow label="АвтоЗаголовок">
              <input
                type="checkbox"
                checked={boolProp('AutoTitle', true)}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ AutoTitle: e.target.checked })}
              />
            </GridRow>
          )}
          {matchesSearch('Доступность') && (
            <GridRow label="Доступность">
              <input
                type="checkbox"
                checked={boolProp('Enabled', true)}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ Enabled: e.target.checked })}
              />
            </GridRow>
          )}
          {matchesSearch('Разрешить изменять форму') && (
            <GridRow label="Разрешить изменять форму">
              <input
                type="checkbox"
                checked={boolProp('Customizable', true)}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ Customizable: e.target.checked })}
              />
            </GridRow>
          )}
          {matchesSearch('Группировка') && (
            <GridRow label="Группировка">
              <select
                value={strProp('Group', 'Vertical')}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ Group: e.target.value })}
              >
                <option value="Vertical">Вертикальная</option>
                <option value="HorizontalIfPossible">Горизонтальная если возможно</option>
                <option value="AlwaysHorizontal">Горизонтальная всегда</option>
              </select>
            </GridRow>
          )}
        </PropCategory>

        <PropCategory title="Использование:" open={Boolean(openGroups.usage)} onToggle={() => toggleGroup('usage')}>
          {matchesSearch('ПоложениеКоманднойПанели') && (
            <GridRow label="ПоложениеКоманднойПанели">
              <select
                value={strProp('CommandBarLocation', 'Auto')}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ CommandBarLocation: e.target.value })}
              >
                <option value="Auto">Авто</option>
                <option value="Top">Верх</option>
                <option value="Bottom">Низ</option>
                <option value="None">Нет</option>
              </select>
            </GridRow>
          )}
          {matchesSearch('РежимОткрытияОкна') && (
            <GridRow label="РежимОткрытияОкна">
              <select
                value={strProp('WindowOpeningMode', 'Independent')}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ WindowOpeningMode: e.target.value })}
              >
                <option value="Independent">Независимый</option>
                <option value="LockOwnerWindow">Блокировать окно владельца</option>
                <option value="LockWholeInterface">Блокировать весь интерфейс</option>
              </select>
            </GridRow>
          )}
          {matchesSearch('ПоведениеКлавишиEnter') && (
            <GridRow label="ПоведениеКлавишиEnter">
              <select
                value={strProp('EnterKeyBehavior', 'ControlNavigation')}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ EnterKeyBehavior: e.target.value })}
              >
                <option value="ControlNavigation">Переход по элементам</option>
                <option value="DefaultButton">Кнопка по умолчанию</option>
              </select>
            </GridRow>
          )}
          {matchesSearch('ПроверятьЗаполнениеАвтоматически') && (
            <GridRow label="ПроверятьЗаполнениеАвтоматически">
              <input
                type="checkbox"
                checked={boolProp('AutoFillCheck', true)}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ AutoFillCheck: e.target.checked })}
              />
            </GridRow>
          )}
          {matchesSearch('АвтоНавигационнаяСсылка') && (
            <GridRow label="АвтоНавигационнаяСсылка">
              <input
                type="checkbox"
                checked={boolProp('AutoURL', true)}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ AutoURL: e.target.checked })}
              />
            </GridRow>
          )}
          {matchesSearch('ОтображатьЗаголовок') && (
            <GridRow label="ОтображатьЗаголовок">
              <input
                type="checkbox"
                checked={boolProp('ShowTitle', true)}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ ShowTitle: e.target.checked })}
              />
            </GridRow>
          )}
          {matchesSearch('ОтображатьКнопкуЗакрытия') && (
            <GridRow label="ОтображатьКнопкуЗакрытия">
              <input
                type="checkbox"
                checked={boolProp('ShowCloseButton', true)}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ ShowCloseButton: e.target.checked })}
              />
            </GridRow>
          )}
          {matchesSearch('ОтображениеОбсуждений') && (
            <GridRow label="ОтображениеОбсуждений">
              <select
                value={strProp('ConversationsRepresentation', 'Auto')}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ ConversationsRepresentation: e.target.value })}
              >
                <option value="Auto">Авто</option>
                <option value="Show">Отображать</option>
                <option value="DontShow">Не отображать</option>
              </select>
            </GridRow>
          )}
          {matchesSearch('АвтоматическоеСохранениеДанныхВНастройках') && (
            <GridRow label="АвтоматическоеСохранениеДанныхВНастройках">
              <select
                value={strProp('AutoSaveDataInSettings', 'DontUse')}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ AutoSaveDataInSettings: e.target.value })}
              >
                <option value="DontUse">Не использовать</option>
                <option value="Use">Использовать</option>
              </select>
            </GridRow>
          )}
          {matchesSearch('СохранениеДанныхВНастройках') && (
            <GridRow label="СохранениеДанныхВНастройках">
              <select
                value={strProp('SaveDataInSettings', 'DontUse')}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ SaveDataInSettings: e.target.value })}
              >
                <option value="DontUse">Не использовать</option>
                <option value="UseList">Использовать список</option>
              </select>
            </GridRow>
          )}
          {matchesSearch('Сохранять настройки окна') && (
            <GridRow label="Сохранять настройки окна">
              <input
                type="checkbox"
                checked={boolProp('SaveWindowSettings', true)}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ SaveWindowSettings: e.target.checked })}
              />
            </GridRow>
          )}
        </PropCategory>

        <PropCategory title="Оформление и расположение:" open={Boolean(openGroups.view)} onToggle={() => toggleGroup('view')}>
          {matchesSearch('Вариант масштаба') && (
            <GridRow label="Вариант масштаба">
              <select
                value={strProp('ScalingMode', 'Auto')}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ ScalingMode: e.target.value })}
              >
                <option value="Auto">Авто</option>
                <option value="Normal">Обычный</option>
                <option value="Compact">Компактный</option>
              </select>
            </GridRow>
          )}
          {matchesSearch('ГоризонтальныйИнтервал') && (
            <GridRow label="ГоризонтальныйИнтервал">
              <select
                value={strProp('HorizontalSpacing', 'Auto')}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ HorizontalSpacing: e.target.value })}
              >
                <option value="Auto">Авто</option>
                <option value="Half">Половинный</option>
                <option value="Single">Одинарный</option>
                <option value="OneAndHalf">Полуторный</option>
                <option value="Double">Двойной</option>
              </select>
            </GridRow>
          )}
          {matchesSearch('ВертикальныйИнтервал') && (
            <GridRow label="ВертикальныйИнтервал">
              <select
                value={strProp('VerticalSpacing', 'Auto')}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ VerticalSpacing: e.target.value })}
              >
                <option value="Auto">Авто</option>
                <option value="Half">Половинный</option>
                <option value="Single">Одинарный</option>
                <option value="OneAndHalf">Полуторный</option>
                <option value="Double">Двойной</option>
              </select>
            </GridRow>
          )}
          {matchesSearch('ГоризонтальноеПоложениеПодчиненных') && (
            <GridRow label="ГоризонтальноеПоложениеПодчиненных">
              <select
                value={strProp('HorizontalAlignInGroup', 'Auto')}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ HorizontalAlignInGroup: e.target.value })}
              >
                <option value="Auto">Авто</option>
                <option value="Left">Лево</option>
                <option value="Center">Центр</option>
                <option value="Right">Право</option>
              </select>
            </GridRow>
          )}
          {matchesSearch('ВертикальноеПоложениеПодчиненных') && (
            <GridRow label="ВертикальноеПоложениеПодчиненных">
              <select
                value={strProp('VerticalAlignInGroup', 'Auto')}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ VerticalAlignInGroup: e.target.value })}
              >
                <option value="Auto">Авто</option>
                <option value="Top">Верх</option>
                <option value="Center">Центр</option>
                <option value="Bottom">Низ</option>
              </select>
            </GridRow>
          )}
          {matchesSearch('Ширина') && (
            <GridRow label="Ширина">
              <input
                type="text"
                value={strProp('Width', '0')}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ Width: e.target.value })}
              />
            </GridRow>
          )}
          {matchesSearch('Высота') && (
            <GridRow label="Высота">
              <input
                type="text"
                value={strProp('Height', '0')}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ Height: e.target.value })}
              />
            </GridRow>
          )}
          {matchesSearch('ВертикальнаяПрокрутка') && (
            <GridRow label="ВертикальнаяПрокрутка">
              <select
                value={strProp('VerticalScroll', 'Auto')}
                disabled={readOnly}
                onChange={(e) => onUpdateFormProps({ VerticalScroll: e.target.value })}
              >
                <option value="Auto">Авто</option>
                <option value="UseAlways">Использовать всегда</option>
                <option value="UseIfNecessary">Использовать при необходимости</option>
                <option value="UseWithoutStretch">Использовать без растяжения</option>
              </select>
            </GridRow>
          )}
        </PropCategory>

        <PropCategory
          title="События:"
          open={Boolean(openGroups.events)}
          onToggle={() => toggleGroup('events')}
        >
          {stdEvents.map((ev) => {
            const assigned = model.events.find((e) => e.name === ev.name);
            if (!matchesSearch(ev.label)) return null;
            return (
              <GridRow key={ev.name} label={ev.label}>
                <div className="pg-event">
                  <input
                    type="text"
                    value={assigned?.handler || ''}
                    disabled={readOnly}
                    placeholder=""
                    onChange={(e) => onUpdateFormEvent(ev.name, e.target.value)}
                  />
                  {assigned?.handler && !readOnly && (
                    <button
                      type="button"
                      className="btn-icon-xs"
                      title="Очистить обработчик"
                      onClick={() => onUpdateFormEvent(ev.name, '')}
                    >
                      ×
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-icon-xs"
                    title="Открыть / создать обработчик события в модуле формы"
                    onClick={() => {
                      const hName = assigned?.handler || ev.label;
                      onJumpHandler(
                        hName,
                        ev.server,
                        ev.sig,
                        'ОбработчикиСобытийФормы',
                        assigned?.handler ? undefined : (finalH, ct) => onUpdateFormEvent(ev.name, finalH, ct)
                      );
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

  if (selection.kind === 'item') {
    const it =
      model.autoCommandBar?.uid === selection.uid
        ? model.autoCommandBar
        : (model.autoCommandBar ? findFormItem(model.autoCommandBar.children, selection.uid) : null) ??
          findFormItem(model.childItems, selection.uid);
    if (!it) return null;

    const rp = it.rawProps ?? {};
    const rStr = (k: string, def = '') => (rp[k] !== undefined ? String(rp[k]) : def);
    const rBool = (k: string, def = false) => (typeof rp[k] === 'boolean' ? (rp[k] as boolean) : def);
    const setRaw = (patch: Record<string, string | boolean>) =>
      onUpdateItem(it.uid, { rawProps: { ...rp, ...patch } });

    const isField = it.tag.endsWith('Field');
    const isInput = it.tag === 'InputField';
    const autoYesNo = (
      <>
        <option value="">Авто</option>
        <option value="true">Да</option>
        <option value="false">Нет</option>
      </>
    );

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
          {matchesSearch('Вид') && (
            <GridRow label="Вид">
              <input type="text" value={ITEM_TAG_RU[it.tag] ?? it.tag} disabled />
            </GridRow>
          )}
          {(isField || it.tag === 'Table') && matchesSearch('ПутьКДанным') && (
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
          {it.tag === 'UsualGroup' && matchesSearch('ОтображатьЗаголовок') && (
            <GridRow label="ОтображатьЗаголовок">
              <input
                type="checkbox"
                checked={it.showTitle !== false}
                disabled={readOnly}
                onChange={(e) => onUpdateItem(it.uid, { showTitle: e.target.checked, rawProps: { ...rp, ShowTitle: e.target.checked } })}
              />
            </GridRow>
          )}
          {isField && matchesSearch('ПоложениеЗаголовка') && (
            <GridRow label="ПоложениеЗаголовка">
              <select value={it.titleLocation ?? ''} disabled={readOnly} onChange={(e) => onUpdateItem(it.uid, { titleLocation: e.target.value || undefined })}>
                <option value="">Авто</option>
                <option value="None">Нет</option>
                <option value="Left">Лево</option>
                <option value="Right">Право</option>
                <option value="Top">Верх</option>
                <option value="Bottom">Низ</option>
              </select>
            </GridRow>
          )}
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
          {matchesSearch('ПропускатьПриВводе') && (
            <GridRow label="ПропускатьПриВводе">
              <select value={rStr('SkipOnInput')} disabled={readOnly} onChange={(e) => setRaw({ SkipOnInput: e.target.value })}>
                {autoYesNo}
              </select>
            </GridRow>
          )}
          {matchesSearch('АктивизироватьПоУмолчанию') && (
            <GridRow label="АктивизироватьПоУмолчанию">
              <input type="checkbox" checked={rBool('DefaultItem', false)} disabled={readOnly} onChange={(e) => setRaw({ DefaultItem: e.target.checked })} />
            </GridRow>
          )}
          {matchesSearch('ВажностьПриОтображении') && (
            <GridRow label="ВажностьПриОтображении">
              <select value={rStr('DisplayImportance')} disabled={readOnly} onChange={(e) => setRaw({ DisplayImportance: e.target.value })}>
                <option value="">Авто</option>
                <option value="Usual">Обычная</option>
                <option value="High">Высокая</option>
                <option value="VeryHigh">Очень высокая</option>
                <option value="Low">Низкая</option>
              </select>
            </GridRow>
          )}
          {matchesSearch('ПоведениеПриНедоступностиОсновногоСервера') && (
            <GridRow label="ПоведениеПриНедоступностиОсновногоСервера">
              <select value={rStr('MainServerUnavailabilityBehavior')} disabled={readOnly} onChange={(e) => setRaw({ MainServerUnavailabilityBehavior: e.target.value })}>
                <option value="">Авто</option>
                <option value="Disable">Недоступность</option>
                <option value="ReadOnly">Только просмотр</option>
              </select>
            </GridRow>
          )}
          {isInput && matchesSearch('Маска') && (
            <GridRow label="Маска">
              <input type="text" value={rStr('Mask')} disabled={readOnly} onChange={(e) => setRaw({ Mask: e.target.value })} />
            </GridRow>
          )}
          {isInput && matchesSearch('РежимПароля') && (
            <GridRow label="РежимПароля">
              <select value={rStr('PasswordMode')} disabled={readOnly} onChange={(e) => setRaw({ PasswordMode: e.target.value })}>
                {autoYesNo}
              </select>
            </GridRow>
          )}
          {isInput && matchesSearch('МногострочныйРежим') && (
            <GridRow label="МногострочныйРежим">
              <select value={rStr('MultiLine')} disabled={readOnly} onChange={(e) => setRaw({ MultiLine: e.target.value })}>
                {autoYesNo}
              </select>
            </GridRow>
          )}
          {isInput && matchesSearch('РасширенноеРедактирование') && (
            <GridRow label="РасширенноеРедактирование">
              <select value={rStr('ExtendedEdit')} disabled={readOnly} onChange={(e) => setRaw({ ExtendedEdit: e.target.value })}>
                {autoYesNo}
              </select>
            </GridRow>
          )}
        </PropCategory>

        <PropCategory title="Использование:" open={Boolean(openGroups.usage)} onToggle={() => toggleGroup('usage')}>
          {isField && matchesSearch('ОтображениеПредупрежденияПриРедактировании') && (
            <GridRow label="ОтображениеПредупрежденияПриРедактировании">
              <select value={rStr('WarningOnEditRepresentation')} disabled={readOnly} onChange={(e) => setRaw({ WarningOnEditRepresentation: e.target.value })}>
                <option value="">Авто</option>
                <option value="Show">Отображать</option>
                <option value="DontShow">Не отображать</option>
              </select>
            </GridRow>
          )}
          {isField && matchesSearch('ПредупреждениеПриРедактировании') && (
            <GridRow label="ПредупреждениеПриРедактировании">
              <input type="text" value={rStr('EditWarning')} disabled={readOnly} onChange={(e) => setRaw({ EditWarning: e.target.value })} />
            </GridRow>
          )}
          {matchesSearch('СочетаниеКлавиш') && (
            <GridRow label="СочетаниеКлавиш">
              <input type="text" value={rStr('Shortcut')} disabled={readOnly} onChange={(e) => setRaw({ Shortcut: e.target.value })} />
            </GridRow>
          )}
          {isInput && (
            <>
              {matchesSearch('КнопкаВыпадающегоСписка') && (
                <GridRow label="КнопкаВыпадающегоСписка">
                  <select value={rStr('DropListButton')} disabled={readOnly} onChange={(e) => setRaw({ DropListButton: e.target.value })}>
                    {autoYesNo}
                  </select>
                </GridRow>
              )}
              {matchesSearch('КнопкаВыбора') && (
                <GridRow label="КнопкаВыбора">
                  <select value={rStr('ChoiceButton')} disabled={readOnly} onChange={(e) => setRaw({ ChoiceButton: e.target.value })}>
                    {autoYesNo}
                  </select>
                </GridRow>
              )}
              {matchesSearch('КнопкаОчистки') && (
                <GridRow label="КнопкаОчистки">
                  <select value={rStr('ClearButton')} disabled={readOnly} onChange={(e) => setRaw({ ClearButton: e.target.value })}>
                    {autoYesNo}
                  </select>
                </GridRow>
              )}
              {matchesSearch('КнопкаРегулирования') && (
                <GridRow label="КнопкаРегулирования">
                  <select value={rStr('SpinButton')} disabled={readOnly} onChange={(e) => setRaw({ SpinButton: e.target.value })}>
                    {autoYesNo}
                  </select>
                </GridRow>
              )}
              {matchesSearch('КнопкаОткрытия') && (
                <GridRow label="КнопкаОткрытия">
                  <select value={rStr('OpenButton')} disabled={readOnly} onChange={(e) => setRaw({ OpenButton: e.target.value })}>
                    {autoYesNo}
                  </select>
                </GridRow>
              )}
              {matchesSearch('КнопкаСоздания') && (
                <GridRow label="КнопкаСоздания">
                  <select value={rStr('CreateButton')} disabled={readOnly} onChange={(e) => setRaw({ CreateButton: e.target.value })}>
                    {autoYesNo}
                  </select>
                </GridRow>
              )}
              {matchesSearch('ОтображениеКнопкиВыбора') && (
                <GridRow label="ОтображениеКнопкиВыбора">
                  <select value={rStr('ChoiceButtonRepresentation')} disabled={readOnly} onChange={(e) => setRaw({ ChoiceButtonRepresentation: e.target.value })}>
                    <option value="">Авто</option>
                    <option value="ShowInInputField">Показывать в поле ввода</option>
                    <option value="ShowInDropList">Показывать в выпадающем списке</option>
                    <option value="ShowInDropListAndInInputField">В списке и в поле ввода</option>
                  </select>
                </GridRow>
              )}
              {matchesSearch('РежимВыбораИзСписка') && (
                <GridRow label="РежимВыбораИзСписка">
                  <input type="checkbox" checked={rBool('ListChoiceMode', false)} disabled={readOnly} onChange={(e) => setRaw({ ListChoiceMode: e.target.checked })} />
                </GridRow>
              )}
              {matchesSearch('ВыбиратьТип') && (
                <GridRow label="ВыбиратьТип">
                  <input type="checkbox" checked={rBool('ChooseType', true)} disabled={readOnly} onChange={(e) => setRaw({ ChooseType: e.target.checked })} />
                </GridRow>
              )}
              {matchesSearch('РежимВыбораНезаполненного') && (
                <GridRow label="РежимВыбораНезаполненного">
                  <select value={rStr('IncompleteChoiceMode')} disabled={readOnly} onChange={(e) => setRaw({ IncompleteChoiceMode: e.target.value })}>
                    <option value="">При нажатии Enter</option>
                    <option value="OnEnterPressed">При нажатии Enter</option>
                    <option value="OnActivate">При активизации</option>
                  </select>
                </GridRow>
              )}
              {matchesSearch('РедактированиеТекста') && (
                <GridRow label="РедактированиеТекста">
                  <input type="checkbox" checked={rBool('TextEdit', true)} disabled={readOnly} onChange={(e) => setRaw({ TextEdit: e.target.checked })} />
                </GridRow>
              )}
              {matchesSearch('ОбновлениеТекстаРедактирования') && (
                <GridRow label="ОбновлениеТекстаРедактирования">
                  <select value={rStr('EditTextUpdate')} disabled={readOnly} onChange={(e) => setRaw({ EditTextUpdate: e.target.value })}>
                    <option value="">Авто</option>
                    <option value="DontUse">Не использовать</option>
                    <option value="OnValueChange">При изменении значения</option>
                    <option value="Always">Всегда</option>
                  </select>
                </GridRow>
              )}
              {matchesSearch('АвтоПереносСтрок') && (
                <GridRow label="АвтоПереносСтрок">
                  <input type="checkbox" checked={rBool('AutoCellWidth', true)} disabled={readOnly} onChange={(e) => setRaw({ AutoCellWidth: e.target.checked })} />
                </GridRow>
              )}
              {matchesSearch('АвтоОтметкаНезаполненного') && (
                <GridRow label="АвтоОтметкаНезаполненного">
                  <select value={rStr('AutoMarkIncomplete')} disabled={readOnly} onChange={(e) => setRaw({ AutoMarkIncomplete: e.target.value })}>
                    {autoYesNo}
                  </select>
                </GridRow>
              )}
              {matchesSearch('АвтоВыборНезаполненного') && (
                <GridRow label="АвтоВыборНезаполненного">
                  <select value={rStr('AutoChoiceIncomplete')} disabled={readOnly} onChange={(e) => setRaw({ AutoChoiceIncomplete: e.target.value })}>
                    {autoYesNo}
                  </select>
                </GridRow>
              )}
              {matchesSearch('ВыборГруппИЭлементов') && (
                <GridRow label="ВыборГруппИЭлементов">
                  <select value={rStr('ChoiceFoldersAndItems')} disabled={readOnly} onChange={(e) => setRaw({ ChoiceFoldersAndItems: e.target.value })}>
                    <option value="">Авто</option>
                    <option value="Items">Элементы</option>
                    <option value="Folders">Группы</option>
                    <option value="FoldersAndItems">Группы и элементы</option>
                  </select>
                </GridRow>
              )}
              {matchesSearch('БыстрыйВыбор') && (
                <GridRow label="БыстрыйВыбор">
                  <select value={rStr('QuickChoice')} disabled={readOnly} onChange={(e) => setRaw({ QuickChoice: e.target.value })}>
                    {autoYesNo}
                  </select>
                </GridRow>
              )}
              {matchesSearch('ИсторияВыбораПриВводе') && (
                <GridRow label="ИсторияВыбораПриВводе">
                  <select value={rStr('ChoiceHistoryOnInput')} disabled={readOnly} onChange={(e) => setRaw({ ChoiceHistoryOnInput: e.target.value })}>
                    <option value="">Авто</option>
                    <option value="DontUse">Не использовать</option>
                  </select>
                </GridRow>
              )}
              {matchesSearch('АвтоОтображениеКнопкиОчистки') && (
                <GridRow label="АвтоОтображениеКнопкиОчистки">
                  <select value={rStr('AutoClearButton')} disabled={readOnly} onChange={(e) => setRaw({ AutoClearButton: e.target.value })}>
                    {autoYesNo}
                  </select>
                </GridRow>
              )}
              {matchesSearch('АвтоОтображениеКнопкиОткрытия') && (
                <GridRow label="АвтоОтображениеКнопкиОткрытия">
                  <select value={rStr('AutoOpenButton')} disabled={readOnly} onChange={(e) => setRaw({ AutoOpenButton: e.target.value })}>
                    {autoYesNo}
                  </select>
                </GridRow>
              )}
              {matchesSearch('АвтоИсправлениеПриВводеТекста') && (
                <GridRow label="АвтоИсправлениеПриВводеТекста">
                  <select value={rStr('AutoCorrectionOnTextInput')} disabled={readOnly} onChange={(e) => setRaw({ AutoCorrectionOnTextInput: e.target.value })}>
                    <option value="">Авто</option>
                    <option value="Use">Использовать</option>
                    <option value="DontUse">Не использовать</option>
                  </select>
                </GridRow>
              )}
              {matchesSearch('ПроверкаПравописанияПриВводеТекста') && (
                <GridRow label="ПроверкаПравописанияПриВводеТекста">
                  <select value={rStr('SpellCheckingOnTextInput')} disabled={readOnly} onChange={(e) => setRaw({ SpellCheckingOnTextInput: e.target.value })}>
                    <option value="">Авто</option>
                    <option value="Use">Использовать</option>
                    <option value="DontUse">Не использовать</option>
                  </select>
                </GridRow>
              )}
              {matchesSearch('АвтоИзменениеРегистраПриВводеТекста') && (
                <GridRow label="АвтоИзменениеРегистраПриВводеТекста">
                  <select value={rStr('AutoCapitalizationOnTextInput')} disabled={readOnly} onChange={(e) => setRaw({ AutoCapitalizationOnTextInput: e.target.value })}>
                    <option value="">Авто</option>
                    <option value="None">Нет</option>
                    <option value="Words">Слова</option>
                    <option value="Sentences">Предложения</option>
                    <option value="AllCharacters">Все символы</option>
                  </select>
                </GridRow>
              )}
              {matchesSearch('СпециальныйРежимВводаТекста') && (
                <GridRow label="СпециальныйРежимВводаТекста">
                  <select value={rStr('SpecialTextInputMode')} disabled={readOnly} onChange={(e) => setRaw({ SpecialTextInputMode: e.target.value })}>
                    <option value="">Авто</option>
                    <option value="None">Нет</option>
                    <option value="Digits">Цифры</option>
                    <option value="Email">Электронная почта</option>
                    <option value="URL">URL</option>
                    <option value="PhoneNumber">Номер телефона</option>
                  </select>
                </GridRow>
              )}
              {matchesSearch('ПодсказкаАвтоЗаполнения') && (
                <GridRow label="ПодсказкаАвтоЗаполнения">
                  <select value={rStr('AutoFillHint')} disabled={readOnly} onChange={(e) => setRaw({ AutoFillHint: e.target.value })}>
                    <option value="">Не использовать</option>
                    <option value="Username">Имя пользователя</option>
                    <option value="Password">Пароль</option>
                    <option value="Email">Email</option>
                  </select>
                </GridRow>
              )}
            </>
          )}
          {(isInput || it.tag === 'RadioButtonField' || (it.choiceList && it.choiceList.length > 0)) &&
            (matchesSearch('СписокВыбора') || matchesSearch('ChoiceList')) && (
              <GridRow label="СписокВыбора">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width: '100%' }}>
                  {(it.choiceList ?? []).length === 0 ? (
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Пусто</span>
                  ) : (
                    (it.choiceList ?? []).map((cl, idx) => (
                      <div key={idx} style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
                        <input
                          type="text"
                          value={cl.presentation}
                          placeholder="Представление"
                          title="Представление"
                          disabled={readOnly}
                          style={{ flex: 1, minWidth: 0 }}
                          onChange={(e) => {
                            const next = [...(it.choiceList ?? [])];
                            const val = e.target.value;
                            next[idx] = {
                              ...next[idx],
                              presentation: val,
                              value: next[idx].value === cl.presentation ? val : next[idx].value,
                            };
                            onUpdateItem(it.uid, { choiceList: next });
                          }}
                        />
                        <input
                          type="text"
                          value={cl.value}
                          placeholder="Значение"
                          title={`Значение (${cl.valueType || 'xs:string'})`}
                          disabled={readOnly}
                          style={{ flex: 1, minWidth: 0 }}
                          onChange={(e) => {
                            const next = [...(it.choiceList ?? [])];
                            next[idx] = { ...next[idx], value: e.target.value };
                            onUpdateItem(it.uid, { choiceList: next });
                          }}
                        />
                        {!readOnly && (
                          <button
                            type="button"
                            className="btn-icon-xs"
                            title="Удалить элемент списка выбора"
                            onClick={() => {
                              const next = (it.choiceList ?? []).filter((_, j) => j !== idx);
                              onUpdateItem(it.uid, { choiceList: next });
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))
                  )}
                  {!readOnly && (
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      style={{ alignSelf: 'flex-start', fontSize: 11, padding: '2px 7px' }}
                      onClick={() => {
                        const cur = it.choiceList ?? [];
                        onUpdateItem(it.uid, {
                          choiceList: [
                            ...cur,
                            {
                              presentation: `Значение${cur.length + 1}`,
                              value: `Значение${cur.length + 1}`,
                              valueType: 'xs:string',
                            },
                          ],
                        });
                      }}
                    >
                      + Добавить значение
                    </button>
                  )}
                </div>
              </GridRow>
            )}
          {matchesSearch('Подсказка') && (
            <GridRow label="Подсказка">
              <input type="text" value={rStr('ToolTip')} disabled={readOnly} onChange={(e) => setRaw({ ToolTip: e.target.value })} />
            </GridRow>
          )}
          {matchesSearch('ОтображениеПодсказки') && (
            <GridRow label="ОтображениеПодсказки">
              <select value={rStr('ToolTipRepresentation')} disabled={readOnly} onChange={(e) => setRaw({ ToolTipRepresentation: e.target.value })}>
                <option value="">Авто</option>
                <option value="None">Нет</option>
                <option value="Balloon">Всплывающая</option>
                <option value="Button">Кнопка</option>
                <option value="ShowAuto">Отображать авто</option>
                <option value="ShowTop">Отображать сверху</option>
                <option value="ShowLeft">Отображать слева</option>
                <option value="ShowBottom">Отображать снизу</option>
                <option value="ShowRight">Отображать справа</option>
              </select>
            </GridRow>
          )}
          {isInput && matchesSearch('ПодсказкаВвода') && (
            <GridRow label="ПодсказкаВвода">
              <input type="text" value={rStr('InputHint')} disabled={readOnly} onChange={(e) => setRaw({ InputHint: e.target.value })} />
            </GridRow>
          )}
        </PropCategory>

        <PropCategory title="Оформление:" open={Boolean(openGroups.appearance)} onToggle={() => toggleGroup('appearance')}>
          {matchesSearch('ЦветТекстаЗаголовка') && (
            <GridRow label="ЦветТекстаЗаголовка">
              <input type="text" value={rStr('TitleTextColor')} placeholder="Авто" disabled={readOnly} onChange={(e) => setRaw({ TitleTextColor: e.target.value })} />
            </GridRow>
          )}
          {matchesSearch('ШрифтЗаголовка') && (
            <GridRow label="ШрифтЗаголовка">
              <input type="text" value={rStr('TitleFont')} placeholder="Авто" disabled={readOnly} onChange={(e) => setRaw({ TitleFont: e.target.value })} />
            </GridRow>
          )}
          {isInput && matchesSearch('КартинкаКнопкиВыбора') && (
            <GridRow label="КартинкаКнопкиВыбора">
              <input type="text" value={rStr('ChoiceButtonPicture')} disabled={readOnly} onChange={(e) => setRaw({ ChoiceButtonPicture: e.target.value })} />
            </GridRow>
          )}
          {matchesSearch('ЦветФона') && (
            <GridRow label="ЦветФона">
              <input type="text" value={rStr('BackColor')} placeholder="Авто" disabled={readOnly} onChange={(e) => setRaw({ BackColor: e.target.value })} />
            </GridRow>
          )}
          {matchesSearch('ЦветТекста') && (
            <GridRow label="ЦветТекста">
              <input type="text" value={rStr('TextColor')} placeholder="Авто" disabled={readOnly} onChange={(e) => setRaw({ TextColor: e.target.value })} />
            </GridRow>
          )}
          {matchesSearch('ЦветРамки') && (
            <GridRow label="ЦветРамки">
              <input type="text" value={rStr('BorderColor')} placeholder="Авто" disabled={readOnly} onChange={(e) => setRaw({ BorderColor: e.target.value })} />
            </GridRow>
          )}
          {matchesSearch('Шрифт') && (
            <GridRow label="Шрифт">
              <input type="text" value={rStr('Font')} placeholder="Авто" disabled={readOnly} onChange={(e) => setRaw({ Font: e.target.value })} />
            </GridRow>
          )}
        </PropCategory>

        <PropCategory title="Расположение:" open={Boolean(openGroups.layout)} onToggle={() => toggleGroup('layout')}>
          {matchesSearch('ГоризонтальноеПоложениеВГруппе') && (
            <GridRow label="ГоризонтальноеПоложениеВГруппе">
              <select value={rStr('GroupHorizontalAlign')} disabled={readOnly} onChange={(e) => setRaw({ GroupHorizontalAlign: e.target.value })}>
                <option value="">Авто</option>
                <option value="Left">Лево</option>
                <option value="Center">Центр</option>
                <option value="Right">Право</option>
              </select>
            </GridRow>
          )}
          {matchesSearch('ВертикальноеПоложениеВГруппе') && (
            <GridRow label="ВертикальноеПоложениеВГруппе">
              <select value={rStr('GroupVerticalAlign')} disabled={readOnly} onChange={(e) => setRaw({ GroupVerticalAlign: e.target.value })}>
                <option value="">Авто</option>
                <option value="Top">Верх</option>
                <option value="Center">Центр</option>
                <option value="Bottom">Низ</option>
              </select>
            </GridRow>
          )}
          {matchesSearch('ГоризонтальноеПоложение') && (
            <GridRow label="ГоризонтальноеПоложение">
              <select value={rStr('HorizontalAlign')} disabled={readOnly} onChange={(e) => setRaw({ HorizontalAlign: e.target.value })}>
                <option value="">Авто</option>
                <option value="Left">Лево</option>
                <option value="Center">Центр</option>
                <option value="Right">Право</option>
              </select>
            </GridRow>
          )}
          {matchesSearch('Ширина') && (
            <GridRow label="Ширина">
              <input type="text" value={it.width ?? '0'} disabled={readOnly} onChange={(e) => onUpdateItem(it.uid, { width: e.target.value || undefined })} />
            </GridRow>
          )}
          {matchesSearch('Высота') && (
            <GridRow label="Высота">
              <input type="text" value={rStr('Height', '0')} disabled={readOnly} onChange={(e) => setRaw({ Height: e.target.value })} />
            </GridRow>
          )}
          {matchesSearch('АвтоМаксимальнаяШирина') && (
            <GridRow label="АвтоМаксимальнаяШирина">
              <input type="checkbox" checked={rBool('AutoMaxWidth', true)} disabled={readOnly} onChange={(e) => setRaw({ AutoMaxWidth: e.target.checked })} />
            </GridRow>
          )}
          {matchesSearch('АвтоМаксимальнаяВысота') && (
            <GridRow label="АвтоМаксимальнаяВысота">
              <input type="checkbox" checked={rBool('AutoMaxHeight', true)} disabled={readOnly} onChange={(e) => setRaw({ AutoMaxHeight: e.target.checked })} />
            </GridRow>
          )}
          {isInput && matchesSearch('ВариантУправленияВысотой') && (
            <GridRow label="ВариантУправленияВысотой">
              <select value={rStr('HeightControlVariant')} disabled={readOnly} onChange={(e) => setRaw({ HeightControlVariant: e.target.value })}>
                <option value="">Авто</option>
                <option value="UseHeightInFormRows">По высоте в строках формы</option>
                <option value="UseContentHeight">По содержимому</option>
              </select>
            </GridRow>
          )}
          {isInput && matchesSearch('ВысотаСпискаВыбора') && (
            <GridRow label="ВысотаСпискаВыбора">
              <input type="text" value={rStr('ChoiceListHeight', '0')} disabled={readOnly} onChange={(e) => setRaw({ ChoiceListHeight: e.target.value })} />
            </GridRow>
          )}
          {isInput && matchesSearch('ШиринаВыпадающегоСписка') && (
            <GridRow label="ШиринаВыпадающегоСписка">
              <input type="text" value={rStr('DropListWidth', '0')} disabled={readOnly} onChange={(e) => setRaw({ DropListWidth: e.target.value })} />
            </GridRow>
          )}
          {matchesSearch('РастягиватьПоГоризонтали') && (
            <GridRow label="РастягиватьПоГоризонтали">
              <select value={rStr('HorizontalStretch')} disabled={readOnly} onChange={(e) => setRaw({ HorizontalStretch: e.target.value })}>
                {autoYesNo}
              </select>
            </GridRow>
          )}
          {matchesSearch('РастягиватьПоВертикали') && (
            <GridRow label="РастягиватьПоВертикали">
              <select value={rStr('VerticalStretch')} disabled={readOnly} onChange={(e) => setRaw({ VerticalStretch: e.target.value })}>
                {autoYesNo}
              </select>
            </GridRow>
          )}
          {matchesSearch('ВысотаЗаголовка') && (
            <GridRow label="ВысотаЗаголовка">
              <input type="text" value={rStr('TitleHeight', '0')} disabled={readOnly} onChange={(e) => setRaw({ TitleHeight: e.target.value })} />
            </GridRow>
          )}
        </PropCategory>

        <PropCategory title="События:" open={Boolean(openGroups.events)} onToggle={() => toggleGroup('events')}>
          {(EVENT_HINTS[it.tag] ?? ['OnChange', 'Click']).map((evName) => {
            const ex = it.events.find((x) => x.name === evName);
            const ruLabel = EVENT_RU[evName] ?? evName;
            const defHandler = `${it.name}${ruLabel}`;
            const sig = EVENT_SIG[evName] ?? 'Элемент';
            const region =
              it.tag === 'Table' ? 'ОбработчикиСобытийЭлементовТаблицы' : 'ОбработчикиСобытийЭлементовШапкиФормы';
            if (!matchesSearch(ruLabel) && !matchesSearch(evName)) return null;
            return (
              <GridRow key={evName} label={ruLabel}>
                <div className="pg-event">
                  <input
                    type="text"
                    value={ex?.handler ?? ''}
                    placeholder=""
                    disabled={readOnly}
                    onChange={(e) => {
                      const val = e.target.value;
                      const next = it.events.filter((x) => x.name !== evName);
                      if (val) next.push({ name: evName, handler: val });
                      onUpdateItem(it.uid, { events: next });
                    }}
                  />
                  {ex?.handler && !readOnly && (
                    <button
                      type="button"
                      className="btn-icon-xs"
                      title="Очистить обработчик"
                      onClick={() => onUpdateItem(it.uid, { events: it.events.filter((x) => x.name !== evName) })}
                    >
                      ×
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-icon-xs"
                    title="Перейти или создать обработчик события"
                    onClick={() => {
                      const h = ex?.handler || defHandler;
                      onJumpHandler(
                        h,
                        false,
                        sig,
                        region,
                        ex?.handler
                          ? undefined
                          : (finalH) =>
                              onUpdateItem(it.uid, {
                                events: [...it.events.filter((x) => x.name !== evName), { name: evName, handler: finalH }],
                              })
                      );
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
        {a.dynamicList && (
          <GridRow label="Настройка списка">
            <button className="btn-secondary-sm" onClick={() => target.onOpenList(a)}>Открыть</button>
          </GridRow>
        )}
        <GridRow label="Основной реквизит">
          <input type="checkbox" checked={a.mainAttribute} disabled={readOnly} onChange={(e) => onUpdateAttr(a.uid, { mainAttribute: e.target.checked })} />
        </GridRow>
        <GridRow label="Сохраняемые данные">
          <input type="checkbox" checked={a.savedData} disabled={readOnly} onChange={(e) => onUpdateAttr(a.uid, { savedData: e.target.checked })} />
        </GridRow>
      </PropCategory>
    );
  }

  if (selection.kind === 'attribute-col') {
    const a = model.attributes.find((x) => x.uid === selection.attrUid);
    const col = a?.columns.find((c) => c.name === selection.colName);
    if (!a || !col) return null;
    const fullPath = `${a.name}.${col.name}`;
    const isUseAlways = (a.useAlwaysFields ?? []).includes(fullPath);
    return (
      <PropCategory title="Основные:" open={Boolean(openGroups.main)} onToggle={() => toggleGroup('main')}>
        {matchesSearch('Имя') && (
          <GridRow label="Имя">
            <input type="text" value={col.name} disabled />
          </GridRow>
        )}
        {matchesSearch('Заголовок') && (
          <GridRow label="Заголовок">
            <input type="text" value={col.title || col.name} disabled />
          </GridRow>
        )}
        {matchesSearch('ПутьКДанным') && (
          <GridRow label="ПутьКДанным">
            <input type="text" value={fullPath} disabled />
          </GridRow>
        )}
        {matchesSearch('Тип') && (
          <GridRow label="Тип">
            <span className="pg-type-badge">{col.typeDisplay}</span>
          </GridRow>
        )}
        {matchesSearch('Использовать всегда') && (
          <GridRow label="Использовать всегда">
            <input
              type="checkbox"
              checked={isUseAlways}
              disabled={readOnly}
              onChange={(e) => {
                const prevFields = a.useAlwaysFields ?? [];
                const nextFields = e.target.checked
                  ? [...prevFields.filter((f) => f !== fullPath), fullPath]
                  : prevFields.filter((f) => f !== fullPath);
                onUpdateAttr(a.uid, {
                  useAlways: nextFields.length > 0,
                  useAlwaysFields: nextFields,
                });
              }}
            />
          </GridRow>
        )}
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
