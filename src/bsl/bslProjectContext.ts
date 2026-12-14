import { CategorySummary, IndexedObject, MetadataCategoryKey, ObjectDetails } from '../types';
import { analyzeLocalScope, LocalMethodInfo } from './bslIntelliSense';

export interface ManagerDescriptor {
  ru: string;
  en: string;
  category: MetadataCategoryKey;
  description: string;
}

export const GLOBAL_METADATA_MANAGERS: ManagerDescriptor[] = [
  { ru: 'Справочники', en: 'Catalogs', category: 'Catalogs', description: 'Менеджер справочников конфигурации' },
  { ru: 'Документы', en: 'Documents', category: 'Documents', description: 'Менеджер документов конфигурации' },
  { ru: 'Перечисления', en: 'Enums', category: 'Enums', description: 'Менеджер перечислений конфигурации' },
  { ru: 'Константы', en: 'Constants', category: 'Constants', description: 'Менеджер констант конфигурации' },
  { ru: 'Отчеты', en: 'Reports', category: 'Reports', description: 'Менеджер отчётов конфигурации' },
  { ru: 'Обработки', en: 'DataProcessors', category: 'DataProcessors', description: 'Менеджер обработок конфигурации' },
  { ru: 'РегистрыСведений', en: 'InformationRegisters', category: 'InformationRegisters', description: 'Менеджер регистров сведений' },
  { ru: 'РегистрыНакопления', en: 'AccumulationRegisters', category: 'AccumulationRegisters', description: 'Менеджер регистров накопления' },
  { ru: 'РегистрыБухгалтерии', en: 'AccountingRegisters', category: 'AccountingRegisters', description: 'Менеджер регистров бухгалтерии' },
  { ru: 'РегистрыРасчета', en: 'CalculationRegisters', category: 'CalculationRegisters', description: 'Менеджер регистров расчёта' },
  { ru: 'ПланыВидовХарактеристик', en: 'ChartsOfCharacteristicTypes', category: 'ChartsOfCharacteristicTypes', description: 'Менеджер планов видов характеристик' },
  { ru: 'ПланыСчетов', en: 'ChartsOfAccounts', category: 'ChartsOfAccounts', description: 'Менеджер планов счетов' },
  { ru: 'ПланыВидовРасчета', en: 'ChartsOfCalculationTypes', category: 'ChartsOfCalculationTypes', description: 'Менеджер планов видов расчёта' },
  { ru: 'ПланыОбмена', en: 'ExchangePlans', category: 'ExchangePlans', description: 'Менеджер планов обмена' },
  { ru: 'ЖурналыДокументов', en: 'DocumentJournals', category: 'DocumentJournals', description: 'Менеджер журналов документов' },
  { ru: 'БизнесПроцессы', en: 'BusinessProcesses', category: 'BusinessProcesses', description: 'Менеджер бизнес-процессов' },
  { ru: 'Задачи', en: 'Tasks', category: 'Tasks', description: 'Менеджер задач' },
  { ru: 'ПараметрыСеанса', en: 'SessionParameters', category: 'SessionParameters', description: 'Параметры сеанса' },
  { ru: 'ХранилищаНастроек', en: 'SettingsStorages', category: 'SettingsStorages', description: 'Хранилища настроек' },
  { ru: 'ВнешниеИсточникиДанных', en: 'ExternalDataSources', category: 'ExternalDataSources', description: 'Внешние источники данных' },
];

const MANAGER_BY_LOW = new Map<string, ManagerDescriptor>();
for (const m of GLOBAL_METADATA_MANAGERS) {
  MANAGER_BY_LOW.set(m.ru.toLowerCase(), m);
  MANAGER_BY_LOW.set(m.en.toLowerCase(), m);
}

export interface ManagerMethodHint {
  name: string;
  kind: 'method' | 'property';
  signature: string;
  description: string;
}

