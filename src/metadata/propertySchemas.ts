import { MetadataCategoryKey } from '../types';

export type PropFieldKind =
  | 'text'
  | 'textarea'
  | 'number'
  | 'checkbox'
  | 'select'
  | 'formRef'
  | 'list';

export interface PropFieldDef {
  /** Exact XML tag name inside <Properties> */
  xmlTag: string;
  label: string;
  kind: PropFieldKind;
  options?: { value: string; label: string }[];
  defaultValue?: string | boolean;
  description?: string;
}

export interface PropGroupDef {
  id: string;
  title: string;
  fields: PropFieldDef[];
}

const OPT_ALLOW_DENY = [
  { value: 'Allow', label: 'Разрешить' },
  { value: 'Deny', label: 'Запретить' },
];

const OPT_USE_DONT = [
  { value: 'Use', label: 'Использовать' },
  { value: 'DontUse', label: 'Не использовать' },
];

const OPT_STR_NUM = [
  { value: 'String', label: 'Строка' },
  { value: 'Number', label: 'Число' },
];

const OPT_VAR_FIXED = [
  { value: 'Variable', label: 'Переменная' },
  { value: 'Fixed', label: 'Фиксированная' },
];

const OPT_NUM_PERIOD = [
  { value: 'Nonperiodical', label: 'Непериодический' },
  { value: 'Year', label: 'В пределах года' },
  { value: 'Quarter', label: 'В пределах квартала' },
  { value: 'Month', label: 'В пределах месяца' },
  { value: 'Day', label: 'В пределах дня' },
];

const OPT_LOCK_MODE = [
  { value: 'Managed', label: 'Управляемый' },
  { value: 'Automatic', label: 'Автоматический' },
];

const OPT_CREATE_ON_INPUT = [
  { value: 'Auto', label: 'Авто' },
  { value: 'Use', label: 'Использовать' },
  { value: 'DontUse', label: 'Не использовать' },
];

const OPT_SEARCH_MODE = [
  { value: 'Begin', label: 'Начало' },
  { value: 'AnyPart', label: 'Любая часть' },
];

const OPT_CHOICE_DATA_MODE = [
  { value: 'Directly', label: 'Непосредственно' },
  { value: 'Background', label: 'В фоне' },
];

const OPT_CHOICE_HISTORY = [
  { value: 'Auto', label: 'Авто' },
  { value: 'DontUse', label: 'Не использовать' },
];

const OPT_CHOICE_MODE = [
  { value: 'BothWays', label: 'Оба способа' },
  { value: 'FromForm', label: 'Из формы' },
  { value: 'QuickChoice', label: 'Быстрый выбор' },
];

const OPT_EDIT_TYPE = [
  { value: 'InDialog', label: 'В диалоге' },
  { value: 'InList', label: 'В списке' },
  { value: 'BothWays', label: 'Обоими способами' },
];

const OPT_REUSE_SESSIONS = [
  { value: 'DontUse', label: 'Не использовать' },
  { value: 'AutoUse', label: 'Использовать автоматически' },
  { value: 'Use', label: 'Использовать' },
];

const OPT_REPRESENTATION = [
  { value: 'Auto', label: 'Авто' },
  { value: 'Picture', label: 'Картинка' },
  { value: 'Text', label: 'Текст' },
  { value: 'PictureAndText', label: 'Картинка и текст' },
];

const INPUT_BY_STRING_FIELDS: PropFieldDef[] = [
  { xmlTag: 'UseStandardCommands', label: 'Использовать стандартные команды', kind: 'checkbox', defaultValue: true, description: 'Использование стандартных команд объекта в интерфейсе' },
  { xmlTag: 'InputByString', label: 'Ввод по строке', kind: 'list', description: 'Поля, по которым выполняется быстрый ввод по строке' },
  { xmlTag: 'CreateOnInput', label: 'Создание при вводе', kind: 'select', options: OPT_CREATE_ON_INPUT, defaultValue: 'Use', description: 'Возможность создания элемента при вводе по строке' },
  { xmlTag: 'SearchStringModeOnInputByString', label: 'Способ поиска строки при вводе по строке', kind: 'select', options: OPT_SEARCH_MODE, defaultValue: 'Begin', description: 'Поиск с начала строки или по любой части' },
  { xmlTag: 'FullTextSearchOnInputByString', label: 'Полнотекстовый поиск при вводе по строке', kind: 'select', options: OPT_USE_DONT, defaultValue: 'DontUse', description: 'Использование полнотекстового поиска при вводе по строке' },
  { xmlTag: 'ChoiceDataGetModeOnInputByString', label: 'Режим получения данных выбора при вводе по строке', kind: 'select', options: OPT_CHOICE_DATA_MODE, defaultValue: 'Directly', description: 'Получение данных выбора непосредственно или в фоне' },
  { xmlTag: 'ChoiceHistoryOnInput', label: 'История выбора при вводе', kind: 'select', options: OPT_CHOICE_HISTORY, defaultValue: 'Auto', description: 'Запоминание истории выбора значений' },
];

const DATA_HISTORY_FIELDS: PropFieldDef[] = [
  { xmlTag: 'DataLockControlMode', label: 'Режим управления блокировкой данных', kind: 'select', options: OPT_LOCK_MODE, defaultValue: 'Managed', description: 'Управляемый или автоматический режим блокировок транзакции' },
  { xmlTag: 'FullTextSearch', label: 'Полнотекстовый поиск', kind: 'select', options: OPT_USE_DONT, defaultValue: 'Use', description: 'Включение объекта в индекс полнотекстового поиска' },
  { xmlTag: 'DataHistory', label: 'История данных', kind: 'select', options: OPT_USE_DONT, defaultValue: 'DontUse', description: 'Хранение истории изменений версий данных' },
  { xmlTag: 'UpdateDataHistoryImmediatelyAfterWrite', label: 'Обновлять историю данных сразу после записи', kind: 'checkbox', defaultValue: false, description: 'Немедленная запись версии истории данных' },
  { xmlTag: 'ExecuteAfterWriteDataHistoryVersionProcessing', label: 'Выполнять обработку после записи версии истории данных', kind: 'checkbox', defaultValue: false, description: 'Вызов обработчика после создания версии истории' },
];

