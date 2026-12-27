const { test } = require('node:test');
const assert = require('node:assert/strict');
const { analyzeBsl, applyNexoLintFix } = require('../dist-electron/nexoLint');

test('NexoLint: clean complex 1C BSL code produces ZERO false positives', () => {
  const validCode = `#Область ПрограммныйИнтерфейс

&НаСервере
Функция РассчитатьИтоги(
	Знач ДатаНачала,
	Знач ДатаОкончания = '20261231',
	Параметры = Неопределено
) Экспорт

	Перем Итог;
	Итог = 0;

	Запрос = Новый Запрос;
	Запрос.Текст =
		"ВЫБРАТЬ
		|	1 КАК Сумма
		// комментарий внутри многострочной строки допустим в 1С
		|ГДЕ
		|	ИСТИНА";

	РезультатФункции = Не (Истина
		И Ложь
		Или Истина);

	Если РезультатФункции
		И Итог = 0 Тогда
		Итог = ?(Параметры = Неопределено, 10, 20);
	ИначеЕсли ДатаНачала > ДатаОкончания Тогда
		Итог = -1;
	Иначе
		Итог = 1;
	КонецЕсли;

	Для И = 1 По 5 Цикл
		Если И = 3 Тогда
			Продолжить;
		КонецЕсли;
		Итог = Итог + И;
	КонецЦикла;

	Список = Новый Массив;
	Для Каждого Элемент Из Список Цикл
		Итог = Итог + Элемент;
	КонецЦикла;

	Попытка
		СтруктураДанных = Новый Структура("Итог", Итог);
	Исключение
		// Осознанно игнорируем
	КонецПопытки;

	Возврат СтруктураДанных;

КонецФункции

#Если Сервер Тогда
Процедура УсловнаяПроцедура()
	Сообщить("Сервер");
КонецПроцедуры
#Иначе
Процедура УсловнаяПроцедура()
	Сообщить("Клиент");
КонецПроцедуры
#КонецЕсли

#КонецОбласти
`;
  const res = analyzeBsl(validCode);
  assert.deepEqual(res.diagnostics, [], `Unexpected diagnostics: ${JSON.stringify(res.diagnostics, null, 2)}`);
  assert.equal(res.methods.length, 3);
  assert.ok(res.elapsedMs < 50, `Expected <50ms, got ${res.elapsedMs}ms`);
});

test('NexoLint catches missing semicolon (NL004) and Quick Fix resolves it', () => {
  const code = `#Область Служебные
Процедура Тест()
	А = 1
	Б = 2;
	Сообщить(А + Б);
КонецПроцедуры
#КонецОбласти`;
  const res = analyzeBsl(code);
  const d = res.diagnostics.find((x) => x.code === 'NL004');
  assert.ok(d, 'Expected NL004');
  assert.equal(d.line, 3);
  assert.ok(d.fixes && d.fixes.length > 0);
  const fixed = applyNexoLintFix(code, d.fixes[0]);
  assert.equal(analyzeBsl(fixed).diagnostics.length, 0);
});

test('NexoLint catches C/JS-style operators (==, !=, &&, ||, !) with Quick Fixes', () => {
  const code = `#Область Служебные
Процедура Тест(А, Б)
	Если А == 1 && Б != 2 || !А Тогда
		Сообщить("Ок");
	КонецЕсли;
КонецПроцедуры
#КонецОбласти`;
  let cur = code;
  const initial = analyzeBsl(cur).diagnostics.filter((d) => d.code === 'NL007');
  assert.equal(initial.length, 5);
  for (let i = 0; i < 6; i++) {
    const d = analyzeBsl(cur).diagnostics.find((x) => x.fixes?.some((f) => f.isPreferred));
    if (!d) break;
    cur = applyNexoLintFix(cur, d.fixes.find((f) => f.isPreferred));
  }
  assert.ok(cur.includes('Если А = 1 И Б <> 2 Или Не А Тогда'), `Got: ${cur}`);
  assert.equal(analyzeBsl(cur).diagnostics.length, 0);
});