export const CATEGORY_MANAGER_METHODS: Partial<Record<MetadataCategoryKey, ManagerMethodHint[]>> = {
  Catalogs: [
    { name: 'СоздатьЭлемент', kind: 'method', signature: 'СоздатьЭлемент() -> СправочникОбъект', description: 'Создаёт новый элемент справочника' },
    { name: 'СоздатьГруппу', kind: 'method', signature: 'СоздатьГруппу() -> СправочникОбъект', description: 'Создаёт новую группу справочника' },
    { name: 'НайтиПоКоду', kind: 'method', signature: 'НайтиПоКоду(Код, ПоПолномуКоду?, Родитель?, Владелец?) -> СправочникСсылка', description: 'Поиск элемента по коду' },
    { name: 'НайтиПоНаименованию', kind: 'method', signature: 'НайтиПоНаименованию(Наименование, ТочноеСоответствие?, Родитель?, Владелец?) -> СправочникСсылка', description: 'Поиск элемента по наименованию' },
    { name: 'НайтиПоРеквизиту', kind: 'method', signature: 'НайтиПоРеквизиту(ИмяРеквизита, ЗначениеРеквизита, Родитель?, Владелец?) -> СправочникСсылка', description: 'Поиск элемента по значению реквизита' },
    { name: 'ПустаяСсылка', kind: 'method', signature: 'ПустаяСсылка() -> СправочникСсылка', description: 'Возвращает пустую ссылку справочника' },
    { name: 'Выбрать', kind: 'method', signature: 'Выбрать(Родитель?, Владелец?, Отбор?, Порядок?) -> СправочникВыборка', description: 'Создаёт выборку элементов справочника' },
    { name: 'ВыбратьИерархически', kind: 'method', signature: 'ВыбратьИерархически(Родитель?, Владелец?, Отбор?, Порядок?) -> СправочникВыборка', description: 'Создаёт иерархическую выборку' },
    { name: 'ПолучитьСсылку', kind: 'method', signature: 'ПолучитьСсылку(УникальныйИдентификатор?) -> СправочникСсылка', description: 'Получает ссылку по UUID' },
    { name: 'ПолучитьМакет', kind: 'method', signature: 'ПолучитьМакет(ИмяМакета)', description: 'Получает макет справочника' },
  ],
  Documents: [
    { name: 'СоздатьДокумент', kind: 'method', signature: 'СоздатьДокумент() -> ДокументОбъект', description: 'Создаёт новый объект документа' },
    { name: 'НайтиПоНомеру', kind: 'method', signature: 'НайтиПоНомеру(НомерДокумента, ДатаИнтервала?) -> ДокументСсылка', description: 'Поиск документа по номеру' },
    { name: 'ПустаяСсылка', kind: 'method', signature: 'ПустаяСсылка() -> ДокументСсылка', description: 'Возвращает пустую ссылку документа' },
    { name: 'Выбрать', kind: 'method', signature: 'Выбрать(ДатаНачала?, ДатаОкончания?, Отбор?, Порядок?) -> ДокументВыборка', description: 'Создаёт выборку документов' },
    { name: 'ПолучитьСсылку', kind: 'method', signature: 'ПолучитьСсылку(УникальныйИдентификатор?) -> ДокументСсылка', description: 'Получает ссылку по UUID' },
    { name: 'ПолучитьМакет', kind: 'method', signature: 'ПолучитьМакет(ИмяМакета)', description: 'Получает макет документа' },
  ],
  InformationRegisters: [
    { name: 'СоздатьМенеджерЗаписи', kind: 'method', signature: 'СоздатьМенеджерЗаписи() -> РегистрСведенийМенеджерЗаписи', description: 'Создаёт менеджер записи регистра сведений' },
    { name: 'СоздатьНаборЗаписей', kind: 'method', signature: 'СоздатьНаборЗаписей() -> РегистрСведенийНаборЗаписей', description: 'Создаёт набор записей регистра сведений' },
    { name: 'Получить', kind: 'method', signature: 'Получить(Отбор?) -> Структура', description: 'Получает значения ресурсов по отбору' },
    { name: 'ПолучитьПоследнее', kind: 'method', signature: 'ПолучитьПоследнее(Период, Отбор?) -> Структура', description: 'Получает последние значения ресурсов на дату' },
    { name: 'ПолучитьПервое', kind: 'method', signature: 'ПолучитьПервое(Период, Отбор?) -> Структура', description: 'Получает первые значения ресурсов на дату' },
    { name: 'СрезПоследних', kind: 'method', signature: 'СрезПоследних(НачалоПериода?, Отбор?) -> ТаблицаЗначений', description: 'Получает таблицу среза последних' },
    { name: 'СрезПервых', kind: 'method', signature: 'СрезПервых(КонецПериода?, Отбор?) -> ТаблицаЗначений', description: 'Получает таблицу среза первых' },
    { name: 'Выбрать', kind: 'method', signature: 'Выбрать(НачалоПериода?, КонецПериода?, Отбор?, Порядок?)', description: 'Создаёт выборку записей' },
    { name: 'ВыбратьПоРегистратору', kind: 'method', signature: 'ВыбратьПоРегистратору(Регистратор)', description: 'Создаёт выборку по регистратору' },
  ],
  AccumulationRegisters: [
    { name: 'СоздатьНаборЗаписей', kind: 'method', signature: 'СоздатьНаборЗаписей() -> РегистрНакопленияНаборЗаписей', description: 'Создаёт набор записей регистра накопления' },
    { name: 'Остатки', kind: 'method', signature: 'Остатки(Граница?, Отбор?, Измерения?, Ресурсы?) -> ТаблицаЗначений', description: 'Получает таблицу остатков' },
    { name: 'Обороты', kind: 'method', signature: 'Обороты(НачалоПериода?, КонецПериода?, Отбор?, Измерения?, Ресурсы?) -> ТаблицаЗначений', description: 'Получает таблицу оборотов' },
    { name: 'ОстаткиИОбороты', kind: 'method', signature: 'ОстаткиИОбороты(НачалоПериода?, КонецПериода?, Периодичность?, Отбор?, Измерения?, Ресурсы?) -> ТаблицаЗначений', description: 'Получает таблицу остатков и оборотов' },
    { name: 'Выбрать', kind: 'method', signature: 'Выбрать(НачалоПериода?, КонецПериода?, Отбор?)', description: 'Создаёт выборку записей' },
    { name: 'ВыбратьПоРегистратору', kind: 'method', signature: 'ВыбратьПоРегистратору(Регистратор)', description: 'Создаёт выборку по регистратору' },
  ],
  Constants: [
    { name: 'Получить', kind: 'method', signature: 'Получить()', description: 'Получает значение константы' },
    { name: 'Установить', kind: 'method', signature: 'Установить(Значение)', description: 'Устанавливает значение константы' },
    { name: 'СоздатьМенеджерЗначения', kind: 'method', signature: 'СоздатьМенеджерЗначения()', description: 'Создаёт менеджер значения константы' },
  ],
  DataProcessors: [
    { name: 'Создать', kind: 'method', signature: 'Создать() -> ОбработкаОбъект', description: 'Создаёт объект обработки' },
    { name: 'ПолучитьФорму', kind: 'method', signature: 'ПолучитьФорму(ИмяФормы?, Владелец?, Уникальность?)', description: 'Получает форму обработки' },
    { name: 'ПолучитьМакет', kind: 'method', signature: 'ПолучитьМакет(ИмяМакета)', description: 'Получает макет обработки' },
  ],
  Reports: [
    { name: 'Создать', kind: 'method', signature: 'Создать() -> ОтчетОбъект', description: 'Создаёт объект отчёта' },
    { name: 'ПолучитьФорму', kind: 'method', signature: 'ПолучитьФорму(ИмяФормы?, Владелец?, Уникальность?)', description: 'Получает форму отчёта' },
    { name: 'ПолучитьМакет', kind: 'method', signature: 'ПолучитьМакет(ИмяМакета)', description: 'Получает макет отчёта' },
  ],
  Enums: [
    { name: 'ПустаяСсылка', kind: 'method', signature: 'ПустаяСсылка() -> ПеречислениеСсылка', description: 'Возвращает пустую ссылку перечисления' },
    { name: 'Индекс', kind: 'method', signature: 'Индекс(Значение) -> Число', description: 'Возвращает индекс значения перечисления' },
  ],
};

