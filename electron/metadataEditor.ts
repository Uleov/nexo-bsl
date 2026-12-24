import crypto from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { XMLBuilder, XMLParser } from 'fast-xml-parser';
import { buildOrderedXml, parseOrderedXml } from './xmlUtils';
import {
  AccountingFlagInfo,
  HttpUrlTemplateInfo,
  IndexedObject,
  IntegrationChannelInfo,
  JournalColumnInfo,
  MetadataAttributeProps,
  MetadataCategoryKey,
  MetadataFormProps,
  MetadataObjectModel,
  MetadataSubsystemEntry,
  MetadataTabularSectionProps,
  SourceSetInfo,
  WebServiceOperationInfo,
} from './types';
import { format1CType } from './typeFormat';

const UTF8_BOM = '\uFEFF';

const MD_XML_HEADER = `<?xml version="1.0" encoding="UTF-8"?>`;
const MD_ROOT_ATTRS = `xmlns="http://v8.1c.ru/8.3/MDClasses" xmlns:app="http://v8.1c.ru/8.2/managed-application/core" xmlns:cfg="http://v8.1c.ru/8.1/data/enterprise/current-config" xmlns:cmi="http://v8.1c.ru/8.2/managed-application/cmi" xmlns:ent="http://v8.1c.ru/8.1/data/enterprise" xmlns:lf="http://v8.1c.ru/8.2/managed-application/logform" xmlns:style="http://v8.1c.ru/8.1/data/ui/style" xmlns:sys="http://v8.1c.ru/8.1/data/ui/fonts/system" xmlns:v8="http://v8.1c.ru/8.1/data/core" xmlns:v8ui="http://v8.1c.ru/8.1/data/ui" xmlns:web="http://v8.1c.ru/8.1/data/ui/colors/web" xmlns:win="http://v8.1c.ru/8.1/data/ui/colors/windows" xmlns:xen="http://v8.1c.ru/8.3/xcf/enums" xmlns:xpr="http://v8.1c.ru/8.3/xcf/predef" xmlns:xr="http://v8.1c.ru/8.3/xcf/readable" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" version="2.18"`;

export interface CategoryMetaSpec {
  category: MetadataCategoryKey;
  xmlTag: string;
  ruSingle: string;
  ruPlural: string;
  defaultBaseName: string;
  generatedTypes: { prefix: string; category: string }[];
  modules: { kind: string; label: string; fileName: string }[];
}

