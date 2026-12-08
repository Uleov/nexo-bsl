export interface LocalMethodParam {
  name: string;
  byVal: boolean;
  defaultValue?: string;
  typeHint?: string;
  description?: string;
}

export interface LocalMethodInfo {
  name: string;
  kind: 'procedure' | 'function';
  isExport: boolean;
  isAsync: boolean;
  directives: string[];
  params: LocalMethodParam[];
  rawParams: string;
  startLine: number;
  endLine: number;
  docComment: string;
  summary: string;
  returnsHint?: string;
  calledMethods: string[];
  bodyCode: string;
}

export interface LocalVarInfo {
  name: string;
  kind: 'param' | 'local' | 'module';
  line: number;
  inferredType?: string;
  detail?: string;
}

export interface TypeMemberInfo {
  name: string;
  kind: 'method' | 'property' | 'enum';
  signature?: string;
  params?: { name: string; type: string; required?: boolean; description: string }[];
  returns?: string;
  description: string;
}

export const TYPE_MEMBERS: Record<string, TypeMemberInfo[]> = {
  Запрос: [
    { name: 'Текст', kind: 'property', description: 'Текст запроса на языке запросов 1С.' },
    { name: 'МенеджерВременныхТаблиц', kind: 'property', description: 'Менеджер временных таблиц для пакетных запросов.' },
    {
      name: 'УстановитьПараметр',
      kind: 'method',
      signature: 'УстановитьПараметр(<Имя>, <Значение>)',
      params: [
        { name: 'Имя', type: 'Строка', required: true, description: 'Имя параметра запроса (без &).' },
        { name: 'Значение', type: 'Произвольный', required: true, description: 'Значение параметра.' },
      ],
      description: 'Устанавливает значение параметра запроса.',
    },
    { name: 'Выполнить', kind: 'method', signature: 'Выполнить()', returns: 'РезультатЗапроса', description: 'Выполняет запрос и возвращает РезультатЗапроса.' },
    { name: 'ВыполнитьПакет', kind: 'method', signature: 'ВыполнитьПакет()', returns: 'Массив', description: 'Выполняет пакет запросов и возвращает массив результатов.' },
    { name: 'НайтиПараметры', kind: 'method', signature: 'НайтиПараметры()', returns: 'ОписаниеПараметровЗапроса', description: 'Возвращает описание всех параметров, найденных в тексте запроса.' },
  ],
  РезультатЗапроса: [
    { name: 'Пустой', kind: 'method', signature: 'Пустой()', returns: 'Булево', description: 'Возвращает Истина, если результат запроса не содержит записей.' },
    {
      name: 'Выбрать',
      kind: 'method',
      signature: 'Выбрать([ОбходРезультатаЗапроса])',
      params: [{ name: 'ОбходРезультатаЗапроса', type: 'ОбходРезультатаЗапроса', description: 'Прямой, ПоГруппировкам или ПоГруппировкамСИерархией.' }],
      returns: 'ВыборкаИзРезультатаЗапроса',
      description: 'Создает выборку для последовательного обхода результата запроса.',
    },
    {
      name: 'Выгрузить',
      kind: 'method',
      signature: 'Выгрузить([ОбходРезультатаЗапроса])',
      params: [{ name: 'ОбходРезультатаЗапроса', type: 'ОбходРезультатаЗапроса', description: 'Прямой (ТаблицаЗначений) или ПоГруппировкам (ДеревоЗначений).' }],
      returns: 'ТаблицаЗначений',
      description: 'Выгружает результат запроса в ТаблицуЗначений или ДеревоЗначений.',
    },
    { name: 'Колонки', kind: 'property', description: 'Коллекция колонок результата запроса.' },
  ],
  ВыборкаИзРезультатаЗапроса: [
    { name: 'Следующий', kind: 'method', signature: 'Следующий()', returns: 'Булево', description: 'Переходит к следующей записи выборки. Возвращает Ложь в конце.' },
    { name: 'Количество', kind: 'method', signature: 'Количество()', returns: 'Число', description: 'Количество записей в выборке.' },
    { name: 'Сбросить', kind: 'method', signature: 'Сбросить()', description: 'Устанавливает выборку в начальное положение.' },
  ],
  ТаблицаЗначений: [
    { name: 'Колонки', kind: 'property', description: 'Коллекция колонок таблицы значений.' },
    { name: 'Добавить', kind: 'method', signature: 'Добавить()', returns: 'СтрокаТаблицыЗначений', description: 'Добавляет новую строку в конец таблицы значений.' },
    { name: 'Вставить', kind: 'method', signature: 'Вставить(<Индекс>)', params: [{ name: 'Индекс', type: 'Число', required: true, description: 'Позиция вставки (с 0).' }], returns: 'СтрокаТаблицыЗначений', description: 'Вставляет новую строку по указанному индексу.' },
    { name: 'Удалить', kind: 'method', signature: 'Удалить(<Строка>)', params: [{ name: 'Строка', type: 'СтрокаТаблицыЗначений, Число', required: true, description: 'Удаляемая строка или ее индекс.' }], description: 'Удаляет строку из таблицы.' },
    { name: 'Очистить', kind: 'method', signature: 'Очистить()', description: 'Удаляет все строки из таблицы значений.' },
    { name: 'Количество', kind: 'method', signature: 'Количество()', returns: 'Число', description: 'Возвращает количество строк в таблице.' },
    { name: 'Найти', kind: 'method', signature: 'Найти(<Значение>, [Колонки])', params: [{ name: 'Значение', type: 'Произвольный', required: true, description: 'Искомое значение.' }, { name: 'Колонки', type: 'Строка', description: 'Список имен колонок через запятую.' }], returns: 'СтрокаТаблицыЗначений, Неопределено', description: 'Ищет первую строку, содержащую указанное значение.' },
    { name: 'НайтиСтроки', kind: 'method', signature: 'НайтиСтроки(<ПараметрыОтбора>)', params: [{ name: 'ПараметрыОтбора', type: 'Структура', required: true, description: 'Структура с условиями равенства (ИмяКолонки -> Значение).' }], returns: 'Массив', description: 'Возвращает массив строк, удовлетворяющих отбору.' },
    { name: 'Сортировать', kind: 'method', signature: 'Сортировать(<Колонки>)', params: [{ name: 'Колонки', type: 'Строка', required: true, description: 'Колонки и направления сортировки, например "Дата Убыв, Номер Возр".' }], description: 'Сортирует строки таблицы.' },
    { name: 'Свернуть', kind: 'method', signature: 'Свернуть(<КолонкиГруппировки>, [КолонкиСуммирования])', params: [{ name: 'КолонкиГруппировки', type: 'Строка', required: true, description: 'Колонки группировки через запятую.' }, { name: 'КолонкиСуммирования', type: 'Строка', description: 'Числовые колонки для суммирования.' }], description: 'Сворачивает таблицу по указанным колонкам.' },
    { name: 'Итог', kind: 'method', signature: 'Итог(<Колонка>)', params: [{ name: 'Колонка', type: 'Строка', required: true, description: 'Имя числовой колонки.' }], returns: 'Число', description: 'Возвращает сумму значений по указанной колонке.' },
    { name: 'ВыгрузитьКолонку', kind: 'method', signature: 'ВыгрузитьКолонку(<Колонка>)', params: [{ name: 'Колонка', type: 'Строка, Число', required: true, description: 'Имя или индекс колонки.' }], returns: 'Массив', description: 'Выгружает все значения колонки в новый Массив.' },
    { name: 'Скопировать', kind: 'method', signature: 'Скопировать([Отбор], [Колонки])', returns: 'ТаблицаЗначений', description: 'Создает копию таблицы значений (или только ее структуру).' },
  ],
  Структура: [
    { name: 'Вставить', kind: 'method', signature: 'Вставить(<Ключ>, [Значение])', params: [{ name: 'Ключ', type: 'Строка', required: true, description: 'Имя свойства (идентификатор).' }, { name: 'Значение', type: 'Произвольный', description: 'Значение свойства.' }], description: 'Добавляет или обновляет свойство структуры.' },
    { name: 'Свойство', kind: 'method', signature: 'Свойство(<Ключ>, [НайденноеЗначение])', params: [{ name: 'Ключ', type: 'Строка', required: true, description: 'Имя проверяемого свойства.' }, { name: 'НайденноеЗначение', type: 'Произвольный', description: 'Переменная, в которую запишется значение.' }], returns: 'Булево', description: 'Проверяет наличие свойства и опционально получает его значение.' },
    { name: 'Удалить', kind: 'method', signature: 'Удалить(<Ключ>)', params: [{ name: 'Ключ', type: 'Строка', required: true, description: 'Имя удаляемого свойства.' }], description: 'Удаляет свойство из структуры.' },
    { name: 'Очистить', kind: 'method', signature: 'Очистить()', description: 'Удаляет все элементы структуры.' },
    { name: 'Количество', kind: 'method', signature: 'Количество()', returns: 'Число', description: 'Возвращает количество элементов в структуре.' },
  ],
  Соответствие: [
    { name: 'Вставить', kind: 'method', signature: 'Вставить(<Ключ>, [Значение])', params: [{ name: 'Ключ', type: 'Произвольный', required: true, description: 'Ключ (любой тип, включая ссылки).' }, { name: 'Значение', type: 'Произвольный', description: 'Значение.' }], description: 'Добавляет пару ключ-значение.' },
    { name: 'Получить', kind: 'method', signature: 'Получить(<Ключ>)', params: [{ name: 'Ключ', type: 'Произвольный', required: true, description: 'Искомый ключ.' }], returns: 'Произвольный', description: 'Возвращает значение по ключу или Неопределено.' },
    { name: 'Удалить', kind: 'method', signature: 'Удалить(<Ключ>)', params: [{ name: 'Ключ', type: 'Произвольный', required: true, description: 'Удаляемый ключ.' }], description: 'Удаляет элемент по ключу.' },
    { name: 'Очистить', kind: 'method', signature: 'Очистить()', description: 'Очищает соответствие.' },
    { name: 'Количество', kind: 'method', signature: 'Количество()', returns: 'Число', description: 'Возвращает количество элементов.' },
  ],
  Массив: [
    { name: 'Добавить', kind: 'method', signature: 'Добавить(<Значение>)', params: [{ name: 'Значение', type: 'Произвольный', required: true, description: 'Добавляемый элемент.' }], description: 'Добавляет элемент в конец массива.' },
    { name: 'Вставить', kind: 'method', signature: 'Вставить(<Индекс>, [Значение])', params: [{ name: 'Индекс', type: 'Число', required: true, description: 'Индекс вставки (с 0).' }, { name: 'Значение', type: 'Произвольный', description: 'Значение.' }], description: 'Вставляет элемент по индексу.' },
    { name: 'Удалить', kind: 'method', signature: 'Удалить(<Индекс>)', params: [{ name: 'Индекс', type: 'Число', required: true, description: 'Индекс удаляемого элемента.' }], description: 'Удаляет элемент по индексу.' },
    { name: 'Найти', kind: 'method', signature: 'Найти(<Значение>)', params: [{ name: 'Значение', type: 'Произвольный', required: true, description: 'Искомое значение.' }], returns: 'Число, Неопределено', description: 'Возвращает индекс найденного элемента или Неопределено.' },
    { name: 'Количество', kind: 'method', signature: 'Количество()', returns: 'Число', description: 'Количество элементов массива.' },
    { name: 'ВГраница', kind: 'method', signature: 'ВГраница()', returns: 'Число', description: 'Индекс последнего элемента (Количество() - 1).' },
    { name: 'Очистить', kind: 'method', signature: 'Очистить()', description: 'Удаляет все элементы массива.' },
  ],
  ЭлементФормы: [
    { name: 'Вид', kind: 'property', description: 'Вид поля формы (ВидПоляФормы.ПолеВвода, ПолеНадписи, ПолеФлажка и т.д.).' },
    { name: 'Видимость', kind: 'property', description: 'Булево. Определяет, видим ли элемент на форме.' },
    { name: 'Доступность', kind: 'property', description: 'Булево. Определяет, доступен ли элемент пользователю.' },
    { name: 'ТолькоПросмотр', kind: 'property', description: 'Булево. Запрещает редактирование значения элемента.' },
    { name: 'Заголовок', kind: 'property', description: 'Строка. Отображаемый заголовок элемента формы.' },
    { name: 'ПутьКДанным', kind: 'property', description: 'Строка. Путь к реквизиту формы (например, "Объект.Наименование").' },
    { name: 'Подсказка', kind: 'property', description: 'Строка. Всплывающая подсказка элемента.' },
    { name: 'Имя', kind: 'property', description: 'Строка. Имя элемента формы.' },
    { name: 'Родитель', kind: 'property', description: 'Родительская группа или сама форма.' },
    { name: 'ПоложениеЗаголовка', kind: 'property', description: 'ПоложениеЗаголовкаЭлементаФормы (Лево, Верх, Нет, Авто).' },
    { name: 'АвтоОтметкаНезаполненного', kind: 'property', description: 'Булево. Подсвечивать красным пунктиром при пустом значении.' },
    { name: 'ТекущиеДанные', kind: 'property', description: 'Данные текущей строки таблицы формы.' },
    { name: 'ТекущаяСтрока', kind: 'property', description: 'Идентификатор текущей строки таблицы формы.' },
    { name: 'ПодчиненныеЭлементы', kind: 'property', description: 'Коллекция дочерних элементов группы/таблицы.' },
    {
      name: 'УстановитьДействие',
      kind: 'method',
      signature: 'УстановитьДействие(<Событие>, <ИмяОбработчика>)',
      params: [
        { name: 'Событие', type: 'Строка', required: true, description: 'Имя события (например, "ПриИзменении", "НачалоВыбора").' },
        { name: 'ИмяОбработчика', type: 'Строка', required: true, description: 'Имя клиентской процедуры-обработчика в модуле формы.' },
      ],
      description: 'Программно назначает обработчик события элемента формы.',
    },
  ],
  ЭлементыФормы: [
    {
      name: 'Добавить',
      kind: 'method',
      signature: 'Добавить(<Имя>, <Тип>, [Родитель])',
      params: [
        { name: 'Имя', type: 'Строка', required: true, description: 'Уникальное имя нового элемента.' },
        { name: 'Тип', type: 'Тип', required: true, description: 'Например, Тип("ПолеФормы"), Тип("ГруппаФормы"), Тип("КнопкаФормы").' },
        { name: 'Родитель', type: 'ЭлементФормы, УправляемаяФорма', description: 'Родительская группа (по умолчанию — корень формы).' },
      ],
      returns: 'ЭлементФормы',
      description: 'Программно добавляет новый элемент на форму (только на сервере).',
    },
    { name: 'Найти', kind: 'method', signature: 'Найти(<Имя>)', params: [{ name: 'Имя', type: 'Строка', required: true, description: 'Имя искомого элемента.' }], returns: 'ЭлементФормы, Неопределено', description: 'Ищет элемент формы по имени.' },
    { name: 'Вставить', kind: 'method', signature: 'Вставить(<Имя>, <Тип>, [Родитель], [ПередЭлементом])', returns: 'ЭлементФормы', description: 'Вставляет новый элемент формы перед указанным.' },
    { name: 'Удалить', kind: 'method', signature: 'Удалить(<Элемент>)', params: [{ name: 'Элемент', type: 'ЭлементФормы', required: true, description: 'Удаляемый элемент.' }], description: 'Удаляет элемент формы.' },
  ],
  УправляемаяФорма: [
    { name: 'Элементы', kind: 'property', description: 'Коллекция элементов управляемой формы.' },
    { name: 'Объект', kind: 'property', description: 'Основной реквизит формы (ДанныеФормыСтруктура).' },
    { name: 'Параметры', kind: 'property', description: 'Параметры, переданные при открытии формы.' },
    { name: 'Модифицированность', kind: 'property', description: 'Булево. Признак наличия несохраненных изменений.' },
    { name: 'ТолькоПросмотр', kind: 'property', description: 'Булево. Режим только просмотра для всей формы.' },
    { name: 'Заголовок', kind: 'property', description: 'Строка. Заголовок окна формы.' },
    { name: 'Записать', kind: 'method', signature: 'Записать([ПараметрыЗаписи])', returns: 'Булево', description: 'Записывает основной объект формы.' },
    { name: 'Закрыть', kind: 'method', signature: 'Закрыть([РезультатЗакрытия])', description: 'Закрывает форму.' },
    { name: 'Прочитать', kind: 'method', signature: 'Прочитать()', description: 'Перечитывает данные формы из информационной базы.' },
    { name: 'ОбновитьОтображениеДанных', kind: 'method', signature: 'ОбновитьОтображениеДанных()', description: 'Принудительно обновляет отображение всех элементов формы.' },
    { name: 'ИзменитьРеквизиты', kind: 'method', signature: 'ИзменитьРеквизиты([ДобавляемыеРеквизиты], [УдаляемыеРеквизиты])', description: 'Программно добавляет или удаляет реквизиты формы (на сервере).' },
    { name: 'ПодключитьОбработчикОжидания', kind: 'method', signature: 'ПодключитьОбработчикОжидания(<ИмяПроцедуры>, <Интервал>, [Однократно])', description: 'Подключает клиентский обработчик по таймеру.' },
  ],
  ВидПоляФормы: [
    { name: 'ПолеВвода', kind: 'enum', description: 'Поле для ввода и редактирования данных.' },
    { name: 'ПолеНадписи', kind: 'enum', description: 'Поле для отображения текста без редактирования.' },
    { name: 'ПолеФлажка', kind: 'enum', description: 'Флажок (Булево).' },
    { name: 'ПолеПереключателя', kind: 'enum', description: 'Группа радиокнопок.' },
    { name: 'ПолеКартинки', kind: 'enum', description: 'Отображение картинки.' },
    { name: 'ПолеКалендаря', kind: 'enum', description: 'Календарь.' },
    { name: 'ПолеHTMLДокумента', kind: 'enum', description: 'Отображение HTML-документа.' },
    { name: 'ПолеТабличногоДокумента', kind: 'enum', description: 'Отображение печатной формы / табличного документа.' },
    { name: 'ПолеТекстовогоДокумента', kind: 'enum', description: 'Многострочный редактор текста.' },
  ],
  БлокировкаДанных: [
    { name: 'Добавить', kind: 'method', signature: 'Добавить(<ПространствоБлокировки>)', returns: 'ЭлементБлокировкиДанных', description: 'Добавляет элемент блокировки для таблицы/регистра.' },
    { name: 'Заблокировать', kind: 'method', signature: 'Заблокировать()', description: 'Устанавливает все настроенные управляемые блокировки в текущей транзакции.' },
    { name: 'Режим', kind: 'property', description: 'РежимБлокировкиДанных (Исключительный / Разделяемый).' },
  ],
  РежимБлокировкиДанных: [
    { name: 'Исключительный', kind: 'enum', description: 'Исключительная блокировка (запрещает чтение и запись другим транзакциям).' },
    { name: 'Разделяемый', kind: 'enum', description: 'Разделяемая блокировка (разрешает чтение, запрещает запись).' },
  ],
  УровеньЖурналаРегистрации: [
    { name: 'Информация', kind: 'enum', description: 'Информационное событие.' },
    { name: 'Предупреждение', kind: 'enum', description: 'Предупреждение.' },
    { name: 'Ошибка', kind: 'enum', description: 'Критическая ошибка.' },
    { name: 'Примечание', kind: 'enum', description: 'Отладочное примечание.' },
  ],
  ОбходРезультатаЗапроса: [
    { name: 'Прямой', kind: 'enum', description: 'Линейный обход детальных записей.' },
    { name: 'ПоГруппировкам', kind: 'enum', description: 'Обход по уровням группировок.' },
    { name: 'ПоГруппировкамСИерархией', kind: 'enum', description: 'Обход с учетом иерархии справочников.' },
  ],
};

