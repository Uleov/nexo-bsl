import React, { useEffect, useMemo, useRef, useState } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import { Check, FileDiff, RefreshCw, RotateCcw } from 'lucide-react';
import { ensureBslLanguageRegistered } from '../bsl/bslLanguage';
import { formatBslCode } from '../bsl/bslFormatter';
import { computeLineDiff } from '../bsl/lineDiff';
import { extractQueryAtCursor, ExtractedQueryLiteral } from '../bsl/queryParser';
import { BslProblem, DebugBreakpoint } from '../types';

ensureBslLanguageRegistered();

// NexoLint Monaco CodeActionProvider (Ctrl+. / 💡 Quick Fix)
const nexoLintModelProblems = new Map<string, BslProblem[]>();
let nexoLintProviderRegistered = false;

function ensureNexoLintCodeActionProvider() {
  if (nexoLintProviderRegistered) return;
  nexoLintProviderRegistered = true;
  monaco.languages.registerCodeActionProvider('bsl', {
    provideCodeActions(model, range) {
      const list = nexoLintModelProblems.get(model.uri.toString());
      if (!list || list.length === 0) return { actions: [], dispose: () => {} };

      const actions: monaco.languages.CodeAction[] = [];
      for (const prob of list) {
        if (!prob.fixes || prob.fixes.length === 0) continue;
        const pEndLine = prob.endLine ?? prob.line;
        if (pEndLine < range.startLineNumber || prob.line > range.endLineNumber) continue;

        for (const fix of prob.fixes) {
          actions.push({
            title: `NexoLint: ${fix.title}`,
            kind: 'quickfix',
            isPreferred: Boolean(fix.isPreferred),
            edit: {
              edits: fix.edits.map((e) => ({
                resource: model.uri,
                versionId: model.getVersionId(),
                textEdit: {
                  range: new monaco.Range(e.startLine, e.startColumn, e.endLine, e.endColumn),
                  text: e.newText,
                },
              })),
            },
          });
        }
      }
      return { actions, dispose: () => {} };
    },
  });
}

ensureNexoLintCodeActionProvider();

export interface EnclosingBslMethod {
  name: string;
  kind: 'procedure' | 'function';
  paramsRaw: string;
  directive: string;
  bodyLines: string[];
  startLine: number;
  endLine: number;
}

export type InterceptMode = 'Перед' | 'После' | 'Вместо' | 'ИзменениеИКонтроль';

function findEnclosingBslMethod(code: string, cursorLine: number): EnclosingBslMethod | null {
  const lines = code.split(/\r?\n/);
  const headerRe = /^\s*(?:Асинх\s+|Async\s+)?(Процедура|Procedure|Функция|Function)\s+([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*\(([^)]*)\)/i;
  const endRe = /^\s*(КонецПроцедуры|EndProcedure|КонецФункции|EndFunction)(?![А-Яа-яЁёA-Za-z0-9_])/i;
  const directiveRe = /^\s*(&(?:НаКлиентеНаСервереБезКонтекста|НаКлиентеНаСервере|НаСервереБезКонтекста|НаСервере|НаКлиенте|AtClientAtServerNoContext|AtClientAtServer|AtServerNoContext|AtServer|AtClient))(?![А-Яа-яЁёA-Za-z0-9_])/i;

  let current: {
    name: string;
    kind: 'procedure' | 'function';
    paramsRaw: string;
    directive: string;
    startLine: number;
  } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const m = lines[i].match(headerRe);
    if (m) {
      let directive = '';
      for (let k = i - 1; k >= Math.max(0, i - 4); k--) {
        const t = lines[k].trim();
        if (!t || t.startsWith('//')) continue;
        const dm = t.match(directiveRe);
        if (dm) {
          directive = dm[1];
          break;
        }
        if (!t.startsWith('&')) break;
      }
      current = {
        kind: /функц|function/i.test(m[1]) ? 'function' : 'procedure',
        name: m[2],
        paramsRaw: m[3].trim(),
        directive,
        startLine: lineNo,
      };
      continue;
    }
    if (current && endRe.test(lines[i])) {
      if (cursorLine >= current.startLine && cursorLine <= lineNo) {
        return {
          ...current,
          endLine: lineNo,
          bodyLines: lines.slice(current.startLine, i),
        };
      }
      current = null;
    }
  }
  return null;
}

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
  filePath?: string;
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
  onGoToDefinition?: (symbolName: string, ownerName?: string) => void;
  onFindReferences?: (symbolName: string) => void;
  onOpenQueryBuilder?: (req: QueryBuilderOpenRequest) => void;
  interceptExtensions?: { name: string; absPath: string; namePrefix?: string }[];
  onInterceptMethod?: (
    method: EnclosingBslMethod,
    mode: InterceptMode,
    targetExt: { name: string; absPath: string; namePrefix?: string }
  ) => void;
  diffBaseContent?: string | null;
  externalChanged?: boolean;
  externalConflict?: boolean;
  onAcceptExternalDiff?: () => void;
  onRevertExternalDiff?: () => void;
  onOpenExternalDiff?: () => void;
  onReloadExternalConflict?: () => void;
  onDismissExternalConflict?: () => void;
  // Debugger integration
  breakpoints?: DebugBreakpoint[];
  activeDebugLine?: number | null;
  isTopDebugFrame?: boolean;
  isDebugPaused?: boolean;
  onToggleBreakpoint?: (line: number, codePreview?: string) => void;
  onToggleBreakpointEnabled?: (line: number) => void;
  onEditBreakpoint?: (line: number, codePreview?: string) => void;
  onRemoveBreakpoint?: (line: number) => void;
  onRunToCursor?: (line: number) => void;
  onEvaluateExpression?: (expr: string) => void;
  onAddWatch?: (expr: string) => void;
  onHoverDebugVariable?: (expr: string) => Promise<{ typeName: string; value: string } | null>;
}

