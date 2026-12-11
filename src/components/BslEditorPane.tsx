import React, { useEffect, useRef, useState } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import { ensureBslLanguageRegistered } from '../bsl/bslLanguage';
import { extractQueryAtCursor, ExtractedQueryLiteral } from '../bsl/queryParser';
import { BslProblem } from '../types';

ensureBslLanguageRegistered();

export interface EditorInsertRequest {
  text: string;
  seq: number;
  replaceRange?: {
    startLineNumber: number;
    startColumn: number;
    endLineNumber: number;
    endColumn: number;
  };
}

export interface QueryBuilderOpenRequest {
  mode: 'query-only' | 'with-processing';
  initialQueryText: string;
  existingLiteral: ExtractedQueryLiteral;
  cursorLine: number;
  cursorColumn: number;
  lineIndent: string;
  linePrefixIsBlank: boolean;
}

interface BslEditorPaneProps {
  value: string;
  language?: string;
  themeMode: 'dark' | 'light';
  readOnly: boolean;
  scrollToLine?: number;
  problems?: BslProblem[];
  insertRequest?: EditorInsertRequest | null;
  onChange: (newValue: string) => void;
  onCursorChange?: (line: number, column: number) => void;
  onSave?: () => void;
  onOpenSyntaxHelp?: (wordAtCursor: string) => void;
  onCtrlClickSymbol?: (symbolName: string, ownerName?: string) => void;
  onOpenQueryBuilder?: (req: QueryBuilderOpenRequest) => void;
}