const BSL_KEYWORDS_SET = new Set([
  'процедура', 'конецпроцедуры', 'функция', 'конецфункции',
  'если', 'тогда', 'иначеесли', 'иначе', 'конецесли',
  'для', 'каждого', 'из', 'по', 'цикл', 'конеццикла',
  'пока', 'прервать', 'продолжить', 'возврат',
  'попытка', 'исключение', 'конецпопытки', 'вызватьисключение',
  'перем', 'экспорт', 'знач', 'новый', 'выполнить',
  'перейти', 'асинх', 'ждать', 'и', 'или', 'не',
  'истина', 'ложь', 'неопределено', 'null',
  'procedure', 'endprocedure', 'function', 'endfunction',
  'if', 'then', 'elsif', 'else', 'endif',
  'for', 'each', 'in', 'to', 'do', 'enddo',
  'while', 'break', 'continue', 'return',
  'try', 'except', 'endtry', 'raise',
  'var', 'export', 'val', 'new', 'execute',
  'and', 'or', 'not', 'true', 'false', 'undefined',
]);

function parseParamList(rawParams: string, docComment: string): LocalMethodParam[] {
  if (!rawParams.trim()) return [];
  const docParamMap = new Map<string, { typeHint?: string; description?: string }>();
  if (docComment) {
    // Parse standard 1C/BSP comment lines like: "ИмяПараметра - Тип - Описание"
    const lines = docComment.split(/\r?\n/);
    for (const raw of lines) {
      const m = raw.match(/^\s*([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*-\s*([^-]+?)(?:\s*-\s*(.+))?$/);
      if (m) {
        const key = m[1].toLowerCase();
        const part2 = m[2].trim();
        const part3 = m[3]?.trim();
        if (part3) {
          docParamMap.set(key, { typeHint: part2, description: part3 });
        } else {
          docParamMap.set(key, { description: part2 });
        }
      }
    }
  }

  return rawParams
    .split(',')
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      let rest = chunk;
      let byVal = false;
      if (/^(?:Знач|Val)\s+/i.test(rest)) {
        byVal = true;
        rest = rest.replace(/^(?:Знач|Val)\s+/i, '').trim();
      }
      const eqIdx = rest.indexOf('=');
      let name = rest;
      let defaultValue: string | undefined;
      if (eqIdx !== -1) {
        name = rest.slice(0, eqIdx).trim();
        defaultValue = rest.slice(eqIdx + 1).trim();
      }
      const docInfo = docParamMap.get(name.toLowerCase());
      return {
        name,
        byVal,
        defaultValue,
        typeHint: docInfo?.typeHint,
        description: docInfo?.description,
      };
    });
}

