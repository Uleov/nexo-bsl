import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Code2,
  FileCode2,
  LayoutTemplate,
  Plus,
  Save,
  Table2,
  Trash2,
} from 'lucide-react';
import {
  MetadataAttributeProps,
  MetadataObjectModel,
  MetadataTabularSectionProps,
} from '../types';
import { IconAttributePill, IconCategory, IconDimension, IconResource, IconTabularSection } from './MetaIcons';
import { MetadataTypeSections } from './MetadataTypeSections';

interface MetadataObjectEditorProps {
  model: MetadataObjectModel;
  dirty: boolean;
  onChangeModel: (next: MetadataObjectModel) => void;
  onSaveModel: () => void;
  onSelectAttribute: (attr: MetadataAttributeProps) => void;
  onSelectTabularSection: (ts: MetadataTabularSectionProps) => void;
  onAddChild: (
    kind: 'Attribute' | 'Dimension' | 'Resource' | 'TabularSection' | 'EnumValue' | 'Form' | 'Module',
    options?: { tabularSectionName?: string; moduleKind?: string }
  ) => void;
  onDeleteChild: (
    kind: 'Attribute' | 'Dimension' | 'Resource' | 'TabularSection' | 'EnumValue',
    uuid: string,
    tabularSectionName?: string
  ) => void;
  onOpenForm: (formXmlPath: string, modulePath: string, formName: string) => void;
  onOpenModule: (filePath: string, label: string) => void;
  onOpenRawXml: () => void;
}

type SectionKey =
  | 'main'
  | 'subsystems'
  | 'hierarchy'
  | 'data'
  | 'numbering'
  | 'posting'
  | 'moduleProps'
  | 'httpService'
  | 'webService'
  | 'integrationService'
  | 'eventSubscription'
  | 'scheduledJob'
  | 'subsystemCfg'
  | 'commandCfg'
  | 'functionalOption'
  | 'valueType'
  | 'journal'
  | 'exchangePlan'
  | 'chartOfAccounts'
  | 'chartOfCalc'
  | 'accCalcRegister'
  | 'bpTask'
  | 'miscProps'
  | 'forms'
  | 'modules';

const CATEGORY_RU_SINGLE: Record<string, string> = {
  Subsystems: 'Подсистема',
  CommonModules: 'Общий модуль',
  SessionParameters: 'Параметр сеанса',
  Roles: 'Роль',
  CommonAttributes: 'Общий реквизит',
  ExchangePlans: 'План обмена',
  FilterCriteria: 'Критерий отбора',
  EventSubscriptions: 'Подписка на событие',
  ScheduledJobs: 'Регламентное задание',
  Bots: 'Бот',
  FunctionalOptions: 'Функциональная опция',
  FunctionalOptionsParameters: 'Параметр функциональных опций',
  DefinedTypes: 'Определяемый тип',
  SettingsStorages: 'Хранилище настроек',
  CommonCommands: 'Общая команда',
  CommandGroups: 'Группа команд',
  CommonForms: 'Общая форма',
  CommonTemplates: 'Общий макет',
  CommonPictures: 'Общая картинка',
  XDTOPackages: 'XDTO-пакет',
  WebServices: 'Web-сервис',
  HTTPServices: 'HTTP-сервис',
  WSReferences: 'WS-ссылка',
  WebSocketClients: 'WebSocket-клиент',
  IntegrationServices: 'Сервис интеграции',
  PaletteColors: 'Цвет палитры',
  StyleItems: 'Элемент стиля',
  Styles: 'Стиль',
  Languages: 'Язык',
  Constants: 'Константа',
  Catalogs: 'Справочник',
  Documents: 'Документ',
  DocumentJournals: 'Журнал документов',
  Enums: 'Перечисление',
  Reports: 'Отчёт',
  DataProcessors: 'Обработка',
  ChartsOfCharacteristicTypes: 'План видов характеристик',
  ChartsOfAccounts: 'План счетов',
  ChartsOfCalculationTypes: 'План видов расчета',
  InformationRegisters: 'Регистр сведений',
  AccumulationRegisters: 'Регистр накопления',
  AccountingRegisters: 'Регистр бухгалтерии',
  CalculationRegisters: 'Регистр расчета',
  BusinessProcesses: 'Бизнес-процесс',
  Tasks: 'Задача',
  ExternalDataSources: 'Внешний источник данных',
};

