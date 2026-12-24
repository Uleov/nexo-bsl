import React, { useEffect, useRef, useState } from 'react';
import { DiffEditor, DiffOnMount } from '@monaco-editor/react';
import type * as monacoEditor from 'monaco-editor';
import { Check, Columns, FileDiff, RotateCcw, Rows } from 'lucide-react';
import { ensureBslLanguageRegistered } from '../bsl/bslLanguage';
import { GitDiffResult } from '../types';

ensureBslLanguageRegistered();

interface DiffViewerPaneProps {
  diff: GitDiffResult;
  themeMode: 'dark' | 'light';
  onRestoreVersion?: (hash: string, relPath: string) => void;
  onAcceptAgentChange?: (filePath: string) => void;
  onRevertAgentChange?: (filePath: string) => void;
}

function detectDiffLang(relPath: string): string {
  const low = relPath.toLowerCase();
  if (low.endsWith('.bsl') || low.endsWith('.os')) return 'bsl';
  if (low.endsWith('.xml')) return 'xml';
  if (low.endsWith('.json')) return 'json';
  if (low.endsWith('.yaml') || low.endsWith('.yml')) return 'yaml';
  if (low.endsWith('.md')) return 'markdown';
  return 'plaintext';
}

export const DiffViewerPane: React.FC<DiffViewerPaneProps> = ({
  diff,
  themeMode,
  onRestoreVersion,
  onAcceptAgentChange,
  onRevertAgentChange,
}) => {
  const [sideBySide, setSideBySide] = useState(true);
  const diffEditorRef = useRef<monacoEditor.editor.IStandaloneDiffEditor | null>(null);
  const lang = detectDiffLang(diff.relPath);

  const handleMount: DiffOnMount = (editor) => {
    diffEditorRef.current = editor;
  };

  useEffect(() => {
    return () => {
      const editor = diffEditorRef.current;
      diffEditorRef.current = null;
      if (!editor) return;
      const model = editor.getModel();
      try {
        editor.setModel(null);
      } catch {
        // already disposed
      }
      try {
        model?.original?.dispose();
      } catch {
        // ignore
      }
      try {
        model?.modified?.dispose();
      } catch {
        // ignore
      }
    };
  }, []);

  return (
    <div className="diff-pane-root">
      <div className="diff-pane-header">
        <FileDiff size={14} className="accent-blue" />
        <span className="diff-label">{diff.originalLabel}</span>
        <span className="muted-inline">→</span>
        <span className="diff-label">{diff.modifiedLabel}</span>
        {diff.agentFilePath && onAcceptAgentChange && (
          <button
            className="agent-diff-btn accept"
            style={{ marginLeft: 'auto' }}
            onClick={() => onAcceptAgentChange(diff.agentFilePath!)}
            title="Принять изменения агента"
          >
            <Check size={12} /> Принять
          </button>
        )}
        {diff.agentFilePath && onRevertAgentChange && (
          <button
            className="agent-diff-btn revert"
            onClick={() => onRevertAgentChange(diff.agentFilePath!)}
            title="Откатить файл к версии до правок агента"
          >
            <RotateCcw size={12} /> Откатить
          </button>
        )}
        {diff.commitHash && onRestoreVersion && (
          <button
            className="btn-primary-xs"
            style={{ marginLeft: 'auto' }}
            onClick={() => onRestoreVersion(diff.commitHash!, diff.relPath)}
            title="Заменить файл в рабочей папке версией из этого коммита"
          >
            <RotateCcw size={11} /> Восстановить эту версию
          </button>
        )}
        <button
          className="tb-btn"
          style={
            (diff.commitHash && onRestoreVersion) || (diff.agentFilePath && onAcceptAgentChange)
              ? undefined
              : { marginLeft: 'auto' }
          }
          onClick={() => setSideBySide((s) => !s)}
          title="Переключить режим отображения Diff"
        >
          {sideBySide ? <Rows size={13} /> : <Columns size={13} />}
          {sideBySide ? 'В одну колонку' : 'Бок о бок'}
        </button>
      </div>
      <div className="diff-editor-stage">
        <DiffEditor
          height="100%"
          width="100%"
          language={lang}
          theme={themeMode === 'dark' ? '1c-dark' : '1c-light'}
          original={diff.original}
          modified={diff.modified}
          keepCurrentOriginalModel={true}
          keepCurrentModifiedModel={true}
          onMount={handleMount}
          options={{
            readOnly: true,
            renderSideBySide: sideBySide,
            fontSize: 13,
            lineHeight: 19,
            fontFamily: "'Cascadia Code', 'JetBrains Mono', 'Consolas', monospace",
            automaticLayout: true,
            scrollBeyondLastLine: false,
          }}
        />
      </div>
    </div>
  );
};