test('NexoLint catches keyword and directive typos with fuzzy Quick Fixes (NL006)', () => {
  const code = `#Область Служебные
&НаСервре
Процедувра Моя(А)
	Елси А = 1 Тогда
		Возрат;
	КонецЕлси;
КонецПроцедурыы
#КонецОбласти`;
  let cur = code;
  const diags = analyzeBsl(cur).diagnostics;
  assert.ok(diags.some((d) => d.message.includes('НаСервере')));
  assert.ok(diags.some((d) => d.message.includes('Процедура')));
  assert.ok(diags.some((d) => d.message.includes('Если')));
  assert.ok(diags.some((d) => d.message.includes('Возврат')));
  assert.ok(diags.some((d) => d.message.includes('КонецЕсли')));
  assert.ok(diags.some((d) => d.message.includes('КонецПроцедуры')));

  for (let i = 0; i < 10; i++) {
    const d = analyzeBsl(cur).diagnostics.find((x) => x.code === 'NL006' && x.fixes?.[0]);
    if (!d) break;
    cur = applyNexoLintFix(cur, d.fixes[0]);
  }
  assert.equal(analyzeBsl(cur).diagnostics.length, 0, `Remaining: ${JSON.stringify(analyzeBsl(cur).diagnostics)}`);
});

test('NexoLint catches missing Тогда / Цикл / Исключение and Return errors', () => {
  const code = `#Область Служебные
Процедура П()
	Если Истина
		Возврат 123;
	КонецЕсли;
	Для И = 1 По 10
		Сообщить(И);
	КонецЦикла;
	Попытка
		А = 1;
	КонецПопытки;
КонецПроцедуры

Функция Ф()
	Возврат;
КонецФункции

Функция БезВозврата()
	А = 1;
КонецФункции
#КонецОбласти`;
  const diags = analyzeBsl(code).diagnostics;
  assert.ok(diags.some((d) => d.message.includes('Тогда')));
  assert.ok(diags.some((d) => d.message.includes('Процедура «П» не может возвращать значение')));
  assert.ok(diags.some((d) => d.message.includes('Цикл')));
  assert.ok(diags.some((d) => d.message.includes('Исключение')));
  assert.ok(diags.some((d) => d.message.includes('Функция «Ф» должна возвращать значение')));
  assert.ok(diags.some((d) => d.message.includes('Функция «БезВозврата» не содержит оператора Возврат')));
});

test('NexoLint catches local call arity mismatch, calling Procedure as value, missing Новый, Await without Async', () => {
  const code = `#Область Служебные
Процедура Помощник(А, Б = 1)
	Ждать КопироватьФайлАсинх("a", "b");
КонецПроцедуры

Процедура Тест()
	М = Массив();
	Помощник();
	Помощник(1, 2, 3);
	Х = Помощник(1);
	Сообщить(М);
	Сообщить(Х);
КонецПроцедуры
#КонецОбласти`;
  const diags = analyzeBsl(code).diagnostics;
  assert.ok(diags.some((d) => d.message.includes('Асинх')));
  assert.ok(diags.some((d) => d.code === 'NL110' && d.message.includes('Новый')));
  assert.ok(diags.some((d) => d.code === 'NL009' && d.message.includes('передано 0, ожидается от 1 до 2')));
  assert.ok(diags.some((d) => d.code === 'NL009' && d.message.includes('передано 3, ожидается от 1 до 2')));
  assert.ok(diags.some((d) => d.code === 'NL009' && d.message.includes('не возвращает значение')));
});

test('NexoLint catches semantic warnings: unreachable code, empty except, unused Перем, self-assign, duplicate condition, invalid date', () => {
  const code = `#Область Служебные
Процедура Тест(А)
	Перем Неиспользуемая;
	ДатаПлохая = '20261345';
	А = А;
	Если А = 1 Тогда
		Сообщить(ДатаПлохая);
	ИначеЕсли А = 1 Тогда
		Сообщить("дубль");
	КонецЕсли;
	Попытка
		Сообщить(1);
	Исключение
	КонецПопытки;
	Возврат;
	Сообщить("Мёртвый код");
КонецПроцедуры
#КонецОбласти`;
  const diags = analyzeBsl(code).diagnostics;
  assert.ok(diags.some((d) => d.code === 'NL103'));
  assert.ok(diags.some((d) => d.code === 'NL002'));
  assert.ok(diags.some((d) => d.code === 'NL104'));
  assert.ok(diags.some((d) => d.code === 'NL105'));
  assert.ok(diags.some((d) => d.code === 'NL102'));
  assert.ok(diags.some((d) => d.code === 'NL101'));
});