const DATA_CATEGORIES = new Set([
  'Catalogs',
  'Documents',
  'Enums',
  'Reports',
  'DataProcessors',
  'ChartsOfCharacteristicTypes',
  'ChartsOfAccounts',
  'ChartsOfCalculationTypes',
  'InformationRegisters',
  'AccumulationRegisters',
  'AccountingRegisters',
  'CalculationRegisters',
  'BusinessProcesses',
  'Tasks',
  'ExchangePlans',
]);

const FORM_CATEGORIES = new Set([
  ...DATA_CATEGORIES,
  'DocumentJournals',
  'FilterCriteria',
  'SettingsStorages',
  'Constants',
]);

const TYPED_CATEGORIES = new Set([
  'Constants',
  'SessionParameters',
  'DefinedTypes',
  'CommonAttributes',
  'FilterCriteria',
  'ChartsOfCharacteristicTypes',
]);

const MISC_CATEGORIES = new Set([
  'XDTOPackages',
  'WSReferences',
  'CommonTemplates',
  'CommonPictures',
  'CommonForms',
  'StyleItems',
  'Languages',
  'Bots',
]);

export const MetadataObjectEditor: React.FC<MetadataObjectEditorProps> = ({
  model,
  dirty,
  onChangeModel,
  onSaveModel,
  onSelectAttribute,
  onSelectTabularSection,
  onAddChild,
  onDeleteChild,
  onOpenForm,
  onOpenModule,
  onOpenRawXml,
}) => {
  const sections = useMemo<{ key: SectionKey; label: string }[]>(() => {
    const c = model.category;
    const list: { key: SectionKey; label: string }[] = [{ key: 'main', label: 'Основные' }];

    if (c === 'HTTPServices') list.push({ key: 'httpService', label: 'Шаблоны URL и настройки' });
    if (c === 'WebServices') list.push({ key: 'webService', label: 'Операции и публикация' });
    if (c === 'IntegrationServices') list.push({ key: 'integrationService', label: 'Каналы интеграции' });
    if (c === 'EventSubscriptions') list.push({ key: 'eventSubscription', label: 'Подписка на событие' });
    if (c === 'ScheduledJobs') list.push({ key: 'scheduledJob', label: 'Регламентное задание' });
    if (c === 'Subsystems') list.push({ key: 'subsystemCfg', label: 'Состав и интерфейс' });
    if (c === 'CommonCommands' || c === 'CommandGroups') list.push({ key: 'commandCfg', label: 'Параметры команды' });
    if (c === 'FunctionalOptions' || c === 'FunctionalOptionsParameters') {
      list.push({ key: 'functionalOption', label: 'Состав и хранение' });
    }
    if (TYPED_CATEGORIES.has(c)) {
      list.push({ key: 'valueType', label: c === 'CommonAttributes' ? 'Тип и разделение' : 'Тип значения' });
    }
    if (c === 'DocumentJournals') list.push({ key: 'journal', label: 'Документы и графы' });
    if (c === 'ExchangePlans') list.push({ key: 'exchangePlan', label: 'Обмен данными' });
    if (c === 'ChartsOfAccounts') list.push({ key: 'chartOfAccounts', label: 'Счета и признаки учета' });
    if (c === 'ChartsOfCalculationTypes') list.push({ key: 'chartOfCalc', label: 'Расчет и база' });
    if (c === 'AccountingRegisters' || c === 'CalculationRegisters') {
      list.push({ key: 'accCalcRegister', label: 'Настройки регистра' });
    }
    if (c === 'BusinessProcesses' || c === 'Tasks') {
      list.push({ key: 'bpTask', label: c === 'BusinessProcesses' ? 'Бизнес-процесс' : 'Адресация задачи' });
    }
    if (MISC_CATEGORIES.has(c)) list.push({ key: 'miscProps', label: 'Параметры' });

    if (c === 'Catalogs' || c === 'ChartsOfCharacteristicTypes') {
      list.push({ key: 'hierarchy', label: 'Иерархия' });
    }
    if (DATA_CATEGORIES.has(c)) {
      list.push({ key: 'data', label: 'Данные' });
    }
    if (c === 'Documents') {
      list.push({ key: 'posting', label: 'Движения' });
    }
    if (
      c === 'Catalogs' ||
      c === 'Documents' ||
      c === 'BusinessProcesses' ||
      c === 'Tasks' ||
      c === 'InformationRegisters' ||
      c === 'AccumulationRegisters'
    ) {
      list.push({
        key: 'numbering',
        label:
          c === 'InformationRegisters' || c === 'AccumulationRegisters'
            ? 'Режим и периодичность'
            : 'Нумерация',
      });
    }
    if (c === 'CommonModules') {
      list.push({ key: 'moduleProps', label: 'Контекст выполнения' });
    }
    if (c !== 'CommonModules' && c !== 'Subsystems' && c !== 'Languages' && c !== 'Roles') {
      list.push({ key: 'subsystems', label: 'Подсистемы' });
    }
    if (FORM_CATEGORIES.has(c)) {
      list.push({ key: 'forms', label: 'Формы' });
    }
    if (model.modules.length > 0) {
      list.push({ key: 'modules', label: 'Модули' });
    }
    return list;
  }, [model.category, model.modules.length]);

  const [activeSection, setActiveSection] = useState<SectionKey>('main');
  const [selectedUuid, setSelectedUuid] = useState<string | null>(null);
  const [selectedTsName, setSelectedTsName] = useState<string | null>(null);

  const curIdx = Math.max(
    0,
    sections.findIndex((s) => s.key === activeSection)
  );
  const currentSection = sections[curIdx]?.key ?? 'main';
  const readOnly = model.isLocked;

  const patch = (p: Partial<MetadataObjectModel>) => {
    if (readOnly) return;
    onChangeModel({ ...model, ...p });
  };

  const titlePrefix = CATEGORY_RU_SINGLE[model.category] ?? model.category;
  const isRegister =
    model.category === 'InformationRegisters' ||
    model.category === 'AccumulationRegisters' ||
    model.category === 'AccountingRegisters' ||
    model.category === 'CalculationRegisters';

  return (
    <div
      className="md-editor-root"
      tabIndex={-1}
      style={{ outline: 'none' }}
      onKeyDown={(e) => {
        if (e.key !== 'Delete' || readOnly || !selectedUuid) return;
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        const dim = model.dimensions.find((d) => d.uuid === selectedUuid);
        if (dim) {
          e.preventDefault();
          if (window.confirm(`Удалить измерение «${dim.name}»?`)) onDeleteChild('Dimension', dim.uuid);
          return;
        }
        const res = model.resources.find((r) => r.uuid === selectedUuid);
        if (res) {
          e.preventDefault();
          if (window.confirm(`Удалить ресурс «${res.name}»?`)) onDeleteChild('Resource', res.uuid);
          return;
        }
        const ev = model.enumValues.find((v) => v.uuid === selectedUuid);
        if (ev) {
          e.preventDefault();
          if (window.confirm(`Удалить значение перечисления «${ev.name}»?`)) onDeleteChild('EnumValue', ev.uuid);
          return;
        }
        const attr = model.attributes.find((a) => a.uuid === selectedUuid);
        if (attr) {
          e.preventDefault();
          if (window.confirm(`Удалить реквизит «${attr.name}»?`)) onDeleteChild('Attribute', attr.uuid);
          return;
        }
        const ts = model.tabularSections.find((t) => t.uuid === selectedUuid);
        if (ts) {
          e.preventDefault();
          if (window.confirm(`Удалить табличную часть «${ts.name}»?`)) onDeleteChild('TabularSection', ts.uuid);
          return;
        }
        for (const t of model.tabularSections) {
          const col = t.attributes.find((c) => c.uuid === selectedUuid);
          if (col) {
            e.preventDefault();
            if (window.confirm(`Удалить реквизит «${col.name}» табличной части «${t.name}»?`)) {
              onDeleteChild('Attribute', col.uuid, t.name);
            }
            return;
          }
        }
      }}
    >
      {/* Header bar */}
      <div className="md-editor-header">
        <div className="md-editor-title">
          <IconCategory category={model.category} />
          <span>
            {titlePrefix} <b>{model.name}</b>
          </span>
          {model.isExtension && <span className="tree-badge-ext">CFE</span>}
          {dirty && <span className="md-dirty-pill">изменено</span>}
        </div>
        <div className="md-editor-header-actions">
          <button className="md-btn" onClick={onOpenRawXml} title="Открыть исходный XML объекта">
            <FileCode2 size={13} /> XML
          </button>
          <button
            className="md-btn md-btn-primary"
            disabled={readOnly || !dirty}
            onClick={onSaveModel}
            title="Сохранить изменения объекта (Ctrl+S)"
          >
            <Save size={13} /> Сохранить
          </button>
        </div>
      </div>

      {/* Main split: Left vertical tabs + Right section content */}
      <div className="md-editor-body">
        <div className="md-editor-nav">
          {sections.map((sec) => (
            <button
              key={sec.key}
              className={`md-nav-btn ${currentSection === sec.key ? 'active' : ''}`}
              onClick={() => setActiveSection(sec.key)}
            >
              {sec.label}
            </button>
          ))}
        </div>

        <div className="md-editor-content">
          {currentSection === 'main' && (
            <div className="md-form-grid">
              <div className="md-field-row">
                <label>Имя:</label>
                <input
                  value={model.name}
                  disabled={readOnly}
                  onChange={(e) => patch({ name: e.target.value })}
                />
              </div>
              <div className="md-field-row">
                <label>Синоним:</label>
                <input
                  value={model.synonym}
                  disabled={readOnly}
                  onChange={(e) => patch({ synonym: e.target.value })}
                />
              </div>
              <div className="md-field-row">
                <label>Комментарий:</label>
                <input
                  value={model.comment}
                  disabled={readOnly}
                  onChange={(e) => patch({ comment: e.target.value })}
                />
              </div>

              {model.category !== 'CommonModules' && model.category !== 'Constants' && (
                <>
                  <div className="md-section-divider" />
                  <div className="md-field-row">
                    <label>{isRegister ? 'Представление записи:' : 'Представление объекта:'}</label>
                    <input
                      value={model.objectPresentation}
                      disabled={readOnly}
                      onChange={(e) => patch({ objectPresentation: e.target.value })}
                    />
                  </div>
                  <div className="md-field-row">
                    <label>
                      {isRegister ? 'Расширенное представление записи:' : 'Расширенное представление объекта:'}
                    </label>
                    <input
                      value={model.extendedObjectPresentation}
                      disabled={readOnly}
                      onChange={(e) => patch({ extendedObjectPresentation: e.target.value })}
                    />
                  </div>
                  <div className="md-field-row">
                    <label>Представление списка:</label>
                    <input
                      value={model.listPresentation}
                      disabled={readOnly}
                      onChange={(e) => patch({ listPresentation: e.target.value })}
                    />
                  </div>
                  <div className="md-field-row">
                    <label>Расширенное представление списка:</label>
                    <input
                      value={model.extendedListPresentation}
                      disabled={readOnly}
                      onChange={(e) => patch({ extendedListPresentation: e.target.value })}
                    />
                  </div>
                  <div className="md-field-row md-field-top">
                    <label>Пояснение:</label>
                    <textarea
                      rows={4}
                      value={model.explanation}
                      disabled={readOnly}
                      onChange={(e) => patch({ explanation: e.target.value })}
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {currentSection === 'subsystems' && (
            <div className="md-subsystems-wrap">
              <div className="md-sub-caption">Подсистемы, в которых участвует объект:</div>
              {model.subsystems.length === 0 ? (
                <div className="md-empty-note">
                  В этой конфигурации/расширении не найдено подсистем (`Subsystems/*.xml`).
                </div>
              ) : (
                <div className="md-subsystems-list">
                  {model.subsystems.map((sub) => (
                    <label key={sub.name} className="md-subsystem-item">
                      <input
                        type="checkbox"
                        checked={sub.included}
                        disabled={readOnly}
                        onChange={(e) => {
                          const nextSubs = model.subsystems.map((s) =>
                            s.name === sub.name ? { ...s, included: e.target.checked } : s
                          );
                          patch({ subsystems: nextSubs });
                        }}
                      />
                      <span className="md-sub-name">{sub.synonym || sub.name}</span>
                      {sub.synonym && sub.synonym !== sub.name && (
                        <span className="md-sub-tech">({sub.name})</span>
                      )}
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {currentSection === 'hierarchy' && model.category === 'Catalogs' && (
            <div className="md-form-grid">
              <label className="md-check-row">
                <input
                  type="checkbox"
                  checked={Boolean(model.hierarchical)}
                  disabled={readOnly}
                  onChange={(e) => patch({ hierarchical: e.target.checked })}
                />
                <span>Иерархический справочник</span>
              </label>
              <div className="md-field-row">
                <label>Вид иерархии:</label>
                <select
                  value={model.hierarchyType || 'HierarchyFoldersAndItems'}
                  disabled={readOnly || !model.hierarchical}
                  onChange={(e) =>
                    patch({
                      hierarchyType: e.target.value as 'HierarchyFoldersAndItems' | 'HierarchyOfItems',
                    })
                  }
                >
                  <option value="HierarchyFoldersAndItems">Иерархия групп и элементов</option>
                  <option value="HierarchyOfItems">Иерархия элементов</option>
                </select>
              </div>
            </div>
          )}

          {currentSection === 'numbering' && (
            <div className="md-form-grid">
              {model.category === 'Catalogs' && (
                <>
                  <div className="md-field-row">
                    <label>Длина кода:</label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={model.codeLength ?? 9}
                      disabled={readOnly}
                      onChange={(e) => patch({ codeLength: Number(e.target.value) })}
                    />
                  </div>
                  <div className="md-field-row">
                    <label>Тип кода:</label>
                    <select
                      value={model.codeType || 'String'}
                      disabled={readOnly}
                      onChange={(e) => patch({ codeType: e.target.value as 'String' | 'Number' })}
                    >
                      <option value="String">Строка</option>
                      <option value="Number">Число</option>
                    </select>
                  </div>
                  <div className="md-field-row">
                    <label>Длина наименования:</label>
                    <input
                      type="number"
                      min={0}
                      max={150}
                      value={model.descriptionLength ?? 25}
                      disabled={readOnly}
                      onChange={(e) => patch({ descriptionLength: Number(e.target.value) })}
                    />
                  </div>
                </>
              )}

              {model.category === 'Documents' && (
                <>
                  <div className="md-field-row">
                    <label>Длина номера:</label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={model.numberLength ?? 9}
                      disabled={readOnly}
                      onChange={(e) => patch({ numberLength: Number(e.target.value) })}
                    />
                  </div>
                  <div className="md-field-row">
                    <label>Тип номера:</label>
                    <select
                      value={model.numberType || 'String'}
                      disabled={readOnly}
                      onChange={(e) => patch({ numberType: e.target.value as 'String' | 'Number' })}
                    >
                      <option value="String">Строка</option>
                      <option value="Number">Число</option>
                    </select>
                  </div>
                  <div className="md-field-row">
                    <label>Периодичность:</label>
                    <select
                      value={model.numberPeriodicity || 'Nonperiodical'}
                      disabled={readOnly}
                      onChange={(e) =>
                        patch({
                          numberPeriodicity: e.target.value as MetadataObjectModel['numberPeriodicity'],
                        })
                      }
                    >
                      <option value="Nonperiodical">Непериодический</option>
                      <option value="Year">В пределах года</option>
                      <option value="Quarter">В пределах квартала</option>
                      <option value="Month">В пределах месяца</option>
                      <option value="Day">В пределах дня</option>
                    </select>
                  </div>
                  <div className="md-field-row">
                    <label>Проведение:</label>
                    <select
                      value={model.posting || 'Allow'}
                      disabled={readOnly}
                      onChange={(e) => patch({ posting: e.target.value as 'Allow' | 'Deny' })}
                    >
                      <option value="Allow">Разрешить</option>
                      <option value="Deny">Запретить</option>
                    </select>
                  </div>
                </>
              )}

              {model.category === 'InformationRegisters' && (
                <>
                  <div className="md-field-row">
                    <label>Периодичность:</label>
                    <select
                      value={model.periodicity || 'Nonperiodical'}
                      disabled={readOnly}
                      onChange={(e) =>
                        patch({ periodicity: e.target.value as MetadataObjectModel['periodicity'] })
                      }
                    >
                      <option value="Nonperiodical">Непериодический</option>
                      <option value="Second">В пределах секунды</option>
                      <option value="Day">В пределах дня</option>
                      <option value="Month">В пределах месяца</option>
                      <option value="Quarter">В пределах квартала</option>
                      <option value="Year">В пределах года</option>
                      <option value="RecorderPosition">По позиции регистратора</option>
                    </select>
                  </div>
                  <div className="md-field-row">
                    <label>Режим записи:</label>
                    <select
                      value={model.writeMode || 'Independent'}
                      disabled={readOnly}
                      onChange={(e) =>
                        patch({
                          writeMode: e.target.value as 'Independent' | 'RecorderSubordinate',
                        })
                      }
                    >
                      <option value="Independent">Независимый</option>
                      <option value="RecorderSubordinate">Подчинение регистратору</option>
                    </select>
                  </div>
                </>
              )}

              {model.category === 'AccumulationRegisters' && (
                <div className="md-field-row">
                  <label>Вид регистра:</label>
                  <select
                    value={model.registerType || 'Balance'}
                    disabled={readOnly}
                    onChange={(e) => patch({ registerType: e.target.value as 'Balance' | 'Turnovers' })}
                  >
                    <option value="Balance">Остатки</option>
                    <option value="Turnovers">Обороты</option>
                  </select>
                </div>
              )}
            </div>
          )}

          {currentSection === 'moduleProps' && model.category === 'CommonModules' && (
            <div className="md-form-grid">
              <label className="md-check-row">
                <input
                  type="checkbox"
                  checked={Boolean(model.global)}
                  disabled={readOnly}
                  onChange={(e) => patch({ global: e.target.checked })}
                />
                <span>Глобальный</span>
              </label>
              <label className="md-check-row">
                <input
                  type="checkbox"
                  checked={Boolean(model.clientManagedApplication)}
                  disabled={readOnly}
                  onChange={(e) => patch({ clientManagedApplication: e.target.checked })}
                />
                <span>Клиент (управляемое приложение)</span>
              </label>
              <label className="md-check-row">
                <input
                  type="checkbox"
                  checked={Boolean(model.server)}
                  disabled={readOnly}
                  onChange={(e) => patch({ server: e.target.checked })}
                />
                <span>Сервер</span>
              </label>
              <label className="md-check-row">
                <input
                  type="checkbox"
                  checked={Boolean(model.serverCall)}
                  disabled={readOnly}
                  onChange={(e) => patch({ serverCall: e.target.checked })}
                />
                <span>Вызов сервера</span>
              </label>
              <label className="md-check-row">
                <input
                  type="checkbox"
                  checked={Boolean(model.privileged)}
                  disabled={readOnly}
                  onChange={(e) => patch({ privileged: e.target.checked })}
                />
                <span>Привилегированный</span>
              </label>
              <label className="md-check-row">
                <input
                  type="checkbox"
                  checked={Boolean(model.externalConnection)}
                  disabled={readOnly}
                  onChange={(e) => patch({ externalConnection: e.target.checked })}
                />
                <span>Внешнее соединение</span>
              </label>
              <label className="md-check-row">
                <input
                  type="checkbox"
                  checked={Boolean(model.clientOrdinaryApplication)}
                  disabled={readOnly}
                  onChange={(e) => patch({ clientOrdinaryApplication: e.target.checked })}
                />
                <span>Клиент (обычное приложение)</span>
              </label>
              <div className="md-field-row" style={{ marginTop: 8 }}>
                <label>Повторное использование возвращаемых значений:</label>
                <select
                  value={model.returnValuesReuse ?? 'DontUse'}
                  disabled={readOnly}
                  onChange={(e) =>
                    patch({ returnValuesReuse: e.target.value as MetadataObjectModel['returnValuesReuse'] })
                  }
                >
                  <option value="DontUse">Не использовать</option>
                  <option value="DuringRequest">На время вызова</option>
                  <option value="DuringSession">На время сеанса</option>
                </select>
              </div>
            </div>
          )}

          <MetadataTypeSections
            section={currentSection}
            model={model}
            readOnly={readOnly}
            patch={patch}
            onOpenPrimaryModule={
              model.modules[0]
                ? () => {
                    const m = model.modules[0];
                    if (m.exists) onOpenModule(m.filePath, m.label);
                    else if (!readOnly) onAddChild('Module', { moduleKind: m.kind });
                  }
                : undefined
            }
          />

          {currentSection === 'data' && (
            <div className="md-data-pane">
              <div className="md-data-toolbar">
                {isRegister ? (
                  <>
                    <button
                      className="md-btn"
                      disabled={readOnly}
                      onClick={() => onAddChild('Dimension')}
                    >
                      <Plus size={13} color="#16a34a" /> Измерение
                    </button>
                    <button
                      className="md-btn"
                      disabled={readOnly}
                      onClick={() => onAddChild('Resource')}
                    >
                      <Plus size={13} color="#16a34a" /> Ресурс
                    </button>
                    <button
                      className="md-btn"
                      disabled={readOnly}
                      onClick={() => onAddChild('Attribute')}
                    >
                      <Plus size={13} color="#16a34a" /> Реквизит
                    </button>
                  </>
                ) : model.category === 'Enums' ? (
                  <button
                    className="md-btn"
                    disabled={readOnly}
                    onClick={() => onAddChild('EnumValue')}
                  >
                    <Plus size={13} color="#16a34a" /> Значение перечисления
                  </button>
                ) : (
                  <>
                    <button
                      className="md-btn"
                      disabled={readOnly}
                      onClick={() => onAddChild('Attribute')}
                    >
                      <Plus size={13} color="#16a34a" /> Добавить реквизит
                    </button>
                    <button
                      className="md-btn"
                      disabled={readOnly}
                      onClick={() => onAddChild('TabularSection')}
                    >
                      <Plus size={13} color="#16a34a" /> Добавить ТЧ
                    </button>
                    {selectedTsName && (
                      <button
                        className="md-btn"
                        disabled={readOnly}
                        onClick={() => onAddChild('Attribute', { tabularSectionName: selectedTsName })}
                      >
                        <Plus size={13} color="#3b82f6" /> Реквизит в «{selectedTsName}»
                      </button>
                    )}
                  </>
                )}
                <span className="md-data-hint">
                  Клик по реквизиту или ТЧ открывает свойства в правой панели →
                </span>
              </div>

              <div className="md-data-tree">
                {isRegister && (
                  <>
                    <div className="md-group-hdr">Измерения ({model.dimensions.length})</div>
                    {model.dimensions.map((d) => (
                      <div
                        key={d.uuid}
                        className={`md-data-row ${selectedUuid === d.uuid ? 'selected' : ''}`}
                        onClick={() => {
                          setSelectedUuid(d.uuid);
                          setSelectedTsName(null);
                          onSelectAttribute(d);
                        }}
                      >
                        <IconDimension />
                        <span className="md-row-name">{d.name}</span>
                        <span className="md-row-type">{d.typeText}</span>
                        {!readOnly && (
                          <button
                            className="md-row-del"
                            title="Удалить измерение"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteChild('Dimension', d.uuid);
                            }}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    ))}

                    <div className="md-group-hdr">Ресурсы ({model.resources.length})</div>
                    {model.resources.map((r) => (
                      <div
                        key={r.uuid}
                        className={`md-data-row ${selectedUuid === r.uuid ? 'selected' : ''}`}
                        onClick={() => {
                          setSelectedUuid(r.uuid);
                          setSelectedTsName(null);
                          onSelectAttribute(r);
                        }}
                      >
                        <IconResource />
                        <span className="md-row-name">{r.name}</span>
                        <span className="md-row-type">{r.typeText}</span>
                        {!readOnly && (
                          <button
                            className="md-row-del"
                            title="Удалить ресурс"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteChild('Resource', r.uuid);
                            }}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    ))}
                  </>
                )}

                {model.category === 'Enums' ? (
                  <>
                    <div className="md-group-hdr">Значения ({model.enumValues.length})</div>
                    {model.enumValues.map((ev) => (
                      <div key={ev.uuid} className="md-data-row">
                        <IconAttributePill />
                        <span className="md-row-name">{ev.name}</span>
                        <span className="md-row-type">{ev.synonym}</span>
                        {!readOnly && (
                          <button
                            className="md-row-del"
                            title="Удалить значение"
                            onClick={() => onDeleteChild('EnumValue', ev.uuid)}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    ))}
                  </>
                ) : (
                  <>
                    <div className="md-group-hdr">Реквизиты ({model.attributes.length})</div>
                    {model.attributes.length === 0 ? (
                      <div className="md-empty-note">Нет реквизитов. Нажмите «Добавить реквизит».</div>
                    ) : (
                      model.attributes.map((a) => (
                        <div
                          key={a.uuid}
                          className={`md-data-row ${selectedUuid === a.uuid ? 'selected' : ''}`}
                          onClick={() => {
                            setSelectedUuid(a.uuid);
                            setSelectedTsName(null);
                            onSelectAttribute(a);
                          }}
                        >
                          <IconAttributePill />
                          <span className="md-row-name">{a.name}</span>
                          <span className="md-row-type">{a.typeText}</span>
                          {!readOnly && (
                            <button
                              className="md-row-del"
                              title="Удалить реквизит"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteChild('Attribute', a.uuid);
                              }}
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      ))
                    )}

                    {!isRegister && (
                      <>
                        <div className="md-group-hdr">
                          Табличные части ({model.tabularSections.length})
                        </div>
                        {model.tabularSections.length === 0 ? (
                          <div className="md-empty-note">Нет табличных частей.</div>
                        ) : (
                          model.tabularSections.map((ts) => (
                            <div key={ts.uuid} className="md-ts-block">
                              <div
                                className={`md-data-row ${selectedUuid === ts.uuid ? 'selected' : ''}`}
                                onClick={() => {
                                  setSelectedUuid(ts.uuid);
                                  setSelectedTsName(ts.name);
                                  onSelectTabularSection(ts);
                                }}
                              >
                                <IconTabularSection />
                                <span className="md-row-name">{ts.name}</span>
                                <span className="md-row-type">
                                  ({ts.attributes.length} рекв.)
                                </span>
                                {!readOnly && (
                                  <>
                                    <button
                                      className="md-row-add"
                                      title={`Добавить реквизит в ТЧ «${ts.name}»`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedTsName(ts.name);
                                        onAddChild('Attribute', { tabularSectionName: ts.name });
                                      }}
                                    >
                                      <Plus size={12} />
                                    </button>
                                    <button
                                      className="md-row-del"
                                      title="Удалить табличную часть"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onDeleteChild('TabularSection', ts.uuid);
                                      }}
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </>
                                )}
                              </div>
                              {ts.attributes.map((col) => (
                                <div
                                  key={col.uuid}
                                  className={`md-data-row md-data-row-child ${
                                    selectedUuid === col.uuid ? 'selected' : ''
                                  }`}
                                  onClick={() => {
                                    setSelectedUuid(col.uuid);
                                    setSelectedTsName(ts.name);
                                    onSelectAttribute(col);
                                  }}
                                >
                                  <IconAttributePill />
                                  <span className="md-row-name">{col.name}</span>
                                  <span className="md-row-type">{col.typeText}</span>
                                  {!readOnly && (
                                    <button
                                      className="md-row-del"
                                      title="Удалить реквизит ТЧ"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onDeleteChild('Attribute', col.uuid, ts.name);
                                      }}
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          ))
                        )}
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {currentSection === 'forms' && (
            <div className="md-data-pane">
              <div className="md-data-toolbar">
                <button
                  className="md-btn"
                  disabled={readOnly}
                  onClick={() => onAddChild('Form')}
                >
                  <Plus size={13} color="#16a34a" /> Добавить форму
                </button>
              </div>
              {model.forms.length === 0 ? (
                <div className="md-empty-note">
                  У объекта пока нет управляемых форм. Нажмите «Добавить форму».
                </div>
              ) : (
                model.forms.map((f) => (
                  <div
                    key={f.name}
                    className="md-data-row"
                    onClick={() => onOpenForm(f.formXmlPath, f.modulePath, f.name)}
                  >
                    <LayoutTemplate size={14} color="#3b82f6" />
                    <span className="md-row-name">{f.name}</span>
                    <span className="md-row-type">Открыть в редакторе форм →</span>
                  </div>
                ))
              )}
            </div>
          )}

          {currentSection === 'modules' && (
            <div className="md-data-pane">
              <div className="md-sub-caption">Модули объекта (BSL):</div>
              {model.modules.map((m) => (
                <div
                  key={m.kind}
                  className="md-data-row"
                  onClick={() => {
                    if (m.exists) {
                      onOpenModule(m.filePath, m.label);
                    } else if (!readOnly) {
                      onAddChild('Module', { moduleKind: m.kind });
                    }
                  }}
                >
                  <Code2 size={14} color={m.exists ? '#3b82f6' : '#7f8694'} />
                  <span className="md-row-name">{m.label}</span>
                  <span className="md-row-type">
                    {m.exists ? 'Открыть модуль →' : 'Создать и открыть →'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer wizard buttons like 1C Configurator */}
      <div className="md-editor-footer">
        <button
          className="md-btn"
          disabled={curIdx <= 0}
          onClick={() => curIdx > 0 && setActiveSection(sections[curIdx - 1].key)}
        >
          <ChevronLeft size={13} /> Назад
        </button>
        <button
          className="md-btn"
          disabled={curIdx >= sections.length - 1}
          onClick={() =>
            curIdx < sections.length - 1 && setActiveSection(sections[curIdx + 1].key)
          }
        >
          Далее <ChevronRight size={13} />
        </button>
        <span className="md-footer-path" title={model.xmlPath}>
          <Table2 size={12} /> {model.xmlTag}.{model.name}
        </span>
      </div>
    </div>
  );
};