// Live project index snapshot for Monaco providers
let objectsByCategory = new Map<MetadataCategoryKey, IndexedObject[]>();
let commonModuleMap = new Map<string, IndexedObject>(); // lowercase name -> IndexedObject
const exportedMethodsCache = new Map<string, LocalMethodInfo[]>(); // filePath -> exported methods
const objectDetailsCache = new Map<string, ObjectDetails>(); // obj.id -> details

export function updateBslProjectIndex(categoriesBySet: Record<string, CategorySummary[]>): void {
  const nextByCat = new Map<MetadataCategoryKey, Map<string, IndexedObject>>();
  const nextCm = new Map<string, IndexedObject>();

  for (const cats of Object.values(categoriesBySet)) {
    for (const cat of cats) {
      let map = nextByCat.get(cat.key);
      if (!map) {
        map = new Map<string, IndexedObject>();
        nextByCat.set(cat.key, map);
      }
      for (const obj of cat.objects) {
        const low = obj.name.toLowerCase();
        // Prefer main configuration object if same name exists in both config and extension
        if (!map.has(low) || !obj.isAdopted) {
          map.set(low, obj);
        }
        if (cat.key === 'CommonModules') {
          if (!nextCm.has(low) || !obj.isAdopted) {
            nextCm.set(low, obj);
          }
        }
      }
    }
  }

  const flat = new Map<MetadataCategoryKey, IndexedObject[]>();
  for (const [k, m] of nextByCat.entries()) {
    flat.set(
      k,
      Array.from(m.values()).sort((a, b) => a.name.localeCompare(b.name, 'ru'))
    );
  }
  objectsByCategory = flat;
  commonModuleMap = nextCm;
}