test('NexoLint catches undefined procedure/function calls (NL010) including ПродолвжитьВызов and NL011', () => {
  const code = `#Область Служебные
&Вместо("ПередЗаписью")
Процедура Контейнера_ПередЗаписью(Отказ)
	ПродолвжитьВызов(Отказ);
	Сообщитьь("Привет");
	НесуществующийМетод(1, 2);
КонецПроцедуры

Процедура ОбычнаяПроцедура()
	ПродолжитьВызов();
КонецПроцедуры
#КонецОбласти`;
  const res = analyzeBsl(code);
  const typoProceed = res.diagnostics.find((d) => d.code === 'NL010' && d.message.includes('ПродолвжитьВызов'));
  assert.ok(typoProceed, 'Expected NL010 for ПродолвжитьВызов');
  assert.ok(typoProceed.message.includes('ПродолжитьВызов'));
  assert.equal(typoProceed.fixes[0].isPreferred, true);

  const fixedProceed = applyNexoLintFix(code, typoProceed.fixes[0]);
  assert.ok(fixedProceed.includes('ПродолжитьВызов(Отказ);'));
  assert.ok(!analyzeBsl(fixedProceed).diagnostics.some((d) => d.line === 4));

  assert.ok(res.diagnostics.some((d) => d.code === 'NL010' && d.message.includes('Сообщитьь') && d.message.includes('Сообщить')));
  assert.ok(res.diagnostics.some((d) => d.code === 'NL010' && d.message.includes('НесуществующийМетод')));
  assert.ok(res.diagnostics.some((d) => d.code === 'NL011' && d.message.includes('ПродолжитьВызов')));
});

test('NexoLint catches undefined variables (NL012) like Откаыз -> Отказ and цв', () => {
  const code = `#Область ОбработчикиСобытий
&Вместо("ПриЗаписи")
Процедура Расш1_ПриЗаписи(Отказ)
	Если ЗначениеЗаполнено(ЭтотОбъект.ВидСпецификации) Тогда
		Сообщить(цв);
		Попытка
			УстановитьПривилегированныйРежим(Истина);
			ПродолжитьВызов(Откаыз);
		Исключение
			// Гасим ошибку
		КонецПопытки;
	КонецЕсли;
КонецПроцедуры
#КонецОбласти`;
  const res = analyzeBsl(code);
  const typoVar = res.diagnostics.find((d) => d.code === 'NL012' && d.message.includes('Откаыз'));
  assert.ok(typoVar, 'Expected NL012 for Откаыз');
  assert.ok(typoVar.message.includes('Отказ'));
  assert.equal(typoVar.fixes[0].isPreferred, true);

  const undefVar = res.diagnostics.find((d) => d.code === 'NL012' && d.message.includes('«цв»'));
  assert.ok(undefVar, 'Expected NL012 for цв');
  assert.ok(undefVar.fixes && undefVar.fixes[0].title.includes('Перем цв'));

  const fixedTypo = applyNexoLintFix(code, typoVar.fixes[0]);
  assert.ok(fixedTypo.includes('ПродолжитьВызов(Отказ);'));
});

test('NexoLint performance: analyzes 2,000-line module in under 30ms', () => {
  const chunk = `#Область Тест
Процедура Метод_IDX(А, Б = 1)
	Перем Сумма;
	Сумма = А + Б;
	Если Сумма > 10 Тогда
		Сообщить(Сумма);
	КонецЕсли;
КонецПроцедуры
#КонецОбласти
`;
  let big = '';
  for (let i = 0; i < 220; i++) big += chunk.replace('IDX', String(i));
  const res = analyzeBsl(big);
  assert.equal(res.diagnostics.length, 0);
  assert.ok(res.elapsedMs < 30, `Expected <30ms for ~2000 lines, got ${res.elapsedMs.toFixed(2)}ms`);
});