const OBJECT_PRESENTATION_FIELDS: PropFieldDef[] = [
  { xmlTag: 'ObjectPresentation', label: 'Представление объекта', kind: 'text', description: 'Представление одного объекта в интерфейсе' },
  { xmlTag: 'ExtendedObjectPresentation', label: 'Расширенное представление объекта', kind: 'text', description: 'Расширенное представление одного объекта' },
  { xmlTag: 'ListPresentation', label: 'Представление списка', kind: 'text', description: 'Заголовок списка объектов в интерфейсе' },
  { xmlTag: 'ExtendedListPresentation', label: 'Расширенное представление списка', kind: 'text', description: 'Расширенный заголовок списка объектов' },
  { xmlTag: 'Explanation', label: 'Пояснение', kind: 'textarea', description: 'Пояснительный текст объекта для пользователя' },
];

const HELP_GROUP: PropGroupDef = {
  id: 'help',
  title: 'Справочная информация:',
  fields: [
    { xmlTag: 'IncludeHelpInContents', label: 'Включать в содержание справки', kind: 'checkbox', defaultValue: false, description: 'Отображение справки объекта в общем содержании справки' },
  ],
};

export function getPropertySchemaForCategory(category: MetadataCategoryKey): PropGroupDef[] {
  switch (category) {
    case 'Documents':
      return [
        {
          id: 'data',
          title: 'Данные:',
          fields: [
            { xmlTag: 'Numerator', label: 'Нумератор', kind: 'text', description: 'Нумератор документов, если используется общий' },
            { xmlTag: 'NumberType', label: 'Тип номера', kind: 'select', options: OPT_STR_NUM, defaultValue: 'String', description: 'Строковый или числовой тип номера документа' },
            { xmlTag: 'NumberLength', label: 'Длина номера', kind: 'number', defaultValue: '9', description: 'Максимальное количество символов в номере' },
            { xmlTag: 'NumberAllowedLength', label: 'Допустимая длина номера', kind: 'select', options: OPT_VAR_FIXED, defaultValue: 'Variable', description: 'Переменная или фиксированная длина номера' },
            { xmlTag: 'NumberPeriodicity', label: 'Периодичность', kind: 'select', options: OPT_NUM_PERIOD, defaultValue: 'Nonperiodical', description: 'Периодичность нумерации документа' },
            { xmlTag: 'CheckUnique', label: 'Контроль уникальности', kind: 'checkbox', defaultValue: true, description: 'Проверка уникальности номера при записи' },
            { xmlTag: 'Autonumbering', label: 'Автонумерация', kind: 'checkbox', defaultValue: true, description: 'Автоматическое присвоение номера новому документу' },
            { xmlTag: 'BasedOn', label: 'Вводится на основании', kind: 'list', description: 'Объекты, на основании которых может вводиться документ' },
            { xmlTag: 'Posting', label: 'Проведение', kind: 'select', options: OPT_ALLOW_DENY, defaultValue: 'Allow', description: 'Разрешить или запретить проведение документа' },
            { xmlTag: 'RealTimePosting', label: 'Оперативное проведение', kind: 'select', options: OPT_ALLOW_DENY, defaultValue: 'Allow', description: 'Разрешить или запретить оперативное проведение' },
            {
              xmlTag: 'RegisterRecordsDeletion',
              label: 'Удаление движений',
              kind: 'select',
              options: [
                { value: 'AutoDeleteOnUnpost', label: 'Удалять автоматически при отмене проведения' },
                { value: 'AutoDelete', label: 'Удалять автоматически' },
                { value: 'AutoDeleteOff', label: 'Не удалять автоматически' },
              ],
              defaultValue: 'AutoDeleteOnUnpost',
              description: 'Режим удаления движений документа по регистрам',
            },
            {
              xmlTag: 'RegisterRecordsWritingOnPost',
              label: 'Запись движений при проведении',
              kind: 'select',
              options: [
                { value: 'WriteModified', label: 'Записывать модифицированные' },
                { value: 'WriteSelected', label: 'Записывать выбранные' },
              ],
              defaultValue: 'WriteModified',
              description: 'Какие наборы записей регистров записывать при проведении',
            },
            {
              xmlTag: 'SequenceFilling',
              label: 'Заполнение последовательностей',
              kind: 'select',
              options: [
                { value: 'AutoFill', label: 'Заполнять автоматически' },
                { value: 'AutoFillOff', label: 'Не заполнять автоматически' },
              ],
              defaultValue: 'AutoFill',
              description: 'Режим автоматического заполнения последовательностей',
            },
            { xmlTag: 'RegisterRecords', label: 'Движения', kind: 'list', description: 'Список регистров, по которым документ формирует движения' },
            { xmlTag: 'PostInPrivilegedMode', label: 'Прив. режим при проведении', kind: 'checkbox', defaultValue: true, description: 'Выполнять ОбработкаПроведения в привилегированном режиме' },
            { xmlTag: 'UnpostInPrivilegedMode', label: 'Прив. режим при отмене проведения', kind: 'checkbox', defaultValue: true, description: 'Выполнять отмену проведения в привилегированном режиме' },
            { xmlTag: 'DataLockFields', label: 'Поля блокировки данных', kind: 'list', description: 'Дополнительные поля управляемой блокировки' },
            ...DATA_HISTORY_FIELDS,
          ],
        },
        {
          id: 'view',
          title: 'Представление:',
          fields: [
            ...INPUT_BY_STRING_FIELDS,
            { xmlTag: 'DefaultObjectForm', label: 'Основная форма объекта', kind: 'formRef', description: 'Форма, открываемая по умолчанию для документа' },
            { xmlTag: 'DefaultListForm', label: 'Основная форма списка', kind: 'formRef', description: 'Форма списка документов по умолчанию' },
            { xmlTag: 'DefaultChoiceForm', label: 'Основная форма выбора', kind: 'formRef', description: 'Форма выбора документа по умолчанию' },
            { xmlTag: 'AuxiliaryObjectForm', label: 'Доп. форма объекта', kind: 'formRef', description: 'Дополнительная форма объекта' },
            { xmlTag: 'AuxiliaryListForm', label: 'Доп. форма списка', kind: 'formRef', description: 'Дополнительная форма списка' },
            { xmlTag: 'AuxiliaryChoiceForm', label: 'Доп. форма выбора', kind: 'formRef', description: 'Дополнительная форма выбора' },
            ...OBJECT_PRESENTATION_FIELDS,
          ],
        },
        HELP_GROUP,
      ];

    case 'Catalogs':
      return [
        {
          id: 'hierarchy',
          title: 'Иерархия и владельцы:',
          fields: [
            { xmlTag: 'Hierarchical', label: 'Иерархический', kind: 'checkbox', defaultValue: false, description: 'Иерархический справочник (с группами или элементами)' },
            {
              xmlTag: 'HierarchyType',
              label: 'Вид иерархии',
              kind: 'select',
              options: [
                { value: 'HierarchyFoldersAndItems', label: 'Иерархия групп и элементов' },
                { value: 'HierarchyOfItems', label: 'Иерархия элементов' },
              ],
              defaultValue: 'HierarchyFoldersAndItems',
              description: 'Иерархия групп и элементов либо иерархия элементов',
            },
            { xmlTag: 'LimitLevelCount', label: 'Ограничивать количество уровней', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'LevelCount', label: 'Количество уровней', kind: 'number', defaultValue: '2' },
            { xmlTag: 'FoldersOnTop', label: 'Размещать группы сверху', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'Owners', label: 'Владельцы', kind: 'list', description: 'Справочники-владельцы для подчинённого справочника' },
            {
              xmlTag: 'SubordinationUse',
              label: 'Использование подчинения',
              kind: 'select',
              options: [
                { value: 'ToItems', label: 'Элементам' },
                { value: 'ToFolders', label: 'Группам' },
                { value: 'ToFoldersAndItems', label: 'Группам и элементам' },
              ],
              defaultValue: 'ToItems',
            },
          ],
        },
        {
          id: 'data',
          title: 'Данные:',
          fields: [
            { xmlTag: 'CodeLength', label: 'Длина кода', kind: 'number', defaultValue: '9', description: 'Максимальная длина кода элемента' },
            { xmlTag: 'DescriptionLength', label: 'Длина наименования', kind: 'number', defaultValue: '25', description: 'Максимальная длина наименования' },
            { xmlTag: 'CodeType', label: 'Тип кода', kind: 'select', options: OPT_STR_NUM, defaultValue: 'String' },
            { xmlTag: 'CodeAllowedLength', label: 'Допустимая длина кода', kind: 'select', options: OPT_VAR_FIXED, defaultValue: 'Variable' },
            {
              xmlTag: 'CodeSeries',
              label: 'Серии кодов',
              kind: 'select',
              options: [
                { value: 'WholeCatalog', label: 'Во всем справочнике' },
                { value: 'WithinSubordination', label: 'В пределах подчинения' },
                { value: 'WithinOwnerSubordination', label: 'В пределах подчинения владельцу' },
              ],
              defaultValue: 'WholeCatalog',
            },
            { xmlTag: 'CheckUnique', label: 'Контроль уникальности', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'Autonumbering', label: 'Автонумерация', kind: 'checkbox', defaultValue: true },
            {
              xmlTag: 'DefaultPresentation',
              label: 'Основное представление',
              kind: 'select',
              options: [
                { value: 'AsDescription', label: 'В виде наименования' },
                { value: 'AsCode', label: 'В виде кода' },
              ],
              defaultValue: 'AsDescription',
            },
            {
              xmlTag: 'PredefinedDataUpdate',
              label: 'Обновление предопределённых данных',
              kind: 'select',
              options: [
                { value: 'Auto', label: 'Авто' },
                { value: 'AutoUpdate', label: 'Обновлять автоматически' },
                { value: 'DontAutoUpdate', label: 'Не обновлять автоматически' },
              ],
              defaultValue: 'Auto',
            },
            { xmlTag: 'BasedOn', label: 'Вводится на основании', kind: 'list' },
            { xmlTag: 'DataLockFields', label: 'Поля блокировки данных', kind: 'list' },
            ...DATA_HISTORY_FIELDS,
          ],
        },
        {
          id: 'view',
          title: 'Представление:',
          fields: [
            { xmlTag: 'EditType', label: 'Способ редактирования', kind: 'select', options: OPT_EDIT_TYPE, defaultValue: 'InDialog' },
            { xmlTag: 'QuickChoice', label: 'Быстрый выбор', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'ChoiceMode', label: 'Способ выбора', kind: 'select', options: OPT_CHOICE_MODE, defaultValue: 'BothWays' },
            ...INPUT_BY_STRING_FIELDS,
            { xmlTag: 'DefaultObjectForm', label: 'Основная форма элемента', kind: 'formRef' },
            { xmlTag: 'DefaultFolderForm', label: 'Основная форма группы', kind: 'formRef' },
            { xmlTag: 'DefaultListForm', label: 'Основная форма списка', kind: 'formRef' },
            { xmlTag: 'DefaultChoiceForm', label: 'Основная форма выбора', kind: 'formRef' },
            { xmlTag: 'DefaultFolderChoiceForm', label: 'Основная форма выбора группы', kind: 'formRef' },
            ...OBJECT_PRESENTATION_FIELDS,
          ],
        },
        HELP_GROUP,
      ];

    case 'InformationRegisters':
      return [
        {
          id: 'data',
          title: 'Данные:',
          fields: [
            {
              xmlTag: 'InformationRegisterPeriodicity',
              label: 'Периодичность',
              kind: 'select',
              options: [
                { value: 'Nonperiodical', label: 'Непериодический' },
                { value: 'Second', label: 'В пределах секунды' },
                { value: 'Day', label: 'В пределах дня' },
                { value: 'Month', label: 'В пределах месяца' },
                { value: 'Quarter', label: 'В пределах квартала' },
                { value: 'Year', label: 'В пределах года' },
                { value: 'RecorderPosition', label: 'По позиции регистратора' },
              ],
              defaultValue: 'Nonperiodical',
            },
            {
              xmlTag: 'WriteMode',
              label: 'Режим записи',
              kind: 'select',
              options: [
                { value: 'Independent', label: 'Независимый' },
                { value: 'RecorderSubordinate', label: 'Подчинение регистратору' },
              ],
              defaultValue: 'Independent',
            },
            { xmlTag: 'MainFilterOnPeriod', label: 'Основной отбор по периоду', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'EnableTotalsSliceFirst', label: 'Включить итоги среза первых', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'EnableTotalsSliceLast', label: 'Включить итоги среза последних', kind: 'checkbox', defaultValue: false },
            ...DATA_HISTORY_FIELDS,
          ],
        },
        {
          id: 'view',
          title: 'Представление:',
          fields: [
            { xmlTag: 'UseStandardCommands', label: 'Использовать стандартные команды', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'EditType', label: 'Способ редактирования', kind: 'select', options: OPT_EDIT_TYPE, defaultValue: 'InDialog' },
            { xmlTag: 'DefaultRecordForm', label: 'Основная форма записи', kind: 'formRef' },
            { xmlTag: 'DefaultListForm', label: 'Основная форма списка', kind: 'formRef' },
            { xmlTag: 'AuxiliaryRecordForm', label: 'Доп. форма записи', kind: 'formRef' },
            { xmlTag: 'AuxiliaryListForm', label: 'Доп. форма списка', kind: 'formRef' },
            { xmlTag: 'RecordPresentation', label: 'Представление записи', kind: 'text' },
            { xmlTag: 'ExtendedRecordPresentation', label: 'Расш. представление записи', kind: 'text' },
            { xmlTag: 'ListPresentation', label: 'Представление списка', kind: 'text' },
            { xmlTag: 'ExtendedListPresentation', label: 'Расш. представление списка', kind: 'text' },
            { xmlTag: 'Explanation', label: 'Пояснение', kind: 'textarea' },
          ],
        },
        HELP_GROUP,
      ];

    case 'AccumulationRegisters':
      return [
        {
          id: 'data',
          title: 'Данные:',
          fields: [
            {
              xmlTag: 'RegisterType',
              label: 'Вид регистра',
              kind: 'select',
              options: [
                { value: 'Balance', label: 'Остатки' },
                { value: 'Turnovers', label: 'Обороты' },
              ],
              defaultValue: 'Balance',
            },
            { xmlTag: 'EnableTotalsSplitting', label: 'Разрешить разделение итогов', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'DataLockControlMode', label: 'Режим управления блокировкой данных', kind: 'select', options: OPT_LOCK_MODE, defaultValue: 'Managed' },
            { xmlTag: 'FullTextSearch', label: 'Полнотекстовый поиск', kind: 'select', options: OPT_USE_DONT, defaultValue: 'DontUse' },
          ],
        },
        {
          id: 'view',
          title: 'Представление:',
          fields: [
            { xmlTag: 'UseStandardCommands', label: 'Использовать стандартные команды', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'DefaultListForm', label: 'Основная форма списка', kind: 'formRef' },
            { xmlTag: 'AuxiliaryListForm', label: 'Доп. форма списка', kind: 'formRef' },
            { xmlTag: 'ListPresentation', label: 'Представление списка', kind: 'text' },
            { xmlTag: 'ExtendedListPresentation', label: 'Расш. представление списка', kind: 'text' },
            { xmlTag: 'Explanation', label: 'Пояснение', kind: 'textarea' },
          ],
        },
        HELP_GROUP,
      ];

    case 'AccountingRegisters':
      return [
        {
          id: 'data',
          title: 'Данные:',
          fields: [
            { xmlTag: 'ChartOfAccounts', label: 'План счетов', kind: 'text' },
            { xmlTag: 'Correspondence', label: 'Корреспонденция', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'PeriodAdjustmentLength', label: 'Длина корректировки периода', kind: 'number', defaultValue: '0' },
            { xmlTag: 'EnableTotalsSplitting', label: 'Разрешить разделение итогов', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'DataLockControlMode', label: 'Режим управления блокировкой данных', kind: 'select', options: OPT_LOCK_MODE, defaultValue: 'Managed' },
            { xmlTag: 'FullTextSearch', label: 'Полнотекстовый поиск', kind: 'select', options: OPT_USE_DONT, defaultValue: 'DontUse' },
          ],
        },
        {
          id: 'view',
          title: 'Представление:',
          fields: [
            { xmlTag: 'UseStandardCommands', label: 'Использовать стандартные команды', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'DefaultListForm', label: 'Основная форма списка', kind: 'formRef' },
            { xmlTag: 'ListPresentation', label: 'Представление списка', kind: 'text' },
            { xmlTag: 'Explanation', label: 'Пояснение', kind: 'textarea' },
          ],
        },
        HELP_GROUP,
      ];

    case 'CalculationRegisters':
      return [
        {
          id: 'data',
          title: 'Данные:',
          fields: [
            { xmlTag: 'ChartOfCalculationTypes', label: 'План видов расчета', kind: 'text' },
            {
              xmlTag: 'Periodicity',
              label: 'Периодичность',
              kind: 'select',
              options: [
                { value: 'Day', label: 'День' },
                { value: 'Month', label: 'Месяц' },
                { value: 'Quarter', label: 'Квартал' },
                { value: 'Year', label: 'Год' },
              ],
              defaultValue: 'Month',
            },
            { xmlTag: 'ActionPeriod', label: 'Период действия', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'BasePeriod', label: 'Базовый период', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'Schedule', label: 'График', kind: 'text' },
            { xmlTag: 'ScheduleValue', label: 'Значение графика', kind: 'text' },
            { xmlTag: 'ScheduleDate', label: 'Дата графика', kind: 'text' },
            { xmlTag: 'DataLockControlMode', label: 'Режим управления блокировкой данных', kind: 'select', options: OPT_LOCK_MODE, defaultValue: 'Managed' },
          ],
        },
        {
          id: 'view',
          title: 'Представление:',
          fields: [
            { xmlTag: 'UseStandardCommands', label: 'Использовать стандартные команды', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'DefaultListForm', label: 'Основная форма списка', kind: 'formRef' },
            { xmlTag: 'ListPresentation', label: 'Представление списка', kind: 'text' },
            { xmlTag: 'Explanation', label: 'Пояснение', kind: 'textarea' },
          ],
        },
        HELP_GROUP,
      ];

    case 'Enums':
      return [
        {
          id: 'view',
          title: 'Представление:',
          fields: [
            { xmlTag: 'UseStandardCommands', label: 'Использовать стандартные команды', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'QuickChoice', label: 'Быстрый выбор', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'ChoiceMode', label: 'Способ выбора', kind: 'select', options: OPT_CHOICE_MODE, defaultValue: 'BothWays' },
            { xmlTag: 'ChoiceHistoryOnInput', label: 'История выбора при вводе', kind: 'select', options: OPT_CHOICE_HISTORY, defaultValue: 'Auto' },
            { xmlTag: 'DefaultListForm', label: 'Основная форма списка', kind: 'formRef' },
            { xmlTag: 'DefaultChoiceForm', label: 'Основная форма выбора', kind: 'formRef' },
            { xmlTag: 'ListPresentation', label: 'Представление списка', kind: 'text' },
            { xmlTag: 'ExtendedListPresentation', label: 'Расш. представление списка', kind: 'text' },
            { xmlTag: 'Explanation', label: 'Пояснение', kind: 'textarea' },
          ],
        },
      ];

    case 'Constants':
      return [
        {
          id: 'data',
          title: 'Данные:',
          fields: [
            { xmlTag: 'PasswordMode', label: 'Режим пароля', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'MultiLine', label: 'Многострочный режим', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'ExtendedEdit', label: 'Расширенное редактирование', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'MarkNegatives', label: 'Отмечать отрицательные', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'Mask', label: 'Маска', kind: 'text' },
            { xmlTag: 'Format', label: 'Формат', kind: 'text' },
            { xmlTag: 'EditFormat', label: 'Формат редактирования', kind: 'text' },
            { xmlTag: 'ToolTip', label: 'Подсказка', kind: 'text' },
            {
              xmlTag: 'FillChecking',
              label: 'Проверка заполнения',
              kind: 'select',
              options: [
                { value: 'DontCheck', label: 'Не проверять' },
                { value: 'ShowError', label: 'Выдавать ошибку' },
              ],
              defaultValue: 'DontCheck',
            },
            ...DATA_HISTORY_FIELDS,
          ],
        },
        {
          id: 'view',
          title: 'Представление:',
          fields: [
            { xmlTag: 'UseStandardCommands', label: 'Использовать стандартные команды', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'DefaultForm', label: 'Основная форма', kind: 'formRef' },
            { xmlTag: 'ExtendedPresentation', label: 'Расширенное представление', kind: 'text' },
            { xmlTag: 'Explanation', label: 'Пояснение', kind: 'textarea' },
          ],
        },
      ];

    case 'DataProcessors':
      return [
        {
          id: 'view',
          title: 'Представление:',
          fields: [
            { xmlTag: 'UseStandardCommands', label: 'Использовать стандартные команды', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'DefaultForm', label: 'Основная форма', kind: 'formRef' },
            { xmlTag: 'AuxiliaryForm', label: 'Дополнительная форма', kind: 'formRef' },
            { xmlTag: 'ExtendedPresentation', label: 'Расширенное представление', kind: 'text' },
            { xmlTag: 'Explanation', label: 'Пояснение', kind: 'textarea' },
          ],
        },
        HELP_GROUP,
      ];

    case 'Reports':
      return [
        {
          id: 'data',
          title: 'Компоновка и хранилища:',
          fields: [
            { xmlTag: 'MainDataCompositionSchema', label: 'Основная схема компоновки данных', kind: 'text', description: 'Имя макета СКД (Report.<Имя>.Template.<Макет>)' },
            { xmlTag: 'VariantsStorage', label: 'Хранилище вариантов', kind: 'text' },
            { xmlTag: 'SettingsStorage', label: 'Хранилище настроек', kind: 'text' },
          ],
        },
        {
          id: 'view',
          title: 'Представление:',
          fields: [
            { xmlTag: 'UseStandardCommands', label: 'Использовать стандартные команды', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'DefaultForm', label: 'Основная форма', kind: 'formRef' },
            { xmlTag: 'AuxiliaryForm', label: 'Дополнительная форма', kind: 'formRef' },
            { xmlTag: 'DefaultSettingsForm', label: 'Основная форма настроек', kind: 'formRef' },
            { xmlTag: 'DefaultVariantForm', label: 'Основная форма варианта', kind: 'formRef' },
            { xmlTag: 'ExtendedPresentation', label: 'Расширенное представление', kind: 'text' },
            { xmlTag: 'Explanation', label: 'Пояснение', kind: 'textarea' },
          ],
        },
        HELP_GROUP,
      ];

    case 'CommonModules':
      return [
        {
          id: 'data',
          title: 'Контекст выполнения:',
          fields: [
            { xmlTag: 'Global', label: 'Глобальный', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'ClientManagedApplication', label: 'Клиент (управляемое приложение)', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'Server', label: 'Сервер', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'ExternalConnection', label: 'Внешнее соединение', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'ClientOrdinaryApplication', label: 'Клиент (обычное приложение)', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'ServerCall', label: 'Вызов сервера', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'Privileged', label: 'Привилегированный', kind: 'checkbox', defaultValue: false },
            {
              xmlTag: 'ReturnValuesReuse',
              label: 'Повторное использование возвращаемых значений',
              kind: 'select',
              options: [
                { value: 'DontUse', label: 'Не использовать' },
                { value: 'DuringRequest', label: 'На время вызова' },
                { value: 'DuringSession', label: 'На время сеанса' },
              ],
              defaultValue: 'DontUse',
            },
          ],
        },
      ];

    case 'HTTPServices':
      return [
        {
          id: 'data',
          title: 'Параметры HTTP-сервиса:',
          fields: [
            { xmlTag: 'RootURL', label: 'Корневой URL', kind: 'text', description: 'Корневой сегмент URL публикации HTTP-сервиса' },
            { xmlTag: 'ReuseSessions', label: 'Повторное использование сеансов', kind: 'select', options: OPT_REUSE_SESSIONS, defaultValue: 'DontUse' },
            { xmlTag: 'SessionMaxAge', label: 'Время жизни сеанса', kind: 'number', defaultValue: '20' },
          ],
        },
      ];

    case 'WebServices':
      return [
        {
          id: 'data',
          title: 'Параметры Web-сервиса:',
          fields: [
            { xmlTag: 'Namespace', label: 'Пространство имён (URI)', kind: 'text' },
            { xmlTag: 'DescriptorFileName', label: 'Имя файла публикации', kind: 'text' },
            { xmlTag: 'ReuseSessions', label: 'Повторное использование сеансов', kind: 'select', options: OPT_REUSE_SESSIONS, defaultValue: 'DontUse' },
            { xmlTag: 'SessionMaxAge', label: 'Время жизни сеанса', kind: 'number', defaultValue: '20' },
          ],
        },
      ];

    case 'IntegrationServices':
      return [
        {
          id: 'data',
          title: 'Интеграция:',
          fields: [
            { xmlTag: 'ExternalIntegrationServiceAddress', label: 'Адрес внешнего сервиса интеграции', kind: 'text' },
          ],
        },
      ];

    case 'EventSubscriptions':
      return [
        {
          id: 'data',
          title: 'Подписка на событие:',
          fields: [
            { xmlTag: 'Event', label: 'Событие', kind: 'text' },
            { xmlTag: 'Handler', label: 'Обработчик', kind: 'text' },
          ],
        },
      ];

    case 'ScheduledJobs':
      return [
        {
          id: 'data',
          title: 'Параметры задания:',
          fields: [
            { xmlTag: 'MethodName', label: 'Имя метода', kind: 'text' },
            { xmlTag: 'Description', label: 'Описание', kind: 'text' },
            { xmlTag: 'Key', label: 'Ключ', kind: 'text' },
            { xmlTag: 'Use', label: 'Использование', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'Predefined', label: 'Предопределённое', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'RestartCountOnFailure', label: 'Количество повторов при аварийном завершении', kind: 'number', defaultValue: '3' },
            { xmlTag: 'RestartIntervalOnFailure', label: 'Интервал повтора при аварийном завершении', kind: 'number', defaultValue: '10' },
          ],
        },
      ];

    case 'Subsystems':
      return [
        {
          id: 'data',
          title: 'Параметры подсистемы:',
          fields: [
            { xmlTag: 'IncludeInCommandInterface', label: 'Включать в командный интерфейс', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'UseOneCommand', label: 'Использовать одну команду', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'IncludeHelpInContents', label: 'Включать в содержание справки', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'Content', label: 'Состав', kind: 'list' },
            { xmlTag: 'Explanation', label: 'Пояснение', kind: 'textarea' },
          ],
        },
      ];

    case 'CommonCommands':
      return [
        {
          id: 'data',
          title: 'Параметры команды:',
          fields: [
            { xmlTag: 'Group', label: 'Группа', kind: 'text' },
            { xmlTag: 'Representation', label: 'Представление', kind: 'select', options: OPT_REPRESENTATION, defaultValue: 'Auto' },
            { xmlTag: 'ToolTip', label: 'Подсказка', kind: 'text' },
            { xmlTag: 'Shortcut', label: 'Сочетание клавиш', kind: 'text' },
            {
              xmlTag: 'ParameterUseMode',
              label: 'Режим использования параметра',
              kind: 'select',
              options: [
                { value: 'Single', label: 'Одиночный' },
                { value: 'Multiple', label: 'Множественный' },
              ],
              defaultValue: 'Single',
            },
            { xmlTag: 'ModifiesData', label: 'Изменяет сохраняемые данные', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'IncludeHelpInContents', label: 'Включать в содержание справки', kind: 'checkbox', defaultValue: false },
          ],
        },
      ];

    case 'CommandGroups':
      return [
        {
          id: 'data',
          title: 'Параметры группы команд:',
          fields: [
            { xmlTag: 'Representation', label: 'Представление', kind: 'select', options: OPT_REPRESENTATION, defaultValue: 'Auto' },
            { xmlTag: 'ToolTip', label: 'Подсказка', kind: 'text' },
            {
              xmlTag: 'Category',
              label: 'Категория',
              kind: 'select',
              options: [
                { value: 'NavigationPanel', label: 'Панель навигации' },
                { value: 'ActionsPanel', label: 'Панель действий' },
                { value: 'FormNavigationPanel', label: 'Панель навигации формы' },
                { value: 'FormCommandBar', label: 'Командная панель формы' },
              ],
              defaultValue: 'ActionsPanel',
            },
          ],
        },
      ];

    case 'FunctionalOptions':
      return [
        {
          id: 'data',
          title: 'Функциональная опция:',
          fields: [
            { xmlTag: 'Location', label: 'Хранение', kind: 'text' },
            { xmlTag: 'PrivilegedGetMode', label: 'Привилегированный режим при получении', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'Content', label: 'Состав', kind: 'list' },
          ],
        },
      ];

    case 'FunctionalOptionsParameters':
      return [
        {
          id: 'data',
          title: 'Использование:',
          fields: [{ xmlTag: 'Use', label: 'Использование', kind: 'list' }],
        },
      ];

    case 'CommonAttributes':
      return [
        {
          id: 'data',
          title: 'Данные и разделение:',
          fields: [
            { xmlTag: 'AutoUse', label: 'Автоиспользование', kind: 'select', options: OPT_USE_DONT, defaultValue: 'DontUse' },
            {
              xmlTag: 'DataSeparation',
              label: 'Разделение данных',
              kind: 'select',
              options: [
                { value: 'DontUse', label: 'Не использовать' },
                { value: 'Separate', label: 'Разделять' },
              ],
              defaultValue: 'DontUse',
            },
            {
              xmlTag: 'SeparatedDataUse',
              label: 'Использование разделённых данных',
              kind: 'select',
              options: [
                { value: 'Independently', label: 'Независимо' },
                { value: 'IndependentlyAndSimultaneously', label: 'Независимо и совместно' },
              ],
              defaultValue: 'Independently',
            },
            { xmlTag: 'DataSeparationValue', label: 'Значение разделения данных', kind: 'text' },
            { xmlTag: 'DataSeparationUse', label: 'Использование разделения данных', kind: 'text' },
            {
              xmlTag: 'Indexing',
              label: 'Индексирование',
              kind: 'select',
              options: [
                { value: 'DontIndex', label: 'Не индексировать' },
                { value: 'Index', label: 'Индексировать' },
                { value: 'IndexWithAdditionalOrder', label: 'Индексировать с доп. упорядочиванием' },
              ],
              defaultValue: 'DontIndex',
            },
            { xmlTag: 'FullTextSearch', label: 'Полнотекстовый поиск', kind: 'select', options: OPT_USE_DONT, defaultValue: 'Use' },
            { xmlTag: 'DataHistory', label: 'История данных', kind: 'select', options: OPT_USE_DONT, defaultValue: 'DontUse' },
          ],
        },
      ];

    case 'FilterCriteria':
      return [
        {
          id: 'data',
          title: 'Критерий отбора:',
          fields: [
            { xmlTag: 'UseStandardCommands', label: 'Использовать стандартные команды', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'Content', label: 'Состав', kind: 'list' },
            { xmlTag: 'DefaultForm', label: 'Основная форма', kind: 'formRef' },
            { xmlTag: 'ListPresentation', label: 'Представление списка', kind: 'text' },
            { xmlTag: 'Explanation', label: 'Пояснение', kind: 'textarea' },
          ],
        },
      ];

    case 'DocumentJournals':
      return [
        {
          id: 'data',
          title: 'Журнал документов:',
          fields: [
            { xmlTag: 'RegisteredDocuments', label: 'Регистрируемые документы', kind: 'list' },
            { xmlTag: 'UseStandardCommands', label: 'Использовать стандартные команды', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'DefaultForm', label: 'Основная форма', kind: 'formRef' },
            { xmlTag: 'AuxiliaryForm', label: 'Дополнительная форма', kind: 'formRef' },
            { xmlTag: 'ListPresentation', label: 'Представление списка', kind: 'text' },
            { xmlTag: 'ExtendedListPresentation', label: 'Расш. представление списка', kind: 'text' },
            { xmlTag: 'Explanation', label: 'Пояснение', kind: 'textarea' },
          ],
        },
        HELP_GROUP,
      ];

    case 'ExchangePlans':
      return [
        {
          id: 'data',
          title: 'Данные и обмен:',
          fields: [
            { xmlTag: 'DistributedInfoBase', label: 'Распределённая ИБ', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'IncludeConfigurationExtensions', label: 'Включать расширения конфигурации', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'CodeLength', label: 'Длина кода', kind: 'number', defaultValue: '9' },
            { xmlTag: 'CodeAllowedLength', label: 'Допустимая длина кода', kind: 'select', options: OPT_VAR_FIXED, defaultValue: 'Variable' },
            { xmlTag: 'DescriptionLength', label: 'Длина наименования', kind: 'number', defaultValue: '25' },
            ...DATA_HISTORY_FIELDS,
          ],
        },
        {
          id: 'view',
          title: 'Представление:',
          fields: [
            ...INPUT_BY_STRING_FIELDS,
            { xmlTag: 'DefaultObjectForm', label: 'Основная форма узла', kind: 'formRef' },
            { xmlTag: 'DefaultListForm', label: 'Основная форма списка', kind: 'formRef' },
            { xmlTag: 'DefaultChoiceForm', label: 'Основная форма выбора', kind: 'formRef' },
            ...OBJECT_PRESENTATION_FIELDS,
          ],
        },
        HELP_GROUP,
      ];

    case 'ChartsOfCharacteristicTypes':
      return [
        {
          id: 'data',
          title: 'Данные:',
          fields: [
            { xmlTag: 'CharacteristicExtValues', label: 'Доп. значения характеристик', kind: 'text' },
            { xmlTag: 'Hierarchical', label: 'Иерархический', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'FoldersOnTop', label: 'Размещать группы сверху', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'CodeLength', label: 'Длина кода', kind: 'number', defaultValue: '9' },
            { xmlTag: 'DescriptionLength', label: 'Длина наименования', kind: 'number', defaultValue: '25' },
            { xmlTag: 'CheckUnique', label: 'Контроль уникальности', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'Autonumbering', label: 'Автонумерация', kind: 'checkbox', defaultValue: true },
            ...DATA_HISTORY_FIELDS,
          ],
        },
        {
          id: 'view',
          title: 'Представление:',
          fields: [
            ...INPUT_BY_STRING_FIELDS,
            { xmlTag: 'DefaultObjectForm', label: 'Основная форма объекта', kind: 'formRef' },
            { xmlTag: 'DefaultListForm', label: 'Основная форма списка', kind: 'formRef' },
            { xmlTag: 'DefaultChoiceForm', label: 'Основная форма выбора', kind: 'formRef' },
            ...OBJECT_PRESENTATION_FIELDS,
          ],
        },
        HELP_GROUP,
      ];

    case 'ChartsOfAccounts':
      return [
        {
          id: 'data',
          title: 'Данные:',
          fields: [
            { xmlTag: 'ExtDimensionTypes', label: 'Виды субконто', kind: 'text' },
            { xmlTag: 'MaxExtDimensionCount', label: 'Макс. кол-во субконто', kind: 'number', defaultValue: '3' },
            { xmlTag: 'CodeMask', label: 'Маска кода', kind: 'text' },
            { xmlTag: 'CodeLength', label: 'Длина кода', kind: 'number', defaultValue: '8' },
            { xmlTag: 'DescriptionLength', label: 'Длина наименования', kind: 'number', defaultValue: '120' },
            { xmlTag: 'AutoOrderByCode', label: 'Автопорядок по коду', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'OrderLength', label: 'Длина порядка', kind: 'number', defaultValue: '5' },
            { xmlTag: 'CheckUnique', label: 'Контроль уникальности', kind: 'checkbox', defaultValue: true },
            ...DATA_HISTORY_FIELDS,
          ],
        },
        {
          id: 'view',
          title: 'Представление:',
          fields: [
            ...INPUT_BY_STRING_FIELDS,
            { xmlTag: 'DefaultObjectForm', label: 'Основная форма счета', kind: 'formRef' },
            { xmlTag: 'DefaultListForm', label: 'Основная форма списка', kind: 'formRef' },
            { xmlTag: 'DefaultChoiceForm', label: 'Основная форма выбора', kind: 'formRef' },
            ...OBJECT_PRESENTATION_FIELDS,
          ],
        },
        HELP_GROUP,
      ];

    case 'ChartsOfCalculationTypes':
      return [
        {
          id: 'data',
          title: 'Данные:',
          fields: [
            { xmlTag: 'CodeLength', label: 'Длина кода', kind: 'number', defaultValue: '9' },
            { xmlTag: 'DescriptionLength', label: 'Длина наименования', kind: 'number', defaultValue: '25' },
            {
              xmlTag: 'DependenceOnCalculationTypes',
              label: 'Зависимость от базы',
              kind: 'select',
              options: [
                { value: 'DontUse', label: 'Не зависит' },
                { value: 'OnActionPeriod', label: 'По периоду действия' },
                { value: 'OnRegistrationPeriod', label: 'По периоду регистрации' },
              ],
              defaultValue: 'DontUse',
            },
            { xmlTag: 'ActionPeriodUse', label: 'Использование периода действия', kind: 'checkbox', defaultValue: false },
            { xmlTag: 'BaseCalculationTypes', label: 'Базовые виды расчета', kind: 'list' },
            ...DATA_HISTORY_FIELDS,
          ],
        },
        {
          id: 'view',
          title: 'Представление:',
          fields: [
            ...INPUT_BY_STRING_FIELDS,
            { xmlTag: 'DefaultObjectForm', label: 'Основная форма объекта', kind: 'formRef' },
            { xmlTag: 'DefaultListForm', label: 'Основная форма списка', kind: 'formRef' },
            ...OBJECT_PRESENTATION_FIELDS,
          ],
        },
        HELP_GROUP,
      ];

    case 'BusinessProcesses':
      return [
        {
          id: 'data',
          title: 'Данные:',
          fields: [
            { xmlTag: 'NumberType', label: 'Тип номера', kind: 'select', options: OPT_STR_NUM, defaultValue: 'String' },
            { xmlTag: 'NumberLength', label: 'Длина номера', kind: 'number', defaultValue: '9' },
            { xmlTag: 'NumberAllowedLength', label: 'Допустимая длина номера', kind: 'select', options: OPT_VAR_FIXED, defaultValue: 'Variable' },
            { xmlTag: 'NumberPeriodicity', label: 'Периодичность', kind: 'select', options: OPT_NUM_PERIOD, defaultValue: 'Nonperiodical' },
            { xmlTag: 'CheckUnique', label: 'Контроль уникальности', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'Autonumbering', label: 'Автонумерация', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'Task', label: 'Задача', kind: 'text' },
            { xmlTag: 'CreateTaskInPrivilegedMode', label: 'Создавать задачи в прив. режиме', kind: 'checkbox', defaultValue: false },
            ...DATA_HISTORY_FIELDS,
          ],
        },
        {
          id: 'view',
          title: 'Представление:',
          fields: [
            ...INPUT_BY_STRING_FIELDS,
            { xmlTag: 'DefaultObjectForm', label: 'Основная форма объекта', kind: 'formRef' },
            { xmlTag: 'DefaultListForm', label: 'Основная форма списка', kind: 'formRef' },
            { xmlTag: 'DefaultChoiceForm', label: 'Основная форма выбора', kind: 'formRef' },
            ...OBJECT_PRESENTATION_FIELDS,
          ],
        },
        HELP_GROUP,
      ];

    case 'Tasks':
      return [
        {
          id: 'data',
          title: 'Данные и адресация:',
          fields: [
            { xmlTag: 'NumberType', label: 'Тип номера', kind: 'select', options: OPT_STR_NUM, defaultValue: 'String' },
            { xmlTag: 'NumberLength', label: 'Длина номера', kind: 'number', defaultValue: '9' },
            { xmlTag: 'DescriptionLength', label: 'Длина наименования', kind: 'number', defaultValue: '150' },
            { xmlTag: 'CheckUnique', label: 'Контроль уникальности', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'Autonumbering', label: 'Автонумерация', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'Addressing', label: 'Адресация (регистр сведений)', kind: 'text' },
            { xmlTag: 'MainAddressingAttribute', label: 'Основной реквизит адресации', kind: 'text' },
            { xmlTag: 'CurrentPerformer', label: 'Текущий исполнитель', kind: 'text' },
            ...DATA_HISTORY_FIELDS,
          ],
        },
        {
          id: 'view',
          title: 'Представление:',
          fields: [
            ...INPUT_BY_STRING_FIELDS,
            { xmlTag: 'DefaultObjectForm', label: 'Основная форма объекта', kind: 'formRef' },
            { xmlTag: 'DefaultListForm', label: 'Основная форма списка', kind: 'formRef' },
            { xmlTag: 'DefaultChoiceForm', label: 'Основная форма выбора', kind: 'formRef' },
            ...OBJECT_PRESENTATION_FIELDS,
          ],
        },
        HELP_GROUP,
      ];

    case 'XDTOPackages':
      return [{ id: 'data', title: 'Пакет XDTO:', fields: [{ xmlTag: 'Namespace', label: 'Пространство имён', kind: 'text' }] }];

    case 'WSReferences':
      return [{ id: 'data', title: 'WS-ссылка:', fields: [{ xmlTag: 'LocationURL', label: 'URL описания (WSDL)', kind: 'text' }] }];

    case 'CommonTemplates':
      return [
        {
          id: 'data',
          title: 'Макет:',
          fields: [
            {
              xmlTag: 'TemplateType',
              label: 'Тип макета',
              kind: 'select',
              options: [
                { value: 'SpreadsheetDocument', label: 'Табличный документ' },
                { value: 'TextDocument', label: 'Текстовый документ' },
                { value: 'HTMLDocument', label: 'HTML-документ' },
                { value: 'BinaryData', label: 'Двоичные данные' },
                { value: 'DataCompositionSchema', label: 'Схема компоновки данных' },
                { value: 'ActiveDocument', label: 'Active-документ' },
                { value: 'GraphicalSchema', label: 'Графическая схема' },
              ],
              defaultValue: 'SpreadsheetDocument',
            },
          ],
        },
      ];

    case 'CommonPictures':
      return [
        {
          id: 'data',
          title: 'Картинка:',
          fields: [
            { xmlTag: 'AvailabilityForChoice', label: 'Доступность для выбора', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'AvailabilityForAppearance', label: 'Доступность для оформления', kind: 'checkbox', defaultValue: true },
          ],
        },
      ];

    case 'CommonForms':
      return [
        {
          id: 'data',
          title: 'Параметры формы:',
          fields: [
            {
              xmlTag: 'FormType',
              label: 'Тип формы',
              kind: 'select',
              options: [
                { value: 'Managed', label: 'Управляемая' },
                { value: 'Ordinary', label: 'Обычная' },
              ],
              defaultValue: 'Managed',
            },
            { xmlTag: 'UseStandardCommands', label: 'Использовать стандартные команды', kind: 'checkbox', defaultValue: true },
            { xmlTag: 'ExtendedPresentation', label: 'Расширенное представление', kind: 'text' },
            { xmlTag: 'Explanation', label: 'Пояснение', kind: 'textarea' },
          ],
        },
        HELP_GROUP,
      ];

    case 'StyleItems':
      return [
        {
          id: 'data',
          title: 'Элемент стиля:',
          fields: [
            {
              xmlTag: 'Type',
              label: 'Тип элемента стиля',
              kind: 'select',
              options: [
                { value: 'Color', label: 'Цвет' },
                { value: 'Font', label: 'Шрифт' },
                { value: 'Border', label: 'Рамка' },
              ],
              defaultValue: 'Color',
            },
          ],
        },
      ];

    case 'Languages':
      return [{ id: 'data', title: 'Язык:', fields: [{ xmlTag: 'LanguageCode', label: 'Код языка', kind: 'text', defaultValue: 'ru' }] }];

    case 'Bots':
      return [{ id: 'data', title: 'Бот:', fields: [{ xmlTag: 'Predefined', label: 'Предопределённый', kind: 'checkbox', defaultValue: false }] }];

    case 'SettingsStorages':
      return [
        {
          id: 'view',
          title: 'Формы:',
          fields: [
            { xmlTag: 'DefaultSaveForm', label: 'Основная форма сохранения', kind: 'formRef' },
            { xmlTag: 'DefaultLoadForm', label: 'Основная форма загрузки', kind: 'formRef' },
          ],
        },
      ];

    default:
      return [];
  }
}