export function clearBslProjectIndexCaches(): void {
  exportedMethodsCache.clear();
  objectDetailsCache.clear();
}

export function resolveMetadataManager(name: string): ManagerDescriptor | undefined {
  return MANAGER_BY_LOW.get(name.toLowerCase());
}

export function getIndexedObjectsForCategory(category: MetadataCategoryKey): IndexedObject[] {
  return objectsByCategory.get(category) ?? [];
}

export function getIndexedObject(category: MetadataCategoryKey, name: string): IndexedObject | undefined {
  const list = objectsByCategory.get(category);
  if (!list) return undefined;
  const low = name.toLowerCase();
  return list.find((o) => o.name.toLowerCase() === low);
}

export function getAllCommonModules(): IndexedObject[] {
  return objectsByCategory.get('CommonModules') ?? [];
}

export function getCommonModuleByName(name: string): IndexedObject | undefined {
  return commonModuleMap.get(name.toLowerCase());
}

export function getCommonModuleBslPath(obj: IndexedObject): string {
  const sep = obj.dirPath.includes('\\') ? '\\' : '/';
  return `${obj.dirPath}${sep}Ext${sep}Module.bsl`;
}

export function getObjectManagerModuleBslPath(obj: IndexedObject): string {
  const sep = obj.dirPath.includes('\\') ? '\\' : '/';
  return `${obj.dirPath}${sep}Ext${sep}ManagerModule.bsl`;
}

export async function getExportedMethodsForModulePath(filePath: string): Promise<LocalMethodInfo[]> {
  const cached = exportedMethodsCache.get(filePath);
  if (cached) return cached;
  try {
    const { content } = await window.ideApi.readFile(filePath);
    const scope = analyzeLocalScope(content, 1);
    const exported = scope.methods.filter((m) => m.isExport);
    exportedMethodsCache.set(filePath, exported);
    return exported;
  } catch {
    return [];
  }
}

export async function getCachedObjectDetails(obj: IndexedObject): Promise<ObjectDetails | null> {
  const cached = objectDetailsCache.get(obj.id);
  if (cached) return cached;
  try {
    const details = await window.ideApi.loadObjectDetails(obj);
    objectDetailsCache.set(obj.id, details);
    return details;
  } catch {
    return null;
  }
}
