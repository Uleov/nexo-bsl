<p align="center">
  <img src="docs/logo.png" alt="Nexo BSL" width="112" height="112" />
</p>

<h1 align="center">Nexo BSL</h1>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
  <a href="https://www.electronjs.org/"><img src="https://img.shields.io/badge/Electron-33-47848F?logo=electron&logoColor=white" alt="Electron" /></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black" alt="React" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /></a>
  <a href="https://microsoft.github.io/monaco-editor/"><img src="https://img.shields.io/badge/Editor-Monaco-007ACC" alt="Monaco Editor" /></a>
  <a href="https://t.me/uleov"><img src="https://img.shields.io/badge/Telegram-@uleov-26A5E4?logo=telegram&logoColor=white" alt="Telegram @uleov" /></a>
  <a href="https://t.me/nexobsl"><img src="https://img.shields.io/badge/Telegram%20Group-@nexobsl-26A5E4?logo=telegram&logoColor=white" alt="Telegram Group @nexobsl" /></a>
</p>

> **Лёгкая, быстрая open-source IDE для разработки на BSL (1С:Предприятие)** — работа с XML-выгрузками конфигураций, расширениями (`.cfe`), управляемыми формами, встроенным Git и Синтаксис-помощником. Быстрая альтернатива тяжёлому EDT для повседневной правки кода, форм и работы в связке с AI-агентами.

<h3 align="center">❤️ Поддержать Nexo BSL ❤️</h3>

<p align="center">
  Ваша поддержка помогает развивать Nexo BSL.
</p>

<p align="center">
  <a href="https://pay.cloudtips.ru/p/3559d468"><img src="https://img.shields.io/badge/%E2%98%95%20%D0%A3%D0%B3%D0%BE%D1%81%D1%82%D0%B8%D1%82%D1%8C%20%D0%B0%D0%B2%D1%82%D0%BE%D1%80%D0%B0%20%D0%BA%D0%BE%D1%84%D0%B5-FFDD55?style=for-the-badge&labelColor=FFDD55" alt="☕ Угостить автора кофе" /></a>
</p>

<p align="center">
  🙋 <strong>Группа в Телеграм:</strong> <a href="https://t.me/nexobsl">@nexobsl</a> — вопросы, новости, поддержка.
</p>

<p align="center">
  <a href="https://infostart.ru/1c/articles/2894122/">
    <img src="https://infostart.ru/bitrix/templates/sandbox_empty/assets/tpl/abo/img/logo.svg" alt="Инфостарт" height="28" />
  </a>
  <br />
  <a href="https://infostart.ru/1c/articles/2894122/">Публикация Nexo BSL на Инфостарте</a>
</p>

## Скриншоты

### Редактор BSL и структура модуля

| Светлая тема | Тёмная тема |
|:---:|:---:|
| [![Редактор BSL и структура модуля, светлая тема](docs/screenshots/bsl-editor-v072-light.png)](docs/screenshots/bsl-editor-v072-light.png) | [![Редактор BSL и структура модуля, тёмная тема](docs/screenshots/bsl-editor-v072-dark.png)](docs/screenshots/bsl-editor-v072-dark.png) |

### Редактор управляемых форм и палитра свойств

| Светлая тема | Тёмная тема |
|:---:|:---:|
| [![Редактор управляемых форм и палитра свойств, светлая тема](docs/screenshots/form-editor-v072-light.png)](docs/screenshots/form-editor-v072-light.png) | [![Редактор управляемых форм и палитра свойств, тёмная тема](docs/screenshots/form-editor-v072-dark.png)](docs/screenshots/form-editor-v072-dark.png) |

### Конструктор запроса 1С

| Светлая тема | Тёмная тема |
|:---:|:---:|
| [![Конструктор запроса 1С, светлая тема](docs/screenshots/query-builder-v072-light.png)](docs/screenshots/query-builder-v072-light.png) | [![Конструктор запроса 1С, тёмная тема](docs/screenshots/query-builder-v072-dark.png)](docs/screenshots/query-builder-v072-dark.png) |

---

## Зачем нужен Nexo BSL?

Обычный Конфигуратор не дружит с Git и AI-агентами, а классический EDT на Eclipse часто требует много оперативной памяти и долго индексирует крупные конфигурации (ERP / КА / УТ). **Nexo BSL** открывает проект с 20 000+ объектами метаданных за пару секунд, работает напрямую с файлами XML/BSL и мгновенно подхватывает изменения на диске.

## Основные возможности

