import React, { useEffect, useRef } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import { ensureBslLanguageRegistered } from '../bsl/bslLanguage';
import { BslProblem } from '../types';

ensureBslLanguageRegistered();

interface BslEditorPaneProps {
  value: string;
  language?: string;
  themeMode: 'dark' | 'light';
  readOnly: boolean;
  scrollToLine?: number;
  problems?: BslProblem[];
  insertRequest?: { text: string; seq: number } | null;
  onChange: (newValue: string) => void;
  onCursorChange?: (line: number, column: number) => void;
  onSave?: () => void;
  onOpenSyntaxHelp?: (wordAtCursor: string) => void;
  onCtrlClickSymbol?: (symbolName: string, ownerName?: string) => void;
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
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const ctrlLinkDecorationsRef = useRef<string[]>([]);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const onHelpRef = useRef(onOpenSyntaxHelp);
  onHelpRef.current = onOpenSyntaxHelp;
  const onCtrlClickRef = useRef(onCtrlClickSymbol);
  onCtrlClickRef.current = onCtrlClickSymbol;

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
  };

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !insertRequest?.text || readOnly) return;
    const selection = editor.getSelection();
    if (!selection) return;
    editor.executeEdits('syntax-assistant', [
      {
        range: selection,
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
    editor.revealLineInCenter(scrollToLine);
    editor.setPosition({ lineNumber: scrollToLine, column: 1 });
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
    <div ref={containerRef} className="monaco-wrapper">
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
    </div>
  );
};
