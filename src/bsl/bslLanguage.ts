/// <reference types="vite/client" />
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker&inline';
import * as monaco from 'monaco-editor';
import { loader } from '@monaco-editor/react';
import { findExactSyntaxEntryByWord, SYNTAX_ENTRIES } from './syntaxHelperData';
import {
  analyzeLocalScope,
  buildLocalMethodSignature,
  findActiveCallAtPosition,
  TYPE_MEMBERS,
  TypeMemberInfo,
} from './bslIntelliSense';
import {
  CATEGORY_MANAGER_METHODS,
  getAllCommonModules,
  getCachedObjectDetails,
  getCommonModuleBslPath,
  getCommonModuleByName,
  getExportedMethodsForModulePath,
  getIndexedObject,
  getIndexedObjectsForCategory,
  getObjectManagerModuleBslPath,
  GLOBAL_METADATA_MANAGERS,
  resolveMetadataManager,
} from './bslProjectContext';
import { formatBslCode } from './bslFormatter';

// Use local bundled monaco-editor inside Electron (no CDN!)
window.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });

let registered = false;

export function ensureBslLanguageRegistered(): void {
  if (registered) return;
  registered = true;

  monaco.languages.register({
    id: 'bsl',
    extensions: ['.bsl', '.os'],
    aliases: ['BSL', '1C:Enterprise', 'bsl'],
  });

  monaco.languages.setLanguageConfiguration('bsl', {
    wordPattern: /[А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*/g,
    comments: {
      lineComment: '//',
    },
    brackets: [
      ['(', ')'],
      ['[', ']'],
    ],
    autoClosingPairs: [
      { open: '(', close: ')' },
      { open: '[', close: ']' },
      { open: '"', close: '"' },
      { open: "'", close: "'" },
    ],
    surroundingPairs: [
      { open: '(', close: ')' },
      { open: '[', close: ']' },
      { open: '"', close: '"' },
    ],
    indentationRules: {
      increaseIndentPattern:
        /^\s*(?:(?:Асинх\s+|Async\s+)?(?:Процедура|Procedure|Функция|Function)(?![А-Яа-яЁёA-Za-z0-9_])|(?:Если|If|ИначеЕсли|ElsIf)(?![А-Яа-яЁёA-Za-z0-9_]).*(?<![А-Яа-яЁёA-Za-z0-9_])(?:Тогда|Then)\s*(?:\/\/.*)?$|(?:Иначе|Else|Попытка|Try|Исключение|Except)\s*(?:\/\/.*)?$|(?:Для|For|Пока|While)(?![А-Яа-яЁёA-Za-z0-9_]).*(?<![А-Яа-яЁёA-Za-z0-9_])(?:Цикл|Do)\s*(?:\/\/.*)?$|#(?:Если|If|ИначеЕсли|ElsIf|Иначе|Else)(?![А-Яа-яЁёA-Za-z0-9_]))/i,
      decreaseIndentPattern:
        /^\s*(?:КонецПроцедуры|EndProcedure|КонецФункции|EndFunction|КонецЕсли|EndIf|ИначеЕсли|ElsIf|Иначе|Else|КонецЦикла|EndDo|Исключение|Except|КонецПопытки|EndTry|#КонецЕсли|#EndIf|#ИначеЕсли|#ElsIf|#Иначе|#Else)(?![А-Яа-яЁёA-Za-z0-9_])/i,
    },
  });

  monaco.languages.setMonarchTokensProvider('bsl', {
    ignoreCase: true,
    defaultToken: '',
    keywords: [
      'процедура', 'конецпроцедуры', 'функция', 'конецфункции',
      'если', 'тогда', 'иначеесли', 'иначе', 'конецесли',
      'для', 'каждого', 'из', 'по', 'цикл', 'конеццикла',
      'пока', 'прервать', 'продолжить', 'возврат',
      'попытка', 'исключение', 'конецпопытки', 'вызватьисключение',
      'перем', 'экспорт', 'знач', 'новый', 'выполнить',
      'перейти', 'асинх', 'ждать', 'и', 'или', 'не',
      'procedure', 'endprocedure', 'function', 'endfunction',
      'if', 'then', 'elsif', 'else', 'endif',
      'for', 'each', 'in', 'to', 'do', 'enddo',
      'while', 'break', 'continue', 'return',
      'try', 'except', 'endtry', 'raise',
      'var', 'export', 'val', 'new', 'execute',
      'goto', 'async', 'await', 'and', 'or', 'not',
    ],
    constants: [
      'истина', 'ложь', 'неопределено', 'null', 'true', 'false', 'undefined',
    ],
    builtins: [
      'сообщить', 'формат', 'стрнайти', 'стрзаменить', 'стрдлина', 'сокрлп',
      'нрег', 'врег', 'трег', 'число', 'строка', 'дата', 'булево', 'тип', 'типзнч',
      'текущаядата', 'текущаядатасеанса', 'значениезаполнено', 'описаниеошибки',
      'информацияобошибке', 'запрос', 'структура', 'массив', 'соответствие',
      'таблицазначений', 'списокзначений', 'деревозначений', 'новый',
    ],
    tokenizer: {
      root: [
        [/\/\/.*$/, 'comment'],
        [/^\s*#.*$/, 'preprocessor'],
        [/^\s*&[A-Za-zА-Яа-яЁё_]+.*$/, 'annotation'],
        [/"([^"]|"")*"/, 'string'],
        [/^\s*\|.*$/, 'string'],
        [/'\d{8}(\d{6})?'/, 'number.date'],
        [/\d+(\.\d+)?/, 'number'],
        [/[()[\],.;:+\-*/=<>]/, 'delimiter'],
        [
          /[A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё0-9_]*/,
          {
            cases: {
              '@keywords': 'keyword',
              '@constants': 'constant',
              '@builtins': 'support.function',
              '@default': 'identifier',
            },
          },
        ],
      ],
    },
  });

  // Folding for #Область and Процедура/Функция
  monaco.languages.registerFoldingRangeProvider('bsl', {
    provideFoldingRanges(model) {
      const ranges: monaco.languages.FoldingRange[] = [];
      const regionStack: number[] = [];
      const methodStack: number[] = [];
      const count = model.getLineCount();

      for (let i = 1; i <= count; i++) {
        const line = model.getLineContent(i).trim();
        if (/^#(?:Область|Region)(?:\s|$)/i.test(line)) {
          regionStack.push(i);
        } else if (/^#(?:КонецОбласти|EndRegion)(?:\s|$)/i.test(line)) {
          const start = regionStack.pop();
          if (start) {
            ranges.push({
              start,
              end: i,
              kind: monaco.languages.FoldingRangeKind.Region,
            });
          }
        } else if (/^(?:Асинх\s+|Async\s+)?(?:Процедура|Procedure|Функция|Function)(?:\s|\()/i.test(line)) {
          methodStack.push(i);
        } else if (/^(?:КонецПроцедуры|EndProcedure|КонецФункции|EndFunction)(?:\s|;|$)/i.test(line)) {
          const start = methodStack.pop();
          if (start) {
            ranges.push({
              start,
              end: i,
            });
          }
        }
      }
      return ranges;
    },
  });

  // Smart context-aware Autocomplete (local vars, local methods, dot-members, built-ins, snippets)
  const resolveOwnerType = (
    ownerName: string,
    variables: { name: string; inferredType?: string }[]
  ): string | undefined => {
    const low = ownerName.toLowerCase();
    if (low === 'элементы') return 'ЭлементыФормы';
    if (low === 'этаформа' || low === 'этотобъект') return 'УправляемаяФорма';
    for (const typeKey of Object.keys(TYPE_MEMBERS)) {
      if (typeKey.toLowerCase() === low) return typeKey;
    }
    const foundVar = variables.find((v) => v.name.toLowerCase() === low);
    if (foundVar?.inferredType) {
      for (const typeKey of Object.keys(TYPE_MEMBERS)) {
        if (typeKey.toLowerCase() === foundVar.inferredType.toLowerCase()) return typeKey;
      }
    }
    return undefined;
  };

  monaco.languages.registerCompletionItemProvider('bsl', {
    triggerCharacters: ['.', '&'],
    async provideCompletionItems(model, position) {
      const code = model.getValue();
      const lineText = model.getLineContent(position.lineNumber);
      const beforeCursor = lineText.slice(0, position.column - 1);

      // Compute Cyrillic-safe word range manually in case Monaco word boundary differs
      const wordMatch = beforeCursor.match(/[А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*$/);
      const startCol = wordMatch ? position.column - wordMatch[0].length : position.column;
      const range: monaco.IRange = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: startCol,
        endColumn: position.column,
      };

      const scope = analyzeLocalScope(code, position.lineNumber);

      // 0. 2-level metadata dot chain: e.g. `Справочники.Номенклатура.` or `Перечисления.Статусы.`
      const twoLevelMatch = beforeCursor.match(
        /([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*\.\s*([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*\.\s*([А-Яа-яЁёA-Za-z_0-9]*)$/
      );
      if (twoLevelMatch) {
        const mgr = resolveMetadataManager(twoLevelMatch[1]);
        if (mgr) {
          const objName = twoLevelMatch[2];
          const obj = getIndexedObject(mgr.category, objName);
          const items: monaco.languages.CompletionItem[] = [];
          const seen = new Set<string>();

          // Enum values if Enum
          if (mgr.category === 'Enums' && obj) {
            const details = await getCachedObjectDetails(obj);
            for (const ev of details?.enumValues ?? []) {
              if (seen.has(ev.name.toLowerCase())) continue;
              seen.add(ev.name.toLowerCase());
              items.push({
                label: ev.name,
                kind: monaco.languages.CompletionItemKind.EnumMember,
                insertText: ev.name,
                detail: `${mgr.ru}.${obj.name}.${ev.name}`,
                documentation: ev.synonym || ev.name,
                sortText: `0_0_${ev.name}`,
                range,
              });
            }
          }

          // Exported methods from ManagerModule.bsl (if any)
          if (obj) {
            const mgrMethods = await getExportedMethodsForModulePath(getObjectManagerModuleBslPath(obj));
            for (const m of mgrMethods) {
              if (seen.has(m.name.toLowerCase())) continue;
              seen.add(m.name.toLowerCase());
              items.push({
                label: m.name,
                kind:
                  m.kind === 'function'
                    ? monaco.languages.CompletionItemKind.Function
                    : monaco.languages.CompletionItemKind.Method,
                insertText: m.params.length > 0 ? `${m.name}($0)` : `${m.name}()`,
                insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                command:
                  m.params.length > 0
                    ? { id: 'editor.action.triggerParameterHints', title: 'Подсказка параметров' }
                    : undefined,
                detail: buildLocalMethodSignature(m),
                documentation: m.summary || `Экспортный метод модуля менеджера ${obj.name}`,
                sortText: `0_1_${m.name}`,
                range,
              });
            }
          }

          // Standard platform manager methods for this metadata category
          const stdMethods = CATEGORY_MANAGER_METHODS[mgr.category] ?? [];
          for (let idx = 0; idx < stdMethods.length; idx++) {
            const sm = stdMethods[idx];
            if (seen.has(sm.name.toLowerCase())) continue;
            seen.add(sm.name.toLowerCase());
            items.push({
              label: sm.name,
              kind:
                sm.kind === 'method'
                  ? monaco.languages.CompletionItemKind.Method
                  : monaco.languages.CompletionItemKind.Property,
              insertText: sm.kind === 'method' ? `${sm.name}($0)` : sm.name,
              insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              command:
                sm.kind === 'method'
                  ? { id: 'editor.action.triggerParameterHints', title: 'Подсказка параметров' }
                  : undefined,
              detail: sm.signature,
              documentation: sm.description,
              sortText: `1_${String(idx).padStart(3, '0')}_${sm.name}`,
              range,
            });
          }

          if (items.length > 0) {
            return { suggestions: items };
          }
        }
      }

      // 1. Member access after dot: e.g. `Справочники.`, `ОбщегоНазначения.`, `Запрос.`, `ВидПоляФормы.`
      const dotMatch = beforeCursor.match(
        /([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*\.\s*([А-Яа-яЁёA-Za-z_0-9]*)$/
      );
      if (dotMatch) {
        const ownerName = dotMatch[1];

        // 1a. Global metadata manager: `Справочники.` / `Документы.` / `РегистрыСведений.` ...
        const mgr = resolveMetadataManager(ownerName);
        if (mgr) {
          const objs = getIndexedObjectsForCategory(mgr.category);
          if (objs.length > 0) {
            return {
              suggestions: objs.map((o) => ({
                label: o.name,
                kind: monaco.languages.CompletionItemKind.Class,
                insertText: o.name,
                detail: `${mgr.ru}.${o.name}`,
                documentation: o.synonym && o.synonym !== o.name ? o.synonym : mgr.description,
                sortText: `${o.name.endsWith('ПрисоединенныеФайлы') ? '9' : '0'}_${o.name}`,
                range,
              })),
            };
          }
        }

        // 1b. CommonModule exported methods: `ОбщегоНазначения.`
        const cmObj = getCommonModuleByName(ownerName);
        if (cmObj) {
          const cmMethods = await getExportedMethodsForModulePath(getCommonModuleBslPath(cmObj));
          if (cmMethods.length > 0) {
            return {
              suggestions: cmMethods.map((m) => ({
                label: m.name,
                kind:
                  m.kind === 'function'
                    ? monaco.languages.CompletionItemKind.Function
                    : monaco.languages.CompletionItemKind.Method,
                insertText: m.params.length > 0 ? `${m.name}($0)` : `${m.name}()`,
                insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                command:
                  m.params.length > 0
                    ? { id: 'editor.action.triggerParameterHints', title: 'Подсказка параметров' }
                    : undefined,
                detail: buildLocalMethodSignature(m),
                documentation: m.summary || `Общий модуль ${cmObj.name} (строка ${m.startLine})`,
                sortText: `0_${m.name}`,
                range,
              })),
            };
          }
        }

        // 1c. Built-in / inferred local variable types
        const ownerType = resolveOwnerType(ownerName, scope.variables);
        const members: TypeMemberInfo[] = ownerType ? TYPE_MEMBERS[ownerType] ?? [] : [];
        if (members.length > 0) {
          return {
            suggestions: members.map((m, idx) => ({
              label: m.name,
              kind:
                m.kind === 'method'
                  ? monaco.languages.CompletionItemKind.Method
                  : m.kind === 'enum'
                    ? monaco.languages.CompletionItemKind.EnumMember
                    : monaco.languages.CompletionItemKind.Property,
              insertText: m.kind === 'method' ? `${m.name}($0)` : m.name,
              insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              command:
                m.kind === 'method'
                  ? { id: 'editor.action.triggerParameterHints', title: 'Подсказка параметров' }
                  : undefined,
              detail: m.signature || (m.returns ? `${ownerType}.${m.name} -> ${m.returns}` : `${ownerType}.${m.name}`),
              documentation: m.description,
              sortText: `0_${String(idx).padStart(3, '0')}_${m.name}`,
              range,
            })),
          };
        }
      }

      const suggestions: monaco.languages.CompletionItem[] = [];
      const seenLabels = new Set<string>();

      // 2. Local variables, method parameters & module variables (highest priority!)
      for (const v of scope.variables) {
        const key = v.name.toLowerCase();
        if (seenLabels.has(key)) continue;
        seenLabels.add(key);
        suggestions.push({
          label: v.name,
          kind:
            v.kind === 'param'
              ? monaco.languages.CompletionItemKind.Variable
              : v.kind === 'module'
                ? monaco.languages.CompletionItemKind.Field
                : monaco.languages.CompletionItemKind.Variable,
          insertText: v.name,
          detail: v.inferredType
            ? `${v.kind === 'param' ? 'Параметр' : v.kind === 'module' ? 'Перем модуля' : 'Локальная'}: ${v.inferredType}`
            : v.detail || 'Локальная переменная',
          documentation: `Объявлена в строке ${v.line}`,
          sortText: `0_${v.kind === 'param' ? '0' : '1'}_${v.name}`,
          range,
        });
      }

      // 3. Local procedures and functions defined in the current module
      for (const m of scope.methods) {
        const key = m.name.toLowerCase();
        if (seenLabels.has(key)) continue;
        seenLabels.add(key);
        const sig = buildLocalMethodSignature(m);
        suggestions.push({
          label: m.name,
          kind:
            m.kind === 'function'
              ? monaco.languages.CompletionItemKind.Function
              : monaco.languages.CompletionItemKind.Method,
          insertText: m.params.length > 0 ? `${m.name}($0)` : `${m.name}()`,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          command:
            m.params.length > 0
              ? { id: 'editor.action.triggerParameterHints', title: 'Подсказка параметров' }
              : undefined,
          detail: sig,
          documentation: m.summary || `Локальный метод модуля (строка ${m.startLine}). Ctrl+ЛКМ — подробная справка.`,
          sortText: `1_${m.name}`,
          range,
        });
      }

      // 4. Global 1C metadata managers (`Справочники`, `Документы`, `РегистрыСведений`, ...)
      for (const gm of GLOBAL_METADATA_MANAGERS) {
        if (!seenLabels.has(gm.ru.toLowerCase())) {
          seenLabels.add(gm.ru.toLowerCase());
          const count = getIndexedObjectsForCategory(gm.category).length;
          suggestions.push({
            label: gm.ru,
            kind: monaco.languages.CompletionItemKind.Module,
            insertText: gm.ru,
            detail: count > 0 ? `${gm.description} (${count})` : gm.description,
            sortText: `1_5_${gm.ru}`,
            range,
          });
        }
      }

      // 4a. CommonModules from open project
      for (const cm of getAllCommonModules()) {
        if (seenLabels.has(cm.name.toLowerCase())) continue;
        seenLabels.add(cm.name.toLowerCase());
        suggestions.push({
          label: cm.name,
          kind: monaco.languages.CompletionItemKind.Module,
          insertText: cm.name,
          detail: 'Общий модуль',
          documentation: cm.synonym && cm.synonym !== cm.name ? cm.synonym : `Общий модуль ${cm.name}`,
          sortText: `2_5_${cm.name}`,
          range,
        });
      }

      // 4b. Contextual form & platform constants/keywords
      const quickWords: { label: string; kind: monaco.languages.CompletionItemKind; detail: string }[] = [
        { label: 'Метаданные', kind: monaco.languages.CompletionItemKind.Module, detail: 'Описание метаданных конфигурации' },
        { label: 'ПользователиИнформационнойБазы', kind: monaco.languages.CompletionItemKind.Module, detail: 'Менеджер пользователей ИБ' },
        { label: 'ФоновыеЗадания', kind: monaco.languages.CompletionItemKind.Module, detail: 'Менеджер фоновых заданий' },
        { label: 'РегламентныеЗадания', kind: monaco.languages.CompletionItemKind.Module, detail: 'Менеджер регламентных заданий' },
        { label: 'Истина', kind: monaco.languages.CompletionItemKind.Constant, detail: 'Булево' },
        { label: 'Ложь', kind: monaco.languages.CompletionItemKind.Constant, detail: 'Булево' },
        { label: 'Неопределено', kind: monaco.languages.CompletionItemKind.Constant, detail: 'Значение Неопределено' },
        { label: 'ЭтотОбъект', kind: monaco.languages.CompletionItemKind.Keyword, detail: 'Контекст текущего объекта/формы' },
        { label: 'ЭтаФорма', kind: monaco.languages.CompletionItemKind.Keyword, detail: 'Текущая управляемая форма' },
        { label: 'Элементы', kind: monaco.languages.CompletionItemKind.Field, detail: 'ЭлементыФормы' },
        { label: 'Объект', kind: monaco.languages.CompletionItemKind.Field, detail: 'Основной реквизит формы' },
        { label: 'Параметры', kind: monaco.languages.CompletionItemKind.Field, detail: 'Параметры формы' },
        { label: 'ВидПоляФормы', kind: monaco.languages.CompletionItemKind.Enum, detail: 'Системное перечисление' },
        { label: 'РежимБлокировкиДанных', kind: monaco.languages.CompletionItemKind.Enum, detail: 'Системное перечисление' },
        { label: 'УровеньЖурналаРегистрации', kind: monaco.languages.CompletionItemKind.Enum, detail: 'Системное перечисление' },
        { label: 'ОбходРезультатаЗапроса', kind: monaco.languages.CompletionItemKind.Enum, detail: 'Системное перечисление' },
      ];
      for (const qw of quickWords) {
        if (seenLabels.has(qw.label.toLowerCase())) continue;
        seenLabels.add(qw.label.toLowerCase());
        suggestions.push({
          label: qw.label,
          kind: qw.kind,
          insertText: qw.label,
          detail: qw.detail,
          sortText: `2_${qw.label}`,
          range,
        });
      }

      // 5. Built-in platform methods, types & directives from SYNTAX_ENTRIES
      for (const e of SYNTAX_ENTRIES) {
        if (seenLabels.has(e.title.toLowerCase())) continue;
        seenLabels.add(e.title.toLowerCase());
        const isCallable = e.kind === 'function' || e.kind === 'procedure';
        const hasParams = Boolean(e.params && e.params.length > 0);
        suggestions.push({
          label: e.title,
          kind:
            e.kind === 'type'
              ? monaco.languages.CompletionItemKind.Class
              : e.kind === 'directive'
                ? monaco.languages.CompletionItemKind.Keyword
                : monaco.languages.CompletionItemKind.Function,
          insertText: isCallable ? (hasParams ? `${e.title}($0)` : `${e.title}()`) : e.title,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          command:
            isCallable && hasParams
              ? { id: 'editor.action.triggerParameterHints', title: 'Подсказка параметров' }
              : undefined,
          detail: e.syntax,
          documentation: `${e.summary}\n\nДоступность: ${e.availability}`,
          sortText: `3_${e.title}`,
          range,
        });
      }

      // 6. Code snippets
      const snippets: Omit<monaco.languages.CompletionItem, 'range'>[] = [
        {
          label: 'Процедура ... КонецПроцедуры',
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText: 'Процедура ${1:ИмяПроцедуры}(${2})\n\t${0}\nКонецПроцедуры',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          detail: 'Объявление процедуры BSL',
          sortText: '4_Процедура',
        },
        {
          label: 'Функция ... КонецФункции',
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText: 'Функция ${1:ИмяФункции}(${2})\n\t${0}\n\tВозврат Неопределено;\nКонецФункции',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          detail: 'Объявление функции BSL',
          sortText: '4_Функция',
        },
        {
          label: '#Область ... #КонецОбласти',
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText: '#Область ${1:СлужебныеПроцедурыИФункции}\n\n${0}\n\n#КонецОбласти',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          detail: 'Регион BSL',
          sortText: '4_Область',
        },
        {
          label: 'Если ... Тогда ... КонецЕсли',
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText: 'Если ${1:Условие} Тогда\n\t${0}\nКонецЕсли;',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          detail: 'Условный оператор',
          sortText: '4_Если',
        },
        {
          label: 'Для Каждого ... Из ... Цикл',
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText: 'Для Каждого ${1:Элемент} Из ${2:Коллекция} Цикл\n\t${0}\nКонецЦикла;',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          detail: 'Цикл по коллекции',
          sortText: '4_ДляКаждого',
        },
        {
          label: 'Попытка ... Исключение ... КонецПопытки',
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText: 'Попытка\n\t${1}\nИсключение\n\t${0}\nКонецПопытки;',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          detail: 'Обработка исключений',
          sortText: '4_Попытка',
        },
        {
          label: 'Запрос (шаблон)',
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText:
            'Запрос = Новый Запрос;\nЗапрос.Текст = \n\t"ВЫБРАТЬ\n\t|\t${0}";\nРезультатЗапроса = Запрос.Выполнить();',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          detail: 'Шаблон создания и выполнения запроса',
          sortText: '4_Запрос',
        },
      ];

      for (const s of snippets) {
        suggestions.push({ ...s, range });
      }

      return { suggestions };
    },
  });

  // Signature Help (shows parameter hints inside parentheses `ИмяМетода(|)`)
  monaco.languages.registerSignatureHelpProvider('bsl', {
    signatureHelpTriggerCharacters: ['(', ','],
    signatureHelpRetriggerCharacters: [','],
    provideSignatureHelp(model, position) {
      const lineText = model.getLineContent(position.lineNumber);
      const call = findActiveCallAtPosition(lineText, position.column);
      if (!call) return null;

      const code = model.getValue();
      const scope = analyzeLocalScope(code, position.lineNumber);

      // 1. Member call: e.g. `Запрос.УстановитьПараметр(|)` or `Элементы.Добавить(|)`
      if (call.owner) {
        const ownerType = resolveOwnerType(call.owner, scope.variables);
        const members = ownerType ? TYPE_MEMBERS[ownerType] ?? [] : [];
        const member = members.find((m) => m.name.toLowerCase() === call.callee.toLowerCase());
        if (member && member.signature) {
          return {
            dispose: () => {},
            value: {
              activeSignature: 0,
              activeParameter: Math.min(call.activeParam, Math.max(0, (member.params?.length ?? 1) - 1)),
              signatures: [
                {
                  label: member.signature,
                  documentation: {
                    value: `${member.description}${member.returns ? `\n\n**Возвращает:** \`${member.returns}\`` : ''}`,
                  },
                  parameters: (member.params ?? []).map((p) => ({
                    label: p.name,
                    documentation: {
                      value: `**${p.name}** (\`${p.type}\`)${p.required ? '' : ' *(необяз.)*'} — ${p.description}`,
                    },
                  })),
                },
              ],
            },
          };
        }
      }

      // 2. Local procedure/function in current module
      const localMethod = scope.methods.find((m) => m.name.toLowerCase() === call.callee.toLowerCase());
      if (localMethod) {
        const sig = buildLocalMethodSignature(localMethod);
        return {
          dispose: () => {},
          value: {
            activeSignature: 0,
            activeParameter: Math.min(call.activeParam, Math.max(0, localMethod.params.length - 1)),
            signatures: [
              {
                label: sig,
                documentation: {
                  value:
                    (localMethod.summary || `Метод текущего модуля (строка ${localMethod.startLine}).`) +
                    (localMethod.returnsHint ? `\n\n${localMethod.returnsHint}` : ''),
                },
                parameters: localMethod.params.map((p) => ({
                  label: p.name,
                  documentation: {
                    value:
                      `**${p.name}**` +
                      (p.typeHint ? ` (\`${p.typeHint}\`)` : '') +
                      (p.byVal ? ' *(Знач)*' : '') +
                      (p.defaultValue !== undefined ? ` = \`${p.defaultValue}\`` : '') +
                      (p.description ? ` — ${p.description}` : ''),
                  },
                })),
              },
            ],
          },
        };
      }

      // 3. Built-in platform method from SYNTAX_ENTRIES
      const entry = findExactSyntaxEntryByWord(call.callee);
      if (entry) {
        return {
          dispose: () => {},
          value: {
            activeSignature: 0,
            activeParameter: Math.min(call.activeParam, Math.max(0, (entry.params?.length ?? 1) - 1)),
            signatures: [
              {
                label: entry.syntax,
                documentation: {
                  value: `${entry.summary}${entry.returns ? `\n\n**Возвращает:** \`${entry.returns}\`` : ''}\n\n*Доступность: ${entry.availability}*`,
                },
                parameters: (entry.params ?? []).map((p) => ({
                  label: p.name,
                  documentation: {
                    value: `**${p.name}** (\`${p.type}\`)${p.required ? '' : ' *(необяз.)*'} — ${p.description}`,
                  },
                })),
              },
            ],
          },
        };
      }

      return null;
    },
  });

  // Hover tooltip like 1C:EDT (built-ins + local methods + local variables)
  monaco.languages.registerHoverProvider('bsl', {
    provideHover(model, position) {
      const wordInfo = model.getWordAtPosition(position);
      if (!wordInfo) return null;
      const lineText = model.getLineContent(position.lineNumber);
      const prefixChar = wordInfo.startColumn > 1 ? lineText[wordInfo.startColumn - 2] : '';
      const lookupWord = prefixChar === '&' ? `&${wordInfo.word}` : wordInfo.word;

      const range = new monaco.Range(
        position.lineNumber,
        wordInfo.startColumn,
        position.lineNumber,
        wordInfo.endColumn
      );

      // 1. Check built-in platform entry
      const entry = findExactSyntaxEntryByWord(lookupWord);
      if (entry) {
        const lines = [
          `**${entry.title}** — *${entry.category}*`,
          `\`\`\`bsl\n${entry.syntax}\n\`\`\``,
          entry.summary,
        ];
        if (entry.params && entry.params.length > 0) {
          lines.push(
            '**Параметры:**\n' +
              entry.params
                .map((p) => `- \`${p.name}\` (*${p.type}*)${p.required ? '' : ' [необяз.]'} — ${p.description}`)
                .join('\n')
          );
        }
        if (entry.returns) lines.push(`**Возвращаемое значение:** \`${entry.returns}\``);
        lines.push(`**Доступность:** ${entry.availability}`);
        lines.push(`*Ctrl+ЛКМ — открыть подробную вкладку справки | F1 — Синтаксис-помощник*`);
        return { range, contents: [{ value: lines.join('\n\n') }] };
      }

      // 2. Check local method or variable in current module
      const scope = analyzeLocalScope(model.getValue(), position.lineNumber);
      const localMethod = scope.methods.find((m) => m.name.toLowerCase() === wordInfo.word.toLowerCase());
      if (localMethod) {
        const sig = buildLocalMethodSignature(localMethod);
        const lines = [
          `**${localMethod.name}** — *${localMethod.kind === 'function' ? 'Функция модуля' : 'Процедура модуля'}* (строка ${localMethod.startLine})`,
          `\`\`\`bsl\n${localMethod.directives.length ? `${localMethod.directives.join('\n')}\n` : ''}${sig}\n\`\`\``,
        ];
        if (localMethod.summary) lines.push(localMethod.summary);
        if (localMethod.returnsHint) lines.push(`**Возврат:** ${localMethod.returnsHint}`);
        lines.push(`*Ctrl+ЛКМ — открыть подробную карточку метода в отдельной вкладке*`);
        return { range, contents: [{ value: lines.join('\n\n') }] };
      }

      const localVar = scope.variables.find((v) => v.name.toLowerCase() === wordInfo.word.toLowerCase());
      if (localVar) {
        const lines = [
          `**${localVar.name}** — *${localVar.detail || 'Локальная переменная'}*`,
          localVar.inferredType ? `**Тип:** \`${localVar.inferredType}\`` : '',
          `Объявлена в строке ${localVar.line}.`,
        ].filter(Boolean);
        return { range, contents: [{ value: lines.join('\n\n') }] };
      }

      return null;
    },
  });

  // 1C Dark theme matching screenshot
  // Document Formatting Provider (Shift+Alt+F)
  monaco.languages.registerDocumentFormattingEditProvider('bsl', {
    provideDocumentFormattingEdits(model) {
      const original = model.getValue();
      const formatted = formatBslCode(original);
      if (formatted === original) return [];
      return [
        {
          range: model.getFullModelRange(),
          text: formatted,
        },
      ];
    },
  });

  monaco.editor.defineTheme('1c-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: 'e06c75', fontStyle: 'bold' },
      { token: 'constant', foreground: 'd19a66' },
      { token: 'preprocessor', foreground: 'c586c0' },
      { token: 'annotation', foreground: 'e5c07b' },
      { token: 'string', foreground: 'ce9178' },
      { token: 'comment', foreground: '6a9955', fontStyle: 'italic' },
      { token: 'number', foreground: 'b5cea8' },
      { token: 'number.date', foreground: 'b5cea8' },
      { token: 'support.function', foreground: '61afef' },
      { token: 'identifier', foreground: '9cdcfe' },
    ],
    colors: {
      'editor.background': '#1e1e1e',
      'editor.foreground': '#d4d4d4',
      'editorLineNumber.foreground': '#5a6270',
      'editorLineNumber.activeForeground': '#c6cdd5',
      'editor.lineHighlightBackground': '#262930',
      'editor.selectionBackground': '#264f78',
      'editorCursor.foreground': '#aeafad',
      'editorGutter.background': '#1e1e1e',
    },
  });

  monaco.editor.defineTheme('1c-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: 'c00000' },
      { token: 'constant', foreground: 'c00000' },
      { token: 'preprocessor', foreground: '963200' },
      { token: 'annotation', foreground: '804000' },
      { token: 'string', foreground: '000000' },
      { token: 'comment', foreground: '008000' },
      { token: 'number', foreground: '000000' },
      { token: 'number.date', foreground: '000000' },
      { token: 'support.function', foreground: '0000ff' },
      { token: 'identifier', foreground: '000099' },
      { token: 'delimiter', foreground: 'c00000' },
    ],
    colors: {
      'editor.background': '#ffffff',
      'editor.foreground': '#000000',
      'editorLineNumber.foreground': '#808080',
      'editorLineNumber.activeForeground': '#111111',
      'editor.lineHighlightBackground': '#f4f7fc',
      'editor.selectionBackground': '#b5d5ff',
      'editorGutter.background': '#ffffff',
    },
  });
}