1. **Мгновенное дерево метаданных** — поддержка `v8project.yaml` и стандартных XML-выгрузок конфигураций и расширений (`CONFIGURATION` + `EXTENSION`), быстрый поиск объектов (`Ctrl+P`) и полнотекстовый поиск по BSL-коду.
2. **Умный редактор BSL (Monaco Editor)**:
   - Подсветка синтаксиса BSL, фолдинг `#Область` / `Процедура` / `Функция`, дерево структуры модуля.
   - Контекстное автодополнение: локальные переменные, параметры текущей процедуры, процедуры модуля, свойства/методы после точки (`.`), встроенные функции платформы и сниппеты.
   - Подсказка параметров внутри скобок (**Signature Help**) и hover-документация.
   - **Синтаксис-помощник (`F1`)** в правой панели с поиском, категориями и вставкой примеров в код.
   - **`Ctrl + ЛКМ`** по имени процедуры, функции или встроенного метода открывает отдельную вкладку подробной справки (сигнатура, описание, таблица параметров, вызываемые методы, исходный код и переход к строке определения).
   - Встроенная проверка синтаксиса BSL и сохранение в **UTF-8 BOM**.
3. **Визуальный редактор управляемых форм (`Form.xml`)** — дерево элементов, реквизитов, команд и параметров, предпросмотр формы, палитра свойств, переключение между вкладками *Форма / Модуль формы / XML*.
4. **Конструктор запроса 1С** — отдельная вкладка для визуального создания и редактирования запросов (с обработкой результата и без).
5. **Управление расширениями (CFE)** — создание и заимствование объектов, умная автозагрузка только изменённых расширений перед запуском 1С, контекстное меню для сборки/выгрузки `.cfe`, загрузки XML и проверки модулей.
6. **Встроенный Git и сравнение версий (Diff)** — создание и переключение локальных веток, просмотр изменённых файлов, индексация (`+`/`−`), откат, коммиты прямо из IDE, история коммитов и визуальный side-by-side Diff на базе Monaco `DiffEditor`.
7. **Живая синхронизация файлов (`fs.watch`)** — автоматическое обновление открытых вкладок и отслеживание изменений при работе внешних скриптов или AI-агентов.
8. **Гибкий интерфейс** — перетаскиваемые границы всех панелей, классическая светлая тема (в привычном стиле 1С) и тёмная тема.

## Установка и запуск

Требуется **Node.js 18+** и **Git** (для вкладки контроля версий).

```bash
git clone https://github.com/Uleov/nexo-bsl.git
cd nexo-bsl
npm install
npm run build
npm start
```

### Режим разработки

```bash
npm run dev
```

### Сборка локального дистрибутива (Windows)

```bash
npm run pack
```

## Открытие проекта 1С

Для XML-выгрузки из Конфигуратора можно открыть корень проекта или саму папку `src`. Nexo BSL автоматически распознаёт такую структуру без `v8project.yaml`.

```text
src/
  cf/Configuration.xml
  cfe/Продажи/Configuration.xml
  cfe/Склад/Configuration.xml
  epf/Загрузка/Загрузка.xml
  erf/Остатки.xml
```

Основная конфигурация также может лежать непосредственно в корне или в `src`. Для внешних обработок и отчётов подходят XML-файлы в папках `epf` и `erf` или на один уровень глубже.

Чтобы явно выбрать конфигурацию и расширения, создайте `v8project.yaml` в корне и откройте именно этот каталог. Пути отсчитываются от папки с YAML-файлом.

```yaml
format: DESIGNER
source-set:
  - name: main
    type: CONFIGURATION
    path: src/cf
  - name: Продажи
    type: EXTENSION
    path: src/cfe/Продажи
  - name: Склад
    type: EXTENSION
    path: src/cfe/Склад
```

Для каждого расширения добавьте отдельную запись с уникальным именем. Если в YAML найдены доступные источники, они имеют приоритет над автоматическим поиском конфигурации и расширений.

## Архитектура проекта

1. `electron/` — главный процесс Electron, быстрый XML-парсер метаданных (`oneCParser.ts`), парсер/сериализатор управляемых форм (`formXml.ts`), линтер BSL (`bslLinter.ts`), интеграция с `1cv8`/`ibcmd` (`oneCRunner.ts`) и Git-сервис (`gitService.ts`).
2. `src/` — интерфейс React + TypeScript + локальный Monaco Editor, анализатор локального контекста BSL (`bslIntelliSense.ts`), справочник синтаксиса (`syntaxHelperData.ts`), редактор форм, панель расширений и Git/Diff.

## Создано с ❤️

🙋 **Группа в Телеграм:** [@nexobsl](https://t.me/nexobsl) — вопросы, новости, поддержка.

💬 **Связаться с автором:** [@uleov](https://t.me/uleov) — предложения и идеи по улучшению программы.

---

<sub>Независимый open-source проект под лицензией <a href="LICENSE">MIT</a>, не аффилирован с фирмой «1С». Наименования «1С» и «1С:Предприятие» принадлежат их правообладателям.</sub>