export const BslEditorPane: React.FC<BslEditorPaneProps> = ({
  value,
  language = 'bsl',
  themeMode,
  readOnly,
  scrollToLine,
  problems = [],
  insertRequest,
  onChange,
  onCursorChange,
  onSave,
  onOpenSyntaxHelp,
  onCtrlClickSymbol,
  onOpenQueryBuilder,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const ctrlLinkDecorationsRef = useRef<string[]>([]);
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    hasSelection: boolean;
    word: string;
    owner?: string;
    cursorLine: number;
    cursorColumn: number;
    lineIndent: string;
    linePrefixIsBlank: boolean;
    queryLiteral: ExtractedQueryLiteral;
  } | null>(null);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const onHelpRef = useRef(onOpenSyntaxHelp);
  onHelpRef.current = onOpenSyntaxHelp;
  const onCtrlClickRef = useRef(onCtrlClickSymbol);
  onCtrlClickRef.current = onCtrlClickSymbol;

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCtxMenu(null);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('blur', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('blur', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [ctxMenu]);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    const editor = editorRef.current;
    if (!editor) return;
    const model = editor.getModel();
    const sel = editor.getSelection();
    const hasSelection = Boolean(sel && !sel.isEmpty());
    const hitPos = editor.getTargetAtClientPoint(e.clientX, e.clientY)?.position ?? null;
    const pos = (!hasSelection && hitPos) ? hitPos : editor.getPosition();
    if (!hasSelection && hitPos) {
      editor.setPosition(hitPos);
    }
    let word = '';
    let owner: string | undefined;
    let lineIndent = '';
    let linePrefixIsBlank = true;
    const cursorLine = pos?.lineNumber ?? 1;
    const cursorColumn = pos?.column ?? 1;
    let queryLiteral: ExtractedQueryLiteral = {
      found: false,
      looksLikeQuery: false,
      queryText: '',
      startLine: cursorLine,
      startCol: cursorColumn,
      endLine: cursorLine,
      endCol: cursorColumn,
      indent: '',
      isQueryTextAssignment: false,
    };

    if (model && pos) {
      const line = model.getLineContent(pos.lineNumber);
      lineIndent = line.match(/^(\s*)/)?.[1] ?? '';
      linePrefixIsBlank = line.slice(0, Math.max(0, pos.column - 1)).trim() === '';
      if (language === 'bsl') {
        queryLiteral = extractQueryAtCursor(model.getValue(), pos.lineNumber, pos.column);
      }
      const w = model.getWordAtPosition(pos);
      if (w?.word) {
        const beforeWord = line.slice(0, w.startColumn - 1);
        const prevChar = beforeWord.slice(-1);
        word = prevChar === '&' ? `&${w.word}` : w.word;
        const ownerMatch = beforeWord.match(/([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*\.\s*$/);
        owner = ownerMatch ? ownerMatch[1] : undefined;
      }
    }
    const menuW = 305;
    const menuH = 395;
    const x = Math.min(e.clientX, Math.max(8, window.innerWidth - menuW - 8));
    const y = Math.min(e.clientY, Math.max(8, window.innerHeight - menuH - 8));
    setCtxMenu({
      x,
      y,
      hasSelection,
      word,
      owner,
      cursorLine,
      cursorColumn,
      lineIndent,
      linePrefixIsBlank,
      queryLiteral,
    });
  };

  const runCopy = async () => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    const sel = editor?.getSelection();
    if (!editor || !model || !sel || sel.isEmpty()) return;
    const text = model.getValueInRange(sel);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      editor.focus();
      document.execCommand('copy');
    }
  };

  const runCut = async () => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    const sel = editor?.getSelection();
    if (!editor || !model || !sel || sel.isEmpty() || readOnly) return;
    const text = model.getValueInRange(sel);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore
    }
    editor.executeEdits('ctx-cut', [{ range: sel, text: '', forceMoveMarkers: true }]);
    editor.focus();
  };

  const runPaste = async () => {
    const editor = editorRef.current;
    const sel = editor?.getSelection();
    if (!editor || !sel || readOnly) return;
    try {
      const text = await navigator.clipboard.readText();
      if (text !== undefined) {
        editor.executeEdits('ctx-paste', [{ range: sel, text, forceMoveMarkers: true }]);
      }
    } catch {
      editor.focus();
      document.execCommand('paste');
    }
    editor.focus();
  };

  const handleMount: OnMount = (editor) => {
    editorRef.current = editor;
    editor.layout();

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      onSaveRef.current?.();
    });

    editor.addCommand(monaco.KeyCode.F1, () => {
      const pos = editor.getPosition();
      const model = editor.getModel();
      if (pos && model) {
        const w = model.getWordAtPosition(pos);
        const line = model.getLineContent(pos.lineNumber);
        const prev = w && w.startColumn > 1 ? line[w.startColumn - 2] : '';
        const term = w ? (prev === '&' ? `&${w.word}` : w.word) : '';
        onHelpRef.current?.(term);
      } else {
        onHelpRef.current?.('');
      }
    });

    editor.onDidChangeCursorPosition((e) => {
      onCursorChange?.(e.position.lineNumber, e.position.column);
    });

    // Ctrl + Left Click on procedure/function/built-in name -> open detailed documentation tab
    editor.onMouseDown((e) => {
      if (!(e.event.ctrlKey || e.event.metaKey) || !e.event.leftButton) return;
      if (!e.target.position) return;
      const model = editor.getModel();
      if (!model) return;
      const pos = e.target.position;
      const w = model.getWordAtPosition(pos);
      if (!w || !w.word) return;
      const line = model.getLineContent(pos.lineNumber);
      const beforeWord = line.slice(0, w.startColumn - 1);
      const prevChar = beforeWord.slice(-1);
      const symbolName = prevChar === '&' ? `&${w.word}` : w.word;
      const ownerMatch = beforeWord.match(/([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*\.\s*$/);
      const ownerName = ownerMatch ? ownerMatch[1] : undefined;
      e.event.preventDefault();
      e.event.stopPropagation();
      onCtrlClickRef.current?.(symbolName, ownerName);
    });

    // Visual underline link highlight while holding Ctrl over a word
    editor.onMouseMove((e) => {
      const model = editor.getModel();
      if (!model) return;
      if ((e.event.ctrlKey || e.event.metaKey) && e.target.position) {
        const pos = e.target.position;
        const w = model.getWordAtPosition(pos);
        if (w && w.word) {
          ctrlLinkDecorationsRef.current = editor.deltaDecorations(ctrlLinkDecorationsRef.current, [
            {
              range: new monaco.Range(pos.lineNumber, w.startColumn, pos.lineNumber, w.endColumn),
              options: {
                inlineClassName: 'bsl-ctrl-link',
              },
            },
          ]);
          return;
        }
      }
      if (ctrlLinkDecorationsRef.current.length > 0) {
        ctrlLinkDecorationsRef.current = editor.deltaDecorations(ctrlLinkDecorationsRef.current, []);
      }
    });

    editor.onMouseLeave(() => {
      if (ctrlLinkDecorationsRef.current.length > 0) {
        ctrlLinkDecorationsRef.current = editor.deltaDecorations(ctrlLinkDecorationsRef.current, []);
      }
    });

    if (scrollToLine && scrollToLine >= 1) {
      const line = Math.floor(scrollToLine);
      setTimeout(() => {
        editor.revealLineInCenter(line);
        editor.setPosition({ lineNumber: line, column: 1 });
        editor.focus();
      }, 30);
    }
  };

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !insertRequest?.text || readOnly) return;
    const targetRange = insertRequest.replaceRange
      ? new monaco.Range(
          insertRequest.replaceRange.startLineNumber,
          insertRequest.replaceRange.startColumn,
          insertRequest.replaceRange.endLineNumber,
          insertRequest.replaceRange.endColumn
        )
      : editor.getSelection();
    if (!targetRange) return;
    editor.executeEdits('nexo-insert', [
      {
        range: targetRange,
        text: insertRequest.text,
        forceMoveMarkers: true,
      },
    ]);
    editor.focus();
  }, [insertRequest, readOnly]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver(() => {
      editorRef.current?.layout();
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !scrollToLine || scrollToLine < 1) return;
    const line = Math.floor(scrollToLine);
    editor.revealLineInCenter(line);
    editor.setPosition({ lineNumber: line, column: 1 });
    editor.focus();
  }, [scrollToLine]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const model = editor.getModel();
    if (!model) return;
    if (language !== 'bsl') {
      monaco.editor.setModelMarkers(model, 'bsl-structure', []);
      return;
    }
    const markers: monaco.editor.IMarkerData[] = problems.map((p) => ({
      startLineNumber: p.line,
      startColumn: p.column,
      endLineNumber: p.line,
      endColumn: 120,
      message: p.message,
      severity:
        p.severity === 'error'
          ? monaco.MarkerSeverity.Error
          : p.severity === 'warning'
            ? monaco.MarkerSeverity.Warning
            : monaco.MarkerSeverity.Info,
    }));
    monaco.editor.setModelMarkers(model, 'bsl-structure', markers);
  }, [problems, language, value]);

  return (
    <div ref={containerRef} className="monaco-wrapper" onContextMenu={handleContextMenu}>
      <Editor
        height="100%"
        width="100%"
        language={language}
        theme={themeMode === 'dark' ? '1c-dark' : '1c-light'}
        value={value}
        onChange={(v) => onChange(v ?? '')}
        onMount={handleMount}
        options={{
          readOnly,
          contextmenu: false,
          padding: { top: 8, bottom: 16 },
          lineDecorationsWidth: 18,
          lineNumbersMinChars: 4,
          fontSize: 13.5,
          lineHeight: 20,
          fontFamily: "'Cascadia Code', 'JetBrains Mono', 'Consolas', monospace",
          minimap: { enabled: true },
          scrollBeyondLastLine: false,
          automaticLayout: true,
          tabSize: 4,
          insertSpaces: false,
          folding: true,
          renderWhitespace: 'selection',
          smoothScrolling: true,
          cursorBlinking: 'smooth',
          bracketPairColorization: { enabled: true },
          quickSuggestions: { other: true, comments: false, strings: false },
          suggestOnTriggerCharacters: true,
          parameterHints: { enabled: true, cycle: true },
          wordBasedSuggestions: 'currentDocument',
        }}
      />
      {ctxMenu && (
        <div
          className="onec-ctx-menu"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          {language === 'bsl' && ctxMenu.word && onCtrlClickSymbol && (
            <div
              className="onec-ctx-item"
              onClick={() => {
                const { word, owner } = ctxMenu;
                setCtxMenu(null);
                onCtrlClickSymbol(word, owner);
              }}
            >
              <span>Описание / определение</span>
              <span className="onec-ctx-key">Ctrl+ЛКМ</span>
            </div>
          )}
          {language === 'bsl' && onOpenSyntaxHelp && (
            <div
              className="onec-ctx-item"
              onClick={() => {
                const { word } = ctxMenu;
                setCtxMenu(null);
                onOpenSyntaxHelp(word);
              }}
            >
              <span>Синтаксис-помощник</span>
              <span className="onec-ctx-key">F1</span>
            </div>
          )}
          {language === 'bsl' && onOpenQueryBuilder && (
            <>
              <div className="onec-ctx-sep" />
              <div
                className={`onec-ctx-item ${readOnly ? 'disabled' : ''}`}
                onClick={() => {
                  if (readOnly) return;
                  const snap = ctxMenu;
                  setCtxMenu(null);
                  onOpenQueryBuilder({
                    mode: 'query-only',
                    initialQueryText:
                      snap.queryLiteral.found && snap.queryLiteral.looksLikeQuery
                        ? snap.queryLiteral.queryText
                        : '',
                    existingLiteral: snap.queryLiteral,
                    cursorLine: snap.cursorLine,
                    cursorColumn: snap.cursorColumn,
                    lineIndent: snap.lineIndent,
                    linePrefixIsBlank: snap.linePrefixIsBlank,
                  });
                }}
              >
                <span>Конструктор запроса...</span>
              </div>
              <div
                className={`onec-ctx-item ${readOnly ? 'disabled' : ''}`}
                onClick={() => {
                  if (readOnly) return;
                  const snap = ctxMenu;
                  setCtxMenu(null);
                  onOpenQueryBuilder({
                    mode: 'with-processing',
                    initialQueryText:
                      snap.queryLiteral.found && snap.queryLiteral.looksLikeQuery
                        ? snap.queryLiteral.queryText
                        : '',
                    existingLiteral: snap.queryLiteral,
                    cursorLine: snap.cursorLine,
                    cursorColumn: snap.cursorColumn,
                    lineIndent: snap.lineIndent,
                    linePrefixIsBlank: snap.linePrefixIsBlank,
                  });
                }}
              >
                <span>Конструктор запроса с обработкой результата...</span>
              </div>
              <div className="onec-ctx-sep" />
            </>
          )}
          <div
            className={`onec-ctx-item ${readOnly ? 'disabled' : ''}`}
            onClick={() => {
              if (readOnly) return;
              setCtxMenu(null);
              editorRef.current?.focus();
              editorRef.current?.trigger('ctx', 'editor.action.changeAll', null);
            }}
          >
            <span>Изменить все вхождения</span>
            <span className="onec-ctx-key">Ctrl+F2</span>
          </div>
          <div className="onec-ctx-sep" />
          <div
            className={`onec-ctx-item ${readOnly || !ctxMenu.hasSelection ? 'disabled' : ''}`}
            onClick={() => {
              if (readOnly || !ctxMenu.hasSelection) return;
              setCtxMenu(null);
              void runCut();
            }}
          >
            <span>Вырезать</span>
            <span className="onec-ctx-key">Ctrl+X</span>
          </div>
          <div
            className={`onec-ctx-item ${!ctxMenu.hasSelection ? 'disabled' : ''}`}
            onClick={() => {
              if (!ctxMenu.hasSelection) return;
              setCtxMenu(null);
              void runCopy();
            }}
          >
            <span>Копировать</span>
            <span className="onec-ctx-key">Ctrl+C</span>
          </div>
          <div
            className={`onec-ctx-item ${readOnly ? 'disabled' : ''}`}
            onClick={() => {
              if (readOnly) return;
              setCtxMenu(null);
              void runPaste();
            }}
          >
            <span>Вставить</span>
            <span className="onec-ctx-key">Ctrl+V</span>
          </div>
          <div
            className="onec-ctx-item"
            onClick={() => {
              setCtxMenu(null);
              const ed = editorRef.current;
              const model = ed?.getModel();
              if (ed && model) {
                ed.setSelection(model.getFullModelRange());
                ed.focus();
              }
            }}
          >
            <span>Выделить всё</span>
            <span className="onec-ctx-key">Ctrl+A</span>
          </div>
          <div className="onec-ctx-sep" />
          <div
            className="onec-ctx-item"
            onClick={() => {
              setCtxMenu(null);
              editorRef.current?.focus();
              editorRef.current?.trigger('ctx', 'actions.find', null);
            }}
          >
            <span>Найти</span>
            <span className="onec-ctx-key">Ctrl+F</span>
          </div>
          <div
            className={`onec-ctx-item ${readOnly ? 'disabled' : ''}`}
            onClick={() => {
              if (readOnly) return;
              setCtxMenu(null);
              editorRef.current?.focus();
              editorRef.current?.trigger('ctx', 'editor.action.startFindReplaceAction', null);
            }}
          >
            <span>Заменить</span>
            <span className="onec-ctx-key">Ctrl+H</span>
          </div>
          <div
            className={`onec-ctx-item ${readOnly ? 'disabled' : ''}`}
            onClick={() => {
              if (readOnly) return;
              setCtxMenu(null);
              editorRef.current?.focus();
              editorRef.current?.trigger('ctx', 'editor.action.commentLine', null);
            }}
          >
            <span>Закомментировать строку</span>
            <span className="onec-ctx-key">Ctrl+/</span>
          </div>
          <div className="onec-ctx-sep" />
          <div
            className="onec-ctx-item"
            onClick={() => {
              setCtxMenu(null);
              editorRef.current?.focus();
              editorRef.current?.trigger('ctx', 'editor.action.quickCommand', null);
            }}
          >
            <span>Палитра команд</span>
            <span className="onec-ctx-key">Ctrl+Shift+P</span>
          </div>
        </div>
      )}
    </div>
  );
};