function inferTypeFromExpr(expr: string): string | undefined {
  const clean = expr.replace(/\/\/.*$/, '').trim();
  const newMatch = clean.match(/^(?:Новый|New)\s+([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)/i);
  if (newMatch) return newMatch[1];

  if (/^Элементы\.(?:Добавить|Вставить|Найти)\s*\(/i.test(clean) || /^Элементы\.[А-Яа-яЁёA-Za-z_]/i.test(clean)) {
    return 'ЭлементФормы';
  }
  if (/\.Выполнить\s*\(\s*\)\s*;?$/i.test(clean)) {
    return 'РезультатЗапроса';
  }
  if (/\.Выбрать\s*\(/i.test(clean)) {
    return 'ВыборкаИзРезультатаЗапроса';
  }
  if (/\.Выгрузить\s*\(/i.test(clean)) {
    return 'ТаблицаЗначений';
  }
  if (/^(?:ЭтаФорма|ЭтотОбъект)\b/i.test(clean)) {
    return 'УправляемаяФорма';
  }
  if (/^"/.test(clean)) return 'Строка';
  if (/^(?:Истина|Ложь|True|False)\b/i.test(clean)) return 'Булево';
  if (/^\d+(?:\.\d+)?\s*;?$/.test(clean)) return 'Число';
  return undefined;
}

export function parseLocalMethods(code: string): LocalMethodInfo[] {
  const lines = code.split(/\r?\n/);
  const methods: LocalMethodInfo[] = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const headerMatch = trimmed.match(
      /^(Асинх\s+|Async\s+)?(Процедура|Procedure|Функция|Function)\s+([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*\(([^)]*)\)\s*(Экспорт|Export)?/i
    );
    if (!headerMatch) continue;

    const isAsync = Boolean(headerMatch[1]);
    const kind = /функц|func/i.test(headerMatch[2]) ? 'function' : 'procedure';
    const name = headerMatch[3];
    const rawParams = headerMatch[4].trim();
    const isExport = Boolean(headerMatch[5]);

    // Walk upwards to collect directives (&...) and doc comments (//...)
    const directives: string[] = [];
    const commentLines: string[] = [];
    let j = i - 1;
    while (j >= 0) {
      const prev = lines[j].trim();
      if (prev.startsWith('&')) {
        directives.unshift(prev);
        j--;
      } else if (prev.startsWith('//')) {
        commentLines.unshift(prev.replace(/^\/\/\s?/, ''));
        j--;
      } else if (prev === '' && directives.length > 0 && commentLines.length === 0) {
        j--;
      } else {
        break;
      }
    }

    // Find end of method
    let endLineIdx = i;
    const calledSet = new Set<string>();
    const returnExprs: string[] = [];
    for (let k = i + 1; k < lines.length; k++) {
      const l = lines[k].trim();
      if (/^(?:КонецПроцедуры|EndProcedure|КонецФункции|EndFunction)(?:\s|;|$)/i.test(l)) {
        endLineIdx = k;
        break;
      }
      // Collect return expressions
      const retMatch = l.match(/^(?:Возврат|Return)\s+(.+?);?\s*$/i);
      if (retMatch) {
        returnExprs.push(retMatch[1].trim());
      }
      // Collect called methods
      const noComment = l.replace(/\/\/.*$/, '').replace(/"([^"]|"")*"/g, '""');
      const callRe = /([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*\(/g;
      let cm: RegExpExecArray | null;
      while ((cm = callRe.exec(noComment)) !== null) {
        const cname = cm[1];
        if (!BSL_KEYWORDS_SET.has(cname.toLowerCase()) && cname.toLowerCase() !== name.toLowerCase()) {
          calledSet.add(cname);
        }
      }
    }

    const docComment = commentLines.join('\n').trim();
    const summaryLines: string[] = [];
    for (const cl of commentLines) {
      if (/^(?:Параметры|Возвращаемое значение|Пример|Parameters|Returns)\s*:/i.test(cl.trim())) {
        break;
      }
      if (cl.trim()) summaryLines.push(cl.trim());
    }

    let returnsHint: string | undefined;
    const retDocMatch = docComment.match(/(?:Возвращаемое значение|Returns)\s*:\s*\n?\s*([^\n]+)/i);
    if (retDocMatch) {
      returnsHint = retDocMatch[1].trim();
    } else if (kind === 'function' && returnExprs.length > 0) {
      returnsHint = `Возвращает: ${returnExprs.slice(0, 2).join(' / ')}`;
    }

    const params = parseParamList(rawParams, docComment);
    const bodyCode = lines.slice(Math.max(0, i - directives.length), endLineIdx + 1).join('\n');

    methods.push({
      name,
      kind,
      isExport,
      isAsync,
      directives,
      params,
      rawParams,
      startLine: i + 1,
      endLine: endLineIdx + 1,
      docComment,
      summary: summaryLines.join(' ').trim(),
      returnsHint,
      calledMethods: Array.from(calledSet).slice(0, 18),
      bodyCode,
    });
  }

  return methods;
}

export function analyzeLocalScope(code: string, lineNumber: number): {
  methods: LocalMethodInfo[];
  currentMethod: LocalMethodInfo | null;
  variables: LocalVarInfo[];
} {
  const methods = parseLocalMethods(code);
  const lines = code.split(/\r?\n/);
  const varMap = new Map<string, LocalVarInfo>();

  const addVar = (info: LocalVarInfo) => {
    const key = info.name.toLowerCase();
    if (BSL_KEYWORDS_SET.has(key)) return;
    const existing = varMap.get(key);
    if (!existing) {
      varMap.set(key, info);
    } else if (!existing.inferredType && info.inferredType) {
      varMap.set(key, { ...existing, inferredType: info.inferredType });
    }
  };

  // Module-level variables (before first procedure/function)
  const firstMethodLine = methods.length > 0 ? methods[0].startLine : lines.length + 1;
  for (let i = 0; i < Math.min(lines.length, firstMethodLine - 1); i++) {
    const m = lines[i].trim().match(/^(?:Перем|Var)\s+([^;/]+)/i);
    if (m) {
      for (const part of m[1].split(',')) {
        const vname = part.trim().replace(/\s+(?:Экспорт|Export)$/i, '').trim();
        if (/^[А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*$/.test(vname)) {
          addVar({ name: vname, kind: 'module', line: i + 1, detail: 'Переменная модуля' });
        }
      }
    }
  }

  // Find current method containing lineNumber
  const currentMethod =
    methods.find((m) => lineNumber >= m.startLine && lineNumber <= m.endLine) ?? null;

  if (currentMethod) {
    // 1. Parameters of current method
    for (const p of currentMethod.params) {
      const inferred =
        p.typeHint ||
        (p.name.toLowerCase() === 'этотобъект' || p.name.toLowerCase() === 'этаформа'
          ? 'УправляемаяФорма'
          : p.name.toLowerCase() === 'отказ'
            ? 'Булево'
            : undefined);
      addVar({
        name: p.name,
        kind: 'param',
        line: currentMethod.startLine,
        inferredType: inferred,
        detail: `Параметр ${currentMethod.kind === 'function' ? 'функции' : 'процедуры'} ${currentMethod.name}`,
      });
    }

    // 2. Local variables inside current method
    const endScan = Math.min(lines.length, currentMethod.endLine);
    for (let i = currentMethod.startLine; i < endScan; i++) {
      const raw = lines[i].replace(/\/\/.*$/, '').trim();
      if (!raw) continue;

      // Перем А, Б;
      const varDecl = raw.match(/^(?:Перем|Var)\s+([^;]+)/i);
      if (varDecl) {
        for (const part of varDecl[1].split(',')) {
          const vname = part.trim();
          if (/^[А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*$/.test(vname)) {
            addVar({ name: vname, kind: 'local', line: i + 1, detail: 'Локальная переменная (Перем)' });
          }
        }
        continue;
      }

      // Для Каждого Элемент Из Коллекция Цикл
      const forEach = raw.match(/^(?:Для\s+Каждого|For\s+Each)\s+([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s+(?:Из|In)\s+/i);
      if (forEach) {
        addVar({ name: forEach[1], kind: 'local', line: i + 1, detail: 'Переменная цикла' });
        continue;
      }

      // Для Счетчик = ...
      const forNum = raw.match(/^(?:Для|For)\s+([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*=/i);
      if (forNum) {
        addVar({ name: forNum[1], kind: 'local', line: i + 1, inferredType: 'Число', detail: 'Счетчик цикла' });
        continue;
      }

      // Присваивание: Имя = Выражение;
      const assign = raw.match(/^([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*=\s*(.+)$/);
      if (assign) {
        const vname = assign[1];
        const rhs = assign[2];
        const inferredType = inferTypeFromExpr(rhs);
        addVar({
          name: vname,
          kind: 'local',
          line: i + 1,
          inferredType,
          detail: inferredType ? `Локальная переменная (${inferredType})` : 'Локальная переменная',
        });
      }
    }
  }

  return {
    methods,
    currentMethod,
    variables: Array.from(varMap.values()),
  };
}

/**
 * Finds the active function/method call surrounding the cursor position on a line,
 * e.g. `УстановитьПривилегированныйРежим(|)` -> `{ callee: 'УстановитьПривилегированныйРежим', activeParam: 0 }`
 */
export function findActiveCallAtPosition(
  lineText: string,
  column: number
): { callee: string; owner?: string; activeParam: number } | null {
  const before = lineText.slice(0, Math.max(0, column - 1));
  let depth = 0;
  let commas = 0;
  let openParenIdx = -1;
  let inString = false;

  for (let i = before.length - 1; i >= 0; i--) {
    const ch = before[i];
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === ')') {
      depth++;
    } else if (ch === '(') {
      if (depth === 0) {
        openParenIdx = i;
        break;
      }
      depth--;
    } else if (ch === ',' && depth === 0) {
      commas++;
    }
  }

  if (openParenIdx === -1) return null;

  const prefix = before.slice(0, openParenIdx).trimEnd();
  const callMatch = prefix.match(
    /(?:([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*\.\s*)?([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)$/
  );
  if (!callMatch) return null;

  return {
    owner: callMatch[1],
    callee: callMatch[2],
    activeParam: commas,
  };
}

export function buildLocalMethodSignature(m: LocalMethodInfo): string {
  const paramsText = m.params
    .map((p) => {
      const prefix = p.byVal ? 'Знач ' : '';
      const def = p.defaultValue !== undefined ? ` = ${p.defaultValue}` : '';
      return `${prefix}${p.name}${def}`;
    })
    .join(', ');
  const kw = m.kind === 'function' ? 'Функция' : 'Процедура';
  const exp = m.isExport ? ' Экспорт' : '';
  return `${kw} ${m.name}(${paramsText})${exp}`;
}