export const BslEditorPane: React.FC<BslEditorPaneProps> = ({
  value,
  filePath,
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
  onGoToDefinition,
  onFindReferences,
  onOpenQueryBuilder,
  interceptExtensions = [],
  onInterceptMethod,
  diffBaseContent,
  externalChanged,
  externalConflict,
  onAcceptExternalDiff,
  onRevertExternalDiff,
  onOpenExternalDiff,
  onReloadExternalConflict,
  onDismissExternalConflict,
  breakpoints = [],
  activeDebugLine = null,
  isTopDebugFrame = true,
  isDebugPaused = false,
  onToggleBreakpoint,
  onToggleBreakpointEnabled,
  onEditBreakpoint,
  onRemoveBreakpoint,
  onRunToCursor,
  onEvaluateExpression,
  onAddWatch,
  onHoverDebugVariable,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const ctrlLinkDecorationsRef = useRef<string[]>([]);
  const diffDecorationsRef = useRef<string[]>([]);
  const bpDecorationsRef = useRef<string[]>([]);
  const bpHoverDecorationsRef = useRef<string[]>([]);
  const debugLineDecorationsRef = useRef<string[]>([]);
  const [editorMountedSeq, setEditorMountedSeq] = useState(0);
  const [debugHoverTip, setDebugHoverTip] = useState<{
    x: number;
    y: number;
    expr: string;
    typeName: string;
    value: string;
  } | null>(null);
  const debugHoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastHoverExprRef = useRef<string>('');
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    isGutter?: boolean;
    hasSelection: boolean;
    selectedText: string;
    word: string;
    owner?: string;
    cursorLine: number;
    cursorColumn: number;
    lineText: string;
    lineIndent: string;
    linePrefixIsBlank: boolean;
    queryLiteral: ExtractedQueryLiteral;
    enclosingMethod: EnclosingBslMethod | null;
    interceptSubOpen?: boolean;
  } | null>(null);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const onHelpRef = useRef(onOpenSyntaxHelp);
  onHelpRef.current = onOpenSyntaxHelp;
  const onCtrlClickRef = useRef(onCtrlClickSymbol);
  onCtrlClickRef.current = onCtrlClickSymbol;
  const onGoToDefRef = useRef(onGoToDefinition);
  onGoToDefRef.current = onGoToDefinition;
  const onFindRefsRef = useRef(onFindReferences);
  onFindRefsRef.current = onFindReferences;
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const languageRef = useRef(language);
  languageRef.current = language;
  const breakpointsRef = useRef(breakpoints);
  breakpointsRef.current = breakpoints;
  const isDebugPausedRef = useRef(isDebugPaused);
  isDebugPausedRef.current = isDebugPaused;
  const onToggleBpRef = useRef(onToggleBreakpoint);
  onToggleBpRef.current = onToggleBreakpoint;
  const onToggleBpEnabledRef = useRef(onToggleBreakpointEnabled);
  onToggleBpEnabledRef.current = onToggleBreakpointEnabled;
  const onEditBpRef = useRef(onEditBreakpoint);
  onEditBpRef.current = onEditBreakpoint;
  const onRunToCursorRef = useRef(onRunToCursor);
  onRunToCursorRef.current = onRunToCursor;
  const onEvalExprRef = useRef(onEvaluateExpression);
  onEvalExprRef.current = onEvaluateExpression;
  const onHoverDebugVarRef = useRef(onHoverDebugVariable);
  onHoverDebugVarRef.current = onHoverDebugVariable;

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
    const selectedText = model && sel && !sel.isEmpty() ? model.getValueInRange(sel).trim() : '';
    const target = editor.getTargetAtClientPoint(e.clientX, e.clientY);
    const isGutter =
      target?.type === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN ||
      target?.type === monaco.editor.MouseTargetType.GUTTER_LINE_NUMBERS;
    const hitPos = target?.position ?? null;
    const pos = (!hasSelection && hitPos) ? hitPos : editor.getPosition();
    if (!hasSelection && hitPos && !isGutter) {
      editor.setPosition(hitPos);
    }
    let word = '';
    let owner: string | undefined;
    let lineIndent = '';
    let linePrefixIsBlank = true;
    const cursorLine = pos?.lineNumber ?? 1;
    const cursorColumn = pos?.column ?? 1;
    const lineText = model ? model.getLineContent(cursorLine).trim() : '';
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

    let enclosingMethod: EnclosingBslMethod | null = null;
    if (model && pos) {
      const line = model.getLineContent(pos.lineNumber);
      lineIndent = line.match(/^(\s*)/)?.[1] ?? '';
      linePrefixIsBlank = line.slice(0, Math.max(0, pos.column - 1)).trim() === '';
      if (language === 'bsl') {
        const fullText = model.getValue();
        queryLiteral = extractQueryAtCursor(fullText, pos.lineNumber, pos.column);
        enclosingMethod = findEnclosingBslMethod(fullText, pos.lineNumber);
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
    const menuW = 315;
    const menuH = isGutter ? 220 : 540;
    const x = Math.min(e.clientX, Math.max(8, window.innerWidth - menuW - 8));
    const y = Math.min(e.clientY, Math.max(8, window.innerHeight - menuH - 8));
    setCtxMenu({
      x,
      y,
      isGutter,
      hasSelection,
      selectedText,
      word,
      owner,
      cursorLine,
      cursorColumn,
      lineText,
      lineIndent,
      linePrefixIsBlank,
      queryLiteral,
      enclosingMethod,
      interceptSubOpen: false,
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
    setEditorMountedSeq((s) => s + 1);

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

    const runFormatBsl = () => {
      if (readOnlyRef.current || languageRef.current !== 'bsl') return;
      const model = editor.getModel();
      if (!model) return;
      const orig = model.getValue();
      const formatted = formatBslCode(orig);
      if (formatted !== orig) {
        editor.executeEdits('nexo-format', [
          { range: model.getFullModelRange(), text: formatted, forceMoveMarkers: true },
        ]);
      }
    };

    const getSymbolAtCursor = (): { symbolName: string; ownerName?: string } | null => {
      const pos = editor.getPosition();
      const model = editor.getModel();
      if (!pos || !model) return null;
      const w = model.getWordAtPosition(pos);
      if (!w?.word) return null;
      const line = model.getLineContent(pos.lineNumber);
      const beforeWord = line.slice(0, w.startColumn - 1);
      const prevChar = beforeWord.slice(-1);
      const symbolName = prevChar === '&' ? `&${w.word}` : w.word;
      const ownerMatch = beforeWord.match(/([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*\.\s*$/);
      return { symbolName, ownerName: ownerMatch ? ownerMatch[1] : undefined };
    };

    editor.addCommand(monaco.KeyCode.F12, () => {
      const sym = getSymbolAtCursor();
      if (sym) onGoToDefRef.current?.(sym.symbolName, sym.ownerName);
    });

    editor.addCommand(monaco.KeyMod.Shift | monaco.KeyCode.F12, () => {
      const sym = getSymbolAtCursor();
      if (sym) onFindRefsRef.current?.(sym.symbolName);
    });

    editor.addCommand(monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.KeyF, () => {
      runFormatBsl();
    });

    // Debugger keyboard shortcuts inside Monaco
    editor.addCommand(monaco.KeyCode.F9, () => {
      if (languageRef.current !== 'bsl') return;
      const pos = editor.getPosition();
      const model = editor.getModel();
      if (!pos || !model) return;
      onToggleBpRef.current?.(pos.lineNumber, model.getLineContent(pos.lineNumber).trim());
    });

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.F9, () => {
      if (languageRef.current !== 'bsl') return;
      const pos = editor.getPosition();
      const model = editor.getModel();
      if (!pos || !model) return;
      onEditBpRef.current?.(pos.lineNumber, model.getLineContent(pos.lineNumber).trim());
    });

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.F9, () => {
      if (languageRef.current !== 'bsl') return;
      const pos = editor.getPosition();
      if (!pos) return;
      onToggleBpEnabledRef.current?.(pos.lineNumber);
    });

    editor.addCommand(monaco.KeyMod.Shift | monaco.KeyCode.F9, () => {
      if (languageRef.current !== 'bsl') return;
      const model = editor.getModel();
      const sel = editor.getSelection();
      let expr = '';
      if (model && sel && !sel.isEmpty()) {
        expr = model.getValueInRange(sel).trim();
      } else {
        const sym = getSymbolAtCursor();
        if (sym) expr = sym.ownerName ? `${sym.ownerName}.${sym.symbolName}` : sym.symbolName;
      }
      onEvalExprRef.current?.(expr);
    });

    editor.addCommand(monaco.KeyMod.Shift | monaco.KeyCode.F10, () => {
      if (languageRef.current !== 'bsl' || !isDebugPausedRef.current) return;
      const pos = editor.getPosition();
      if (pos) onRunToCursorRef.current?.(pos.lineNumber);
    });

    let cursorTimer: number | null = null;
    editor.onDidChangeCursorPosition((e) => {
      if (cursorTimer !== null) window.clearTimeout(cursorTimer);
      const line = e.position.lineNumber;
      const col = e.position.column;
      cursorTimer = window.setTimeout(() => {
        cursorTimer = null;
        onCursorChange?.(line, col);
      }, 80);
    });

    // Left click in glyph margin toggles breakpoint; Ctrl + Left Click opens symbol docs
    editor.onMouseDown((e) => {
      if (
        languageRef.current === 'bsl' &&
        e.event.leftButton &&
        !e.event.ctrlKey &&
        !e.event.metaKey &&
        e.target.type === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN &&
        e.target.position
      ) {
        const line = e.target.position.lineNumber;
        const model = editor.getModel();
        const preview = model ? model.getLineContent(line).trim() : '';
        onToggleBpRef.current?.(line, preview);
        return;
      }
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

    // Visual underline link highlight while holding Ctrl, ghost breakpoint dot in gutter, & paused variable hover
    editor.onMouseMove((e) => {
      const model = editor.getModel();
      if (!model) return;

      // Ghost breakpoint preview in glyph margin
      if (
        languageRef.current === 'bsl' &&
        e.target.type === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN &&
        e.target.position
      ) {
        const ln = e.target.position.lineNumber;
        const alreadyHas = breakpointsRef.current.some((b) => b.line === ln);
        bpHoverDecorationsRef.current = editor.deltaDecorations(
          bpHoverDecorationsRef.current,
          alreadyHas
            ? []
            : [
                {
                  range: new monaco.Range(ln, 1, ln, 1),
                  options: { glyphMarginClassName: 'bsl-bp-glyph-hover' },
                },
              ]
        );
      } else if (bpHoverDecorationsRef.current.length > 0) {
        bpHoverDecorationsRef.current = editor.deltaDecorations(bpHoverDecorationsRef.current, []);
      }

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

      // Live variable hover tooltip when debugger is paused
      if (
        languageRef.current === 'bsl' &&
        isDebugPausedRef.current &&
        onHoverDebugVarRef.current &&
        e.target.type === monaco.editor.MouseTargetType.CONTENT_TEXT &&
        e.target.position
      ) {
        const pos = e.target.position;
        const w = model.getWordAtPosition(pos);
        if (w?.word && !/^\d+$/.test(w.word)) {
          const line = model.getLineContent(pos.lineNumber);
          const before = line.slice(0, w.startColumn - 1);
          const chainMatch = before.match(/((?:[А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*\s*\.\s*)+)$/);
          const expr = chainMatch ? `${chainMatch[1].replace(/\s+/g, '')}${w.word}` : w.word;
          if (expr !== lastHoverExprRef.current) {
            lastHoverExprRef.current = expr;
            if (debugHoverTimerRef.current) clearTimeout(debugHoverTimerRef.current);
            const cx = e.event.posx;
            const cy = e.event.posy;
            debugHoverTimerRef.current = setTimeout(async () => {
              if (!isDebugPausedRef.current || lastHoverExprRef.current !== expr) return;
              const res = await onHoverDebugVarRef.current?.(expr);
              if (res && lastHoverExprRef.current === expr) {
                setDebugHoverTip({
                  x: Math.min(cx + 12, window.innerWidth - 360),
                  y: Math.max(12, cy - 56),
                  expr,
                  typeName: res.typeName,
                  value: res.value,
                });
              }
            }, 380);
          }
          return;
        }
      }
      if (debugHoverTimerRef.current) {
        clearTimeout(debugHoverTimerRef.current);
        debugHoverTimerRef.current = null;
      }
      if (lastHoverExprRef.current) {
        lastHoverExprRef.current = '';
        setDebugHoverTip(null);
      }
    });

    editor.onMouseLeave(() => {
      if (ctrlLinkDecorationsRef.current.length > 0) {
        ctrlLinkDecorationsRef.current = editor.deltaDecorations(ctrlLinkDecorationsRef.current, []);
      }
      if (bpHoverDecorationsRef.current.length > 0) {
        bpHoverDecorationsRef.current = editor.deltaDecorations(bpHoverDecorationsRef.current, []);
      }
      if (debugHoverTimerRef.current) {
        clearTimeout(debugHoverTimerRef.current);
        debugHoverTimerRef.current = null;
      }
      lastHoverExprRef.current = '';
      setDebugHoverTip(null);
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
  }, [scrollToLine, filePath]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const model = editor.getModel();
    if (!model) return;
    if (language !== 'bsl') {
      nexoLintModelProblems.delete(model.uri.toString());
      monaco.editor.setModelMarkers(model, 'NexoLint', []);
      monaco.editor.setModelMarkers(model, 'bsl-structure', []);
      return;
    }
    nexoLintModelProblems.set(model.uri.toString(), problems);
    const markers: monaco.editor.IMarkerData[] = problems.map((p) => {
      const maxCol = model.getLineMaxColumn(Math.min(Math.max(1, p.line), model.getLineCount()));
      const endLine = Math.min(Math.max(p.line, p.endLine ?? p.line), model.getLineCount());
      const endCol = p.endColumn ? Math.max(p.column + 1, p.endColumn) : maxCol;
      return {
        code: p.code,
        source: p.source || 'NexoLint',
        startLineNumber: p.line,
        startColumn: p.column,
        endLineNumber: endLine,
        endColumn: endCol,
        message: p.code ? `[${p.code}] ${p.message}` : p.message,
        severity:
          p.severity === 'error'
            ? monaco.MarkerSeverity.Error
            : p.severity === 'warning'
              ? monaco.MarkerSeverity.Warning
              : monaco.MarkerSeverity.Info,
      };
    });
    monaco.editor.setModelMarkers(model, 'bsl-structure', []);
    monaco.editor.setModelMarkers(model, 'NexoLint', markers);
    return () => {
      if (model.isDisposed()) {
        nexoLintModelProblems.delete(model.uri.toString());
      }
    };
  }, [problems, language, editorMountedSeq]);

  const lineDiff = useMemo(() => {
    if (diffBaseContent === null || diffBaseContent === undefined || diffBaseContent === value) {
      return null;
    }
    return computeLineDiff(diffBaseContent, value);
  }, [diffBaseContent, value]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const model = editor.getModel();
    if (!model) return;

    if (!lineDiff) {
      diffDecorationsRef.current = editor.deltaDecorations(diffDecorationsRef.current, []);
      return;
    }

    const maxLine = model.getLineCount();
    const decos: monaco.editor.IModelDeltaDecoration[] = [];

    for (const ln of lineDiff.addedLines) {
      if (ln < 1 || ln > maxLine) continue;
      decos.push({
        range: new monaco.Range(ln, 1, ln, 1),
        options: {
          isWholeLine: true,
          className: 'bsl-diff-line-added',
          linesDecorationsClassName: 'bsl-diff-gutter-added',
          overviewRuler: {
            color: '#22c55e',
            position: monaco.editor.OverviewRulerLane.Left,
          },
        },
      });
    }

    for (const ln of lineDiff.modifiedLines) {
      if (ln < 1 || ln > maxLine) continue;
      decos.push({
        range: new monaco.Range(ln, 1, ln, 1),
        options: {
          isWholeLine: true,
          className: 'bsl-diff-line-modified',
          linesDecorationsClassName: 'bsl-diff-gutter-modified',
          overviewRuler: {
            color: '#3b82f6',
            position: monaco.editor.OverviewRulerLane.Left,
          },
        },
      });
    }

    for (const anchor of lineDiff.deletedAnchors) {
      const targetLine = Math.max(1, Math.min(anchor.afterLine || 1, maxLine));
      const preview = anchor.deletedLines.slice(0, 12).join('\n');
      const more = anchor.deletedLines.length > 12 ? `\n... (+${anchor.deletedLines.length - 12} строк)` : '';
      decos.push({
        range: new monaco.Range(targetLine, 1, targetLine, 1),
        options: {
          isWholeLine: true,
          className: anchor.afterLine === 0 ? 'bsl-diff-line-deleted-top' : 'bsl-diff-line-deleted-bottom',
          linesDecorationsClassName: 'bsl-diff-gutter-deleted',
          hoverMessage: {
            value: `**Удалено (${anchor.deletedLines.length}):**\n\`\`\`bsl\n${preview}${more}\n\`\`\``,
          },
          overviewRuler: {
            color: '#ef4444',
            position: monaco.editor.OverviewRulerLane.Left,
          },
        },
      });
    }

    diffDecorationsRef.current = editor.deltaDecorations(diffDecorationsRef.current, decos);
  }, [lineDiff, editorMountedSeq]);

  // Breakpoint glyph decorations
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const model = editor.getModel();
    if (!model || language !== 'bsl') {
      bpDecorationsRef.current = editor.deltaDecorations(bpDecorationsRef.current, []);
      return;
    }
    const maxLine = model.getLineCount();
    const decos: monaco.editor.IModelDeltaDecoration[] = [];
    for (const bp of breakpoints) {
      if (bp.line < 1 || bp.line > maxLine) continue;
      const hasCondition = Boolean(bp.condition?.trim() || (bp.hitCount && bp.hitCount > 0));
      const overlapsDebugLine = Boolean(activeDebugLine && bp.line === activeDebugLine);
      const glyphClass = overlapsDebugLine
        ? undefined
        : !bp.enabled
          ? 'bsl-bp-glyph-disabled'
          : hasCondition
            ? 'bsl-bp-glyph-cond'
            : 'bsl-bp-glyph-active';
      const tipParts = [`Точка останова • стр. ${bp.line}${bp.enabled ? '' : ' (отключена)'}`];
      if (bp.condition?.trim()) tipParts.push(`Условие: \`${bp.condition.trim()}\``);
      if (bp.hitCount && bp.hitCount > 0) tipParts.push(`Проходов: ${bp.hitCount}`);
      decos.push({
        range: new monaco.Range(bp.line, 1, bp.line, 1),
        options: {
          isWholeLine: true,
          ...(glyphClass ? { glyphMarginClassName: glyphClass } : {}),
          glyphMarginHoverMessage: { value: tipParts.join('  \n') },
          overviewRuler: {
            color: !bp.enabled ? '#94a3b8' : hasCondition ? '#f59e0b' : '#e53935',
            position: monaco.editor.OverviewRulerLane.Right,
          },
        },
      });
    }
    bpDecorationsRef.current = editor.deltaDecorations(bpDecorationsRef.current, decos);
  }, [breakpoints, activeDebugLine, language, editorMountedSeq, value]);

  // Active execution line highlight when debugger is paused
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const model = editor.getModel();
    if (!model || language !== 'bsl' || !activeDebugLine || activeDebugLine < 1 || activeDebugLine > model.getLineCount()) {
      debugLineDecorationsRef.current = editor.deltaDecorations(debugLineDecorationsRef.current, []);
      return;
    }
    const bpHere = breakpoints.find((b) => b.line === activeDebugLine);
    let glyphClass = isTopDebugFrame ? 'bsl-debug-arrow-active' : 'bsl-debug-arrow-caller';
    if (isTopDebugFrame && bpHere) {
      const hasCond = Boolean(bpHere.condition?.trim() || (bpHere.hitCount && bpHere.hitCount > 0));
      glyphClass = !bpHere.enabled
        ? 'bsl-debug-arrow-on-bp-off'
        : hasCond
          ? 'bsl-debug-arrow-on-bp-cond'
          : 'bsl-debug-arrow-on-bp';
    }
    debugLineDecorationsRef.current = editor.deltaDecorations(debugLineDecorationsRef.current, [
      {
        range: new monaco.Range(activeDebugLine, 1, activeDebugLine, 1),
        options: {
          isWholeLine: true,
          className: isTopDebugFrame ? 'bsl-debug-line-active' : 'bsl-debug-line-caller',
          glyphMarginClassName: glyphClass,
          overviewRuler: {
            color: isTopDebugFrame ? '#eab308' : '#38bdf8',
            position: monaco.editor.OverviewRulerLane.Full,
          },
        },
      },
    ]);
  }, [activeDebugLine, isTopDebugFrame, breakpoints, language, editorMountedSeq]);

  // Scroll to active debug line ONLY when the stopped line/frame actually changes (not on breakpoint/UI re-renders)
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || language !== 'bsl' || !activeDebugLine || activeDebugLine < 1) return;
    const model = editor.getModel();
    if (!model || activeDebugLine > model.getLineCount()) return;
    editor.revealLineInCenterIfOutsideViewport(activeDebugLine);
  }, [activeDebugLine, isTopDebugFrame, language, editorMountedSeq]);

  useEffect(() => {
    if (!isDebugPaused) setDebugHoverTip(null);
  }, [isDebugPaused]);

  return (
    <div ref={containerRef} className="monaco-wrapper" onContextMenu={handleContextMenu}>
      {externalConflict && (
        <div className="agent-diff-banner conflict">
          <span className="agent-diff-banner-title">
            Файл изменён на диске (есть ваши несохранённые правки)
          </span>
          <div className="agent-diff-banner-actions">
            {onReloadExternalConflict && (
              <button type="button" className="agent-diff-btn" onClick={onReloadExternalConflict}>
                <RefreshCw size={12} /> Загрузить с диска
              </button>
            )}
            {onOpenExternalDiff && (
              <button type="button" className="agent-diff-btn" onClick={onOpenExternalDiff}>
                <FileDiff size={12} /> Сравнить (Diff)
              </button>
            )}
            {onDismissExternalConflict && (
              <button type="button" className="agent-diff-btn" onClick={onDismissExternalConflict}>
                Оставить мои
              </button>
            )}
          </div>
        </div>
      )}
      {!externalConflict && externalChanged && lineDiff && (lineDiff.addedCount > 0 || lineDiff.deletedCount > 0) && (
        <div className="agent-diff-banner">
          <span className="agent-diff-banner-title">Изменено на диске</span>
          <span className="diff-stat-add">+{lineDiff.addedCount}</span>
          <span className="diff-stat-del">-{lineDiff.deletedCount}</span>
          <div className="agent-diff-banner-actions">
            {onOpenExternalDiff && (
              <button type="button" className="agent-diff-btn" onClick={onOpenExternalDiff} title="Открыть сравнение до/после">
                <FileDiff size={12} /> Diff
              </button>
            )}
            {onAcceptExternalDiff && (
              <button type="button" className="agent-diff-btn accept" onClick={onAcceptExternalDiff} title="Принять правки и убрать подсветку">
                <Check size={12} /> Принять
              </button>
            )}
            {onRevertExternalDiff && (
              <button type="button" className="agent-diff-btn revert" onClick={onRevertExternalDiff} title="Откатить файл к версии до правок">
                <RotateCcw size={12} /> Откатить
              </button>
            )}
          </div>
        </div>
      )}
      <div className="monaco-editor-inner">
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
          lightbulb: { enabled: monaco.editor.ShowLightbulbIconMode.On },
          glyphMargin: language === 'bsl',
          padding: { top: 8, bottom: 16 },
          lineDecorationsWidth: 14,
          lineNumbersMinChars: 4,
          fontSize: 13.5,
          lineHeight: 20,
          fontFamily: "'Cascadia Code', 'JetBrains Mono', 'Consolas', monospace",
          minimap: { enabled: true },
          scrollBeyondLastLine: false,
          automaticLayout: true,
          tabSize: 4,
          insertSpaces: false,
          autoIndent: 'full',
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
      </div>
      {debugHoverTip && (
        <div
          className="debug-hover-tooltip"
          style={{ left: debugHoverTip.x, top: debugHoverTip.y }}
          onMouseEnter={() => {
            if (debugHoverTimerRef.current) clearTimeout(debugHoverTimerRef.current);
          }}
          onMouseLeave={() => {
            lastHoverExprRef.current = '';
            setDebugHoverTip(null);
          }}
        >
          <div className="debug-hover-head">
            <span className="debug-hover-expr">{debugHoverTip.expr}</span>
            <span className="debug-hover-type">{debugHoverTip.typeName}</span>
          </div>
          <div className="debug-hover-val">{debugHoverTip.value}</div>
        </div>
      )}
      {ctxMenu && (
        <div
          className="onec-ctx-menu"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          {language === 'bsl' && !ctxMenu.isGutter && !readOnly && (() => {
            const lineFixes = problems
              .filter((p) => p.line <= ctxMenu.cursorLine && (p.endLine ?? p.line) >= ctxMenu.cursorLine && p.fixes && p.fixes.length > 0)
              .flatMap((p) => p.fixes!);
            if (lineFixes.length === 0) return null;
            return (
              <>
                {lineFixes.slice(0, 4).map((fix, idx) => (
                  <div
                    key={`nlfix_${idx}`}
                    className="onec-ctx-item"
                    onClick={() => {
                      const editor = editorRef.current;
                      if (editor) {
                        editor.executeEdits(
                          'nexolint-quickfix',
                          fix.edits.map((ed) => ({
                            range: new monaco.Range(ed.startLine, ed.startColumn, ed.endLine, ed.endColumn),
                            text: ed.newText,
                            forceMoveMarkers: true,
                          }))
                        );
                        editor.focus();
                      }
                      setCtxMenu(null);
                    }}
                  >
                    <span>Исправить (NexoLint): {fix.title}</span>
                    <span className="onec-ctx-kbd">Ctrl+.</span>
                  </div>
                ))}
                <div className="onec-ctx-sep" />
              </>
            );
          })()}
          {language === 'bsl' && ctxMenu.isGutter && (() => {
            const existingBp = breakpoints.find((b) => b.line === ctxMenu.cursorLine);
            return (
              <>
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    const { cursorLine, lineText } = ctxMenu;
                    setCtxMenu(null);
                    onToggleBreakpoint?.(cursorLine, lineText);
                  }}
                >
                  <span>{existingBp ? 'Удалить точку останова' : 'Поставить точку останова'}</span>
                  <span className="onec-ctx-key">F9</span>
                </div>
                {existingBp && onToggleBreakpointEnabled && (
                  <div
                    className="onec-ctx-item"
                    onClick={() => {
                      const { cursorLine } = ctxMenu;
                      setCtxMenu(null);
                      onToggleBreakpointEnabled(cursorLine);
                    }}
                  >
                    <span>{existingBp.enabled ? 'Отключить точку останова' : 'Включить точку останова'}</span>
                    <span className="onec-ctx-key">Ctrl+Shift+F9</span>
                  </div>
                )}
                {onEditBreakpoint && (
                  <div
                    className="onec-ctx-item"
                    onClick={() => {
                      const { cursorLine, lineText } = ctxMenu;
                      setCtxMenu(null);
                      onEditBreakpoint(cursorLine, lineText);
                    }}
                  >
                    <span>{existingBp ? 'Изменить условие / параметры...' : 'Точка останова с условием...'}</span>
                    <span className="onec-ctx-key">Ctrl+F9</span>
                  </div>
                )}
                {existingBp && onRemoveBreakpoint && (
                  <>
                    <div className="onec-ctx-sep" />
                    <div
                      className="onec-ctx-item danger"
                      onClick={() => {
                        const { cursorLine } = ctxMenu;
                        setCtxMenu(null);
                        onRemoveBreakpoint(cursorLine);
                      }}
                    >
                      <span>Удалить точку останова</span>
                    </div>
                  </>
                )}
              </>
            );
          })()}
          {!ctxMenu.isGutter && (
          <>
          {language === 'bsl' && (onToggleBreakpoint || onEvaluateExpression) && (
            <>
              {isDebugPaused && onEvaluateExpression && (
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    const expr =
                      ctxMenu.selectedText ||
                      (ctxMenu.word ? (ctxMenu.owner ? `${ctxMenu.owner}.${ctxMenu.word}` : ctxMenu.word) : '');
                    setCtxMenu(null);
                    onEvaluateExpression(expr);
                  }}
                >
                  <span>Вычислить выражение...</span>
                  <span className="onec-ctx-key">Shift+F9</span>
                </div>
              )}
              {isDebugPaused && onAddWatch && (ctxMenu.selectedText || ctxMenu.word) && (
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    const expr =
                      ctxMenu.selectedText ||
                      (ctxMenu.owner ? `${ctxMenu.owner}.${ctxMenu.word}` : ctxMenu.word);
                    setCtxMenu(null);
                    onAddWatch(expr);
                  }}
                >
                  <span>Добавить в Табло: «{(ctxMenu.selectedText || ctxMenu.word).slice(0, 24)}»</span>
                </div>
              )}
              {isDebugPaused && onRunToCursor && (
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    const { cursorLine } = ctxMenu;
                    setCtxMenu(null);
                    onRunToCursor(cursorLine);
                  }}
                >
                  <span>Идти до курсора (стр. {ctxMenu.cursorLine})</span>
                  <span className="onec-ctx-key">Shift+F10</span>
                </div>
              )}
              {onToggleBreakpoint && (
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    const { cursorLine, lineText } = ctxMenu;
                    setCtxMenu(null);
                    onToggleBreakpoint(cursorLine, lineText);
                  }}
                >
                  <span>
                    {breakpoints.some((b) => b.line === ctxMenu.cursorLine)
                      ? 'Убрать точку останова'
                      : 'Поставить точку останова'}
                  </span>
                  <span className="onec-ctx-key">F9</span>
                </div>
              )}
              {onEditBreakpoint && (
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    const { cursorLine, lineText } = ctxMenu;
                    setCtxMenu(null);
                    onEditBreakpoint(cursorLine, lineText);
                  }}
                >
                  <span>Точка останова с условием...</span>
                  <span className="onec-ctx-key">Ctrl+F9</span>
                </div>
              )}
              <div className="onec-ctx-sep" />
            </>
          )}
          {language === 'bsl' && ctxMenu.word && onGoToDefinition && (
            <div
              className="onec-ctx-item"
              onClick={() => {
                const { word, owner } = ctxMenu;
                setCtxMenu(null);
                onGoToDefinition(word, owner);
              }}
            >
              <span>Перейти к определению</span>
              <span className="onec-ctx-key">F12</span>
            </div>
          )}
          {language === 'bsl' && ctxMenu.word && onFindReferences && (
            <div
              className="onec-ctx-item"
              onClick={() => {
                const { word } = ctxMenu;
                setCtxMenu(null);
                onFindReferences(word);
              }}
            >
              <span>Найти все вызовы</span>
              <span className="onec-ctx-key">Shift+F12</span>
            </div>
          )}
          {language === 'bsl' && ctxMenu.word && onCtrlClickSymbol && (
            <div
              className="onec-ctx-item"
              onClick={() => {
                const { word, owner } = ctxMenu;
                setCtxMenu(null);
                onCtrlClickSymbol(word, owner);
              }}
            >
              <span>Описание / справка</span>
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
          {language === 'bsl' && (
            <div
              className={`onec-ctx-item ${readOnly ? 'disabled' : ''}`}
              onClick={() => {
                if (readOnly) return;
                setCtxMenu(null);
                const ed = editorRef.current;
                const model = ed?.getModel();
                if (!ed || !model) return;
                const orig = model.getValue();
                const formatted = formatBslCode(orig);
                if (formatted !== orig) {
                  ed.executeEdits('ctx-format', [
                    { range: model.getFullModelRange(), text: formatted, forceMoveMarkers: true },
                  ]);
                }
                ed.focus();
              }}
            >
              <span>Форматировать код</span>
              <span className="onec-ctx-key">Shift+Alt+F</span>
            </div>
          )}
          {language === 'bsl' &&
            ctxMenu.enclosingMethod &&
            onInterceptMethod &&
            interceptExtensions.length > 0 && (
              <>
                <div className="onec-ctx-sep" />
                <div
                  className="onec-ctx-item"
                  onMouseEnter={() =>
                    setCtxMenu((m) => (m ? { ...m, interceptSubOpen: true } : null))
                  }
                >
                  <span>Перехватить «{ctxMenu.enclosingMethod.name}» ▸</span>
                  {ctxMenu.interceptSubOpen && (
                    <div className="onec-ctx-menu onec-ctx-submenu" style={{ minWidth: 230 }}>
                      {interceptExtensions.map((ext) => (
                        <React.Fragment key={ext.absPath}>
                          {interceptExtensions.length > 1 && (
                            <div
                              className="onec-ctx-item disabled"
                              style={{ fontWeight: 600, fontSize: 11, opacity: 0.75 }}
                            >
                              Расширение: {ext.name}
                            </div>
                          )}
                          {(['Перед', 'После', 'Вместо', 'ИзменениеИКонтроль'] as InterceptMode[]).map(
                            (mode) => (
                              <div
                                key={`${ext.absPath}:${mode}`}
                                className="onec-ctx-item"
                                onClick={() => {
                                  const method = ctxMenu.enclosingMethod!;
                                  setCtxMenu(null);
                                  onInterceptMethod(method, mode, ext);
                                }}
                              >
                                <span>
                                  &amp;{mode}
                                  {interceptExtensions.length === 1 ? ` (${ext.name})` : ''}
                                </span>
                              </div>
                            )
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                </div>
              </>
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
          </>
          )}
        </div>
      )}
    </div>
  );
};