export const CATEGORY_SPECS: Partial<Record<MetadataCategoryKey, CategoryMetaSpec>> = {
  Catalogs: {
    category: 'Catalogs',
    xmlTag: 'Catalog',
    ruSingle: 'Справочник',
    ruPlural: 'Справочники',
    defaultBaseName: 'Справочник',
    generatedTypes: [
      { prefix: 'CatalogObject', category: 'Object' },
      { prefix: 'CatalogRef', category: 'Ref' },
      { prefix: 'CatalogSelection', category: 'Selection' },
      { prefix: 'CatalogList', category: 'List' },
      { prefix: 'CatalogManager', category: 'Manager' },
    ],
    modules: [
      { kind: 'ObjectModule', label: 'Модуль объекта', fileName: 'ObjectModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  Documents: {
    category: 'Documents',
    xmlTag: 'Document',
    ruSingle: 'Документ',
    ruPlural: 'Документы',
    defaultBaseName: 'Документ',
    generatedTypes: [
      { prefix: 'DocumentObject', category: 'Object' },
      { prefix: 'DocumentRef', category: 'Ref' },
      { prefix: 'DocumentSelection', category: 'Selection' },
      { prefix: 'DocumentList', category: 'List' },
      { prefix: 'DocumentManager', category: 'Manager' },
    ],
    modules: [
      { kind: 'ObjectModule', label: 'Модуль объекта', fileName: 'ObjectModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  CommonModules: {
    category: 'CommonModules',
    xmlTag: 'CommonModule',
    ruSingle: 'Общий модуль',
    ruPlural: 'Общие модули',
    defaultBaseName: 'ОбщийМодуль',
    generatedTypes: [],
    modules: [{ kind: 'Module', label: 'Модуль', fileName: 'Module.bsl' }],
  },
  InformationRegisters: {
    category: 'InformationRegisters',
    xmlTag: 'InformationRegister',
    ruSingle: 'Регистр сведений',
    ruPlural: 'Регистры сведений',
    defaultBaseName: 'РегистрСведений',
    generatedTypes: [
      { prefix: 'InformationRegisterRecord', category: 'Record' },
      { prefix: 'InformationRegisterManager', category: 'Manager' },
      { prefix: 'InformationRegisterSelection', category: 'Selection' },
      { prefix: 'InformationRegisterList', category: 'List' },
      { prefix: 'InformationRegisterRecordSet', category: 'RecordSet' },
      { prefix: 'InformationRegisterRecordKey', category: 'RecordKey' },
      { prefix: 'InformationRegisterRecordManager', category: 'RecordManager' },
    ],
    modules: [
      { kind: 'RecordSetModule', label: 'Модуль набора записей', fileName: 'RecordSetModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  AccumulationRegisters: {
    category: 'AccumulationRegisters',
    xmlTag: 'AccumulationRegister',
    ruSingle: 'Регистр накопления',
    ruPlural: 'Регистры накопления',
    defaultBaseName: 'РегистрНакопления',
    generatedTypes: [
      { prefix: 'AccumulationRegisterRecord', category: 'Record' },
      { prefix: 'AccumulationRegisterManager', category: 'Manager' },
      { prefix: 'AccumulationRegisterSelection', category: 'Selection' },
      { prefix: 'AccumulationRegisterList', category: 'List' },
      { prefix: 'AccumulationRegisterRecordSet', category: 'RecordSet' },
      { prefix: 'AccumulationRegisterRecordKey', category: 'RecordKey' },
    ],
    modules: [
      { kind: 'RecordSetModule', label: 'Модуль набора записей', fileName: 'RecordSetModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  Enums: {
    category: 'Enums',
    xmlTag: 'Enum',
    ruSingle: 'Перечисление',
    ruPlural: 'Перечисления',
    defaultBaseName: 'Перечисление',
    generatedTypes: [
      { prefix: 'EnumRef', category: 'Ref' },
      { prefix: 'EnumManager', category: 'Manager' },
      { prefix: 'EnumList', category: 'List' },
    ],
    modules: [{ kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' }],
  },
  Constants: {
    category: 'Constants',
    xmlTag: 'Constant',
    ruSingle: 'Константа',
    ruPlural: 'Константы',
    defaultBaseName: 'Константа',
    generatedTypes: [
      { prefix: 'ConstantManager', category: 'Manager' },
      { prefix: 'ConstantValueManager', category: 'ValueManager' },
      { prefix: 'ConstantValueKey', category: 'ValueKey' },
    ],
    modules: [
      { kind: 'ValueManagerModule', label: 'Модуль менеджера значения', fileName: 'ValueManagerModule.bsl' },
    ],
  },
  DataProcessors: {
    category: 'DataProcessors',
    xmlTag: 'DataProcessor',
    ruSingle: 'Обработка',
    ruPlural: 'Обработки',
    defaultBaseName: 'Обработка',
    generatedTypes: [
      { prefix: 'DataProcessorObject', category: 'Object' },
      { prefix: 'DataProcessorManager', category: 'Manager' },
    ],
    modules: [
      { kind: 'ObjectModule', label: 'Модуль объекта', fileName: 'ObjectModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  Reports: {
    category: 'Reports',
    xmlTag: 'Report',
    ruSingle: 'Отчёт',
    ruPlural: 'Отчёты',
    defaultBaseName: 'Отчет',
    generatedTypes: [
      { prefix: 'ReportObject', category: 'Object' },
      { prefix: 'ReportManager', category: 'Manager' },
    ],
    modules: [
      { kind: 'ObjectModule', label: 'Модуль объекта', fileName: 'ObjectModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  Subsystems: {
    category: 'Subsystems',
    xmlTag: 'Subsystem',
    ruSingle: 'Подсистема',
    ruPlural: 'Подсистемы',
    defaultBaseName: 'Подсистема',
    generatedTypes: [],
    modules: [],
  },
  SessionParameters: {
    category: 'SessionParameters',
    xmlTag: 'SessionParameter',
    ruSingle: 'Параметр сеанса',
    ruPlural: 'Параметры сеанса',
    defaultBaseName: 'ПараметрСеанса',
    generatedTypes: [],
    modules: [],
  },
  Roles: {
    category: 'Roles',
    xmlTag: 'Role',
    ruSingle: 'Роль',
    ruPlural: 'Роли',
    defaultBaseName: 'Роль',
    generatedTypes: [],
    modules: [],
  },
  CommonAttributes: {
    category: 'CommonAttributes',
    xmlTag: 'CommonAttribute',
    ruSingle: 'Общий реквизит',
    ruPlural: 'Общие реквизиты',
    defaultBaseName: 'ОбщийРеквизит',
    generatedTypes: [],
    modules: [],
  },
  ExchangePlans: {
    category: 'ExchangePlans',
    xmlTag: 'ExchangePlan',
    ruSingle: 'План обмена',
    ruPlural: 'Планы обмена',
    defaultBaseName: 'ПланОбмена',
    generatedTypes: [
      { prefix: 'ExchangePlanObject', category: 'Object' },
      { prefix: 'ExchangePlanRef', category: 'Ref' },
      { prefix: 'ExchangePlanSelection', category: 'Selection' },
      { prefix: 'ExchangePlanList', category: 'List' },
      { prefix: 'ExchangePlanManager', category: 'Manager' },
    ],
    modules: [
      { kind: 'ObjectModule', label: 'Модуль объекта', fileName: 'ObjectModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  FilterCriteria: {
    category: 'FilterCriteria',
    xmlTag: 'FilterCriterion',
    ruSingle: 'Критерий отбора',
    ruPlural: 'Критерии отбора',
    defaultBaseName: 'КритерийОтбора',
    generatedTypes: [
      { prefix: 'FilterCriterionManager', category: 'Manager' },
      { prefix: 'FilterCriterionList', category: 'List' },
    ],
    modules: [{ kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' }],
  },
  EventSubscriptions: {
    category: 'EventSubscriptions',
    xmlTag: 'EventSubscription',
    ruSingle: 'Подписка на событие',
    ruPlural: 'Подписки на события',
    defaultBaseName: 'ПодпискаНаСобытие',
    generatedTypes: [],
    modules: [],
  },
  ScheduledJobs: {
    category: 'ScheduledJobs',
    xmlTag: 'ScheduledJob',
    ruSingle: 'Регламентное задание',
    ruPlural: 'Регламентные задания',
    defaultBaseName: 'РегламентноеЗадание',
    generatedTypes: [],
    modules: [],
  },
  Bots: {
    category: 'Bots',
    xmlTag: 'Bot',
    ruSingle: 'Бот',
    ruPlural: 'Боты',
    defaultBaseName: 'Бот',
    generatedTypes: [],
    modules: [{ kind: 'Module', label: 'Модуль бота', fileName: 'Module.bsl' }],
  },
  FunctionalOptions: {
    category: 'FunctionalOptions',
    xmlTag: 'FunctionalOption',
    ruSingle: 'Функциональная опция',
    ruPlural: 'Функциональные опции',
    defaultBaseName: 'ФункциональнаяОпция',
    generatedTypes: [],
    modules: [],
  },
  FunctionalOptionsParameters: {
    category: 'FunctionalOptionsParameters',
    xmlTag: 'FunctionalOptionsParameter',
    ruSingle: 'Параметр функциональных опций',
    ruPlural: 'Параметры функциональных опций',
    defaultBaseName: 'ПараметрФункциональныхОпций',
    generatedTypes: [],
    modules: [],
  },
  DefinedTypes: {
    category: 'DefinedTypes',
    xmlTag: 'DefinedType',
    ruSingle: 'Определяемый тип',
    ruPlural: 'Определяемые типы',
    defaultBaseName: 'ОпределяемыйТип',
    generatedTypes: [],
    modules: [],
  },
  SettingsStorages: {
    category: 'SettingsStorages',
    xmlTag: 'SettingsStorage',
    ruSingle: 'Хранилище настроек',
    ruPlural: 'Хранилища настроек',
    defaultBaseName: 'ХранилищеНастроек',
    generatedTypes: [{ prefix: 'SettingsStorageManager', category: 'Manager' }],
    modules: [{ kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' }],
  },
  CommonCommands: {
    category: 'CommonCommands',
    xmlTag: 'CommonCommand',
    ruSingle: 'Общая команда',
    ruPlural: 'Общие команды',
    defaultBaseName: 'ОбщаяКоманда',
    generatedTypes: [],
    modules: [{ kind: 'CommandModule', label: 'Модуль команды', fileName: 'CommandModule.bsl' }],
  },
  CommandGroups: {
    category: 'CommandGroups',
    xmlTag: 'CommandGroup',
    ruSingle: 'Группа команд',
    ruPlural: 'Группы команд',
    defaultBaseName: 'ГруппаКоманд',
    generatedTypes: [],
    modules: [],
  },
  CommonForms: {
    category: 'CommonForms',
    xmlTag: 'CommonForm',
    ruSingle: 'Общая форма',
    ruPlural: 'Общие формы',
    defaultBaseName: 'ОбщаяФорма',
    generatedTypes: [],
    modules: [],
  },
  CommonTemplates: {
    category: 'CommonTemplates',
    xmlTag: 'CommonTemplate',
    ruSingle: 'Общий макет',
    ruPlural: 'Общие макеты',
    defaultBaseName: 'ОбщийМакет',
    generatedTypes: [],
    modules: [],
  },
  CommonPictures: {
    category: 'CommonPictures',
    xmlTag: 'CommonPicture',
    ruSingle: 'Общая картинка',
    ruPlural: 'Общие картинки',
    defaultBaseName: 'ОбщаяКартинка',
    generatedTypes: [],
    modules: [],
  },
  XDTOPackages: {
    category: 'XDTOPackages',
    xmlTag: 'XDTOPackage',
    ruSingle: 'XDTO-пакет',
    ruPlural: 'XDTO-пакеты',
    defaultBaseName: 'XDTOПакет',
    generatedTypes: [],
    modules: [],
  },
  WebServices: {
    category: 'WebServices',
    xmlTag: 'WebService',
    ruSingle: 'Web-сервис',
    ruPlural: 'Web-сервисы',
    defaultBaseName: 'WebСервис',
    generatedTypes: [],
    modules: [{ kind: 'Module', label: 'Модуль', fileName: 'Module.bsl' }],
  },
  HTTPServices: {
    category: 'HTTPServices',
    xmlTag: 'HTTPService',
    ruSingle: 'HTTP-сервис',
    ruPlural: 'HTTP-сервисы',
    defaultBaseName: 'HTTPСервис',
    generatedTypes: [],
    modules: [{ kind: 'Module', label: 'Модуль', fileName: 'Module.bsl' }],
  },
  WSReferences: {
    category: 'WSReferences',
    xmlTag: 'WSReference',
    ruSingle: 'WS-ссылка',
    ruPlural: 'WS-ссылки',
    defaultBaseName: 'WSСсылка',
    generatedTypes: [],
    modules: [],
  },
  WebSocketClients: {
    category: 'WebSocketClients',
    xmlTag: 'WebSocketClient',
    ruSingle: 'WebSocket-клиент',
    ruPlural: 'WebSocket-клиенты',
    defaultBaseName: 'WebSocketКлиент',
    generatedTypes: [],
    modules: [{ kind: 'Module', label: 'Модуль', fileName: 'Module.bsl' }],
  },
  IntegrationServices: {
    category: 'IntegrationServices',
    xmlTag: 'IntegrationService',
    ruSingle: 'Сервис интеграции',
    ruPlural: 'Сервисы интеграции',
    defaultBaseName: 'СервисИнтеграции',
    generatedTypes: [],
    modules: [{ kind: 'Module', label: 'Модуль', fileName: 'Module.bsl' }],
  },
  PaletteColors: {
    category: 'PaletteColors',
    xmlTag: 'PaletteColor',
    ruSingle: 'Цвет палитры',
    ruPlural: 'Цвета палитры',
    defaultBaseName: 'ЦветПалитры',
    generatedTypes: [],
    modules: [],
  },
  StyleItems: {
    category: 'StyleItems',
    xmlTag: 'StyleItem',
    ruSingle: 'Элемент стиля',
    ruPlural: 'Элементы стиля',
    defaultBaseName: 'ЭлементСтиля',
    generatedTypes: [],
    modules: [],
  },
  Styles: {
    category: 'Styles',
    xmlTag: 'Style',
    ruSingle: 'Стиль',
    ruPlural: 'Стили',
    defaultBaseName: 'Стиль',
    generatedTypes: [],
    modules: [],
  },
  Languages: {
    category: 'Languages',
    xmlTag: 'Language',
    ruSingle: 'Язык',
    ruPlural: 'Языки',
    defaultBaseName: 'Язык',
    generatedTypes: [],
    modules: [],
  },
  DocumentJournals: {
    category: 'DocumentJournals',
    xmlTag: 'DocumentJournal',
    ruSingle: 'Журнал документов',
    ruPlural: 'Журналы документов',
    defaultBaseName: 'ЖурналДокументов',
    generatedTypes: [
      { prefix: 'DocumentJournalSelection', category: 'Selection' },
      { prefix: 'DocumentJournalList', category: 'List' },
      { prefix: 'DocumentJournalManager', category: 'Manager' },
    ],
    modules: [{ kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' }],
  },
  ChartsOfCharacteristicTypes: {
    category: 'ChartsOfCharacteristicTypes',
    xmlTag: 'ChartOfCharacteristicTypes',
    ruSingle: 'План видов характеристик',
    ruPlural: 'Планы видов характеристик',
    defaultBaseName: 'ПланВидовХарактеристик',
    generatedTypes: [
      { prefix: 'ChartOfCharacteristicTypesObject', category: 'Object' },
      { prefix: 'ChartOfCharacteristicTypesRef', category: 'Ref' },
      { prefix: 'ChartOfCharacteristicTypesSelection', category: 'Selection' },
      { prefix: 'ChartOfCharacteristicTypesList', category: 'List' },
      { prefix: 'Characteristic', category: 'Characteristic' },
      { prefix: 'ChartOfCharacteristicTypesManager', category: 'Manager' },
    ],
    modules: [
      { kind: 'ObjectModule', label: 'Модуль объекта', fileName: 'ObjectModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  ChartsOfAccounts: {
    category: 'ChartsOfAccounts',
    xmlTag: 'ChartOfAccounts',
    ruSingle: 'План счетов',
    ruPlural: 'Планы счетов',
    defaultBaseName: 'ПланСчетов',
    generatedTypes: [
      { prefix: 'ChartOfAccountsObject', category: 'Object' },
      { prefix: 'ChartOfAccountsRef', category: 'Ref' },
      { prefix: 'ChartOfAccountsSelection', category: 'Selection' },
      { prefix: 'ChartOfAccountsList', category: 'List' },
      { prefix: 'ChartOfAccountsManager', category: 'Manager' },
      { prefix: 'ChartOfAccountsExtDimensionTypes', category: 'ExtDimensionTypes' },
      { prefix: 'ChartOfAccountsExtDimensionTypesRow', category: 'ExtDimensionTypesRow' },
    ],
    modules: [
      { kind: 'ObjectModule', label: 'Модуль объекта', fileName: 'ObjectModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  ChartsOfCalculationTypes: {
    category: 'ChartsOfCalculationTypes',
    xmlTag: 'ChartOfCalculationTypes',
    ruSingle: 'План видов расчета',
    ruPlural: 'Планы видов расчета',
    defaultBaseName: 'ПланВидовРасчета',
    generatedTypes: [
      { prefix: 'ChartOfCalculationTypesObject', category: 'Object' },
      { prefix: 'ChartOfCalculationTypesRef', category: 'Ref' },
      { prefix: 'ChartOfCalculationTypesSelection', category: 'Selection' },
      { prefix: 'ChartOfCalculationTypesList', category: 'List' },
      { prefix: 'ChartOfCalculationTypesManager', category: 'Manager' },
      { prefix: 'DisplacingCalculationTypes', category: 'DisplacingCalculationTypes' },
      { prefix: 'DisplacingCalculationTypesRow', category: 'DisplacingCalculationTypesRow' },
      { prefix: 'BaseCalculationTypes', category: 'BaseCalculationTypes' },
      { prefix: 'BaseCalculationTypesRow', category: 'BaseCalculationTypesRow' },
      { prefix: 'LeadingCalculationTypes', category: 'LeadingCalculationTypes' },
      { prefix: 'LeadingCalculationTypesRow', category: 'LeadingCalculationTypesRow' },
    ],
    modules: [
      { kind: 'ObjectModule', label: 'Модуль объекта', fileName: 'ObjectModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  AccountingRegisters: {
    category: 'AccountingRegisters',
    xmlTag: 'AccountingRegister',
    ruSingle: 'Регистр бухгалтерии',
    ruPlural: 'Регистры бухгалтерии',
    defaultBaseName: 'РегистрБухгалтерии',
    generatedTypes: [
      { prefix: 'AccountingRegisterRecord', category: 'Record' },
      { prefix: 'AccountingRegisterExtDimensions', category: 'ExtDimensions' },
      { prefix: 'AccountingRegisterManager', category: 'Manager' },
      { prefix: 'AccountingRegisterSelection', category: 'Selection' },
      { prefix: 'AccountingRegisterList', category: 'List' },
      { prefix: 'AccountingRegisterRecordSet', category: 'RecordSet' },
      { prefix: 'AccountingRegisterRecordKey', category: 'RecordKey' },
    ],
    modules: [
      { kind: 'RecordSetModule', label: 'Модуль набора записей', fileName: 'RecordSetModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  CalculationRegisters: {
    category: 'CalculationRegisters',
    xmlTag: 'CalculationRegister',
    ruSingle: 'Регистр расчета',
    ruPlural: 'Регистры расчета',
    defaultBaseName: 'РегистрРасчета',
    generatedTypes: [
      { prefix: 'CalculationRegisterRecord', category: 'Record' },
      { prefix: 'CalculationRegisterManager', category: 'Manager' },
      { prefix: 'CalculationRegisterSelection', category: 'Selection' },
      { prefix: 'CalculationRegisterList', category: 'List' },
      { prefix: 'CalculationRegisterRecordSet', category: 'RecordSet' },
      { prefix: 'CalculationRegisterRecordKey', category: 'RecordKey' },
      { prefix: 'RecalculationsManager', category: 'Recalcs' },
    ],
    modules: [
      { kind: 'RecordSetModule', label: 'Модуль набора записей', fileName: 'RecordSetModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  BusinessProcesses: {
    category: 'BusinessProcesses',
    xmlTag: 'BusinessProcess',
    ruSingle: 'Бизнес-процесс',
    ruPlural: 'Бизнес-процессы',
    defaultBaseName: 'БизнесПроцесс',
    generatedTypes: [
      { prefix: 'BusinessProcessObject', category: 'Object' },
      { prefix: 'BusinessProcessRef', category: 'Ref' },
      { prefix: 'BusinessProcessSelection', category: 'Selection' },
      { prefix: 'BusinessProcessList', category: 'List' },
      { prefix: 'BusinessProcessManager', category: 'Manager' },
      { prefix: 'BusinessProcessRoutePointRef', category: 'RoutePointRef' },
    ],
    modules: [
      { kind: 'ObjectModule', label: 'Модуль объекта', fileName: 'ObjectModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  Tasks: {
    category: 'Tasks',
    xmlTag: 'Task',
    ruSingle: 'Задача',
    ruPlural: 'Задачи',
    defaultBaseName: 'Задача',
    generatedTypes: [
      { prefix: 'TaskObject', category: 'Object' },
      { prefix: 'TaskRef', category: 'Ref' },
      { prefix: 'TaskSelection', category: 'Selection' },
      { prefix: 'TaskList', category: 'List' },
      { prefix: 'TaskManager', category: 'Manager' },
    ],
    modules: [
      { kind: 'ObjectModule', label: 'Модуль объекта', fileName: 'ObjectModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  ExternalDataSources: {
    category: 'ExternalDataSources',
    xmlTag: 'ExternalDataSource',
    ruSingle: 'Внешний источник данных',
    ruPlural: 'Внешние источники данных',
    defaultBaseName: 'ВнешнийИсточникДанных',
    generatedTypes: [{ prefix: 'ExternalDataSourceManager', category: 'Manager' }],
    modules: [{ kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' }],
  },
};

type OrdNode = Record<string, unknown> & { ':@'?: Record<string, string>; '#text'?: string };

function makeOrderedParser() {
  const parser = new XMLParser({
    preserveOrder: true,
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    trimValues: false,
    parseTagValue: false,
  });
  return {
    parse: (raw: string) => parseOrderedXml(parser, raw) as OrdNode[],
  };
}

function makeOrderedBuilder() {
  const builder = new XMLBuilder({
    preserveOrder: true,
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    format: true,
    indentBy: '\t',
    suppressEmptyNode: true,
  });
  return {
    build: (ast: OrdNode[]) => buildOrderedXml(builder, ast),
  };
}

function makeObjectParser() {
  return new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    trimValues: true,
    parseTagValue: false,
  });
}

const tagOf = (n: OrdNode) =>
  Object.keys(n).find((k) => k !== ':@' && k !== '#text' && k !== '?xml');
const chOf = (n: OrdNode, t?: string): OrdNode[] => {
  const k = t ?? tagOf(n);
  return k && Array.isArray(n[k]) ? (n[k] as OrdNode[]) : [];
};
const findCh = (arr: OrdNode[], t: string) => arr.find((c) => tagOf(c) === t);

function asArray<T>(val: T | T[] | undefined): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

function getRuText(node: unknown): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (typeof node === 'object') {
    const o = node as Record<string, unknown>;
    const items = asArray(o['v8:item'] ?? o['item']);
    for (const it of items) {
      if (it && typeof it === 'object') {
        const io = it as Record<string, unknown>;
        const lang = String(io['v8:lang'] ?? io['lang'] ?? '');
        const content = String(io['v8:content'] ?? io['content'] ?? '');
        if (lang === 'ru' && content) return content;
      }
    }
    const first = items[0] as Record<string, unknown> | undefined;
    if (first) return String(first['v8:content'] ?? first['content'] ?? '');
  }
  return '';
}

function escXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ruXmlTag(tag: string, text: string, indent = '\t\t\t'): string {
  if (!text.trim()) return `${indent}<${tag}/>`;
  return `${indent}<${tag}>\r\n${indent}\t<v8:item>\r\n${indent}\t\t<v8:lang>ru</v8:lang>\r\n${indent}\t\t<v8:content>${escXml(text)}</v8:content>\r\n${indent}\t</v8:item>\r\n${indent}</${tag}>`;
}

function humanizeSynonym(name: string): string {
  const noPrefix = name.replace(/^[А-Яа-яЁёA-Za-z0-9]+_/, '');
  return noPrefix.replace(/([а-яёa-z0-9])([А-ЯЁA-Z])/g, '$1 $2').trim() || name;
}

async function readExtensionPrefix(sourceSetAbsPath: string): Promise<string> {
  const cfgPath = path.join(sourceSetAbsPath, 'Configuration.xml');
  if (!fs.existsSync(cfgPath)) return '';
  try {
    const raw = await fsp.readFile(cfgPath, 'utf8');
    const m = raw.match(/<NamePrefix>([^<]+)<\/NamePrefix>/);
    return m ? m[1].trim() : '';
  } catch {
    return '';
  }
}

function buildInternalInfoXml(spec: CategoryMetaSpec, name: string): string {
  if (spec.generatedTypes.length === 0) return '';
  const lines = spec.generatedTypes.map(
    (gt) =>
      `\t\t\t<xr:GeneratedType name="${gt.prefix}.${escXml(name)}" category="${gt.category}">\r\n` +
      `\t\t\t\t<xr:TypeId>${crypto.randomUUID()}</xr:TypeId>\r\n` +
      `\t\t\t\t<xr:ValueId>${crypto.randomUUID()}</xr:ValueId>\r\n` +
      `\t\t\t</xr:GeneratedType>`
  );
  return `\t\t<InternalInfo>\r\n${lines.join('\r\n')}\r\n\t\t</InternalInfo>\r\n`;
}

function buildNewObjectXml(spec: CategoryMetaSpec, name: string, synonym: string): string {
  const uuid = crypto.randomUUID();
  const internalInfo = buildInternalInfoXml(spec, name);
  let extraProps = '';
  let childObjects = '\t\t<ChildObjects/>';

  if (spec.category === 'Catalogs') {
    extraProps =
      `\t\t\t<Hierarchical>false</Hierarchical>\r\n` +
      `\t\t\t<HierarchyType>HierarchyFoldersAndItems</HierarchyType>\r\n` +
      `\t\t\t<LimitLevelCount>false</LimitLevelCount>\r\n` +
      `\t\t\t<LevelCount>2</LevelCount>\r\n` +
      `\t\t\t<FoldersOnTop>true</FoldersOnTop>\r\n` +
      `\t\t\t<UseStandardCommands>true</UseStandardCommands>\r\n` +
      `\t\t\t<Owners/>\r\n` +
      `\t\t\t<SubordinationUse>ToItems</SubordinationUse>\r\n` +
      `\t\t\t<CodeLength>9</CodeLength>\r\n` +
      `\t\t\t<DescriptionLength>25</DescriptionLength>\r\n` +
      `\t\t\t<CodeType>String</CodeType>\r\n` +
      `\t\t\t<CodeAllowedLength>Variable</CodeAllowedLength>\r\n` +
      `\t\t\t<CodeSeries>WholeCatalog</CodeSeries>\r\n` +
      `\t\t\t<CheckUnique>true</CheckUnique>\r\n` +
      `\t\t\t<Autonumbering>true</Autonumbering>\r\n` +
      `\t\t\t<DefaultPresentation>AsDescription</DefaultPresentation>\r\n` +
      `\t\t\t<Characteristics/>\r\n` +
      `\t\t\t<PredefinedDataUpdate>Auto</PredefinedDataUpdate>\r\n` +
      `\t\t\t<EditType>InDialog</EditType>\r\n` +
      `\t\t\t<QuickChoice>false</QuickChoice>\r\n` +
      `\t\t\t<ChoiceMode>BothWays</ChoiceMode>\r\n` +
      `\t\t\t<InputByString>\r\n` +
      `\t\t\t\t<xr:Field>Catalog.${escXml(name)}.StandardAttribute.Description</xr:Field>\r\n` +
      `\t\t\t\t<xr:Field>Catalog.${escXml(name)}.StandardAttribute.Code</xr:Field>\r\n` +
      `\t\t\t</InputByString>\r\n` +
      `\t\t\t<SearchStringModeOnInputByString>Begin</SearchStringModeOnInputByString>\r\n` +
      `\t\t\t<FullTextSearchOnInputByString>DontUse</FullTextSearchOnInputByString>\r\n` +
      `\t\t\t<ChoiceDataGetModeOnInputByString>Directly</ChoiceDataGetModeOnInputByString>\r\n` +
      `\t\t\t<DefaultObjectForm/>\r\n` +
      `\t\t\t<DefaultFolderForm/>\r\n` +
      `\t\t\t<DefaultListForm/>\r\n` +
      `\t\t\t<DefaultChoiceForm/>\r\n` +
      `\t\t\t<DefaultFolderChoiceForm/>\r\n` +
      `\t\t\t<AuxiliaryObjectForm/>\r\n` +
      `\t\t\t<AuxiliaryFolderForm/>\r\n` +
      `\t\t\t<AuxiliaryListForm/>\r\n` +
      `\t\t\t<AuxiliaryChoiceForm/>\r\n` +
      `\t\t\t<AuxiliaryFolderChoiceForm/>\r\n` +
      `\t\t\t<IncludeHelpInContents>false</IncludeHelpInContents>\r\n` +
      `\t\t\t<BasedOn/>\r\n` +
      `\t\t\t<DataLockFields/>\r\n` +
      `\t\t\t<DataLockControlMode>Managed</DataLockControlMode>\r\n` +
      `\t\t\t<FullTextSearch>Use</FullTextSearch>\r\n` +
      `\t\t\t<ObjectPresentation/>\r\n` +
      `\t\t\t<ExtendedObjectPresentation/>\r\n` +
      `\t\t\t<ListPresentation/>\r\n` +
      `\t\t\t<ExtendedListPresentation/>\r\n` +
      `\t\t\t<Explanation/>\r\n` +
      `\t\t\t<CreateOnInput>Use</CreateOnInput>\r\n` +
      `\t\t\t<ChoiceHistoryOnInput>Auto</ChoiceHistoryOnInput>\r\n` +
      `\t\t\t<DataHistory>DontUse</DataHistory>\r\n`;
  } else if (spec.category === 'Documents') {
    extraProps =
      `\t\t\t<UseStandardCommands>true</UseStandardCommands>\r\n` +
      `\t\t\t<Numerator/>\r\n` +
      `\t\t\t<NumberType>String</NumberType>\r\n` +
      `\t\t\t<NumberLength>9</NumberLength>\r\n` +
      `\t\t\t<NumberAllowedLength>Variable</NumberAllowedLength>\r\n` +
      `\t\t\t<NumberPeriodicity>Nonperiodical</NumberPeriodicity>\r\n` +
      `\t\t\t<CheckUnique>true</CheckUnique>\r\n` +
      `\t\t\t<Autonumbering>true</Autonumbering>\r\n` +
      `\t\t\t<DefaultObjectForm/>\r\n` +
      `\t\t\t<DefaultListForm/>\r\n` +
      `\t\t\t<DefaultChoiceForm/>\r\n` +
      `\t\t\t<AuxiliaryObjectForm/>\r\n` +
      `\t\t\t<AuxiliaryListForm/>\r\n` +
      `\t\t\t<AuxiliaryChoiceForm/>\r\n` +
      `\t\t\t<Posting>Allow</Posting>\r\n` +
      `\t\t\t<RealTimePosting>Allow</RealTimePosting>\r\n` +
      `\t\t\t<RegisterRecordsDeletion>AutoDeleteOnUnpost</RegisterRecordsDeletion>\r\n` +
      `\t\t\t<RegisterRecordsWritingOnPost>WriteSelected</RegisterRecordsWritingOnPost>\r\n` +
      `\t\t\t<SequenceFilling>AutoFill</SequenceFilling>\r\n` +
      `\t\t\t<RegisterRecords/>\r\n` +
      `\t\t\t<PostInPrivilegedMode>true</PostInPrivilegedMode>\r\n` +
      `\t\t\t<UnpostInPrivilegedMode>true</UnpostInPrivilegedMode>\r\n` +
      `\t\t\t<IncludeHelpInContents>false</IncludeHelpInContents>\r\n` +
      `\t\t\t<DataLockFields/>\r\n` +
      `\t\t\t<DataLockControlMode>Managed</DataLockControlMode>\r\n` +
      `\t\t\t<FullTextSearch>Use</FullTextSearch>\r\n` +
      `\t\t\t<ObjectPresentation/>\r\n` +
      `\t\t\t<ExtendedObjectPresentation/>\r\n` +
      `\t\t\t<ListPresentation/>\r\n` +
      `\t\t\t<ExtendedListPresentation/>\r\n` +
      `\t\t\t<Explanation/>\r\n` +
      `\t\t\t<ChoiceHistoryOnInput>Auto</ChoiceHistoryOnInput>\r\n` +
      `\t\t\t<DataHistory>DontUse</DataHistory>\r\n`;
  } else if (spec.category === 'CommonModules') {
    extraProps =
      `\t\t\t<Global>false</Global>\r\n` +
      `\t\t\t<ClientManagedApplication>false</ClientManagedApplication>\r\n` +
      `\t\t\t<Server>true</Server>\r\n` +
      `\t\t\t<ExternalConnection>false</ExternalConnection>\r\n` +
      `\t\t\t<ClientOrdinaryApplication>false</ClientOrdinaryApplication>\r\n` +
      `\t\t\t<ServerCall>false</ServerCall>\r\n` +
      `\t\t\t<Privileged>false</Privileged>\r\n` +
      `\t\t\t<ReturnValuesReuse>DontUse</ReturnValuesReuse>\r\n`;
    childObjects = '';
  } else if (spec.category === 'InformationRegisters') {
    extraProps =
      `\t\t\t<UseStandardCommands>true</UseStandardCommands>\r\n` +
      `\t\t\t<EditType>InDialog</EditType>\r\n` +
      `\t\t\t<DefaultRecordForm/>\r\n` +
      `\t\t\t<DefaultListForm/>\r\n` +
      `\t\t\t<InformationRegisterPeriodicity>Nonperiodical</InformationRegisterPeriodicity>\r\n` +
      `\t\t\t<WriteMode>Independent</WriteMode>\r\n` +
      `\t\t\t<MainFilterOnPeriod>false</MainFilterOnPeriod>\r\n` +
      `\t\t\t<IncludeHelpInContents>false</IncludeHelpInContents>\r\n` +
      `\t\t\t<DataLockControlMode>Managed</DataLockControlMode>\r\n` +
      `\t\t\t<FullTextSearch>DontUse</FullTextSearch>\r\n` +
      `\t\t\t<RecordPresentation/>\r\n` +
      `\t\t\t<ExtendedRecordPresentation/>\r\n` +
      `\t\t\t<ListPresentation/>\r\n` +
      `\t\t\t<ExtendedListPresentation/>\r\n` +
      `\t\t\t<Explanation/>\r\n` +
      `\t\t\t<DataHistory>DontUse</DataHistory>\r\n`;
  } else if (spec.category === 'AccumulationRegisters') {
    extraProps =
      `\t\t\t<UseStandardCommands>true</UseStandardCommands>\r\n` +
      `\t\t\t<DefaultListForm/>\r\n` +
      `\t\t\t<RegisterType>Balance</RegisterType>\r\n` +
      `\t\t\t<IncludeHelpInContents>false</IncludeHelpInContents>\r\n` +
      `\t\t\t<DataLockControlMode>Managed</DataLockControlMode>\r\n` +
      `\t\t\t<FullTextSearch>DontUse</FullTextSearch>\r\n` +
      `\t\t\t<EnableTotalsSplitting>true</EnableTotalsSplitting>\r\n` +
      `\t\t\t<ListPresentation/>\r\n` +
      `\t\t\t<ExtendedListPresentation/>\r\n` +
      `\t\t\t<Explanation/>\r\n`;
  } else if (spec.category === 'Enums') {
    extraProps =
      `\t\t\t<UseStandardCommands>false</UseStandardCommands>\r\n` +
      `\t\t\t<QuickChoice>true</QuickChoice>\r\n` +
      `\t\t\t<ChoiceMode>BothWays</ChoiceMode>\r\n` +
      `\t\t\t<DefaultListForm/>\r\n` +
      `\t\t\t<DefaultChoiceForm/>\r\n` +
      `\t\t\t<ListPresentation/>\r\n` +
      `\t\t\t<ExtendedListPresentation/>\r\n` +
      `\t\t\t<Explanation/>\r\n` +
      `\t\t\t<ChoiceHistoryOnInput>Auto</ChoiceHistoryOnInput>\r\n`;
  } else if (spec.category === 'Constants') {
    extraProps =
      `\t\t\t<Type>\r\n` +
      `\t\t\t\t<v8:Type>xs:string</v8:Type>\r\n` +
      `\t\t\t\t<v8:StringQualifiers>\r\n` +
      `\t\t\t\t\t<v8:Length>50</v8:Length>\r\n` +
      `\t\t\t\t\t<v8:AllowedLength>Variable</v8:AllowedLength>\r\n` +
      `\t\t\t\t</v8:StringQualifiers>\r\n` +
      `\t\t\t</Type>\r\n` +
      `\t\t\t<UseStandardCommands>true</UseStandardCommands>\r\n` +
      `\t\t\t<DefaultForm/>\r\n` +
      `\t\t\t<Explanation/>\r\n` +
      `\t\t\t<DataLockControlMode>Managed</DataLockControlMode>\r\n`;
    childObjects = '';
  } else if (spec.category === 'DataProcessors' || spec.category === 'Reports') {
    extraProps =
      `\t\t\t<UseStandardCommands>true</UseStandardCommands>\r\n` +
      `\t\t\t<DefaultForm/>\r\n` +
      `\t\t\t<AuxiliaryForm/>\r\n` +
      `\t\t\t<IncludeHelpInContents>false</IncludeHelpInContents>\r\n` +
      `\t\t\t<ExtendedPresentation/>\r\n` +
      `\t\t\t<Explanation/>\r\n`;
  } else if (spec.category === 'Subsystems') {
    extraProps =
      `\t\t\t<IncludeHelpInContents>true</IncludeHelpInContents>\r\n` +
      `\t\t\t<IncludeInCommandInterface>true</IncludeInCommandInterface>\r\n` +
      `\t\t\t<UseOneCommand>false</UseOneCommand>\r\n` +
      `\t\t\t<Explanation/>\r\n` +
      `\t\t\t<Picture/>\r\n` +
      `\t\t\t<Content/>\r\n`;
  } else if (spec.category === 'CommonForms') {
    extraProps =
      `\t\t\t<FormType>Managed</FormType>\r\n` +
      `\t\t\t<IncludeHelpInContents>false</IncludeHelpInContents>\r\n` +
      `\t\t\t<UsePurposes>\r\n` +
      `\t\t\t\t<v8:Value xsi:type="app:ApplicationUsePurpose">PlatformApplication</v8:Value>\r\n` +
      `\t\t\t</UsePurposes>\r\n` +
      `\t\t\t<UseStandardCommands>true</UseStandardCommands>\r\n` +
      `\t\t\t<ExtendedPresentation/>\r\n` +
      `\t\t\t<Explanation/>\r\n`;
    childObjects = '';
  } else if (spec.category === 'CommonCommands') {
    extraProps =
      `\t\t\t<Group>ActionsPanelTools</Group>\r\n` +
      `\t\t\t<Representation>Auto</Representation>\r\n` +
      `\t\t\t<ToolTip/>\r\n` +
      `\t\t\t<Picture/>\r\n` +
      `\t\t\t<Shortcut/>\r\n` +
      `\t\t\t<IncludeHelpInContents>false</IncludeHelpInContents>\r\n` +
      `\t\t\t<CommandParameterType/>\r\n` +
      `\t\t\t<ParameterUseMode>Single</ParameterUseMode>\r\n` +
      `\t\t\t<ModifiesData>false</ModifiesData>\r\n`;
    childObjects = '';
  } else if (spec.category === 'HTTPServices') {
    extraProps =
      `\t\t\t<RootURL>${escXml(name)}</RootURL>\r\n` +
      `\t\t\t<ReuseSessions>DontUse</ReuseSessions>\r\n` +
      `\t\t\t<SessionMaxAge>20</SessionMaxAge>\r\n`;
  } else if (spec.category === 'WebServices') {
    extraProps =
      `\t\t\t<Namespace>http://example.org/${escXml(name)}</Namespace>\r\n` +
      `\t\t\t<XDTOPackages/>\r\n` +
      `\t\t\t<DescriptorFileName>${escXml(name)}.1cws</DescriptorFileName>\r\n` +
      `\t\t\t<ReuseSessions>DontUse</ReuseSessions>\r\n` +
      `\t\t\t<SessionMaxAge>20</SessionMaxAge>\r\n`;
  } else if (
    spec.category === 'SessionParameters' ||
    spec.category === 'DefinedTypes' ||
    spec.category === 'CommonAttributes'
  ) {
    extraProps =
      `\t\t\t<Type>\r\n` +
      `\t\t\t\t<v8:Type>xs:string</v8:Type>\r\n` +
      `\t\t\t\t<v8:StringQualifiers>\r\n` +
      `\t\t\t\t\t<v8:Length>50</v8:Length>\r\n` +
      `\t\t\t\t\t<v8:AllowedLength>Variable</v8:AllowedLength>\r\n` +
      `\t\t\t\t</v8:StringQualifiers>\r\n` +
      `\t\t\t</Type>\r\n`;
    childObjects = '';
  } else if (spec.category === 'Languages') {
    extraProps = `\t\t\t<LanguageCode>ru</LanguageCode>\r\n`;
    childObjects = '';
  } else if (
    spec.category === 'Roles' ||
    spec.category === 'EventSubscriptions' ||
    spec.category === 'ScheduledJobs' ||
    spec.category === 'FunctionalOptions' ||
    spec.category === 'FunctionalOptionsParameters' ||
    spec.category === 'CommandGroups' ||
    spec.category === 'CommonTemplates' ||
    spec.category === 'CommonPictures' ||
    spec.category === 'XDTOPackages' ||
    spec.category === 'WSReferences' ||
    spec.category === 'WebSocketClients' ||
    spec.category === 'PaletteColors' ||
    spec.category === 'StyleItems' ||
    spec.category === 'Styles'
  ) {
    childObjects = '';
  }

  return (
    `${MD_XML_HEADER}\r\n` +
    `<MetaDataObject ${MD_ROOT_ATTRS}>\r\n` +
    `\t<${spec.xmlTag} uuid="${uuid}">\r\n` +
    internalInfo +
    `\t\t<Properties>\r\n` +
    `\t\t\t<Name>${escXml(name)}</Name>\r\n` +
    `${ruXmlTag('Synonym', synonym)}\r\n` +
    `\t\t\t<Comment/>\r\n` +
    extraProps +
    `\t\t</Properties>\r\n` +
    (childObjects ? `${childObjects}\r\n` : '') +
    `\t</${spec.xmlTag}>\r\n` +
    `</MetaDataObject>\r\n`
  );
}

async function updateConfigurationChildObjects(
  sourceSetAbsPath: string,
  xmlTag: string,
  action: { type: 'add'; name: string } | { type: 'rename'; oldName: string; newName: string } | { type: 'remove'; name: string }
): Promise<void> {
  const cfgPath = path.join(sourceSetAbsPath, 'Configuration.xml');
  if (!fs.existsSync(cfgPath)) return;
  const raw = await fsp.readFile(cfgPath, 'utf8');
  const parser = makeOrderedParser();
  const builder = makeOrderedBuilder();
  const ast = parser.parse(raw) as OrdNode[];
  const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
  if (!mdo) return;
  const cfgNode = chOf(mdo, 'MetaDataObject').find((n) => tagOf(n) === 'Configuration');
  if (!cfgNode) return;
  let coNode = findCh(chOf(cfgNode, 'Configuration'), 'ChildObjects');
  if (!coNode) {
    coNode = { ChildObjects: [] };
    chOf(cfgNode, 'Configuration').push(coNode);
  }
  const items = chOf(coNode, 'ChildObjects');

  if (action.type === 'add') {
    const exists = items.some((c) => tagOf(c) === xmlTag && chOf(c, xmlTag)[0]?.['#text'] === action.name);
    if (!exists) {
      // Insert right after the last item of the same xmlTag if present, else append
      let insertIdx = items.length;
      for (let i = items.length - 1; i >= 0; i--) {
        if (tagOf(items[i]) === xmlTag) {
          insertIdx = i + 1;
          break;
        }
      }
      items.splice(insertIdx, 0, { [xmlTag]: [{ '#text': action.name }] });
    }
  } else if (action.type === 'rename') {
    for (const c of items) {
      if (tagOf(c) === xmlTag && chOf(c, xmlTag)[0]?.['#text'] === action.oldName) {
        c[xmlTag] = [{ '#text': action.newName }];
      }
    }
  } else if (action.type === 'remove') {
    for (let i = items.length - 1; i >= 0; i--) {
      if (tagOf(items[i]) === xmlTag && chOf(items[i], xmlTag)[0]?.['#text'] === action.name) {
        items.splice(i, 1);
      }
    }
  }

  let out = builder.build(ast);
  if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
  await fsp.writeFile(cfgPath, out, 'utf8');
}

function parseAttrFromParsedObj(
  node: Record<string, unknown>,
  objectXmlPath: string,
  isLocked: boolean,
  tabularSectionName?: string
): MetadataAttributeProps {
  const props = (node.Properties ?? {}) as Record<string, unknown>;
  const typeObj = (props.Type ?? {}) as Record<string, unknown>;
  const rawTypes = asArray(typeObj['v8:Type']).map((t) =>
    typeof t === 'string' ? t : String((t as Record<string, unknown>)['#text'] ?? '')
  ).filter(Boolean);
  const strQ = (typeObj['v8:StringQualifiers'] ?? {}) as Record<string, unknown>;
  const numQ = (typeObj['v8:NumberQualifiers'] ?? {}) as Record<string, unknown>;
  const dateQ = (typeObj['v8:DateQualifiers'] ?? {}) as Record<string, unknown>;

  const strLen = strQ['v8:Length'] !== undefined ? String(strQ['v8:Length']) : undefined;
  const allowedLen = strQ['v8:AllowedLength'] ? String(strQ['v8:AllowedLength']) as 'Variable' | 'Fixed' : 'Variable';
  const numDigits = numQ['v8:Digits'] !== undefined ? String(numQ['v8:Digits']) : undefined;
  const numFrac = numQ['v8:FractionDigits'] !== undefined ? String(numQ['v8:FractionDigits']) : undefined;
  const numSign = numQ['v8:AllowedSign'] ? String(numQ['v8:AllowedSign']) : 'Any';
  const dateFractions = dateQ['v8:DateFractions'] ? String(dateQ['v8:DateFractions']) as 'Date' | 'Time' | 'DateTime' : 'DateTime';

  const typeText = format1CType(rawTypes, strLen, numDigits, numFrac);

  return {
    objectXmlPath,
    tabularSectionName,
    uuid: String(node['@_uuid'] ?? ''),
    name: String(props.Name ?? ''),
    synonym: getRuText(props.Synonym),
    comment: String(props.Comment ?? ''),
    objectBelonging: String(props.ObjectBelonging ?? ''),
    extendedConfigurationObject: String(props.ExtendedConfigurationObject ?? ''),
    typeText,
    rawTypes,
    stringLength: strLen ?? '10',
    allowedLength: allowedLen,
    unlimitedLength: strLen === '0',
    numberDigits: numDigits ?? '10',
    numberFraction: numFrac ?? '0',
    numberNonNegative: numSign === 'Nonnegative',
    dateFractions,
    use: String(props.Use ?? 'ForItem'),
    fullTextSearch: String(props.FullTextSearch ?? 'Use'),
    mask: String(props.Mask ?? ''),
    extendedEdit: String(props.ExtendedEdit ?? 'false') === 'true',
    toolTip: getRuText(props.ToolTip),
    format: getRuText(props.Format) || String(typeof props.Format === 'string' ? props.Format : ''),
    editFormat: getRuText(props.EditFormat) || String(typeof props.EditFormat === 'string' ? props.EditFormat : ''),
    multiLine: String(props.MultiLine ?? 'false') === 'true',
    passwordMode: String(props.PasswordMode ?? 'false') === 'true',
    fillChecking: String(props.FillChecking ?? 'DontCheck'),
    indexing: String(props.Indexing ?? 'DontIndex'),
    isLocked,
  };
}

async function scanSubsystemsForObject(
  sourceSetAbsPath: string,
  mdRef: string
): Promise<MetadataSubsystemEntry[]> {
  const subsDir = path.join(sourceSetAbsPath, 'Subsystems');
  if (!fs.existsSync(subsDir)) return [];
  const entries = await fsp.readdir(subsDir, { withFileTypes: true });
  const parser = makeObjectParser();
  const result: MetadataSubsystemEntry[] = [];

  for (const ent of entries) {
    if (!ent.isFile() || !ent.name.toLowerCase().endsWith('.xml')) continue;
    const xmlPath = path.join(subsDir, ent.name);
    try {
      const raw = await fsp.readFile(xmlPath, 'utf8');
      const parsed = parser.parse(raw) as Record<string, unknown>;
      const mdo = (parsed.MetaDataObject ?? {}) as Record<string, unknown>;
      const sub = (mdo.Subsystem ?? {}) as Record<string, unknown>;
      const props = (sub.Properties ?? {}) as Record<string, unknown>;
      const name = String(props.Name ?? path.basename(ent.name, '.xml'));
      const synonym = getRuText(props.Synonym) || name;
      const content = (props.Content ?? {}) as Record<string, unknown>;
      const items = asArray(content['xr:Item']).map((it) =>
        typeof it === 'string' ? it : String((it as Record<string, unknown>)['#text'] ?? '')
      );
      result.push({
        name,
        synonym,
        xmlPath,
        included: items.includes(mdRef),
      });
    } catch {
      // skip malformed subsystem xml
    }
  }

  return result.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

async function updateSubsystemMembership(
  subXmlPath: string,
  mdRef: string,
  include: boolean
): Promise<void> {
  if (!fs.existsSync(subXmlPath)) return;
  const raw = await fsp.readFile(subXmlPath, 'utf8');
  const parser = makeOrderedParser();
  const builder = makeOrderedBuilder();
  const ast = parser.parse(raw) as OrdNode[];
  const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
  if (!mdo) return;
  const sub = chOf(mdo, 'MetaDataObject').find((n) => tagOf(n) === 'Subsystem');
  if (!sub) return;
  const props = findCh(chOf(sub, 'Subsystem'), 'Properties');
  if (!props) return;
  const propsCh = chOf(props, 'Properties');
  let content = findCh(propsCh, 'Content');
  if (!content) {
    content = { Content: [] };
    propsCh.push(content);
  }
  const items = chOf(content, 'Content');
  const idx = items.findIndex((c) => tagOf(c) === 'xr:Item' && chOf(c, 'xr:Item')[0]?.['#text'] === mdRef);
  if (include && idx === -1) {
    items.push({
      'xr:Item': [{ '#text': mdRef }],
      ':@': { '@_xsi:type': 'xr:MDObjectRef' },
    });
  } else if (!include && idx !== -1) {
    items.splice(idx, 1);
  } else {
    return;
  }

  let out = builder.build(ast);
  if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
  await fsp.writeFile(subXmlPath, out, 'utf8');
}

export async function createMetadataObject(
  sourceSet: SourceSetInfo,
  category: MetadataCategoryKey,
  customName?: string
): Promise<{ obj: IndexedObject; model: MetadataObjectModel }> {
  const spec = CATEGORY_SPECS[category];
  if (!spec) {
    throw new Error(`Создание объектов для категории «${category}» пока не поддерживается.`);
  }

  const catDir = path.join(sourceSet.absPath, category);
  await fsp.mkdir(catDir, { recursive: true });

  let name = (customName ?? '').trim();
  if (!name) {
    const prefix = sourceSet.type === 'EXTENSION' ? await readExtensionPrefix(sourceSet.absPath) : '';
    let idx = 1;
    while (fs.existsSync(path.join(catDir, `${prefix}${spec.defaultBaseName}${idx}.xml`))) {
      idx += 1;
    }
    name = `${prefix}${spec.defaultBaseName}${idx}`;
  }

  if (!/^[А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*$/.test(name)) {
    throw new Error(`Недопустимое имя объекта «${name}». Используйте только буквы, цифры и подчёркивание.`);
  }

  const xmlPath = path.join(catDir, `${name}.xml`);
  if (fs.existsSync(xmlPath)) {
    throw new Error(`Объект «${name}» уже существует.`);
  }

  const synonym = humanizeSynonym(name);
  const xmlContent = buildNewObjectXml(spec, name, synonym);
  await fsp.writeFile(xmlPath, xmlContent, 'utf8');

  const dirPath = path.join(catDir, name);
  if (category === 'CommonModules') {
    const extDir = path.join(dirPath, 'Ext');
    await fsp.mkdir(extDir, { recursive: true });
    const bslPath = path.join(extDir, 'Module.bsl');
    const bslStub =
      `#Область ПрограммныйИнтерфейс\r\n\r\n#КонецОбласти\r\n\r\n` +
      `#Область СлужебныеПроцедурыИФункции\r\n\r\n#КонецОбласти\r\n`;
    await fsp.writeFile(bslPath, UTF8_BOM + bslStub, 'utf8');
  } else if (category === 'CommonForms') {
    const formDir = path.join(dirPath, 'Ext', 'Form');
    await fsp.mkdir(formDir, { recursive: true });
    await fsp.writeFile(
      path.join(dirPath, 'Ext', 'Form.xml'),
      UTF8_BOM +
        `${MD_XML_HEADER}\r\n<Form xmlns="http://v8.1c.ru/8.3/xcf/logform" version="2.18">\r\n\t<AutoCommandBar name="ФормаКоманднаяПанель" id="-1"/>\r\n\t<ChildItems/>\r\n\t<Attributes/>\r\n</Form>\r\n`,
      'utf8'
    );
    await fsp.writeFile(
      path.join(formDir, 'Module.bsl'),
      UTF8_BOM + `#Область ОбработчикиСобытийФормы\r\n\r\n#КонецОбласти\r\n`,
      'utf8'
    );
  } else if (category === 'CommonCommands') {
    const extDir = path.join(dirPath, 'Ext');
    await fsp.mkdir(extDir, { recursive: true });
    await fsp.writeFile(
      path.join(extDir, 'CommandModule.bsl'),
      UTF8_BOM +
        `#Область ОбработчикиСобытий\r\n\r\n&НаКлиенте\r\nПроцедура ОбработкаКоманды(ПараметрКоманды, ПараметрыВыполненияКоманды)\r\n\t\r\nКонецПроцедуры\r\n\r\n#КонецОбласти\r\n`,
      'utf8'
    );
  } else if (category === 'Roles') {
    const extDir = path.join(dirPath, 'Ext');
    await fsp.mkdir(extDir, { recursive: true });
    await fsp.writeFile(
      path.join(extDir, 'Rights.xml'),
      UTF8_BOM +
        `${MD_XML_HEADER}\r\n<Rights xmlns="http://v8.1c.ru/8.2/roles" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="Rights" version="2.18">\r\n\t<setForNewObjects>false</setForNewObjects>\r\n\t<setForAttributesByDefault>true</setForAttributesByDefault>\r\n\t<independentRightsOfChildObjects>false</independentRightsOfChildObjects>\r\n</Rights>\r\n`,
      'utf8'
    );
  } else if (category === 'HTTPServices' || category === 'WebServices') {
    const extDir = path.join(dirPath, 'Ext');
    await fsp.mkdir(extDir, { recursive: true });
    await fsp.writeFile(
      path.join(extDir, 'Module.bsl'),
      UTF8_BOM + `#Область СлужебныеПроцедурыИФункции\r\n\r\n#КонецОбласти\r\n`,
      'utf8'
    );
  }

  await updateConfigurationChildObjects(sourceSet.absPath, spec.xmlTag, { type: 'add', name });

  const obj: IndexedObject = {
    id: `${sourceSet.name}::${category}::${name}`,
    sourceSetName: sourceSet.name,
    category,
    categoryLabel: spec.ruPlural,
    name,
    synonym,
    xmlPath,
    dirPath,
    isLocked: sourceSet.isSupportLocked,
  };

  const model = await loadMetadataObjectModel(obj, sourceSet);
  return { obj, model };
}

export async function loadMetadataObjectModel(
  obj: IndexedObject,
  sourceSet: SourceSetInfo
): Promise<MetadataObjectModel> {
  const spec = CATEGORY_SPECS[obj.category];
  const raw = await fsp.readFile(obj.xmlPath, 'utf8');
  const parser = makeObjectParser();
  const parsed = parser.parse(raw) as Record<string, unknown>;
  const mdo = (parsed.MetaDataObject ?? {}) as Record<string, unknown>;
  const xmlTag =
    spec?.xmlTag ??
    Object.keys(mdo).find((k) => !k.startsWith('@_') && k !== 'InternalInfo') ??
    'Catalog';
  const node = (mdo[xmlTag] ?? {}) as Record<string, unknown>;
  const props = (node.Properties ?? {}) as Record<string, unknown>;
  const co = (node.ChildObjects ?? {}) as Record<string, unknown>;

  const name = String(props.Name ?? obj.name);
  const attributes = asArray(co.Attribute).map((a) =>
    parseAttrFromParsedObj(a as Record<string, unknown>, obj.xmlPath, obj.isLocked)
  );
  const dimensions = asArray(co.Dimension).map((a) =>
    parseAttrFromParsedObj(a as Record<string, unknown>, obj.xmlPath, obj.isLocked)
  );
  const resources = asArray(co.Resource).map((a) =>
    parseAttrFromParsedObj(a as Record<string, unknown>, obj.xmlPath, obj.isLocked)
  );

  const tabularSections: MetadataTabularSectionProps[] = asArray(co.TabularSection).map((ts) => {
    const tso = ts as Record<string, unknown>;
    const tsProps = (tso.Properties ?? {}) as Record<string, unknown>;
    const tsCo = (tso.ChildObjects ?? {}) as Record<string, unknown>;
    const tsName = String(tsProps.Name ?? '');
    return {
      objectXmlPath: obj.xmlPath,
      uuid: String(tso['@_uuid'] ?? ''),
      name: tsName,
      synonym: getRuText(tsProps.Synonym),
      comment: String(tsProps.Comment ?? ''),
      toolTip: getRuText(tsProps.ToolTip),
      fillChecking: String(tsProps.FillChecking ?? 'DontCheck'),
      use: String(tsProps.Use ?? 'ForItem'),
      isLocked: obj.isLocked,
      attributes: asArray(tsCo.Attribute).map((a) =>
        parseAttrFromParsedObj(a as Record<string, unknown>, obj.xmlPath, obj.isLocked, tsName)
      ),
    };
  });

  const enumValues = asArray(co.EnumValue).map((ev) => {
    const evo = ev as Record<string, unknown>;
    const ep = (evo.Properties ?? {}) as Record<string, unknown>;
    return {
      uuid: String(evo['@_uuid'] ?? ''),
      name: String(ep.Name ?? ''),
      synonym: getRuText(ep.Synonym),
      comment: String(ep.Comment ?? ''),
    };
  });

  const formNames = asArray(co.Form).map((f) =>
    typeof f === 'string' ? f : String((f as Record<string, unknown>)['#text'] ?? '')
  ).filter(Boolean);

  const forms = formNames.map((fn) => ({
    name: fn,
    synonym: fn,
    formXmlPath: path.join(obj.dirPath, 'Forms', fn, 'Ext', 'Form.xml'),
    modulePath: path.join(obj.dirPath, 'Forms', fn, 'Ext', 'Form', 'Module.bsl'),
  }));

  const modules = (spec?.modules ?? []).map((m) => {
    const fp = path.join(obj.dirPath, 'Ext', m.fileName);
    return {
      label: m.label,
      kind: m.kind,
      filePath: fp,
      exists: fs.existsSync(fp),
    };
  });

  const mdRef = `${xmlTag}.${name}`;
  const subsystems = await scanSubsystemsForObject(sourceSet.absPath, mdRef);

  const readXrItems = (nodeVal: unknown): string[] => {
    if (!nodeVal || typeof nodeVal !== 'object') return [];
    const o = nodeVal as Record<string, unknown>;
    return asArray(o['xr:Item'] ?? o['Item'])
      .map((it) => (typeof it === 'string' ? it : String((it as Record<string, unknown>)?.['#text'] ?? '')))
      .filter(Boolean);
  };

  const readV8Types = (nodeVal: unknown): {
    types: string[];
    strLen: string;
    numDigits: string;
    numFrac: string;
    dateFractions: 'Date' | 'Time' | 'DateTime';
  } => {
    const tObj = (nodeVal ?? {}) as Record<string, unknown>;
    const types = asArray(tObj['v8:Type']).map((t) =>
      typeof t === 'string' ? t : String((t as Record<string, unknown>)['#text'] ?? '')
    ).filter(Boolean);
    const strQ = (tObj['v8:StringQualifiers'] ?? {}) as Record<string, unknown>;
    const numQ = (tObj['v8:NumberQualifiers'] ?? {}) as Record<string, unknown>;
    const dateQ = (tObj['v8:DateQualifiers'] ?? {}) as Record<string, unknown>;
    return {
      types,
      strLen: strQ['v8:Length'] !== undefined ? String(strQ['v8:Length']) : '50',
      numDigits: numQ['v8:Digits'] !== undefined ? String(numQ['v8:Digits']) : '10',
      numFrac: numQ['v8:FractionDigits'] !== undefined ? String(numQ['v8:FractionDigits']) : '0',
      dateFractions: (String(dateQ['v8:DateFractions'] ?? 'DateTime') as 'Date' | 'Time' | 'DateTime'),
    };
  };

  const valTypeInfo = readV8Types(props.Type);
  const srcTypeInfo = readV8Types(props.Source);

  const urlTemplates: HttpUrlTemplateInfo[] = asArray(co.URLTemplate).map((ut) => {
    const uo = ut as Record<string, unknown>;
    const up = (uo.Properties ?? {}) as Record<string, unknown>;
    const uco = (uo.ChildObjects ?? {}) as Record<string, unknown>;
    return {
      uuid: String(uo['@_uuid'] ?? ''),
      name: String(up.Name ?? ''),
      synonym: getRuText(up.Synonym),
      comment: String(up.Comment ?? ''),
      template: String(up.Template ?? ''),
      methods: asArray(uco.Method).map((m) => {
        const mo = m as Record<string, unknown>;
        const mp = (mo.Properties ?? {}) as Record<string, unknown>;
        return {
          uuid: String(mo['@_uuid'] ?? ''),
          name: String(mp.Name ?? ''),
          synonym: getRuText(mp.Synonym),
          comment: String(mp.Comment ?? ''),
          httpMethod: String(mp.HTTPMethod ?? 'GET'),
          handler: String(mp.Handler ?? ''),
        };
      }),
    };
  });

  const wsOperations: WebServiceOperationInfo[] = asArray(co.Operation).map((op) => {
    const oo = op as Record<string, unknown>;
    const opP = (oo.Properties ?? {}) as Record<string, unknown>;
    const opCo = (oo.ChildObjects ?? {}) as Record<string, unknown>;
    return {
      uuid: String(oo['@_uuid'] ?? ''),
      name: String(opP.Name ?? ''),
      synonym: getRuText(opP.Synonym),
      comment: String(opP.Comment ?? ''),
      returnType: String(opP.XDTOReturningValueType ?? 'xs:string'),
      nillable: String(opP.Nillable ?? 'false') === 'true',
      transactioned: String(opP.Transactioned ?? 'false') === 'true',
      procedureName: String(opP.ProcedureName ?? ''),
      parameters: asArray(opCo.Parameter).map((p) => {
        const po = p as Record<string, unknown>;
        const pp = (po.Properties ?? {}) as Record<string, unknown>;
        return {
          uuid: String(po['@_uuid'] ?? ''),
          name: String(pp.Name ?? ''),
          synonym: getRuText(pp.Synonym),
          comment: String(pp.Comment ?? ''),
          valueType: String(pp.XDTOValueType ?? 'xs:string'),
          nillable: String(pp.Nillable ?? 'false') === 'true',
          direction: String(pp.TransferDirection ?? 'In'),
        };
      }),
    };
  });

  const integrationChannels: IntegrationChannelInfo[] = asArray(co.IntegrationServiceChannel).map((ch) => {
    const cho = ch as Record<string, unknown>;
    const chp = (cho.Properties ?? {}) as Record<string, unknown>;
    return {
      uuid: String(cho['@_uuid'] ?? ''),
      name: String(chp.Name ?? ''),
      synonym: getRuText(chp.Synonym),
      comment: String(chp.Comment ?? ''),
      externalChannelName: String(chp.ExternalIntegrationServiceChannelName ?? ''),
      direction: String(chp.MessageDirection ?? 'Receive'),
      receiveHandler: String(chp.ReceiveMessageProcessing ?? ''),
      transactioned: String(chp.Transactioned ?? 'false') === 'true',
    };
  });

  const journalColumns: JournalColumnInfo[] = asArray(co.Column).map((col) => {
    const colo = col as Record<string, unknown>;
    const colp = (colo.Properties ?? {}) as Record<string, unknown>;
    return {
      uuid: String(colo['@_uuid'] ?? ''),
      name: String(colp.Name ?? ''),
      synonym: getRuText(colp.Synonym),
      comment: String(colp.Comment ?? ''),
      references: readXrItems(colp.References),
    };
  });

  const parseFlags = (arr: unknown[]): AccountingFlagInfo[] =>
    arr.map((f) => {
      const fo = f as Record<string, unknown>;
      const fp = (fo.Properties ?? {}) as Record<string, unknown>;
      return {
        uuid: String(fo['@_uuid'] ?? ''),
        name: String(fp.Name ?? ''),
        synonym: getRuText(fp.Synonym),
        comment: String(fp.Comment ?? ''),
      };
    });

  const accountingFlags = parseFlags(asArray(co.AccountingFlag));
  const extDimensionAccountingFlags = parseFlags(asArray(co.ExtDimensionAccountingFlag));
  const addressingAttributes = asArray(co.AddressingAttribute).map((a) =>
    parseAttrFromParsedObj(a as Record<string, unknown>, obj.xmlPath, obj.isLocked)
  );
  const childSubsystems = asArray(co.Subsystem)
    .map((s) => (typeof s === 'string' ? s : String((s as Record<string, unknown>)['#text'] ?? '')))
    .filter(Boolean);

  return {
    sourceSetAbsPath: sourceSet.absPath,
    sourceSetName: sourceSet.name,
    isExtension: sourceSet.type === 'EXTENSION',
    category: obj.category,
    xmlTag,
    xmlPath: obj.xmlPath,
    dirPath: obj.dirPath,
    uuid: String(node['@_uuid'] ?? ''),
    name,
    synonym: getRuText(props.Synonym),
    comment: String(props.Comment ?? ''),
    objectPresentation: getRuText(props.ObjectPresentation) || getRuText(props.RecordPresentation),
    extendedObjectPresentation:
      getRuText(props.ExtendedObjectPresentation) || getRuText(props.ExtendedRecordPresentation),
    listPresentation: getRuText(props.ListPresentation),
    extendedListPresentation: getRuText(props.ExtendedListPresentation),
    explanation: getRuText(props.Explanation),
    hierarchical: String(props.Hierarchical ?? 'false') === 'true',
    hierarchyType:
      (String(props.HierarchyType ?? 'HierarchyFoldersAndItems') as
        | 'HierarchyFoldersAndItems'
        | 'HierarchyOfItems'),
    foldersOnTop: String(props.FoldersOnTop ?? 'true') === 'true',
    codeLength: props.CodeLength !== undefined ? Number(props.CodeLength) : 9,
    descriptionLength: props.DescriptionLength !== undefined ? Number(props.DescriptionLength) : 25,
    codeType: (String(props.CodeType ?? 'String') as 'String' | 'Number'),
    numberLength: props.NumberLength !== undefined ? Number(props.NumberLength) : 9,
    numberType: (String(props.NumberType ?? 'String') as 'String' | 'Number'),
    numberPeriodicity: (String(props.NumberPeriodicity ?? 'Nonperiodical') as MetadataObjectModel['numberPeriodicity']),
    posting: (String(props.Posting ?? 'Allow') as 'Allow' | 'Deny'),
    realTimePosting: (String(props.RealTimePosting ?? 'Allow') as 'Allow' | 'Deny'),
    registerRecordsDeletion: (String(props.RegisterRecordsDeletion ?? 'AutoDeleteOnUnpost') as MetadataObjectModel['registerRecordsDeletion']),
    registerRecordsWritingOnPost: (String(props.RegisterRecordsWritingOnPost ?? 'WriteModified') as MetadataObjectModel['registerRecordsWritingOnPost']),
    registerRecords: readXrItems(props.RegisterRecords),
    postInPrivilegedMode: String(props.PostInPrivilegedMode ?? 'true') === 'true',
    unpostInPrivilegedMode: String(props.UnpostInPrivilegedMode ?? 'true') === 'true',
    periodicity: (String(props.InformationRegisterPeriodicity ?? 'Nonperiodical') as MetadataObjectModel['periodicity']),
    writeMode: (String(props.WriteMode ?? 'Independent') as 'Independent' | 'RecorderSubordinate'),
    registerType: (String(props.RegisterType ?? 'Balance') as 'Balance' | 'Turnovers'),
    enableTotalsSplitting: String(props.EnableTotalsSplitting ?? 'true') === 'true',
    global: String(props.Global ?? 'false') === 'true',
    clientManagedApplication: String(props.ClientManagedApplication ?? 'false') === 'true',
    server: String(props.Server ?? 'true') === 'true',
    serverCall: String(props.ServerCall ?? 'false') === 'true',
    privileged: String(props.Privileged ?? 'false') === 'true',
    externalConnection: String(props.ExternalConnection ?? 'false') === 'true',
    clientOrdinaryApplication: String(props.ClientOrdinaryApplication ?? 'false') === 'true',
    returnValuesReuse: (String(props.ReturnValuesReuse ?? 'DontUse') as MetadataObjectModel['returnValuesReuse']),
    // HTTP Service
    rootURL: String(props.RootURL ?? ''),
    reuseSessions: (String(props.ReuseSessions ?? 'DontUse') as MetadataObjectModel['reuseSessions']),
    sessionMaxAge: props.SessionMaxAge !== undefined ? Number(props.SessionMaxAge) : 20,
    urlTemplates,
    // Web Service / XDTO / WSReference
    namespace: String(props.Namespace ?? ''),
    descriptorFileName: String(props.DescriptorFileName ?? ''),
    wsOperations,
    locationURL: String(props.LocationURL ?? ''),
    // Integration Service
    externalIntegrationServiceAddress: String(props.ExternalIntegrationServiceAddress ?? ''),
    integrationChannels,
    // Event Subscription
    eventSourceTypes: srcTypeInfo.types,
    eventName: String(props.Event ?? 'BeforeWrite'),
    eventHandler: String(props.Handler ?? ''),
    // Scheduled Job
    methodName: String(props.MethodName ?? ''),
    jobDescription: String(props.Description ?? ''),
    jobKey: String(props.Key ?? ''),
    jobUse: String(props.Use ?? 'false') === 'true',
    jobPredefined: String(props.Predefined ?? 'false') === 'true',
    restartCountOnFailure: props.RestartCountOnFailure !== undefined ? Number(props.RestartCountOnFailure) : 3,
    restartIntervalOnFailure: props.RestartIntervalOnFailure !== undefined ? Number(props.RestartIntervalOnFailure) : 10,
    // Subsystem
    includeInCommandInterface: String(props.IncludeInCommandInterface ?? 'true') === 'true',
    useOneCommand: String(props.UseOneCommand ?? 'false') === 'true',
    includeHelpInContents: String(props.IncludeHelpInContents ?? 'true') === 'true',
    subsystemContent: readXrItems(props.Content),
    childSubsystems,
    // CommonCommand / CommandGroup
    commandGroup: String(props.Group ?? 'ActionsPanelTools'),
    representation: String(props.Representation ?? 'Auto'),
    toolTip: getRuText(props.ToolTip),
    shortcut: String(props.Shortcut ?? ''),
    parameterUseMode: String(props.ParameterUseMode ?? 'Single'),
    modifiesData: String(props.ModifiesData ?? 'false') === 'true',
    commandCategory: String(props.Category ?? 'ActionsPanel'),
    // FunctionalOption / Parameter
    foLocation: String(props.Location ?? ''),
    foPrivilegedGetMode: String(props.PrivilegedGetMode ?? 'true') === 'true',
    foContent: readXrItems(props.Content),
    fopUse: readXrItems(props.Use),
    // Typed objects
    valueTypes: valTypeInfo.types,
    valueStringLength: valTypeInfo.strLen,
    valueNumberDigits: valTypeInfo.numDigits,
    valueNumberFraction: valTypeInfo.numFrac,
    valueDateFractions: valTypeInfo.dateFractions,
    autoUse: String(props.AutoUse ?? 'DontUse'),
    dataSeparation: String(props.DataSeparation ?? 'DontUse'),
    separatedDataUse: String(props.SeparatedDataUse ?? 'Independently'),
    indexing: String(props.Indexing ?? 'DontIndex'),
    fullTextSearch: String(props.FullTextSearch ?? 'Use'),
    filterContent: readXrItems(props.Content),
    // Document Journal
    registeredDocuments: readXrItems(props.RegisteredDocuments),
    journalColumns,
    // Exchange Plan
    distributedInfoBase: String(props.DistributedInfoBase ?? 'false') === 'true',
    includeConfigurationExtensions: String(props.IncludeConfigurationExtensions ?? 'false') === 'true',
    // Chart of Accounts & Accounting Register
    extDimensionTypes: String(props.ExtDimensionTypes ?? ''),
    maxExtDimensionCount: props.MaxExtDimensionCount !== undefined ? Number(props.MaxExtDimensionCount) : 3,
    codeMask: String(props.CodeMask ?? ''),
    autoOrderByCode: String(props.AutoOrderByCode ?? 'true') === 'true',
    orderLength: props.OrderLength !== undefined ? Number(props.OrderLength) : 5,
    accountingFlags,
    extDimensionAccountingFlags,
    chartOfAccounts: String(props.ChartOfAccounts ?? ''),
    correspondence: String(props.Correspondence ?? 'true') === 'true',
    periodAdjustmentLength: props.PeriodAdjustmentLength !== undefined ? Number(props.PeriodAdjustmentLength) : 0,
    // Chart of Calculation Types & Calculation Register
    dependenceOnCalculationTypes: String(props.DependenceOnCalculationTypes ?? 'DontUse'),
    actionPeriodUse: String(props.ActionPeriodUse ?? 'false') === 'true',
    chartOfCalculationTypes: String(props.ChartOfCalculationTypes ?? ''),
    calcPeriodicity: String(props.Periodicity ?? 'Month'),
    actionPeriod: String(props.ActionPeriod ?? 'true') === 'true',
    basePeriod: String(props.BasePeriod ?? 'true') === 'true',
    schedule: String(props.Schedule ?? ''),
    // BusinessProcess & Task
    bpTask: String(props.Task ?? ''),
    createTaskInPrivilegedMode: String(props.CreateTaskInPrivilegedMode ?? 'false') === 'true',
    taskAddressing: String(props.Addressing ?? ''),
    mainAddressingAttribute: String(props.MainAddressingAttribute ?? ''),
    currentPerformer: String(props.CurrentPerformer ?? ''),
    addressingAttributes,
    // Misc
    templateType: String(props.TemplateType ?? 'SpreadsheetDocument'),
    availabilityForChoice: String(props.AvailabilityForChoice ?? 'true') === 'true',
    availabilityForAppearance: String(props.AvailabilityForAppearance ?? 'true') === 'true',
    formType: String(props.FormType ?? 'Managed'),
    useStandardCommands: String(props.UseStandardCommands ?? 'true') === 'true',
    styleItemType: String(props.Type ?? 'Color'),
    styleItemValue: typeof props.Value === 'string' ? props.Value : String((props.Value as Record<string, unknown>)?.['#text'] ?? ''),
    languageCode: String(props.LanguageCode ?? 'ru'),
    botPredefined: String(props.Predefined ?? 'false') === 'true',
    rawProps: (() => {
      const out: Record<string, string | boolean | string[]> = {};
      const RU_TAGS = new Set([
        'Synonym',
        'ObjectPresentation',
        'ExtendedObjectPresentation',
        'ListPresentation',
        'ExtendedListPresentation',
        'RecordPresentation',
        'ExtendedRecordPresentation',
        'ExtendedPresentation',
        'Explanation',
        'ToolTip',
      ]);
      const XR_LIST_TAGS = new Set([
        'InputByString',
        'BasedOn',
        'Owners',
        'RegisterRecords',
        'DataLockFields',
        'RegisteredDocuments',
        'Content',
        'Use',
        'BaseCalculationTypes',
      ]);
      for (const [k, v] of Object.entries(props)) {
        if (k.startsWith('@_') || k === 'StandardAttributes' || k === 'Characteristics' || k === 'StandardTabularSections' || k === 'Type' || k === 'Source' || k === 'Picture' || k === 'UsePurposes' || k === 'XDTOPackages') {
          continue;
        }
        if (RU_TAGS.has(k)) {
          out[k] = getRuText(v);
        } else if (XR_LIST_TAGS.has(k)) {
          out[k] = readXrItems(v);
        } else if (v === 'true' || v === true) {
          out[k] = true;
        } else if (v === 'false' || v === false) {
          out[k] = false;
        } else if (typeof v === 'string' || typeof v === 'number') {
          out[k] = String(v);
        } else if (v === null || v === undefined || v === '') {
          out[k] = '';
        }
      }
      return out;
    })(),
    subsystems,
    attributes,
    dimensions,
    resources,
    tabularSections,
    enumValues,
    forms,
    modules,
    isLocked: obj.isLocked,
  };
}

export async function saveMetadataObjectModel(
  model: MetadataObjectModel
): Promise<{ renamed: boolean; newXmlPath: string; newDirPath: string }> {
  const newName = model.name.trim();
  if (!/^[А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*$/.test(newName)) {
    throw new Error(`Недопустимое имя объекта «${newName}».`);
  }

  const raw = await fsp.readFile(model.xmlPath, 'utf8');
  const parser = makeOrderedParser();
  const builder = makeOrderedBuilder();
  const ast = parser.parse(raw) as OrdNode[];
  const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
  if (!mdo) throw new Error('Некорректный XML объекта метаданных');
  const objNode = chOf(mdo, 'MetaDataObject').find((n) => tagOf(n) === model.xmlTag);
  if (!objNode) throw new Error(`Не найден узел ${model.xmlTag}`);
  const objCh = chOf(objNode, model.xmlTag);
  const propsNode = findCh(objCh, 'Properties');
  if (!propsNode) throw new Error('Не найден узел Properties');
  const propsCh = chOf(propsNode, 'Properties');

  const oldNameNode = findCh(propsCh, 'Name');
  const oldName = oldNameNode ? String(chOf(oldNameNode, 'Name')[0]?.['#text'] ?? '') : path.basename(model.xmlPath, '.xml');

  const setSimple = (tag: string, val: string) => {
    const existing = findCh(propsCh, tag);
    if (existing) {
      existing[tag] = val ? [{ '#text': val }] : [];
    } else if (val) {
      propsCh.push({ [tag]: [{ '#text': val }] });
    }
  };
  const setRu = (tag: string, val: string) => {
    const existing = findCh(propsCh, tag);
    const nodeVal: OrdNode[] = val
      ? [{ 'v8:item': [{ 'v8:lang': [{ '#text': 'ru' }] }, { 'v8:content': [{ '#text': val }] }] }]
      : [];
    if (existing) existing[tag] = nodeVal;
    else if (val) propsCh.push({ [tag]: nodeVal });
  };

  const setXrItems = (tag: string, items: string[], itemType = 'xr:MDObjectRef') => {
    const clean = items.map((s) => s.trim()).filter(Boolean);
    const nodeVal: OrdNode[] = clean.map((val) => ({
      'xr:Item': [{ '#text': val }],
      ':@': { '@_xsi:type': itemType },
    }));
    const existing = findCh(propsCh, tag);
    if (existing) existing[tag] = nodeVal;
    else if (clean.length > 0) propsCh.push({ [tag]: nodeVal });
  };

  const setV8Types = (tag: string, types: string[], includeQualifiers: boolean) => {
    const clean = types.map((s) => s.trim()).filter(Boolean);
    const nodeVal: OrdNode[] = clean.map((t) => ({ 'v8:Type': [{ '#text': t }] }));
    if (includeQualifiers) {
      if (clean.includes('xs:string')) {
        const len = String(Number(model.valueStringLength ?? 50) || 50);
        nodeVal.push({
          'v8:StringQualifiers': [
            { 'v8:Length': [{ '#text': len }] },
            { 'v8:AllowedLength': [{ '#text': 'Variable' }] },
          ],
        });
      }
      if (clean.includes('xs:decimal')) {
        nodeVal.push({
          'v8:NumberQualifiers': [
            { 'v8:Digits': [{ '#text': String(Number(model.valueNumberDigits ?? 10) || 10) }] },
            { 'v8:FractionDigits': [{ '#text': String(Number(model.valueNumberFraction ?? 0) || 0) }] },
            { 'v8:AllowedSign': [{ '#text': 'Any' }] },
          ],
        });
      }
      if (clean.includes('xs:dateTime')) {
        nodeVal.push({
          'v8:DateQualifiers': [
            { 'v8:DateFractions': [{ '#text': model.valueDateFractions || 'DateTime' }] },
          ],
        });
      }
    }
    const existing = findCh(propsCh, tag);
    if (existing) existing[tag] = nodeVal;
    else if (clean.length > 0) propsCh.push({ [tag]: nodeVal });
  };

  const makeRuOrd = (val: string): OrdNode[] =>
    val ? [{ 'v8:item': [{ 'v8:lang': [{ '#text': 'ru' }] }, { 'v8:content': [{ '#text': val }] }] }] : [];

  const getOrCreateChildObjects = (): OrdNode[] => {
    let coNode = findCh(objCh, 'ChildObjects');
    if (!coNode) {
      coNode = { ChildObjects: [] };
      objCh.push(coNode);
    }
    return chOf(coNode, 'ChildObjects');
  };

  const CATEGORIES_WITH_PRESENTATIONS = new Set<MetadataCategoryKey>([
    'Catalogs',
    'Documents',
    'DocumentJournals',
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
    'FilterCriteria',
  ]);

  setSimple('Name', newName);
  setRu('Synonym', model.synonym);
  setSimple('Comment', model.comment);
  if (model.category === 'InformationRegisters') {
    setRu('RecordPresentation', model.objectPresentation);
    setRu('ExtendedRecordPresentation', model.extendedObjectPresentation);
  } else if (CATEGORIES_WITH_PRESENTATIONS.has(model.category)) {
    if (model.objectPresentation || findCh(propsCh, 'ObjectPresentation')) {
      setRu('ObjectPresentation', model.objectPresentation);
    }
    if (model.extendedObjectPresentation || findCh(propsCh, 'ExtendedObjectPresentation')) {
      setRu('ExtendedObjectPresentation', model.extendedObjectPresentation);
    }
  }
  if (CATEGORIES_WITH_PRESENTATIONS.has(model.category)) {
    if (model.listPresentation || findCh(propsCh, 'ListPresentation')) {
      setRu('ListPresentation', model.listPresentation);
    }
    if (model.extendedListPresentation || findCh(propsCh, 'ExtendedListPresentation')) {
      setRu('ExtendedListPresentation', model.extendedListPresentation);
    }
  }
  if (model.explanation || findCh(propsCh, 'Explanation')) {
    setRu('Explanation', model.explanation);
  }

  if (model.category === 'Catalogs') {
    setSimple('Hierarchical', String(Boolean(model.hierarchical)));
    setSimple('HierarchyType', model.hierarchyType || 'HierarchyFoldersAndItems');
    setSimple('FoldersOnTop', String(model.foldersOnTop !== false));
    setSimple('CodeLength', String(model.codeLength ?? 9));
    setSimple('DescriptionLength', String(model.descriptionLength ?? 25));
    setSimple('CodeType', model.codeType || 'String');
  } else if (model.category === 'Documents') {
    setSimple('NumberLength', String(model.numberLength ?? 9));
    setSimple('NumberType', model.numberType || 'String');
    setSimple('NumberPeriodicity', model.numberPeriodicity || 'Nonperiodical');
    setSimple('Posting', model.posting || 'Allow');
    setSimple('RealTimePosting', model.realTimePosting || 'Allow');
    setSimple('RegisterRecordsDeletion', model.registerRecordsDeletion || 'AutoDeleteOnUnpost');
    setSimple('RegisterRecordsWritingOnPost', model.registerRecordsWritingOnPost || 'WriteModified');
    setSimple('PostInPrivilegedMode', String(model.postInPrivilegedMode !== false));
    setSimple('UnpostInPrivilegedMode', String(model.unpostInPrivilegedMode !== false));
    if (model.registerRecords) setXrItems('RegisterRecords', model.registerRecords);
  } else if (model.category === 'InformationRegisters') {
    setSimple('InformationRegisterPeriodicity', model.periodicity || 'Nonperiodical');
    setSimple('WriteMode', model.writeMode || 'Independent');
  } else if (model.category === 'AccumulationRegisters') {
    setSimple('RegisterType', model.registerType || 'Balance');
    setSimple('EnableTotalsSplitting', String(model.enableTotalsSplitting !== false));
  } else if (model.category === 'AccountingRegisters') {
    if (model.chartOfAccounts !== undefined) setSimple('ChartOfAccounts', model.chartOfAccounts);
    setSimple('Correspondence', String(model.correspondence !== false));
    setSimple('PeriodAdjustmentLength', String(model.periodAdjustmentLength ?? 0));
    setSimple('EnableTotalsSplitting', String(model.enableTotalsSplitting !== false));
  } else if (model.category === 'CalculationRegisters') {
    if (model.chartOfCalculationTypes !== undefined) setSimple('ChartOfCalculationTypes', model.chartOfCalculationTypes);
    if (model.calcPeriodicity) setSimple('Periodicity', model.calcPeriodicity);
    setSimple('ActionPeriod', String(model.actionPeriod !== false));
    setSimple('BasePeriod', String(model.basePeriod !== false));
    if (model.schedule !== undefined) setSimple('Schedule', model.schedule);
  } else if (model.category === 'CommonModules') {
    setSimple('Global', String(Boolean(model.global)));
    setSimple('ClientManagedApplication', String(Boolean(model.clientManagedApplication)));
    setSimple('Server', String(Boolean(model.server)));
    setSimple('ServerCall', String(Boolean(model.serverCall)));
    setSimple('Privileged', String(Boolean(model.privileged)));
    setSimple('ExternalConnection', String(Boolean(model.externalConnection)));
    setSimple('ClientOrdinaryApplication', String(Boolean(model.clientOrdinaryApplication)));
    if (model.returnValuesReuse) setSimple('ReturnValuesReuse', model.returnValuesReuse);
  } else if (model.category === 'HTTPServices') {
    setSimple('RootURL', model.rootURL || '');
    setSimple('ReuseSessions', model.reuseSessions || 'DontUse');
    setSimple('SessionMaxAge', String(model.sessionMaxAge ?? 20));
    if (model.urlTemplates) {
      const coItems = getOrCreateChildObjects();
      for (let i = coItems.length - 1; i >= 0; i--) {
        if (tagOf(coItems[i]) === 'URLTemplate') coItems.splice(i, 1);
      }
      for (const ut of model.urlTemplates) {
        const utUuid = ut.uuid || crypto.randomUUID();
        const methodNodes: OrdNode[] = (ut.methods || []).map((mt) => ({
          Method: [
            {
              Properties: [
                { Name: [{ '#text': mt.name || 'Метод' }] },
                { Synonym: makeRuOrd(mt.synonym || mt.name) },
                { Comment: mt.comment ? [{ '#text': mt.comment }] : [] },
                { HTTPMethod: [{ '#text': mt.httpMethod || 'GET' }] },
                { Handler: mt.handler ? [{ '#text': mt.handler }] : [] },
              ],
            },
          ],
          ':@': { '@_uuid': mt.uuid || crypto.randomUUID() },
        }));
        coItems.push({
          URLTemplate: [
            {
              Properties: [
                { Name: [{ '#text': ut.name || 'ШаблонURL' }] },
                { Synonym: makeRuOrd(ut.synonym || ut.name) },
                { Comment: ut.comment ? [{ '#text': ut.comment }] : [] },
                { Template: [{ '#text': ut.template || '/*' }] },
              ],
            },
            { ChildObjects: methodNodes },
          ],
          ':@': { '@_uuid': utUuid },
        });
      }
    }
  } else if (model.category === 'WebServices') {
    setSimple('Namespace', model.namespace || '');
    setSimple('DescriptorFileName', model.descriptorFileName || '');
    setSimple('ReuseSessions', model.reuseSessions || 'DontUse');
    setSimple('SessionMaxAge', String(model.sessionMaxAge ?? 20));
    if (model.wsOperations) {
      const coItems = getOrCreateChildObjects();
      for (let i = coItems.length - 1; i >= 0; i--) {
        if (tagOf(coItems[i]) === 'Operation') coItems.splice(i, 1);
      }
      for (const op of model.wsOperations) {
        const paramNodes: OrdNode[] = (op.parameters || []).map((pm) => ({
          Parameter: [
            {
              Properties: [
                { Name: [{ '#text': pm.name || 'Параметр' }] },
                { Synonym: makeRuOrd(pm.synonym || pm.name) },
                { Comment: pm.comment ? [{ '#text': pm.comment }] : [] },
                { XDTOValueType: [{ '#text': pm.valueType || 'xs:string' }] },
                { Nillable: [{ '#text': String(Boolean(pm.nillable)) }] },
                { TransferDirection: [{ '#text': pm.direction || 'In' }] },
              ],
            },
          ],
          ':@': { '@_uuid': pm.uuid || crypto.randomUUID() },
        }));
        coItems.push({
          Operation: [
            {
              Properties: [
                { Name: [{ '#text': op.name || 'Операция' }] },
                { Synonym: makeRuOrd(op.synonym || op.name) },
                { Comment: op.comment ? [{ '#text': op.comment }] : [] },
                { XDTOReturningValueType: [{ '#text': op.returnType || 'xs:string' }] },
                { Nillable: [{ '#text': String(Boolean(op.nillable)) }] },
                { Transactioned: [{ '#text': String(Boolean(op.transactioned)) }] },
                { ProcedureName: [{ '#text': op.procedureName || op.name }] },
                { DataLockControlMode: [{ '#text': 'Managed' }] },
              ],
            },
            { ChildObjects: paramNodes },
          ],
          ':@': { '@_uuid': op.uuid || crypto.randomUUID() },
        });
      }
    }
  } else if (model.category === 'IntegrationServices') {
    setSimple('ExternalIntegrationServiceAddress', model.externalIntegrationServiceAddress || '');
    if (model.integrationChannels) {
      const coItems = getOrCreateChildObjects();
      for (let i = coItems.length - 1; i >= 0; i--) {
        if (tagOf(coItems[i]) === 'IntegrationServiceChannel') coItems.splice(i, 1);
      }
      for (const ch of model.integrationChannels) {
        coItems.push({
          IntegrationServiceChannel: [
            { InternalInfo: [] },
            {
              Properties: [
                { Name: [{ '#text': ch.name || 'Канал' }] },
                { Synonym: makeRuOrd(ch.synonym || ch.name) },
                { Comment: ch.comment ? [{ '#text': ch.comment }] : [] },
                { ExternalIntegrationServiceChannelName: ch.externalChannelName ? [{ '#text': ch.externalChannelName }] : [] },
                { MessageDirection: [{ '#text': ch.direction || 'Receive' }] },
                { ReceiveMessageProcessing: ch.receiveHandler ? [{ '#text': ch.receiveHandler }] : [] },
                { Transactioned: [{ '#text': String(Boolean(ch.transactioned)) }] },
              ],
            },
          ],
          ':@': { '@_uuid': ch.uuid || crypto.randomUUID() },
        });
      }
    }
  } else if (model.category === 'EventSubscriptions') {
    if (model.eventSourceTypes) setV8Types('Source', model.eventSourceTypes, false);
    setSimple('Event', model.eventName || 'BeforeWrite');
    setSimple('Handler', model.eventHandler || '');
  } else if (model.category === 'ScheduledJobs') {
    setSimple('MethodName', model.methodName || '');
    setSimple('Description', model.jobDescription || '');
    setSimple('Key', model.jobKey || '');
    setSimple('Use', String(Boolean(model.jobUse)));
    setSimple('Predefined', String(Boolean(model.jobPredefined)));
    setSimple('RestartCountOnFailure', String(model.restartCountOnFailure ?? 3));
    setSimple('RestartIntervalOnFailure', String(model.restartIntervalOnFailure ?? 10));
  } else if (model.category === 'Subsystems') {
    setSimple('IncludeHelpInContents', String(model.includeHelpInContents !== false));
    setSimple('IncludeInCommandInterface', String(model.includeInCommandInterface !== false));
    setSimple('UseOneCommand', String(Boolean(model.useOneCommand)));
    if (model.subsystemContent) setXrItems('Content', model.subsystemContent);
  } else if (model.category === 'CommonCommands') {
    setSimple('Group', model.commandGroup || 'ActionsPanelTools');
    setSimple('Representation', model.representation || 'Auto');
    setRu('ToolTip', model.toolTip || '');
    setSimple('Shortcut', model.shortcut || '');
    setSimple('ParameterUseMode', model.parameterUseMode || 'Single');
    setSimple('ModifiesData', String(Boolean(model.modifiesData)));
  } else if (model.category === 'CommandGroups') {
    setSimple('Representation', model.representation || 'Auto');
    setRu('ToolTip', model.toolTip || '');
    setSimple('Category', model.commandCategory || 'ActionsPanel');
  } else if (model.category === 'FunctionalOptions') {
    setSimple('Location', model.foLocation || '');
    setSimple('PrivilegedGetMode', String(model.foPrivilegedGetMode !== false));
    if (model.foContent) setXrItems('Content', model.foContent);
  } else if (model.category === 'FunctionalOptionsParameters') {
    if (model.fopUse) setXrItems('Use', model.fopUse);
  } else if (
    model.category === 'Constants' ||
    model.category === 'SessionParameters' ||
    model.category === 'DefinedTypes' ||
    model.category === 'CommonAttributes' ||
    model.category === 'FilterCriteria' ||
    model.category === 'ChartsOfCharacteristicTypes'
  ) {
    if (model.valueTypes && model.valueTypes.length > 0) {
      setV8Types('Type', model.valueTypes, true);
    }
    if (model.category === 'CommonAttributes') {
      setSimple('AutoUse', model.autoUse || 'DontUse');
      setSimple('DataSeparation', model.dataSeparation || 'DontUse');
      setSimple('SeparatedDataUse', model.separatedDataUse || 'Independently');
      setSimple('Indexing', model.indexing || 'DontIndex');
      setSimple('FullTextSearch', model.fullTextSearch || 'Use');
    } else if (model.category === 'FilterCriteria') {
      setSimple('UseStandardCommands', String(model.useStandardCommands !== false));
      if (model.filterContent) setXrItems('Content', model.filterContent);
    } else if (model.category === 'ChartsOfCharacteristicTypes') {
      setSimple('Hierarchical', String(Boolean(model.hierarchical)));
      setSimple('FoldersOnTop', String(model.foldersOnTop !== false));
      setSimple('CodeLength', String(model.codeLength ?? 9));
      setSimple('DescriptionLength', String(model.descriptionLength ?? 25));
    }
  } else if (model.category === 'DocumentJournals') {
    if (model.registeredDocuments) setXrItems('RegisteredDocuments', model.registeredDocuments);
    if (model.journalColumns) {
      const coItems = getOrCreateChildObjects();
      for (let i = coItems.length - 1; i >= 0; i--) {
        if (tagOf(coItems[i]) === 'Column') coItems.splice(i, 1);
      }
      for (const col of model.journalColumns) {
        coItems.push({
          Column: [
            {
              Properties: [
                { Name: [{ '#text': col.name || 'Графа' }] },
                { Synonym: makeRuOrd(col.synonym || col.name) },
                { Comment: col.comment ? [{ '#text': col.comment }] : [] },
                {
                  Indexing: [{ '#text': 'DontIndex' }],
                },
                {
                  References: (col.references || [])
                    .map((r) => r.trim())
                    .filter(Boolean)
                    .map((r) => ({ 'xr:Item': [{ '#text': r }], ':@': { '@_xsi:type': 'xr:MDObjectRef' } })),
                },
              ],
            },
          ],
          ':@': { '@_uuid': col.uuid || crypto.randomUUID() },
        });
      }
    }
  } else if (model.category === 'ExchangePlans') {
    setSimple('CodeLength', String(model.codeLength ?? 9));
    setSimple('DescriptionLength', String(model.descriptionLength ?? 25));
    setSimple('DistributedInfoBase', String(Boolean(model.distributedInfoBase)));
    setSimple('IncludeConfigurationExtensions', String(Boolean(model.includeConfigurationExtensions)));
  } else if (model.category === 'ChartsOfAccounts') {
    setSimple('ExtDimensionTypes', model.extDimensionTypes || '');
    setSimple('MaxExtDimensionCount', String(model.maxExtDimensionCount ?? 3));
    setSimple('CodeMask', model.codeMask || '');
    setSimple('CodeLength', String(model.codeLength ?? 8));
    setSimple('DescriptionLength', String(model.descriptionLength ?? 120));
    setSimple('AutoOrderByCode', String(model.autoOrderByCode !== false));
    setSimple('OrderLength', String(model.orderLength ?? 5));
    const syncFlags = (tag: string, flags?: AccountingFlagInfo[]) => {
      if (!flags) return;
      const coItems = getOrCreateChildObjects();
      for (let i = coItems.length - 1; i >= 0; i--) {
        if (tagOf(coItems[i]) === tag) coItems.splice(i, 1);
      }
      for (const fl of flags) {
        coItems.push({
          [tag]: [
            {
              Properties: [
                { Name: [{ '#text': fl.name || 'Признак' }] },
                { Synonym: makeRuOrd(fl.synonym || fl.name) },
                { Comment: fl.comment ? [{ '#text': fl.comment }] : [] },
              ],
            },
          ],
          ':@': { '@_uuid': fl.uuid || crypto.randomUUID() },
        });
      }
    };
    syncFlags('AccountingFlag', model.accountingFlags);
    syncFlags('ExtDimensionAccountingFlag', model.extDimensionAccountingFlags);
  } else if (model.category === 'ChartsOfCalculationTypes') {
    setSimple('CodeLength', String(model.codeLength ?? 9));
    setSimple('DescriptionLength', String(model.descriptionLength ?? 25));
    setSimple('DependenceOnCalculationTypes', model.dependenceOnCalculationTypes || 'DontUse');
    setSimple('ActionPeriodUse', String(Boolean(model.actionPeriodUse)));
  } else if (model.category === 'BusinessProcesses') {
    setSimple('NumberLength', String(model.numberLength ?? 9));
    setSimple('NumberType', model.numberType || 'String');
    setSimple('NumberPeriodicity', model.numberPeriodicity || 'Nonperiodical');
    setSimple('Task', model.bpTask || '');
    setSimple('CreateTaskInPrivilegedMode', String(Boolean(model.createTaskInPrivilegedMode)));
  } else if (model.category === 'Tasks') {
    setSimple('NumberLength', String(model.numberLength ?? 9));
    setSimple('NumberType', model.numberType || 'String');
    setSimple('DescriptionLength', String(model.descriptionLength ?? 150));
    setSimple('Addressing', model.taskAddressing || '');
    setSimple('MainAddressingAttribute', model.mainAddressingAttribute || '');
    setSimple('CurrentPerformer', model.currentPerformer || '');
  } else if (model.category === 'XDTOPackages') {
    setSimple('Namespace', model.namespace || '');
  } else if (model.category === 'WSReferences') {
    setSimple('LocationURL', model.locationURL || '');
  } else if (model.category === 'CommonTemplates') {
    setSimple('TemplateType', model.templateType || 'SpreadsheetDocument');
  } else if (model.category === 'CommonPictures') {
    setSimple('AvailabilityForChoice', String(model.availabilityForChoice !== false));
    setSimple('AvailabilityForAppearance', String(model.availabilityForAppearance !== false));
  } else if (model.category === 'CommonForms') {
    setSimple('FormType', model.formType || 'Managed');
    setSimple('UseStandardCommands', String(model.useStandardCommands !== false));
  } else if (model.category === 'StyleItems') {
    setSimple('Type', model.styleItemType || 'Color');
  } else if (model.category === 'Languages') {
    setSimple('LanguageCode', model.languageCode || 'ru');
  } else if (model.category === 'Bots') {
    setSimple('Predefined', String(Boolean(model.botPredefined)));
  }

  // Sync any universal rawProps edited in the full 1C PropertyPalette
  if (model.rawProps) {
    const RU_TAGS = new Set([
      'Synonym',
      'ObjectPresentation',
      'ExtendedObjectPresentation',
      'ListPresentation',
      'ExtendedListPresentation',
      'RecordPresentation',
      'ExtendedRecordPresentation',
      'ExtendedPresentation',
      'Explanation',
      'ToolTip',
    ]);
    const XR_LIST_TAGS = new Set([
      'InputByString',
      'BasedOn',
      'Owners',
      'RegisterRecords',
      'DataLockFields',
      'RegisteredDocuments',
      'Content',
      'Use',
      'BaseCalculationTypes',
    ]);
    for (const [k, val] of Object.entries(model.rawProps)) {
      if (k === 'Name' || k === 'Synonym' || k === 'Comment') continue;
      if (RU_TAGS.has(k)) {
        setRu(k, String(val ?? ''));
      } else if (XR_LIST_TAGS.has(k)) {
        const arr = Array.isArray(val)
          ? val
          : String(val ?? '')
              .split(/[,;\r\n]+/)
              .map((s) => s.trim())
              .filter(Boolean);
        setXrItems(k, arr, k === 'InputByString' ? 'xr:Field' : 'xr:MDObjectRef');
      } else if (typeof val === 'boolean') {
        setSimple(k, String(val));
      } else {
        setSimple(k, String(val ?? ''));
      }
    }
  }

  // Auto-generate missing BSL handlers for HTTPService methods & WebService operations
  if (model.category === 'HTTPServices' && model.urlTemplates) {
    const modPath = path.join(model.dirPath, 'Ext', 'Module.bsl');
    const handlers = model.urlTemplates.flatMap((u) => (u.methods || []).map((m) => m.handler.trim())).filter(Boolean);
    if (handlers.length > 0) {
      await fsp.mkdir(path.dirname(modPath), { recursive: true });
      let bsl = fs.existsSync(modPath) ? await fsp.readFile(modPath, 'utf8') : UTF8_BOM + `#Область ОбработчикиЗапросов\r\n\r\n#КонецОбласти\r\n`;
      let changed = false;
      for (const h of handlers) {
        if (!new RegExp(`Функция\\s+${h}\\s*\\(`, 'i').test(bsl)) {
          const stub =
            `\r\nФункция ${h}(Запрос)\r\n` +
            `\tОтвет = Новый HTTPСервисОтвет(200);\r\n` +
            `\tВозврат Ответ;\r\n` +
            `КонецФункции\r\n`;
          const idx = bsl.lastIndexOf('#КонецОбласти');
          bsl = idx !== -1 ? bsl.slice(0, idx) + stub + '\r\n' + bsl.slice(idx) : bsl + stub;
          changed = true;
        }
      }
      if (changed) await fsp.writeFile(modPath, bsl.startsWith(UTF8_BOM) ? bsl : UTF8_BOM + bsl, 'utf8');
    }
  } else if (model.category === 'WebServices' && model.wsOperations) {
    const modPath = path.join(model.dirPath, 'Ext', 'Module.bsl');
    const ops = model.wsOperations.filter((o) => (o.procedureName || o.name).trim());
    if (ops.length > 0) {
      await fsp.mkdir(path.dirname(modPath), { recursive: true });
      let bsl = fs.existsSync(modPath) ? await fsp.readFile(modPath, 'utf8') : UTF8_BOM + `#Область ОперацииWebСервиса\r\n\r\n#КонецОбласти\r\n`;
      let changed = false;
      for (const op of ops) {
        const fn = (op.procedureName || op.name).trim();
        const paramList = (op.parameters || []).map((p) => p.name).filter(Boolean).join(', ');
        if (!new RegExp(`(Функция|Процедура)\\s+${fn}\\s*\\(`, 'i').test(bsl)) {
          const stub =
            `\r\nФункция ${fn}(${paramList})\r\n` +
            `\tВозврат Неопределено;\r\n` +
            `КонецФункции\r\n`;
          const idx = bsl.lastIndexOf('#КонецОбласти');
          bsl = idx !== -1 ? bsl.slice(0, idx) + stub + '\r\n' + bsl.slice(idx) : bsl + stub;
          changed = true;
        }
      }
      if (changed) await fsp.writeFile(modPath, bsl.startsWith(UTF8_BOM) ? bsl : UTF8_BOM + bsl, 'utf8');
    }
  }

  // Update GeneratedType names inside InternalInfo if renamed
  const renamed = oldName !== newName;
  if (renamed) {
    const infoNode = findCh(objCh, 'InternalInfo');
    if (infoNode) {
      for (const gt of chOf(infoNode, 'InternalInfo')) {
        const cur = gt[':@']?.['@_name'];
        if (cur && cur.endsWith(`.${oldName}`)) {
          gt[':@']!['@_name'] = cur.slice(0, -oldName.length) + newName;
        }
      }
    }
  }

  let out = builder.build(ast);
  if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;

  let newXmlPath = model.xmlPath;
  let newDirPath = model.dirPath;

  if (renamed) {
    const catDir = path.dirname(model.xmlPath);
    newXmlPath = path.join(catDir, `${newName}.xml`);
    newDirPath = path.join(catDir, newName);
    if (fs.existsSync(newXmlPath)) {
      throw new Error(`Объект «${newName}» уже существует.`);
    }
    await fsp.writeFile(newXmlPath, out, 'utf8');
    await fsp.unlink(model.xmlPath);
    if (fs.existsSync(model.dirPath)) {
      await fsp.rename(model.dirPath, newDirPath);
    }
    await updateConfigurationChildObjects(model.sourceSetAbsPath, model.xmlTag, {
      type: 'rename',
      oldName,
      newName,
    });
    // Also clean up old subsystem refs if renamed
    const oldRef = `${model.xmlTag}.${oldName}`;
    for (const sub of model.subsystems) {
      await updateSubsystemMembership(sub.xmlPath, oldRef, false);
    }
  } else {
    await fsp.writeFile(model.xmlPath, out, 'utf8');
  }

  const mdRef = `${model.xmlTag}.${newName}`;
  for (const sub of model.subsystems) {
    await updateSubsystemMembership(sub.xmlPath, mdRef, sub.included);
  }

  return { renamed, newXmlPath, newDirPath };
}

function buildTypeAst(attr: MetadataAttributeProps): OrdNode[] {
  const types = attr.rawTypes && attr.rawTypes.length > 0 ? attr.rawTypes : ['xs:string'];
  const children: OrdNode[] = types.map((t) => ({ 'v8:Type': [{ '#text': t }] }));

  if (types.includes('xs:string')) {
    const len = attr.unlimitedLength ? '0' : String(Number(attr.stringLength ?? 10) || 10);
    children.push({
      'v8:StringQualifiers': [
        { 'v8:Length': [{ '#text': len }] },
        { 'v8:AllowedLength': [{ '#text': attr.allowedLength || 'Variable' }] },
      ],
    });
  }
  if (types.includes('xs:decimal')) {
    const digits = String(Math.max(1, Math.min(38, Number(attr.numberDigits ?? 10) || 10)));
    const frac = String(Math.max(0, Math.min(10, Number(attr.numberFraction ?? 0) || 0)));
    children.push({
      'v8:NumberQualifiers': [
        { 'v8:Digits': [{ '#text': digits }] },
        { 'v8:FractionDigits': [{ '#text': frac }] },
        { 'v8:AllowedSign': [{ '#text': attr.numberNonNegative ? 'Nonnegative' : 'Any' }] },
      ],
    });
  }
  if (types.includes('xs:dateTime')) {
    children.push({
      'v8:DateQualifiers': [
        { 'v8:DateFractions': [{ '#text': attr.dateFractions || 'DateTime' }] },
      ],
    });
  }
  return children;
}

export async function saveMetadataAttributePropsFull(attr: MetadataAttributeProps): Promise<void> {
  const parser = makeOrderedParser();
  const builder = makeOrderedBuilder();

  const rawXml = await fsp.readFile(attr.objectXmlPath, 'utf8');
  const ast = parser.parse(rawXml) as OrdNode[];
  const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
  if (!mdo) throw new Error('Некорректный XML объекта метаданных');
  const objNode = chOf(mdo, 'MetaDataObject').find((n) => {
    const t = tagOf(n);
    return t && t !== 'InternalInfo';
  });
  if (!objNode) throw new Error('Не найден узел объекта метаданных');
  const childObjects = findCh(chOf(objNode), 'ChildObjects');
  if (!childObjects) throw new Error('Не найден ChildObjects');

  let container = chOf(childObjects, 'ChildObjects');
  if (attr.tabularSectionName) {
    const tsNode = container.find((c) => {
      if (tagOf(c) !== 'TabularSection') return false;
      const p = findCh(chOf(c, 'TabularSection'), 'Properties');
      const n = p ? findCh(chOf(p, 'Properties'), 'Name') : undefined;
      return n && chOf(n, 'Name')[0]?.['#text'] === attr.tabularSectionName;
    });
    const tsCo = tsNode ? findCh(chOf(tsNode, 'TabularSection'), 'ChildObjects') : undefined;
    if (!tsCo) throw new Error(`Не найдена табличная часть ${attr.tabularSectionName}`);
    container = chOf(tsCo, 'ChildObjects');
  }

  const targetAttr = container.find(
    (c) =>
      (tagOf(c) === 'Attribute' || tagOf(c) === 'Dimension' || tagOf(c) === 'Resource') &&
      c[':@']?.['@_uuid'] === attr.uuid
  );
  if (!targetAttr) throw new Error(`Не найден реквизит ${attr.name}`);
  const propsNode = findCh(chOf(targetAttr), 'Properties');
  if (!propsNode) throw new Error('Не найден узел Properties');
  const propsCh = chOf(propsNode, 'Properties');

  const setSimple = (tag: string, val: string) => {
    const existing = findCh(propsCh, tag);
    if (existing) {
      existing[tag] = val ? [{ '#text': val }] : [];
    } else if (val) {
      propsCh.push({ [tag]: [{ '#text': val }] });
    }
  };
  const setRu = (tag: string, val: string) => {
    const existing = findCh(propsCh, tag);
    const nodeVal: OrdNode[] = val
      ? [{ 'v8:item': [{ 'v8:lang': [{ '#text': 'ru' }] }, { 'v8:content': [{ '#text': val }] }] }]
      : [];
    if (existing) existing[tag] = nodeVal;
    else if (val) propsCh.push({ [tag]: nodeVal });
  };

  setSimple('Name', attr.name.trim());
  setRu('Synonym', attr.synonym);
  setSimple('Comment', attr.comment);

  // Update Type block
  const typeNode = findCh(propsCh, 'Type');
  const newTypeCh = buildTypeAst(attr);
  if (typeNode) typeNode.Type = newTypeCh;
  else propsCh.push({ Type: newTypeCh });

  setRu('ToolTip', attr.toolTip);
  if (attr.format) setSimple('Format', attr.format);
  if (attr.editFormat) setSimple('EditFormat', attr.editFormat);
  if (attr.mask !== undefined) setSimple('Mask', attr.mask);
  setSimple('MultiLine', String(Boolean(attr.multiLine)));
  setSimple('ExtendedEdit', String(Boolean(attr.extendedEdit)));
  setSimple('PasswordMode', String(Boolean(attr.passwordMode)));
  setSimple('FillChecking', attr.fillChecking || 'DontCheck');
  setSimple('Indexing', attr.indexing || 'DontIndex');
  if (attr.fullTextSearch) setSimple('FullTextSearch', attr.fullTextSearch);
  const parentObjTag = tagOf(objNode);
  const supportsUseProp =
    parentObjTag === 'Catalog' ||
    parentObjTag === 'ChartOfCharacteristicTypes' ||
    parentObjTag === 'ChartOfAccounts';
  if (attr.use && !attr.tabularSectionName && supportsUseProp) setSimple('Use', attr.use);

  let out = builder.build(ast);
  if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
  await fsp.writeFile(attr.objectXmlPath, out, 'utf8');
}

export async function saveMetadataTabularSectionProps(ts: MetadataTabularSectionProps): Promise<void> {
  const parser = makeOrderedParser();
  const builder = makeOrderedBuilder();

  const rawXml = await fsp.readFile(ts.objectXmlPath, 'utf8');
  const ast = parser.parse(rawXml) as OrdNode[];
  const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
  if (!mdo) throw new Error('Некорректный XML объекта метаданных');
  const objNode = chOf(mdo, 'MetaDataObject').find((n) => {
    const t = tagOf(n);
    return t && t !== 'InternalInfo';
  });
  if (!objNode) throw new Error('Не найден узел объекта');
  const childObjects = findCh(chOf(objNode), 'ChildObjects');
  if (!childObjects) throw new Error('Не найден ChildObjects');

  const tsNode = chOf(childObjects, 'ChildObjects').find(
    (c) => tagOf(c) === 'TabularSection' && c[':@']?.['@_uuid'] === ts.uuid
  );
  if (!tsNode) throw new Error(`Не найдена табличная часть ${ts.name}`);
  const propsNode = findCh(chOf(tsNode, 'TabularSection'), 'Properties');
  if (!propsNode) throw new Error('Не найден Properties');
  const propsCh = chOf(propsNode, 'Properties');

  const setSimple = (tag: string, val: string) => {
    const existing = findCh(propsCh, tag);
    if (existing) existing[tag] = val ? [{ '#text': val }] : [];
    else if (val) propsCh.push({ [tag]: [{ '#text': val }] });
  };
  const setRu = (tag: string, val: string) => {
    const existing = findCh(propsCh, tag);
    const nodeVal: OrdNode[] = val
      ? [{ 'v8:item': [{ 'v8:lang': [{ '#text': 'ru' }] }, { 'v8:content': [{ '#text': val }] }] }]
      : [];
    if (existing) existing[tag] = nodeVal;
    else if (val) propsCh.push({ [tag]: nodeVal });
  };

  setSimple('Name', ts.name.trim());
  setRu('Synonym', ts.synonym);
  setSimple('Comment', ts.comment);
  setRu('ToolTip', ts.toolTip);
  setSimple('FillChecking', ts.fillChecking || 'DontCheck');
  const tsParentTag = tagOf(objNode);
  if (
    ts.use &&
    (tsParentTag === 'Catalog' ||
      tsParentTag === 'ChartOfCharacteristicTypes' ||
      tsParentTag === 'ChartOfAccounts')
  ) {
    setSimple('Use', ts.use);
  }

  let out = builder.build(ast);
  if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
  await fsp.writeFile(ts.objectXmlPath, out, 'utf8');
}

export async function addMetadataChild(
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
): Promise<{ uuid?: string; name: string; filePath?: string; formXmlPath?: string; modulePath?: string }> {
  const objDir = path.join(path.dirname(objectXmlPath), path.basename(objectXmlPath, '.xml'));

  if (kind === 'Module') {
    const moduleKind = options?.moduleKind || 'ObjectModule';
    const fileName = `${moduleKind}.bsl`;
    const extDir = path.join(objDir, 'Ext');
    await fsp.mkdir(extDir, { recursive: true });
    const fp = path.join(extDir, fileName);
    if (!fs.existsSync(fp)) {
      const stub =
        moduleKind === 'ManagerModule' || moduleKind === 'Module'
          ? `#Область ПрограммныйИнтерфейс\r\n\r\n#КонецОбласти\r\n\r\n#Область СлужебныеПроцедурыИФункции\r\n\r\n#КонецОбласти\r\n`
          : `#Область ОбработчикиСобытий\r\n\r\n#КонецОбласти\r\n\r\n#Область СлужебныеПроцедурыИФункции\r\n\r\n#КонецОбласти\r\n`;
      await fsp.writeFile(fp, UTF8_BOM + stub, 'utf8');
    }
    return { name: moduleKind, filePath: fp };
  }

  const parser = makeOrderedParser();
  const builder = makeOrderedBuilder();
  const rawXml = await fsp.readFile(objectXmlPath, 'utf8');
  const ast = parser.parse(rawXml) as OrdNode[];
  const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
  if (!mdo) throw new Error('Некорректный XML объекта метаданных');
  const objNode = chOf(mdo, 'MetaDataObject').find((n) => {
    const t = tagOf(n);
    return t && t !== 'InternalInfo';
  });
  if (!objNode) throw new Error('Не найден узел объекта');
  const objTag = tagOf(objNode)!;
  const objCh = chOf(objNode, objTag);
  const objProps = findCh(objCh, 'Properties');
  const objNameNode = objProps ? findCh(chOf(objProps, 'Properties'), 'Name') : undefined;
  const objName = objNameNode ? String(chOf(objNameNode, 'Name')[0]?.['#text'] ?? '') : path.basename(objectXmlPath, '.xml');

  let coNode = findCh(objCh, 'ChildObjects');
  if (!coNode) {
    coNode = { ChildObjects: [] };
    objCh.push(coNode);
  }
  let container = chOf(coNode, 'ChildObjects');

  if (options?.tabularSectionName && kind === 'Attribute') {
    const tsNode = container.find((c) => {
      if (tagOf(c) !== 'TabularSection') return false;
      const p = findCh(chOf(c, 'TabularSection'), 'Properties');
      const n = p ? findCh(chOf(p, 'Properties'), 'Name') : undefined;
      return n && chOf(n, 'Name')[0]?.['#text'] === options.tabularSectionName;
    });
    if (!tsNode) throw new Error(`Табличная часть «${options.tabularSectionName}» не найдена`);
    const tsCh = chOf(tsNode, 'TabularSection');
    let tsCo = findCh(tsCh, 'ChildObjects');
    if (!tsCo) {
      tsCo = { ChildObjects: [] };
      tsCh.push(tsCo);
    }
    container = chOf(tsCo, 'ChildObjects');
  }

  const existingNames = new Set<string>();
  for (const c of container) {
    const t = tagOf(c);
    if (t === 'Form') {
      const fn = chOf(c, 'Form')[0]?.['#text'];
      if (fn) existingNames.add(fn);
    } else if (t === kind) {
      const p = findCh(chOf(c, t), 'Properties');
      const n = p ? findCh(chOf(p, 'Properties'), 'Name') : undefined;
      const val = n ? chOf(n, 'Name')[0]?.['#text'] : undefined;
      if (val) existingNames.add(val);
    }
  }

  const baseNames: Record<string, string> = {
    Attribute: 'Реквизит',
    Dimension: 'Измерение',
    Resource: 'Ресурс',
    TabularSection: 'ТабличнаяЧасть',
    EnumValue: 'ЗначениеПеречисления',
    Command: 'Команда',
    Template: 'Макет',
    AddressingAttribute: 'РеквизитАдресации',
    Form: objTag === 'Catalog' ? 'ФормаЭлемента' : objTag === 'Document' ? 'ФормаДокумента' : 'Форма',
  };
  let name = (options?.name ?? '').trim();
  if (!name) {
    const base = baseNames[kind] || 'Элемент';
    if (kind === 'Form' && !existingNames.has(base)) {
      name = base;
    } else {
      let idx = 1;
      while (existingNames.has(`${base}${idx}`)) idx += 1;
      name = `${base}${idx}`;
    }
  }

  const uuid = crypto.randomUUID();

  if (kind === 'Form') {
    if (!existingNames.has(name)) {
      container.push({ Form: [{ '#text': name }] });
    }
    const purpose = options?.formPurpose ?? 'object';
    if (options?.setAsDefault && objProps) {
      const propsCh = chOf(objProps, 'Properties');
      let defaultFormTag = 'DefaultForm';
      if (objTag === 'Document' || objTag === 'Catalog' || objTag === 'ExchangePlan' || objTag === 'ChartOfCharacteristicTypes' || objTag === 'ChartOfAccounts' || objTag === 'ChartOfCalculationTypes' || objTag === 'BusinessProcess' || objTag === 'Task') {
        if (purpose === 'object') defaultFormTag = 'DefaultObjectForm';
        else if (purpose === 'list') defaultFormTag = 'DefaultListForm';
        else if (purpose === 'choice') defaultFormTag = 'DefaultChoiceForm';
        else if (purpose === 'folder') defaultFormTag = 'DefaultFolderForm';
        else if (purpose === 'folderChoice') defaultFormTag = 'DefaultFolderChoiceForm';
      } else if (objTag === 'InformationRegister') {
        defaultFormTag = purpose === 'list' ? 'DefaultListForm' : 'DefaultRecordForm';
      } else if (objTag === 'AccumulationRegister' || objTag === 'AccountingRegister' || objTag === 'CalculationRegister' || objTag === 'Enum') {
        defaultFormTag = purpose === 'choice' ? 'DefaultChoiceForm' : 'DefaultListForm';
      }
      const formRef = `${objTag}.${objName}.Form.${name}`;
      const existingDef = findCh(propsCh, defaultFormTag);
      if (existingDef) existingDef[defaultFormTag] = [{ '#text': formRef }];
      else propsCh.push({ [defaultFormTag]: [{ '#text': formRef }] });
    }

    let out = builder.build(ast);
    if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
    await fsp.writeFile(objectXmlPath, out, 'utf8');

    const formsDir = path.join(objDir, 'Forms');
    const formDir = path.join(formsDir, name);
    const formExtDir = path.join(formDir, 'Ext');
    const formModDir = path.join(formExtDir, 'Form');
    await fsp.mkdir(formModDir, { recursive: true });

    const formSynonym = (options?.synonym ?? '').trim() || humanizeSynonym(name);
    const formComment = (options?.comment ?? '').trim();
    const formMetaXml =
      `${MD_XML_HEADER}\r\n` +
      `<MetaDataObject ${MD_ROOT_ATTRS}>\r\n` +
      `\t<Form uuid="${uuid}">\r\n` +
      `\t\t<Properties>\r\n` +
      `\t\t\t<Name>${escXml(name)}</Name>\r\n` +
      `${ruXmlTag('Synonym', formSynonym)}\r\n` +
      (formComment ? `\t\t\t<Comment>${escXml(formComment)}</Comment>\r\n` : `\t\t\t<Comment/>\r\n`) +
      `\t\t\t<FormType>Managed</FormType>\r\n` +
      `\t\t\t<IncludeHelpInContents>false</IncludeHelpInContents>\r\n` +
      `\t\t\t<UsePurposes>\r\n` +
      `\t\t\t\t<v8:Value xsi:type="app:ApplicationUsePurpose">PlatformApplication</v8:Value>\r\n` +
      `\t\t\t\t<v8:Value xsi:type="app:ApplicationUsePurpose">MobilePlatformApplication</v8:Value>\r\n` +
      `\t\t\t</UsePurposes>\r\n` +
      `\t\t</Properties>\r\n` +
      `\t</Form>\r\n` +
      `</MetaDataObject>\r\n`;
    await fsp.writeFile(path.join(formsDir, `${name}.xml`), formMetaXml, 'utf8');

    const isListLike = purpose === 'list' || purpose === 'choice' || purpose === 'folderChoice';
    const isArbitrary = purpose === 'arbitrary';
    const selectedAttrs = options?.selectedAttributes ?? [];
    const selectedTs = options?.selectedTabularSections ?? [];

    let nextId = 1;
    const allocId = () => nextId++;
    let childItemsXml = '';
    let attributesXml = '';
    let extraFormProps = '';

    if (isListLike) {
      if (purpose === 'choice' || purpose === 'folderChoice') {
        extraFormProps += `\t<WindowOpeningMode>LockOwnerWindow</WindowOpeningMode>\r\n`;
      }
      const tblId = allocId();
      const ctxId = allocId();
      const barId = allocId();
      const searchId = allocId();
      const cols = selectedAttrs.length > 0
        ? selectedAttrs
        : objTag === 'Document'
          ? ['Дата', 'Номер']
          : objTag === 'Catalog'
            ? ['Наименование', 'Код']
            : ['Ссылка'];
      const colLines = cols.map((colName) => {
        const cid = allocId();
        const tid = allocId();
        return (
          `\t\t\t\t<LabelField name="${escXml(colName)}" id="${cid}">\r\n` +
          `\t\t\t\t\t<DataPath>Список.${escXml(colName)}</DataPath>\r\n` +
          `\t\t\t\t\t<ContextMenu name="${escXml(colName)}КонтекстноеМеню" id="${allocId()}"/>\r\n` +
          `\t\t\t\t\t<ExtendedTooltip name="${escXml(colName)}РасширеннаяПодсказка" id="${tid}"/>\r\n` +
          `\t\t\t\t</LabelField>`
        );
      });
      childItemsXml =
        `\t<ChildItems>\r\n` +
        `\t\t<Table name="Список" id="${tblId}">\r\n` +
        `\t\t\t<Representation>List</Representation>\r\n` +
        `\t\t\t<DataPath>Список</DataPath>\r\n` +
        `\t\t\t<ContextMenu name="СписокКонтекстноеМеню" id="${ctxId}"/>\r\n` +
        `\t\t\t<AutoCommandBar name="СписокКоманднаяПанель" id="${barId}"/>\r\n` +
        `\t\t\t<SearchStringAddition name="СписокСтрокаПоиска" id="${searchId}"/>\r\n` +
        `\t\t\t<ChildItems>\r\n` +
        `${colLines.join('\r\n')}\r\n` +
        `\t\t\t</ChildItems>\r\n` +
        `\t\t</Table>\r\n` +
        `\t</ChildItems>\r\n`;
      attributesXml =
        `\t<Attributes>\r\n` +
        `\t\t<Attribute name="Список" id="1">\r\n` +
        `\t\t\t<Type>\r\n` +
        `\t\t\t\t<v8:Type>cfg:DynamicList</v8:Type>\r\n` +
        `\t\t\t</Type>\r\n` +
        `\t\t\t<MainAttribute>true</MainAttribute>\r\n` +
        `\t\t\t<Settings xsi:type="DynamicList">\r\n` +
        `\t\t\t\t<ManualQuery>false</ManualQuery>\r\n` +
        `\t\t\t\t<DynamicDataRead>true</DynamicDataRead>\r\n` +
        `\t\t\t\t<MainTable>${escXml(objTag)}.${escXml(objName)}</MainTable>\r\n` +
        `\t\t\t\t<ListSettings/>\r\n` +
        `\t\t\t</Settings>\r\n` +
        `\t\t</Attribute>\r\n` +
        `\t</Attributes>\r\n`;
    } else if (!isArbitrary) {
      const mainAttrName = objTag === 'InformationRegister' ? 'Запись' : 'Объект';
      const mainTypeMap: Record<string, string> = {
        Catalog: `cfg:CatalogObject.${objName}`,
        Document: `cfg:DocumentObject.${objName}`,
        DataProcessor: `cfg:DataProcessorObject.${objName}`,
        Report: `cfg:ReportObject.${objName}`,
        ExchangePlan: `cfg:ExchangePlanObject.${objName}`,
        ChartOfCharacteristicTypes: `cfg:ChartOfCharacteristicTypesObject.${objName}`,
        ChartOfAccounts: `cfg:ChartOfAccountsObject.${objName}`,
        ChartOfCalculationTypes: `cfg:ChartOfCalculationTypesObject.${objName}`,
        BusinessProcess: `cfg:BusinessProcessObject.${objName}`,
        Task: `cfg:TaskObject.${objName}`,
        InformationRegister: `cfg:InformationRegisterRecordManager.${objName}`,
        Constant: `cfg:ConstantsSet`,
      };
      const mainType = mainTypeMap[objTag] ?? 'xs:string';
      const itemLines: string[] = [];
      for (const attrName of selectedAttrs) {
        const fid = allocId();
        const ctxId = allocId();
        const tipId = allocId();
        itemLines.push(
          `\t\t<InputField name="${escXml(attrName)}" id="${fid}">\r\n` +
            `\t\t\t<DataPath>${mainAttrName}.${escXml(attrName)}</DataPath>\r\n` +
            `\t\t\t<ContextMenu name="${escXml(attrName)}КонтекстноеМеню" id="${ctxId}"/>\r\n` +
            `\t\t\t<ExtendedTooltip name="${escXml(attrName)}РасширеннаяПодсказка" id="${tipId}"/>\r\n` +
            `\t\t</InputField>`
        );
      }
      for (const ts of selectedTs) {
        const tid = allocId();
        const ctxId = allocId();
        const barId = allocId();
        const colXml = ts.columns.map((cn) => {
          const cid = allocId();
          return (
            `\t\t\t\t<InputField name="${escXml(ts.name)}${escXml(cn)}" id="${cid}">\r\n` +
            `\t\t\t\t\t<DataPath>${mainAttrName}.${escXml(ts.name)}.${escXml(cn)}</DataPath>\r\n` +
            `\t\t\t\t\t<ContextMenu name="${escXml(ts.name)}${escXml(cn)}КонтекстноеМеню" id="${allocId()}"/>\r\n` +
            `\t\t\t\t\t<ExtendedTooltip name="${escXml(ts.name)}${escXml(cn)}РасширеннаяПодсказка" id="${allocId()}"/>\r\n` +
            `\t\t\t\t</InputField>`
          );
        });
        itemLines.push(
          `\t\t<Table name="${escXml(ts.name)}" id="${tid}">\r\n` +
            `\t\t\t<DataPath>${mainAttrName}.${escXml(ts.name)}</DataPath>\r\n` +
            `\t\t\t<ContextMenu name="${escXml(ts.name)}КонтекстноеМеню" id="${ctxId}"/>\r\n` +
            `\t\t\t<AutoCommandBar name="${escXml(ts.name)}КоманднаяПанель" id="${barId}"/>\r\n` +
            (colXml.length > 0 ? `\t\t\t<ChildItems>\r\n${colXml.join('\r\n')}\r\n\t\t\t</ChildItems>\r\n` : `\t\t\t<ChildItems/>\r\n`) +
            `\t\t</Table>`
        );
      }
      childItemsXml = itemLines.length > 0 ? `\t<ChildItems>\r\n${itemLines.join('\r\n')}\r\n\t</ChildItems>\r\n` : `\t<ChildItems/>\r\n`;
      attributesXml =
        `\t<Attributes>\r\n` +
        `\t\t<Attribute name="${mainAttrName}" id="1">\r\n` +
        `\t\t\t<Type>\r\n` +
        `\t\t\t\t<v8:Type>${escXml(mainType)}</v8:Type>\r\n` +
        `\t\t\t</Type>\r\n` +
        `\t\t\t<MainAttribute>true</MainAttribute>\r\n` +
        `\t\t\t<SavedData>true</SavedData>\r\n` +
        `\t\t</Attribute>\r\n` +
        `\t</Attributes>\r\n`;
    } else {
      childItemsXml = `\t<ChildItems/>\r\n`;
      attributesXml = `\t<Attributes/>\r\n`;
    }

    const formXmlPath = path.join(formExtDir, 'Form.xml');
    const formXml =
      `${MD_XML_HEADER}\r\n` +
      `<Form xmlns="http://v8.1c.ru/8.3/xcf/logform" xmlns:app="http://v8.1c.ru/8.2/managed-application/core" xmlns:cfg="http://v8.1c.ru/8.1/data/enterprise/current-config" xmlns:dcscor="http://v8.1c.ru/8.1/data-composition-system/core" xmlns:dcsset="http://v8.1c.ru/8.1/data-composition-system/settings" xmlns:ent="http://v8.1c.ru/8.1/data/enterprise" xmlns:lf="http://v8.1c.ru/8.2/managed-application/logform" xmlns:style="http://v8.1c.ru/8.1/data/ui/style" xmlns:sys="http://v8.1c.ru/8.1/data/ui/fonts/system" xmlns:v8="http://v8.1c.ru/8.1/data/core" xmlns:v8ui="http://v8.1c.ru/8.1/data/ui" xmlns:web="http://v8.1c.ru/8.1/data/ui/colors/web" xmlns:win="http://v8.1c.ru/8.1/data/ui/colors/windows" xmlns:xr="http://v8.1c.ru/8.3/xcf/readable" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" version="2.18">\r\n` +
      extraFormProps +
      `\t<AutoCommandBar name="ФормаКоманднаяПанель" id="-1"/>\r\n` +
      childItemsXml +
      attributesXml +
      `</Form>\r\n`;
    await fsp.writeFile(formXmlPath, formXml, 'utf8');

    const modulePath = path.join(formModDir, 'Module.bsl');
    const modStub = `#Область ОбработчикиСобытийФормы\r\n\r\n#КонецОбласти\r\n\r\n#Область СлужебныеПроцедурыИФункции\r\n\r\n#КонецОбласти\r\n`;
    await fsp.writeFile(modulePath, UTF8_BOM + modStub, 'utf8');

    return { uuid, name, formXmlPath, modulePath };
  }

  if (kind === 'Command') {
    container.push({
      Command: [
        {
          Properties: [
            { Name: [{ '#text': name }] },
            {
              Synonym: [
                {
                  'v8:item': [
                    { 'v8:lang': [{ '#text': 'ru' }] },
                    { 'v8:content': [{ '#text': humanizeSynonym(name) }] },
                  ],
                },
              ],
            },
            { Comment: [] },
            { Group: [{ '#text': 'FormCommandBarImportant' }] },
            { CommandParameterType: [{ 'v8:Type': [{ '#text': `cfg:${objTag}Ref.${objName}` }] }] },
            { ParameterUseMode: [{ '#text': 'Single' }] },
            { ModifiesData: [{ '#text': 'false' }] },
            { Representation: [{ '#text': 'Auto' }] },
            { ToolTip: [] },
            { Picture: [] },
            { Shortcut: [] },
          ],
        },
      ],
      ':@': { '@_uuid': uuid },
    });
    let out = builder.build(ast);
    if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
    await fsp.writeFile(objectXmlPath, out, 'utf8');

    const cmdExtDir = path.join(objDir, 'Commands', name, 'Ext');
    await fsp.mkdir(cmdExtDir, { recursive: true });
    const cmdModPath = path.join(cmdExtDir, 'CommandModule.bsl');
    await fsp.writeFile(
      cmdModPath,
      UTF8_BOM +
        `#Область ОбработчикиСобытий\r\n\r\n&НаКлиенте\r\nПроцедура ОбработкаКоманды(ПараметрКоманды, ПараметрыВыполненияКоманды)\r\n\t\r\nКонецПроцедуры\r\n\r\n#КонецОбласти\r\n`,
      'utf8'
    );
    return { uuid, name, filePath: cmdModPath };
  }

  if (kind === 'Template') {
    container.push({ Template: [{ '#text': name }] });
    let out = builder.build(ast);
    if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
    await fsp.writeFile(objectXmlPath, out, 'utf8');

    const tplType = options?.templateType || 'SpreadsheetDocument';
    const tplDir = path.join(objDir, 'Templates');
    const tplExtDir = path.join(tplDir, name, 'Ext');
    await fsp.mkdir(tplExtDir, { recursive: true });
    const tplMetaXml =
      `${MD_XML_HEADER}\r\n` +
      `<MetaDataObject ${MD_ROOT_ATTRS}>\r\n` +
      `\t<Template uuid="${uuid}">\r\n` +
      `\t\t<Properties>\r\n` +
      `\t\t\t<Name>${escXml(name)}</Name>\r\n` +
      `${ruXmlTag('Synonym', humanizeSynonym(name))}\r\n` +
      `\t\t\t<Comment/>\r\n` +
      `\t\t\t<TemplateType>${escXml(tplType)}</TemplateType>\r\n` +
      `\t\t</Properties>\r\n` +
      `\t</Template>\r\n` +
      `</MetaDataObject>\r\n`;
    await fsp.writeFile(path.join(tplDir, `${name}.xml`), tplMetaXml, 'utf8');
    const tplExtPath = path.join(tplExtDir, 'Template.xml');
    await fsp.writeFile(
      tplExtPath,
      `${MD_XML_HEADER}\r\n<document xmlns="http://v8.1c.ru/8.2/data/spreadsheet" xmlns:style="http://v8.1c.ru/8.1/data/ui/style" xmlns:v8="http://v8.1c.ru/8.1/data/core">\r\n\t<height>0</height>\r\n\t<vgRows>0</vgRows>\r\n</document>\r\n`,
      'utf8'
    );
    return { uuid, name, filePath: tplExtPath };
  }

  if (kind === 'TabularSection') {
    const tsNode: OrdNode = {
      TabularSection: [
        {
          InternalInfo: [
            {
              'xr:GeneratedType': [
                { 'xr:TypeId': [{ '#text': crypto.randomUUID() }] },
                { 'xr:ValueId': [{ '#text': crypto.randomUUID() }] },
              ],
              ':@': { '@_name': `${objTag}TabularSection.${objName}.${name}`, '@_category': 'TabularSection' },
            },
            {
              'xr:GeneratedType': [
                { 'xr:TypeId': [{ '#text': crypto.randomUUID() }] },
                { 'xr:ValueId': [{ '#text': crypto.randomUUID() }] },
              ],
              ':@': { '@_name': `${objTag}TabularSectionRow.${objName}.${name}`, '@_category': 'TabularSectionRow' },
            },
          ],
        },
        {
          Properties: [
            { Name: [{ '#text': name }] },
            { Synonym: [] },
            { Comment: [] },
            { ToolTip: [] },
            { FillChecking: [{ '#text': 'DontCheck' }] },
            ...(objTag === 'Catalog' ? [{ Use: [{ '#text': 'ForItem' }] }] : []),
          ],
        },
        { ChildObjects: [] },
      ],
      ':@': { '@_uuid': uuid },
    };
    container.push(tsNode);
  } else if (kind === 'EnumValue') {
    container.push({
      EnumValue: [
        {
          Properties: [
            { Name: [{ '#text': name }] },
            {
              Synonym: [
                {
                  'v8:item': [
                    { 'v8:lang': [{ '#text': 'ru' }] },
                    { 'v8:content': [{ '#text': humanizeSynonym(name) }] },
                  ],
                },
              ],
            },
            { Comment: [] },
          ],
        },
      ],
      ':@': { '@_uuid': uuid },
    });
  } else {
    // Attribute | Dimension | Resource
    const isNumDefault = kind === 'Resource';
    const typeCh: OrdNode[] = isNumDefault
      ? [
          { 'v8:Type': [{ '#text': 'xs:decimal' }] },
          {
            'v8:NumberQualifiers': [
              { 'v8:Digits': [{ '#text': '15' }] },
              { 'v8:FractionDigits': [{ '#text': '2' }] },
              { 'v8:AllowedSign': [{ '#text': 'Any' }] },
            ],
          },
        ]
      : [
          { 'v8:Type': [{ '#text': 'xs:string' }] },
          {
            'v8:StringQualifiers': [
              { 'v8:Length': [{ '#text': '10' }] },
              { 'v8:AllowedLength': [{ '#text': 'Variable' }] },
            ],
          },
        ];

    const attrProps: OrdNode[] = [
      { Name: [{ '#text': name }] },
      { Synonym: [] },
      { Comment: [] },
      { Type: typeCh },
      { PasswordMode: [{ '#text': 'false' }] },
      { Format: [] },
      { EditFormat: [] },
      { ToolTip: [] },
      { MarkNegatives: [{ '#text': 'false' }] },
      { Mask: [] },
      { MultiLine: [{ '#text': 'false' }] },
      { ExtendedEdit: [{ '#text': 'false' }] },
      { MinValue: [], ':@': { '@_xsi:nil': 'true' } },
      { MaxValue: [], ':@': { '@_xsi:nil': 'true' } },
      { FillChecking: [{ '#text': 'DontCheck' }] },
      { ChoiceFoldersAndItems: [{ '#text': 'Items' }] },
      { ChoiceParameterLinks: [] },
      { ChoiceParameters: [] },
      { QuickChoice: [{ '#text': 'Auto' }] },
      { CreateOnInput: [{ '#text': 'Auto' }] },
      { ChoiceForm: [] },
      { LinkByType: [] },
      { ChoiceHistoryOnInput: [{ '#text': 'Auto' }] },
      ...(objTag === 'Catalog' && !options?.tabularSectionName ? [{ Use: [{ '#text': 'ForItem' }] }] : []),
      { Indexing: [{ '#text': 'DontIndex' }] },
      { FullTextSearch: [{ '#text': 'Use' }] },
      { DataHistory: [{ '#text': 'Use' }] },
    ];

    container.push({
      [kind]: [{ Properties: attrProps }],
      ':@': { '@_uuid': uuid },
    });
  }

  let out = builder.build(ast);
  if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
  await fsp.writeFile(objectXmlPath, out, 'utf8');
  return { uuid, name };
}

export async function deleteMetadataChild(
  objectXmlPath: string,
  kind: 'Attribute' | 'Dimension' | 'Resource' | 'TabularSection' | 'EnumValue' | 'Form',
  uuid: string,
  tabularSectionName?: string
): Promise<void> {
  const parser = makeOrderedParser();
  const builder = makeOrderedBuilder();
  const rawXml = await fsp.readFile(objectXmlPath, 'utf8');
  const ast = parser.parse(rawXml) as OrdNode[];
  const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
  if (!mdo) return;
  const objNode = chOf(mdo, 'MetaDataObject').find((n) => {
    const t = tagOf(n);
    return t && t !== 'InternalInfo';
  });
  if (!objNode) return;
  const coNode = findCh(chOf(objNode), 'ChildObjects');
  if (!coNode) return;
  let container = chOf(coNode, 'ChildObjects');

  if (kind === 'Form') {
    const formName = uuid.trim();
    const idx = container.findIndex(
      (c) => tagOf(c) === 'Form' && String(chOf(c, 'Form')[0]?.['#text'] ?? '').trim() === formName
    );
    if (idx !== -1) {
      container.splice(idx, 1);
    }
    const propsNode = findCh(chOf(objNode), 'Properties');
    if (propsNode) {
      const propsCh = chOf(propsNode, 'Properties');
      const suffix = `.Form.${formName}`;
      const defaultFormTags = [
        'DefaultObjectForm',
        'DefaultListForm',
        'DefaultChoiceForm',
        'DefaultFolderForm',
        'DefaultFolderChoiceForm',
        'DefaultRecordForm',
      ];
      for (const t of defaultFormTags) {
        const node = findCh(propsCh, t);
        const val = node ? String(chOf(node, t)[0]?.['#text'] ?? '') : '';
        if (node && val.endsWith(suffix)) {
          node[t] = [];
        }
      }
    }
    const out = builder.build(ast);
    await fsp.writeFile(objectXmlPath, out, 'utf8');

    const objDir = objectXmlPath.replace(/\.xml$/i, '');
    const formMetaPath = path.join(objDir, 'Forms', `${formName}.xml`);
    const formDirPath = path.join(objDir, 'Forms', formName);
    if (fs.existsSync(formMetaPath)) {
      await fsp.unlink(formMetaPath).catch(() => {});
    }
    if (fs.existsSync(formDirPath)) {
      await fsp.rm(formDirPath, { recursive: true, force: true }).catch(() => {});
    }
    return;
  }

  if (tabularSectionName) {
    const tsNode = container.find((c) => {
      if (tagOf(c) !== 'TabularSection') return false;
      const p = findCh(chOf(c, 'TabularSection'), 'Properties');
      const n = p ? findCh(chOf(p, 'Properties'), 'Name') : undefined;
      return n && chOf(n, 'Name')[0]?.['#text'] === tabularSectionName;
    });
    const tsCo = tsNode ? findCh(chOf(tsNode, 'TabularSection'), 'ChildObjects') : undefined;
    if (!tsCo) return;
    container = chOf(tsCo, 'ChildObjects');
  }

  const idx = container.findIndex((c) => tagOf(c) === kind && c[':@']?.['@_uuid'] === uuid);
  if (idx !== -1) {
    container.splice(idx, 1);
    const out = builder.build(ast);
    await fsp.writeFile(objectXmlPath, out, 'utf8');
  }
}

export async function deleteMetadataObject(
  sourceSet: SourceSetInfo,
  obj: IndexedObject
): Promise<void> {
  const spec = CATEGORY_SPECS[obj.category];
  if (fs.existsSync(obj.xmlPath)) {
    await fsp.unlink(obj.xmlPath);
  }
  if (fs.existsSync(obj.dirPath)) {
    await fsp.rm(obj.dirPath, { recursive: true, force: true });
  }
  if (spec) {
    await updateConfigurationChildObjects(sourceSet.absPath, spec.xmlTag, {
      type: 'remove',
      name: obj.name,
    });
  }
}

export interface CreateExtensionParams {
  parentDir: string;
  folderName: string;
  name: string;
  synonym?: string;
  namePrefix: string;
  purpose: 'Customization' | 'AddOn' | 'Patch';
  mainConfigAbsPath?: string;
}

export interface CreateExtensionResult {
  absPath: string;
  name: string;
  synonym: string;
  namePrefix: string;
  purpose: 'Customization' | 'AddOn' | 'Patch';
  sourceSet: SourceSetInfo;
}

const CFE_CONTAINED_CLASS_IDS = [
  '9cd510cd-abfc-11d4-9434-004095e12fc7',
  '9fcd25a0-4822-11d4-9414-008048da11f9',
  'e3687481-0a87-462c-a166-9f34594f9bba',
  '9de14907-ec23-4a07-96f0-85521cb6b53b',
  '51f2d5d8-ea4d-4064-8892-82951750031e',
  'e68182ea-4237-4383-967f-90c1e3370bc7',
  'fb282519-d103-4dd3-bc12-cb271d631dfc',
];

function buildRootAttrsWithVersion(version: string): string {
  return MD_ROOT_ATTRS.replace(/version="[^"]+"/, `version="${escXml(version)}"`);
}

export async function createExtension(params: CreateExtensionParams): Promise<CreateExtensionResult> {
  const cleanName = params.name.trim();
  if (!cleanName || !/^[А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*$/.test(cleanName)) {
    throw new Error('Имя расширения должно быть корректным идентификатором 1С (буквы, цифры, «_», не с цифры).');
  }
  const cleanFolder = (params.folderName || cleanName).trim();
  if (!cleanFolder || /[<>:"/\\|?*]/.test(cleanFolder)) {
    throw new Error('Некорректное имя папки для расширения.');
  }
  let prefix = (params.namePrefix || '').trim();
  if (!prefix) {
    prefix = 'Расш_';
  } else if (!prefix.endsWith('_')) {
    prefix += '_';
  }
  if (!/^[А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*$/.test(prefix)) {
    throw new Error('Префикс имён должен содержать только буквы, цифры и «_».');
  }

  const targetDir = path.join(params.parentDir, cleanFolder);
  const targetCfgPath = path.join(targetDir, 'Configuration.xml');
  if (fs.existsSync(targetCfgPath)) {
    throw new Error(`В папке «${targetDir}» уже существует Configuration.xml.`);
  }

  // Detect XML version, compatibility mode, and Russian language UUID from main configuration
  let xmlVersion = '2.18';
  let compatMode = 'Version8_3_24';
  let interfaceMode = 'TaxiEnableVersion8_2';
  let mainRuLangUuid = '';

  if (params.mainConfigAbsPath) {
    const mainCfgPath = path.join(params.mainConfigAbsPath, 'Configuration.xml');
    if (fs.existsSync(mainCfgPath)) {
      try {
        const mainRaw = await fsp.readFile(mainCfgPath, 'utf8');
        const vm = mainRaw.match(/<MetaDataObject[^>]*\bversion="([^"]+)"/);
        if (vm?.[1]) xmlVersion = vm[1];
        const cm = mainRaw.match(/<ConfigurationExtensionCompatibilityMode>([^<]+)<\/ConfigurationExtensionCompatibilityMode>/)
          ?? mainRaw.match(/<CompatibilityMode>([^<]+)<\/CompatibilityMode>/);
        if (cm?.[1]) compatMode = cm[1].trim();
        const im = mainRaw.match(/<InterfaceCompatibilityMode>([^<]+)<\/InterfaceCompatibilityMode>/);
        if (im?.[1]) interfaceMode = im[1].trim();
      } catch {
        // use defaults
      }
    }
    const mainRuLangPath = path.join(params.mainConfigAbsPath, 'Languages', 'Русский.xml');
    if (fs.existsSync(mainRuLangPath)) {
      try {
        const langRaw = await fsp.readFile(mainRuLangPath, 'utf8');
        const lm = langRaw.match(/<Language\s+uuid="([^"]+)"/);
        if (lm?.[1]) mainRuLangUuid = lm[1];
      } catch {
        // ignore
      }
    }
  }

  const synonym = (params.synonym || '').trim() || humanizeSynonym(cleanName);
  const purpose = params.purpose || 'AddOn';
  const rootAttrs = buildRootAttrsWithVersion(xmlVersion);

  const containedObjectsXml = CFE_CONTAINED_CLASS_IDS.map(
    (classId) =>
      `\t\t\t<xr:ContainedObject>\r\n` +
      `\t\t\t\t<xr:ClassId>${classId}</xr:ClassId>\r\n` +
      `\t\t\t\t<xr:ObjectId>${crypto.randomUUID()}</xr:ObjectId>\r\n` +
      `\t\t\t</xr:ContainedObject>`
  ).join('\r\n');

  const cfgXml =
    `${MD_XML_HEADER}\r\n` +
    `<MetaDataObject ${rootAttrs}>\r\n` +
    `\t<Configuration uuid="${crypto.randomUUID()}">\r\n` +
    `\t\t<InternalInfo>\r\n` +
    `${containedObjectsXml}\r\n` +
    `\t\t</InternalInfo>\r\n` +
    `\t\t<Properties>\r\n` +
    `\t\t\t<ObjectBelonging>Adopted</ObjectBelonging>\r\n` +
    `\t\t\t<Name>${escXml(cleanName)}</Name>\r\n` +
    `${ruXmlTag('Synonym', synonym)}\r\n` +
    `\t\t\t<Comment/>\r\n` +
    `\t\t\t<ConfigurationExtensionPurpose>${purpose}</ConfigurationExtensionPurpose>\r\n` +
    `\t\t\t<KeepMappingToExtendedConfigurationObjectsByIDs>true</KeepMappingToExtendedConfigurationObjectsByIDs>\r\n` +
    `\t\t\t<NamePrefix>${escXml(prefix)}</NamePrefix>\r\n` +
    `\t\t\t<ConfigurationExtensionCompatibilityMode>${escXml(compatMode)}</ConfigurationExtensionCompatibilityMode>\r\n` +
    `\t\t\t<DefaultRunMode>ManagedApplication</DefaultRunMode>\r\n` +
    `\t\t\t<UsePurposes>\r\n` +
    `\t\t\t\t<v8:Value xsi:type="app:ApplicationUsePurpose">PlatformApplication</v8:Value>\r\n` +
    `\t\t\t</UsePurposes>\r\n` +
    `\t\t\t<ScriptVariant>Russian</ScriptVariant>\r\n` +
    `\t\t\t<DefaultRoles/>\r\n` +
    `\t\t\t<Vendor/>\r\n` +
    `\t\t\t<Version>1.0.0.1</Version>\r\n` +
    `\t\t\t<DefaultLanguage>Language.Русский</DefaultLanguage>\r\n` +
    `\t\t\t<BriefInformation/>\r\n` +
    `\t\t\t<DetailedInformation/>\r\n` +
    `\t\t\t<Copyright/>\r\n` +
    `\t\t\t<VendorInformationAddress/>\r\n` +
    `\t\t\t<ConfigurationInformationAddress/>\r\n` +
    `\t\t\t<InterfaceCompatibilityMode>${escXml(interfaceMode)}</InterfaceCompatibilityMode>\r\n` +
    `\t\t</Properties>\r\n` +
    `\t\t<ChildObjects>\r\n` +
    `\t\t\t<Language>Русский</Language>\r\n` +
    `\t\t</ChildObjects>\r\n` +
    `\t</Configuration>\r\n` +
    `</MetaDataObject>\r\n`;

  const langXml =
    `${MD_XML_HEADER}\r\n` +
    `<MetaDataObject ${rootAttrs}>\r\n` +
    `\t<Language uuid="${crypto.randomUUID()}">\r\n` +
    `\t\t<InternalInfo/>\r\n` +
    `\t\t<Properties>\r\n` +
    (mainRuLangUuid ? `\t\t\t<ObjectBelonging>Adopted</ObjectBelonging>\r\n` : '') +
    `\t\t\t<Name>Русский</Name>\r\n` +
    (mainRuLangUuid
      ? `\t\t\t<Comment/>\r\n\t\t\t<ExtendedConfigurationObject>${mainRuLangUuid}</ExtendedConfigurationObject>\r\n`
      : `${ruXmlTag('Synonym', 'Русский')}\r\n\t\t\t<Comment/>\r\n`) +
    `\t\t\t<LanguageCode>ru</LanguageCode>\r\n` +
    `\t\t</Properties>\r\n` +
    `\t</Language>\r\n` +
    `</MetaDataObject>\r\n`;

  await fsp.mkdir(path.join(targetDir, 'Languages'), { recursive: true });
  await fsp.writeFile(targetCfgPath, UTF8_BOM + cfgXml, 'utf8');
  await fsp.writeFile(path.join(targetDir, 'Languages', 'Русский.xml'), UTF8_BOM + langXml, 'utf8');

  const sourceSet: SourceSetInfo = {
    name: cleanFolder,
    type: 'EXTENSION',
    path: cleanFolder,
    absPath: targetDir,
    configName: cleanName,
    configSynonym: synonym,
    vendor: '',
    version: '1.0.0.1',
    isSupportLocked: false,
  };

  return {
    absPath: targetDir,
    name: cleanName,
    synonym,
    namePrefix: prefix,
    purpose,
    sourceSet,
  };
}

export type BorrowChildKind =
  | 'Attribute'
  | 'Dimension'
  | 'Resource'
  | 'TabularSection'
  | 'TabularSectionAttribute'
  | 'EnumValue'
  | 'Command'
  | 'Template';

export interface BorrowChildSpec {
  kind: BorrowChildKind;
  name: string;
  tabularSectionName?: string;
}

export interface BorrowObjectParams {
  sourceObj: IndexedObject;
  targetExtAbsPath: string;
  targetExtName: string;
  formName?: string;
  child?: BorrowChildSpec;
}

export interface BorrowObjectResult {
  ok: boolean;
  alreadyExisted: boolean;
  objectXmlPath: string;
  openedModulePath?: string;
  openedFormXmlPath?: string;
  message: string;
}

const CATEGORY_TO_XML_TAG: Partial<Record<MetadataCategoryKey, string>> = {
  Subsystems: 'Subsystem',
  CommonModules: 'CommonModule',
  SessionParameters: 'SessionParameter',
  Roles: 'Role',
  CommonAttributes: 'CommonAttribute',
  ExchangePlans: 'ExchangePlan',
  FilterCriteria: 'FilterCriterion',
  EventSubscriptions: 'EventSubscription',
  ScheduledJobs: 'ScheduledJob',
  Bots: 'Bot',
  FunctionalOptions: 'FunctionalOption',
  FunctionalOptionsParameters: 'FunctionalOptionsParameter',
  DefinedTypes: 'DefinedType',
  SettingsStorages: 'SettingsStorage',
  CommonCommands: 'CommonCommand',
  CommandGroups: 'CommandGroup',
  CommonForms: 'CommonForm',
  CommonTemplates: 'CommonTemplate',
  CommonPictures: 'CommonPicture',
  XDTOPackages: 'XDTOPackage',
  WebServices: 'WebService',
  HTTPServices: 'HTTPService',
  WSReferences: 'WSReference',
  WebSocketClients: 'WebSocketClient',
  IntegrationServices: 'IntegrationService',
  PaletteColors: 'PaletteColor',
  StyleItems: 'StyleItem',
  Styles: 'Style',
  Languages: 'Language',
  Constants: 'Constant',
  Catalogs: 'Catalog',
  Documents: 'Document',
  DocumentJournals: 'DocumentJournal',
  Enums: 'Enum',
  Reports: 'Report',
  DataProcessors: 'DataProcessor',
  ChartsOfCharacteristicTypes: 'ChartOfCharacteristicTypes',
  ChartsOfAccounts: 'ChartOfAccounts',
  ChartsOfCalculationTypes: 'ChartOfCalculationTypes',
  InformationRegisters: 'InformationRegister',
  AccumulationRegisters: 'AccumulationRegister',
  AccountingRegisters: 'AccountingRegister',
  CalculationRegisters: 'CalculationRegister',
  BusinessProcesses: 'BusinessProcess',
  Tasks: 'Task',
  ExternalDataSources: 'ExternalDataSource',
};

function extractGeneratedTypesFromSource(sourceRaw: string): string[] {
  const out: string[] = [];
  const firstInternal = sourceRaw.match(/<InternalInfo>([\s\S]*?)<\/InternalInfo>/);
  if (!firstInternal) return out;
  const block = firstInternal[1];
  const seen = new Set<string>();
  const re = /<xr:GeneratedType\s+name="([^"]+)"\s+category="([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    const key = `${m[1]}|${m[2]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(
      `\t\t\t<xr:GeneratedType name="${escXml(m[1])}" category="${escXml(m[2])}">\r\n` +
        `\t\t\t\t<xr:TypeId>${crypto.randomUUID()}</xr:TypeId>\r\n` +
        `\t\t\t\t<xr:ValueId>${crypto.randomUUID()}</xr:ValueId>\r\n` +
        `\t\t\t</xr:GeneratedType>`
    );
  }
  return out;
}

function sanitizeFormChildrenForExtension(nodes: OrdNode[]): OrdNode[] {
  const STRIP_ROOT_TAGS = new Set([
    'Attributes',
    'Commands',
    'Parameters',
    'CommandInterface',
    'Events',
    'BaseForm',
    'FunctionalOptions',
  ]);
  const STRIP_ITEM_TAGS = new Set([
    'DataPath',
    'Events',
    'ChoiceParameterLinks',
    'LinkByType',
    'TypeLink',
    'FunctionalOptions',
    'ChoiceForm',
  ]);

  const sanitizeRecursive = (list: OrdNode[], isRoot: boolean): OrdNode[] => {
    const out: OrdNode[] = [];
    for (const node of list) {
      const t = tagOf(node);
      if (!t || t === '#text') continue;
      if (isRoot && STRIP_ROOT_TAGS.has(t)) continue;
      if (!isRoot && STRIP_ITEM_TAGS.has(t)) continue;

      if (!isRoot && t === 'CommandName') {
        out.push({ CommandName: [{ '#text': '0' }] });
        continue;
      }

      const children = chOf(node, t);
      const hasOnlyText = children.length === 1 && '#text' in children[0];
      const cloned: OrdNode = {
        [t]: hasOnlyText ? children.map((c) => ({ ...c })) : sanitizeRecursive(children, false),
      };
      if (node[':@']) cloned[':@'] = { ...(node[':@'] as Record<string, string>) };
      out.push(cloned);
    }
    return out;
  };

  const sanitized = sanitizeRecursive(nodes, true);
  sanitized.push({ Attributes: [] });
  return sanitized;
}

function buildAdoptedFormXml(srcFormRaw: string, xmlVersion: string): string {
  const parser = makeOrderedParser();
  const builder = makeOrderedBuilder();
  const ast = parser.parse(srcFormRaw) as OrdNode[];
  const formNode = ast.find((n) => tagOf(n) === 'Form');
  if (!formNode) {
    return (
      `${MD_XML_HEADER}\r\n` +
      `<Form xmlns="http://v8.1c.ru/8.3/xcf/logform" version="${escXml(xmlVersion)}">\r\n` +
      `\t<AutoCommandBar name="ФормаКоманднаяПанель" id="-1"/>\r\n` +
      `\t<Attributes/>\r\n` +
      `\t<BaseForm version="${escXml(xmlVersion)}">\r\n` +
      `\t\t<AutoCommandBar name="ФормаКоманднаяПанель" id="-1"/>\r\n` +
      `\t\t<Attributes/>\r\n` +
      `\t</BaseForm>\r\n` +
      `</Form>\r\n`
    );
  }

  const formAttrs: Record<string, string> = { ...((formNode[':@'] as Record<string, string>) || {}) };
  const effectiveVersion = String(formAttrs['@_version'] || xmlVersion || '2.18');
  formAttrs['@_version'] = effectiveVersion;

  const srcChildren = chOf(formNode, 'Form');
  const mainChildren = sanitizeFormChildrenForExtension(srcChildren);
  const baseChildren = sanitizeFormChildrenForExtension(srcChildren);

  const adoptedAst: OrdNode[] = [
    {
      Form: [
        ...mainChildren,
        {
          BaseForm: baseChildren,
          ':@': { '@_version': effectiveVersion },
        },
      ],
      ':@': formAttrs,
    },
  ];

  let out = builder.build(adoptedAst);
  if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
  return out.replace(/^\uFEFF/, '');
}

async function addFormRefToObjectXml(objectXmlPath: string, formName: string): Promise<void> {
  const raw = await fsp.readFile(objectXmlPath, 'utf8');
  const parser = makeOrderedParser();
  const builder = makeOrderedBuilder();
  const ast = parser.parse(raw) as OrdNode[];
  const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
  if (!mdo) return;
  const objNode = chOf(mdo, 'MetaDataObject').find((n) => {
    const t = tagOf(n);
    return t && t !== '#text';
  });
  if (!objNode) return;
  const objChildren = chOf(objNode);
  let coNode = findCh(objChildren, 'ChildObjects');
  if (!coNode) {
    coNode = { ChildObjects: [] };
    objChildren.push(coNode);
  }
  const items = chOf(coNode, 'ChildObjects');
  const exists = items.some((c) => tagOf(c) === 'Form' && chOf(c, 'Form')[0]?.['#text'] === formName);
  if (!exists) {
    items.push({ Form: [{ '#text': formName }] });
    let out = builder.build(ast);
    if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
    await fsp.writeFile(objectXmlPath, UTF8_BOM + out.replace(/^\uFEFF/, ''), 'utf8');
  }
}

export async function borrowObjectToExtension(params: BorrowObjectParams): Promise<BorrowObjectResult> {
  const { sourceObj, targetExtAbsPath, targetExtName, formName } = params;
  if (!fs.existsSync(sourceObj.xmlPath)) {
    throw new Error(`Не найден XML исходного объекта: ${sourceObj.xmlPath}`);
  }
  const extCfgPath = path.join(targetExtAbsPath, 'Configuration.xml');
  if (!fs.existsSync(extCfgPath)) {
    throw new Error(`Не найден Configuration.xml расширения: ${extCfgPath}`);
  }

  const sourceRaw = await fsp.readFile(sourceObj.xmlPath, 'utf8');
  const extCfgRaw = await fsp.readFile(extCfgPath, 'utf8');

  const xmlVersion =
    extCfgRaw.match(/<MetaDataObject[^>]*\bversion="([^"]+)"/)?.[1] ||
    sourceRaw.match(/<MetaDataObject[^>]*\bversion="([^"]+)"/)?.[1] ||
    '2.18';
  const rootAttrs = buildRootAttrsWithVersion(xmlVersion);

  // Extract root tag and uuid from source object XML
  const rootMatch = sourceRaw.match(/<([A-Za-z][A-Za-z0-9]*)\s+uuid="([^"]+)"/);
  const xmlTag = CATEGORY_TO_XML_TAG[sourceObj.category] || rootMatch?.[1];
  const extendedUuid = rootMatch?.[2];
  if (!xmlTag || !extendedUuid) {
    throw new Error(`Не удалось определить тип и UUID объекта «${sourceObj.name}» в основной конфигурации.`);
  }

  const targetCatDir = path.join(targetExtAbsPath, sourceObj.category);
  const targetXmlPath = path.join(targetCatDir, `${sourceObj.name}.xml`);
  const targetObjDir = path.join(targetCatDir, sourceObj.name);
  const alreadyExisted = fs.existsSync(targetXmlPath);

  let openedModulePath: string | undefined;
  let openedFormXmlPath: string | undefined;

  if (!alreadyExisted) {
    await fsp.mkdir(targetCatDir, { recursive: true });
    const genTypes = extractGeneratedTypesFromSource(sourceRaw);
    const propStates: string[] = [];
    if (sourceObj.category === 'CommonModules') {
      propStates.push(
        `\t\t\t<xr:PropertyState>\r\n` +
          `\t\t\t\t<xr:Property>Module</xr:Property>\r\n` +
          `\t\t\t\t<xr:State>Extended</xr:State>\r\n` +
          `\t\t\t</xr:PropertyState>`
      );
    }

    const internalItems = [...genTypes, ...propStates];
    const internalInfoXml =
      internalItems.length > 0
        ? `\t\t<InternalInfo>\r\n${internalItems.join('\r\n')}\r\n\t\t</InternalInfo>\r\n`
        : `\t\t<InternalInfo/>\r\n`;

    let extraProps = '';
    if (sourceObj.category === 'CommonModules') {
      const copyFlag = (tag: string, fallback: string) => {
        const m = sourceRaw.match(new RegExp(`<${tag}>([^<]+)</${tag}>`));
        return `\t\t\t<${tag}>${m ? m[1].trim() : fallback}</${tag}>\r\n`;
      };
      extraProps =
        copyFlag('Global', 'false') +
        copyFlag('ClientManagedApplication', 'false') +
        copyFlag('Server', 'true') +
        copyFlag('ExternalConnection', 'false') +
        copyFlag('ClientOrdinaryApplication', 'false') +
        copyFlag('ServerCall', 'false');
    } else if (sourceObj.category === 'Documents') {
      const copyProp = (tag: string) => {
        const m = sourceRaw.match(new RegExp(`<${tag}>([^<]+)</${tag}>`));
        return m ? `\t\t\t<${tag}>${m[1].trim()}</${tag}>\r\n` : '';
      };
      extraProps =
        copyProp('NumberType') +
        copyProp('NumberLength') +
        copyProp('NumberAllowedLength') +
        `\t\t\t<RegisterRecords/>\r\n`;
    } else if (sourceObj.category === 'CommonForms') {
      extraProps = `\t\t\t<FormType>Managed</FormType>\r\n`;
    }

    const hasChildObjects =
      sourceObj.category !== 'CommonModules' &&
      sourceObj.category !== 'Constants' &&
      sourceObj.category !== 'CommonForms' &&
      sourceObj.category !== 'CommonTemplates' &&
      sourceObj.category !== 'CommonPictures' &&
      sourceObj.category !== 'Roles' &&
      sourceObj.category !== 'SessionParameters' &&
      sourceObj.category !== 'EventSubscriptions' &&
      sourceObj.category !== 'ScheduledJobs';

    const adoptedXml =
      `${MD_XML_HEADER}\r\n` +
      `<MetaDataObject ${rootAttrs}>\r\n` +
      `\t<${xmlTag} uuid="${crypto.randomUUID()}">\r\n` +
      internalInfoXml +
      `\t\t<Properties>\r\n` +
      `\t\t\t<ObjectBelonging>Adopted</ObjectBelonging>\r\n` +
      `\t\t\t<Name>${escXml(sourceObj.name)}</Name>\r\n` +
      `\t\t\t<Comment/>\r\n` +
      `\t\t\t<ExtendedConfigurationObject>${extendedUuid}</ExtendedConfigurationObject>\r\n` +
      extraProps +
      `\t\t</Properties>\r\n` +
      (hasChildObjects ? `\t\t<ChildObjects/>\r\n` : '') +
      `\t</${xmlTag}>\r\n` +
      `</MetaDataObject>\r\n`;

    await fsp.writeFile(targetXmlPath, UTF8_BOM + adoptedXml, 'utf8');
    await updateConfigurationChildObjects(targetExtAbsPath, xmlTag, { type: 'add', name: sourceObj.name });

    // Create starter BSL module for immediate editing if not borrowing a specific form or child element
    if (!formName && !params.child) {
      const extDir = path.join(targetObjDir, 'Ext');
      if (sourceObj.category === 'CommonModules') {
        await fsp.mkdir(extDir, { recursive: true });
        const modPath = path.join(extDir, 'Module.bsl');
        if (!fs.existsSync(modPath)) {
          await fsp.writeFile(
            modPath,
            UTF8_BOM +
              `// Заимствованный общий модуль: ${sourceObj.name}\r\n` +
              `// Используйте аннотации &Перед("ИмяМетода"), &После("ИмяМетода") или &Вместо("ИмяМетода")\r\n\r\n` +
              `#Область СлужебныеПроцедурыИФункции\r\n\r\n#КонецОбласти\r\n`,
            'utf8'
          );
        }
        openedModulePath = modPath;
      } else if (
        sourceObj.category === 'Catalogs' ||
        sourceObj.category === 'Documents' ||
        sourceObj.category === 'DataProcessors' ||
        sourceObj.category === 'Reports'
      ) {
        await fsp.mkdir(extDir, { recursive: true });
        const modPath = path.join(extDir, 'ObjectModule.bsl');
        if (!fs.existsSync(modPath)) {
          await fsp.writeFile(
            modPath,
            UTF8_BOM +
              `// Модуль объекта (расширение): ${sourceObj.name}\r\n` +
              `// Используйте &Перед("ПередЗаписью"), &После("ОбработкаПроведения") и т.д.\r\n\r\n` +
              `#Область ОбработчикиСобытий\r\n\r\n#КонецОбласти\r\n`,
            'utf8'
          );
        }
        openedModulePath = modPath;
      } else if (
        sourceObj.category === 'InformationRegisters' ||
        sourceObj.category === 'AccumulationRegisters'
      ) {
        await fsp.mkdir(extDir, { recursive: true });
        const modPath = path.join(extDir, 'RecordSetModule.bsl');
        if (!fs.existsSync(modPath)) {
          await fsp.writeFile(
            modPath,
            UTF8_BOM +
              `// Модуль набора записей (расширение): ${sourceObj.name}\r\n\r\n` +
              `#Область ОбработчикиСобытий\r\n\r\n#КонецОбласти\r\n`,
            'utf8'
          );
        }
        openedModulePath = modPath;
      }
    }
  }

  // Borrow a specific Form if requested
  if (formName) {
    const srcFormDescPath = path.join(sourceObj.dirPath, 'Forms', `${formName}.xml`);
    if (!fs.existsSync(srcFormDescPath)) {
      throw new Error(`Не найдено описание формы «${formName}»: ${srcFormDescPath}`);
    }
    const srcFormDescRaw = await fsp.readFile(srcFormDescPath, 'utf8');
    const formUuidMatch = srcFormDescRaw.match(/<Form\s+uuid="([^"]+)"/);
    if (!formUuidMatch?.[1]) {
      throw new Error(`Не удалось прочитать UUID формы «${formName}».`);
    }
    const formExtendedUuid = formUuidMatch[1];
    const formType = srcFormDescRaw.match(/<FormType>([^<]+)<\/FormType>/)?.[1]?.trim() || 'Managed';

    const targetFormsDir = path.join(targetObjDir, 'Forms');
    const targetFormDescPath = path.join(targetFormsDir, `${formName}.xml`);
    const targetFormExtDir = path.join(targetFormsDir, formName, 'Ext');
    const targetFormXmlPath = path.join(targetFormExtDir, 'Form.xml');
    const targetFormModDir = path.join(targetFormExtDir, 'Form');
    const targetFormModPath = path.join(targetFormModDir, 'Module.bsl');

    if (!fs.existsSync(targetFormDescPath)) {
      await fsp.mkdir(targetFormModDir, { recursive: true });
      const adoptedFormDesc =
        `${MD_XML_HEADER}\r\n` +
        `<MetaDataObject ${rootAttrs}>\r\n` +
        `\t<Form uuid="${crypto.randomUUID()}">\r\n` +
        `\t\t<InternalInfo>\r\n` +
        `\t\t\t<xr:PropertyState>\r\n` +
        `\t\t\t\t<xr:Property>Form</xr:Property>\r\n` +
        `\t\t\t\t<xr:State>Extended</xr:State>\r\n` +
        `\t\t\t</xr:PropertyState>\r\n` +
        `\t\t</InternalInfo>\r\n` +
        `\t\t<Properties>\r\n` +
        `\t\t\t<ObjectBelonging>Adopted</ObjectBelonging>\r\n` +
        `\t\t\t<Name>${escXml(formName)}</Name>\r\n` +
        `\t\t\t<Comment/>\r\n` +
        `\t\t\t<ExtendedConfigurationObject>${formExtendedUuid}</ExtendedConfigurationObject>\r\n` +
        `\t\t\t<FormType>${escXml(formType)}</FormType>\r\n` +
        `\t\t</Properties>\r\n` +
        `\t</Form>\r\n` +
        `</MetaDataObject>\r\n`;
      await fsp.writeFile(targetFormDescPath, UTF8_BOM + adoptedFormDesc, 'utf8');
      await addFormRefToObjectXml(targetXmlPath, formName);

      // Build proper 1C adopted Form.xml (with <BaseForm> and without base DataPaths/Events/Attributes)
      const srcFormXmlPath = path.join(sourceObj.dirPath, 'Forms', formName, 'Ext', 'Form.xml');
      if (fs.existsSync(srcFormXmlPath)) {
        const srcFormRaw = await fsp.readFile(srcFormXmlPath, 'utf8');
        const adoptedFormXml = buildAdoptedFormXml(srcFormRaw, xmlVersion);
        await fsp.writeFile(targetFormXmlPath, UTF8_BOM + adoptedFormXml, 'utf8');
      } else {
        await fsp.writeFile(
          targetFormXmlPath,
          UTF8_BOM +
            `${MD_XML_HEADER}\r\n` +
            `<Form xmlns="http://v8.1c.ru/8.3/xcf/logform" version="${escXml(xmlVersion)}">\r\n` +
            `\t<AutoCommandBar name="ФормаКоманднаяПанель" id="-1"/>\r\n` +
            `\t<Attributes/>\r\n` +
            `\t<BaseForm version="${escXml(xmlVersion)}">\r\n` +
            `\t\t<AutoCommandBar name="ФормаКоманднаяПанель" id="-1"/>\r\n` +
            `\t\t<Attributes/>\r\n` +
            `\t</BaseForm>\r\n` +
            `</Form>\r\n`,
          'utf8'
        );
      }

      await fsp.writeFile(
        targetFormModPath,
        UTF8_BOM +
          `// Заимствованная форма: ${sourceObj.name}.${formName}\r\n` +
          `// Пример: &После("ПриСозданииНаСервере")\r\n\r\n` +
          `#Область ОбработчикиСобытийФормы\r\n\r\n#КонецОбласти\r\n`,
        'utf8'
      );
    }
    openedFormXmlPath = targetFormXmlPath;
    openedModulePath = targetFormModPath;
  }

  // Borrow a specific child metadata element (Attribute, Dimension, Resource, TabularSection, TabularSectionAttribute, EnumValue, Command, Template)
  let childAlreadyExisted = false;
  if (params.child) {
    const child = params.child;
    const parser = makeOrderedParser();
    const builder = makeOrderedBuilder();

    const getChildPropText = (node: OrdNode, tag: string, propTag: string): string => {
      const props = findCh(chOf(node, tag), 'Properties');
      if (!props) return '';
      const p = findCh(chOf(props, 'Properties'), propTag);
      if (!p) return '';
      const t = chOf(p, propTag)[0]?.['#text'];
      return t !== undefined ? String(t) : '';
    };

    const getNodeUuid = (node: OrdNode): string => {
      const attrs = node[':@'] as Record<string, unknown> | undefined;
      return attrs && typeof attrs['@_uuid'] === 'string' ? attrs['@_uuid'] : '';
    };

    const findObjChildObjects = (ast: OrdNode[]): OrdNode[] => {
      const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
      if (!mdo) throw new Error('Некорректный XML: не найден узел MetaDataObject.');
      const objNode = chOf(mdo, 'MetaDataObject').find((n) => {
        const t = tagOf(n);
        return t && t !== '#text';
      });
      if (!objNode) throw new Error('Некорректный XML: не найден корневой узел объекта.');
      const objChildren = chOf(objNode);
      let coNode = findCh(objChildren, 'ChildObjects');
      if (!coNode) {
        coNode = { ChildObjects: [] };
        objChildren.push(coNode);
      }
      return chOf(coNode, 'ChildObjects');
    };

    const saveTargetAst = async (ast: OrdNode[]) => {
      let out = builder.build(ast);
      if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
      await fsp.writeFile(targetXmlPath, UTF8_BOM + out.replace(/^\uFEFF/, ''), 'utf8');
    };

    const buildAdoptedSimpleNode = (
      tag: string,
      name: string,
      srcUuid: string,
      extraPropsNodes: OrdNode[] = []
    ): OrdNode => ({
      [tag]: [
        {
          Properties: [
            { ObjectBelonging: [{ '#text': 'Adopted' }] },
            { Name: [{ '#text': name }] },
            { Comment: [] },
            { ExtendedConfigurationObject: [{ '#text': srcUuid }] },
            ...extraPropsNodes,
          ],
        },
      ],
      ':@': { '@_uuid': crypto.randomUUID() },
    });

    const buildAdoptedTsNode = (srcTsNode: OrdNode, tsName: string, srcTsUuid: string): OrdNode => {
      const srcInternal = findCh(chOf(srcTsNode, 'TabularSection'), 'InternalInfo');
      const genTypeNodes: OrdNode[] = [];
      if (srcInternal) {
        for (const gt of chOf(srcInternal, 'InternalInfo')) {
          if (tagOf(gt) !== 'xr:GeneratedType') continue;
          const gtAttrs = gt[':@'] as Record<string, unknown> | undefined;
          const gtName = String(gtAttrs?.['@_name'] || '');
          const gtCat = String(gtAttrs?.['@_category'] || '');
          if (gtName && gtCat) {
            genTypeNodes.push({
              'xr:GeneratedType': [
                { 'xr:TypeId': [{ '#text': crypto.randomUUID() }] },
                { 'xr:ValueId': [{ '#text': crypto.randomUUID() }] },
              ],
              ':@': { '@_name': gtName, '@_category': gtCat },
            });
          }
        }
      }
      return {
        TabularSection: [
          { InternalInfo: genTypeNodes },
          {
            Properties: [
              { ObjectBelonging: [{ '#text': 'Adopted' }] },
              { Name: [{ '#text': tsName }] },
              { Comment: [] },
              { ExtendedConfigurationObject: [{ '#text': srcTsUuid }] },
            ],
          },
          { ChildObjects: [] },
        ],
        ':@': { '@_uuid': crypto.randomUUID() },
      };
    };

    const targetRaw = await fsp.readFile(targetXmlPath, 'utf8');
    const targetAst = parser.parse(targetRaw) as OrdNode[];
    const targetCo = findObjChildObjects(targetAst);

    if (child.kind === 'Template') {
      const srcTplDescPath = path.join(sourceObj.dirPath, 'Templates', `${child.name}.xml`);
      if (!fs.existsSync(srcTplDescPath)) {
        throw new Error(`Не найдено описание макета «${child.name}»: ${srcTplDescPath}`);
      }
      const srcTplRaw = await fsp.readFile(srcTplDescPath, 'utf8');
      const tplUuidMatch = srcTplRaw.match(/<Template\s+uuid="([^"]+)"/);
      if (!tplUuidMatch?.[1]) {
        throw new Error(`Не удалось прочитать UUID макета «${child.name}».`);
      }
      const tplType = srcTplRaw.match(/<TemplateType>([^<]+)<\/TemplateType>/)?.[1]?.trim() || 'SpreadsheetDocument';
      const targetTplsDir = path.join(targetObjDir, 'Templates');
      const targetTplDescPath = path.join(targetTplsDir, `${child.name}.xml`);
      if (fs.existsSync(targetTplDescPath)) {
        childAlreadyExisted = true;
      } else {
        await fsp.mkdir(targetTplsDir, { recursive: true });
        const adoptedTplDesc =
          `${MD_XML_HEADER}\r\n` +
          `<MetaDataObject ${rootAttrs}>\r\n` +
          `\t<Template uuid="${crypto.randomUUID()}">\r\n` +
          `\t\t<Properties>\r\n` +
          `\t\t\t<ObjectBelonging>Adopted</ObjectBelonging>\r\n` +
          `\t\t\t<Name>${escXml(child.name)}</Name>\r\n` +
          `\t\t\t<Comment/>\r\n` +
          `\t\t\t<ExtendedConfigurationObject>${tplUuidMatch[1]}</ExtendedConfigurationObject>\r\n` +
          `\t\t\t<TemplateType>${escXml(tplType)}</TemplateType>\r\n` +
          `\t\t</Properties>\r\n` +
          `\t</Template>\r\n` +
          `</MetaDataObject>\r\n`;
        await fsp.writeFile(targetTplDescPath, UTF8_BOM + adoptedTplDesc, 'utf8');
      }
      const hasTplRef = targetCo.some((c) => tagOf(c) === 'Template' && chOf(c, 'Template')[0]?.['#text'] === child.name);
      if (!hasTplRef) {
        targetCo.push({ Template: [{ '#text': child.name }] });
        await saveTargetAst(targetAst);
      }
    } else {
      const sourceAst = parser.parse(sourceRaw) as OrdNode[];
      const sourceCo = findObjChildObjects(sourceAst);

      if (child.kind === 'TabularSection' || child.kind === 'TabularSectionAttribute') {
        const tsName = child.kind === 'TabularSection' ? child.name : child.tabularSectionName || '';
        const srcTsNode = sourceCo.find(
          (c) => tagOf(c) === 'TabularSection' && getChildPropText(c, 'TabularSection', 'Name') === tsName
        );
        if (!srcTsNode) {
          throw new Error(`Табличная часть «${tsName}» не найдена в исходном объекте «${sourceObj.name}».`);
        }
        const srcTsUuid = getNodeUuid(srcTsNode);
        if (!srcTsUuid) {
          throw new Error(`Не удалось определить UUID табличной части «${tsName}».`);
        }

        let targetTsNode = targetCo.find(
          (c) => tagOf(c) === 'TabularSection' && getChildPropText(c, 'TabularSection', 'Name') === tsName
        );
        let modified = false;
        if (!targetTsNode) {
          targetTsNode = buildAdoptedTsNode(srcTsNode, tsName, srcTsUuid);
          targetCo.push(targetTsNode);
          modified = true;
        } else if (child.kind === 'TabularSection') {
          childAlreadyExisted = true;
        }

        if (child.kind === 'TabularSectionAttribute') {
          const srcTsCoNode = findCh(chOf(srcTsNode, 'TabularSection'), 'ChildObjects');
          const srcTsAttrs = srcTsCoNode ? chOf(srcTsCoNode, 'ChildObjects') : [];
          const srcAttrNode = srcTsAttrs.find(
            (c) => tagOf(c) === 'Attribute' && getChildPropText(c, 'Attribute', 'Name') === child.name
          );
          if (!srcAttrNode) {
            throw new Error(`Реквизит «${child.name}» не найден в табличной части «${tsName}».`);
          }
          const srcAttrUuid = getNodeUuid(srcAttrNode);
          if (!srcAttrUuid) {
            throw new Error(`Не удалось определить UUID реквизита «${child.name}».`);
          }
          const tsChildren = chOf(targetTsNode, 'TabularSection');
          let targetTsCoNode = findCh(tsChildren, 'ChildObjects');
          if (!targetTsCoNode) {
            targetTsCoNode = { ChildObjects: [] };
            tsChildren.push(targetTsCoNode);
          }
          const targetTsAttrs = chOf(targetTsCoNode, 'ChildObjects');
          const attrExists = targetTsAttrs.some(
            (c) => tagOf(c) === 'Attribute' && getChildPropText(c, 'Attribute', 'Name') === child.name
          );
          if (attrExists) {
            childAlreadyExisted = true;
          } else {
            targetTsAttrs.push(buildAdoptedSimpleNode('Attribute', child.name, srcAttrUuid));
            modified = true;
          }
        }
        if (modified) {
          await saveTargetAst(targetAst);
        }
      } else {
        const tag = child.kind;
        const srcChildNode = sourceCo.find(
          (c) => tagOf(c) === tag && getChildPropText(c, tag, 'Name') === child.name
        );
        if (!srcChildNode) {
          throw new Error(`Элемент «${child.name}» не найден в исходном объекте «${sourceObj.name}».`);
        }
        const srcChildUuid = getNodeUuid(srcChildNode);
        if (!srcChildUuid) {
          throw new Error(`Не удалось определить UUID элемента «${child.name}».`);
        }
        const alreadyHasChild = targetCo.some(
          (c) => tagOf(c) === tag && getChildPropText(c, tag, 'Name') === child.name
        );
        if (alreadyHasChild) {
          childAlreadyExisted = true;
        } else {
          const extraPropsNodes: OrdNode[] = [];
          if (tag === 'Command') {
            const grp = getChildPropText(srcChildNode, 'Command', 'Group');
            if (grp) extraPropsNodes.push({ Group: [{ '#text': grp }] });
          }
          targetCo.push(buildAdoptedSimpleNode(tag, child.name, srcChildUuid, extraPropsNodes));
          await saveTargetAst(targetAst);
        }
        if (tag === 'Command') {
          const cmdExtDir = path.join(targetObjDir, 'Commands', child.name, 'Ext');
          const cmdModPath = path.join(cmdExtDir, 'CommandModule.bsl');
          if (!fs.existsSync(cmdModPath)) {
            await fsp.mkdir(cmdExtDir, { recursive: true });
            await fsp.writeFile(
              cmdModPath,
              UTF8_BOM +
                `// Заимствованная команда: ${sourceObj.name}.${child.name}\r\n\r\n` +
                `#Область ОбработчикиСобытий\r\n\r\n#КонецОбласти\r\n`,
              'utf8'
            );
          }
          openedModulePath = cmdModPath;
        }
      }
    }
  }

  const childKindLabels: Record<BorrowChildKind, string> = {
    Attribute: 'Реквизит',
    Dimension: 'Измерение',
    Resource: 'Ресурс',
    TabularSection: 'Табличная часть',
    TabularSectionAttribute: 'Реквизит ТЧ',
    EnumValue: 'Значение перечисления',
    Command: 'Команда',
    Template: 'Макет',
  };

  const childFullName = params.child
    ? params.child.tabularSectionName
      ? `${sourceObj.name}.${params.child.tabularSectionName}.${params.child.name}`
      : `${sourceObj.name}.${params.child.name}`
    : '';

  return {
    ok: true,
    alreadyExisted: params.child ? childAlreadyExisted : alreadyExisted && !formName,
    objectXmlPath: targetXmlPath,
    openedModulePath,
    openedFormXmlPath,
    message: params.child
      ? childAlreadyExisted
        ? `${childKindLabels[params.child.kind]} «${childFullName}» уже присутствует в расширении «${targetExtName}».`
        : `${childKindLabels[params.child.kind]} «${childFullName}» добавлен(а) в расширение «${targetExtName}».`
      : formName
      ? `Форма «${sourceObj.name}.${formName}» добавлена в расширение «${targetExtName}».`
      : alreadyExisted
      ? `Объект «${sourceObj.name}» уже присутствует в расширении «${targetExtName}».`
      : `Объект «${sourceObj.name}» добавлен в расширение «${targetExtName}».`,
  };
}

export async function loadMetadataFormProps(
  objectXmlPath: string,
  formName: string,
  objectName: string,
  categoryLabel: string,
  isLocked: boolean
): Promise<MetadataFormProps> {
  const objDir = objectXmlPath.replace(/\.xml$/i, '');
  const formMetaXmlPath = path.join(objDir, 'Forms', `${formName}.xml`);
  const formXmlPath = path.join(objDir, 'Forms', formName, 'Ext', 'Form.xml');
  const modulePath = path.join(objDir, 'Forms', formName, 'Ext', 'Form', 'Module.bsl');

  const result: MetadataFormProps = {
    objectXmlPath,
    objectName,
    categoryLabel,
    formMetaXmlPath,
    formXmlPath,
    modulePath,
    uuid: '',
    originalName: formName,
    name: formName,
    synonym: humanizeSynonym(formName),
    comment: '',
    formType: 'Managed',
    includeHelpInContents: false,
    usePurposes: ['PlatformApplication'],
    extendedPresentation: '',
    explanation: '',
    isLocked,
  };

  if (!fs.existsSync(formMetaXmlPath)) {
    return result;
  }

  try {
    const raw = await fsp.readFile(formMetaXmlPath, 'utf8');
    const parsed = makeObjectParser().parse(raw) as Record<string, unknown>;
    const mdo = (parsed.MetaDataObject ?? {}) as Record<string, unknown>;
    const formNode = (mdo.Form ?? {}) as Record<string, unknown>;
    const props = (formNode.Properties ?? {}) as Record<string, unknown>;

    result.uuid = String(formNode['@_uuid'] ?? '');
    result.name = String(props.Name ?? formName);
    result.originalName = result.name;
    result.synonym = getRuText(props.Synonym);
    result.comment = typeof props.Comment === 'string' ? props.Comment : '';
    result.formType = String(props.FormType ?? 'Managed');
    result.includeHelpInContents = String(props.IncludeHelpInContents ?? 'false') === 'true';
    result.extendedPresentation = getRuText(props.ExtendedPresentation);
    result.explanation = getRuText(props.Explanation);

    const up = props.UsePurposes as Record<string, unknown> | undefined;
    if (up) {
      const vals = asArray(up['v8:Value'] ?? up['Value']).map((v) =>
        typeof v === 'string' ? v : String((v as Record<string, unknown>)['#text'] ?? '')
      ).filter(Boolean);
      if (vals.length > 0) result.usePurposes = vals;
    }
  } catch {
    // keep defaults if XML is incomplete
  }

  return result;
}

export async function saveMetadataFormProps(input: MetadataFormProps): Promise<MetadataFormProps> {
  const newName = input.name.trim();
  if (!newName || !/^[А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*$/.test(newName)) {
    throw new Error(`Недопустимое имя формы «${input.name}». Используйте только буквы, цифры и подчёркивание.`);
  }

  const objDir = input.objectXmlPath.replace(/\.xml$/i, '');
  const formsDir = path.join(objDir, 'Forms');
  let metaPath = input.formMetaXmlPath;
  let formDir = path.join(formsDir, input.originalName);
  let formXmlPath = input.formXmlPath;
  let modulePath = input.modulePath;

  const renamed = newName !== input.originalName;
  if (renamed) {
    const nextMetaPath = path.join(formsDir, `${newName}.xml`);
    const nextFormDir = path.join(formsDir, newName);
    if (fs.existsSync(nextMetaPath) || fs.existsSync(nextFormDir)) {
      throw new Error(`Форма с именем «${newName}» уже существует.`);
    }
    if (fs.existsSync(metaPath)) {
      await fsp.rename(metaPath, nextMetaPath);
    }
    if (fs.existsSync(formDir)) {
      await fsp.rename(formDir, nextFormDir);
    }
    metaPath = nextMetaPath;
    formDir = nextFormDir;
    formXmlPath = path.join(nextFormDir, 'Ext', 'Form.xml');
    modulePath = path.join(nextFormDir, 'Ext', 'Form', 'Module.bsl');

    // Update parent object XML: <Form> and Default*Form / Auxiliary*Form references
    if (fs.existsSync(input.objectXmlPath)) {
      const rawObj = await fsp.readFile(input.objectXmlPath, 'utf8');
      const parser = makeOrderedParser();
      const builder = makeOrderedBuilder();
      const ast = parser.parse(rawObj) as OrdNode[];
      const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
      const objNode = mdo
        ? chOf(mdo, 'MetaDataObject').find((n) => {
            const t = tagOf(n);
            return t && t !== '#text';
          })
        : undefined;
      if (objNode) {
        const objCh = chOf(objNode);
        const propsNode = findCh(objCh, 'Properties');
        if (propsNode) {
          const propsCh = chOf(propsNode, 'Properties');
          const oldSuffix = `.Form.${input.originalName}`;
          const newSuffix = `.Form.${newName}`;
          for (const p of propsCh) {
            const t = tagOf(p);
            if (!t) continue;
            const arr = chOf(p, t);
            if (arr.length === 1 && typeof arr[0]['#text'] === 'string' && arr[0]['#text'].endsWith(oldSuffix)) {
              arr[0]['#text'] = arr[0]['#text'].slice(0, -oldSuffix.length) + newSuffix;
            }
          }
        }
        const coNode = findCh(objCh, 'ChildObjects');
        if (coNode) {
          for (const c of chOf(coNode, 'ChildObjects')) {
            if (tagOf(c) === 'Form') {
              const arr = chOf(c, 'Form');
              if (arr.length === 1 && arr[0]['#text'] === input.originalName) {
                arr[0]['#text'] = newName;
              }
            }
          }
        }
        let outObj = builder.build(ast);
        if (!outObj.startsWith('<?xml')) outObj = `${MD_XML_HEADER}\r\n` + outObj;
        await fsp.writeFile(input.objectXmlPath, UTF8_BOM + outObj.replace(/^\uFEFF/, ''), 'utf8');
      }
    }
  }

  // Update form metadata XML (<ObjDir>/Forms/<Name>.xml)
  if (!fs.existsSync(metaPath)) {
    await fsp.mkdir(formsDir, { recursive: true });
    const uuid = input.uuid || crypto.randomUUID();
    const xml =
      `${MD_XML_HEADER}\r\n` +
      `<MetaDataObject ${MD_ROOT_ATTRS}>\r\n` +
      `\t<Form uuid="${uuid}">\r\n` +
      `\t\t<Properties>\r\n` +
      `\t\t\t<Name>${escXml(newName)}</Name>\r\n` +
      `${ruXmlTag('Synonym', input.synonym)}\r\n` +
      (input.comment.trim() ? `\t\t\t<Comment>${escXml(input.comment)}</Comment>\r\n` : `\t\t\t<Comment/>\r\n`) +
      `\t\t\t<FormType>${escXml(input.formType || 'Managed')}</FormType>\r\n` +
      `\t\t\t<IncludeHelpInContents>${input.includeHelpInContents ? 'true' : 'false'}</IncludeHelpInContents>\r\n` +
      `\t\t\t<UsePurposes>\r\n` +
      `\t\t\t\t<v8:Value xsi:type="app:ApplicationUsePurpose">PlatformApplication</v8:Value>\r\n` +
      `\t\t\t</UsePurposes>\r\n` +
      `\t\t</Properties>\r\n` +
      `\t</Form>\r\n` +
      `</MetaDataObject>\r\n`;
    await fsp.writeFile(metaPath, UTF8_BOM + xml, 'utf8');
  } else {
    const raw = await fsp.readFile(metaPath, 'utf8');
    const parser = makeOrderedParser();
    const builder = makeOrderedBuilder();
    const ast = parser.parse(raw) as OrdNode[];
    const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
    const formNode = mdo ? chOf(mdo, 'MetaDataObject').find((n) => tagOf(n) === 'Form') : undefined;
    if (formNode) {
      const formCh = chOf(formNode, 'Form');
      let propsNode = findCh(formCh, 'Properties');
      if (!propsNode) {
        propsNode = { Properties: [] };
        formCh.push(propsNode);
      }
      const propsCh = chOf(propsNode, 'Properties');
      const setSimple = (tag: string, val: string) => {
        const existing = findCh(propsCh, tag);
        if (existing) {
          existing[tag] = val ? [{ '#text': val }] : [];
        } else if (val) {
          propsCh.push({ [tag]: [{ '#text': val }] });
        }
      };
      const setRu = (tag: string, val: string) => {
        const existing = findCh(propsCh, tag);
        const nodeVal: OrdNode[] = val
          ? [{ 'v8:item': [{ 'v8:lang': [{ '#text': 'ru' }] }, { 'v8:content': [{ '#text': val }] }] }]
          : [];
        if (existing) existing[tag] = nodeVal;
        else if (val) propsCh.push({ [tag]: nodeVal });
      };

      setSimple('Name', newName);
      setRu('Synonym', input.synonym);
      setSimple('Comment', input.comment);
      setSimple('FormType', input.formType || 'Managed');
      setSimple('IncludeHelpInContents', input.includeHelpInContents ? 'true' : 'false');

      let out = builder.build(ast);
      if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
      await fsp.writeFile(metaPath, UTF8_BOM + out.replace(/^\uFEFF/, ''), 'utf8');
    }
  }

  return {
    ...input,
    originalName: newName,
    name: newName,
    formMetaXmlPath: metaPath,
    formXmlPath,
    modulePath,
  };
}
