import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FolderUp,
  GitBranch,
  GitCommit,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Terminal,
} from 'lucide-react';
import { AgentFileChange, GitChangedFile, GitStatusResult } from '../types';

interface GitPanelProps {
  rootPath: string | null;
  status: GitStatusResult | null;
  loading: boolean;
  notice?: { ok: boolean; text: string } | null;
  agentChanges?: AgentFileChange[];
  onRefresh: () => void;
  onInitRepo: () => void;
  onBranch: (name: string, create: boolean) => Promise<boolean>;
  onStageFile: (relPath: string) => void;
  onUnstageFile: (relPath: string) => void;
  onDiscardFile: (file: GitChangedFile) => void;
  onDiscardAll?: () => void;
  onOpenConsole?: () => void;
  onPartialLoadToDb?: () => void;
  onCommit: (message: string, stageAll?: boolean) => Promise<boolean>;
  onOpenWorkingDiff: (file: GitChangedFile) => void;
  onOpenCommitFileDiff: (hash: string, relPath: string) => void;
  onRestoreCommitFile: (hash: string, relPath: string) => void;
  onOpenAgentDiff?: (change: AgentFileChange) => void;
  onOpenAgentFile?: (change: AgentFileChange) => void;
  onAcceptAgentChange?: (filePath: string) => void;
  onRevertAgentChange?: (filePath: string) => void;
  onAcceptAllAgentChanges?: () => void;
  onRevertAllAgentChanges?: () => void;
}

export const GitPanel: React.FC<GitPanelProps> = ({
  rootPath,
  status,
  loading,
  notice,
  agentChanges = [],
  onRefresh,
  onInitRepo,
  onBranch,
  onStageFile,
  onUnstageFile,
  onDiscardFile,
  onDiscardAll,
  onOpenConsole,
  onPartialLoadToDb,
  onCommit,
  onOpenWorkingDiff,
  onOpenCommitFileDiff,
  onRestoreCommitFile,
  onOpenAgentDiff,
  onOpenAgentFile,
  onAcceptAgentChange,
  onRevertAgentChange,
  onAcceptAllAgentChanges,
  onRevertAllAgentChanges,
}) => {
  const [creating, setCreating] = useState(false);
  const [branchName, setBranchName] = useState('');
  const [commitMsg, setCommitMsg] = useState('');
  const [committing, setCommitting] = useState(false);
  const [localHint, setLocalHint] = useState<string | null>(null);
  const msgInputRef = React.useRef<HTMLInputElement | null>(null);
  const [expandedCommits, setExpandedCommits] = useState<Record<string, { relPath: string; status: string }[]>>({});
  const [loadingCommit, setLoadingCommit] = useState<Record<string, boolean>>({});

  if (!rootPath) {
    return (
      <div className="sidebar-column">
        <div className="sidebar-header">
          <span>GIT • ВЕРСИИ</span>
        </div>
        <div className="panel-empty muted">Откройте папку проекта для работы с Git.</div>
      </div>
    );
  }

  const renderAgentChangesSection = () => {
    if (agentChanges.length === 0) return null;
    return (
      <div className="git-sec agent-changes-section">
        <div className="git-sec-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <span>ПРАВКИ НА ДИСКЕ ({agentChanges.length})</span>
          <div style={{ display: 'inline-flex', gap: 3 }}>
            {onAcceptAllAgentChanges && (
              <button
                className="git-act-btn"
                title="Принять все правки"
                onClick={onAcceptAllAgentChanges}
              >
                <Check size={12} />
              </button>
            )}
            {onRevertAllAgentChanges && (
              <button
                className="git-act-btn"
                title="Откатить все правки"
                onClick={onRevertAllAgentChanges}
              >
                <RotateCcw size={12} />
              </button>
            )}
          </div>
        </div>
        {agentChanges.map((ch) => (
          <div
            key={ch.filePath}
            className="git-file-row"
            onClick={() => onOpenAgentDiff?.(ch)}
            title={`${ch.relPath}\nКликните для просмотра Diff`}
          >
            <span className={`git-badge ${ch.isNewFile ? 'st-A' : 'st-M'}`}>
              {ch.isNewFile ? 'A' : 'M'}
            </span>
            <span className="git-file-name">{ch.title}</span>
            <span className="git-file-dir" style={{ display: 'inline-flex', gap: 4 }}>
              {ch.addedCount > 0 && <span className="diff-stat-add">+{ch.addedCount}</span>}
              {ch.deletedCount > 0 && <span className="diff-stat-del">-{ch.deletedCount}</span>}
            </span>
            {onOpenAgentFile && (
              <button
                className="git-act-btn"
                title="Открыть файл"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenAgentFile(ch);
                }}
              >
                <FileCode2 size={12} />
              </button>
            )}
            {onAcceptAgentChange && (
              <button
                className="git-act-btn"
                title="Принять изменения"
                onClick={(e) => {
                  e.stopPropagation();
                  onAcceptAgentChange(ch.filePath);
                }}
              >
                <Check size={12} />
              </button>
            )}
            {onRevertAgentChange && (
              <button
                className="git-act-btn"
                title="Откатить файл к версии до правок"
                onClick={(e) => {
                  e.stopPropagation();
                  onRevertAgentChange(ch.filePath);
                }}
              >
                <RotateCcw size={12} />
              </button>
            )}
          </div>
        ))}
      </div>
    );
  };

  if (status && !status.isRepo) {
    return (
      <div className="sidebar-column">
        <div className="sidebar-header">
          <span>ИЗМЕНЕНИЯ • GIT</span>
          <button className="icon-mini-btn" onClick={onRefresh} title="Обновить">
            <RefreshCw size={12} className={loading ? 'spin' : ''} />
          </button>
        </div>
        <div className="tree-scroll">
          {renderAgentChangesSection()}
          <div className="panel-empty">
            <p>В этой папке ещё не инициализирован Git-репозиторий.</p>
            <button className="btn-primary-sm" onClick={onInitRepo}>
              <GitBranch size={13} /> Инициализировать Git
            </button>
          </div>
        </div>
      </div>
    );
  }

  const staged = (status?.changes ?? []).filter((c) => c.staged);
  const unstaged = (status?.changes ?? []).filter((c) => !c.staged);

  const runCommit = async (stageAll: boolean) => {
    if (committing) return;
    if (!commitMsg.trim()) {
      setLocalHint('Сначала введите сообщение коммита в поле выше (например: «Начальная версия»).');
      msgInputRef.current?.focus();
      return;
    }
    setLocalHint(null);
    setCommitting(true);
    try {
      const ok = await onCommit(commitMsg, stageAll);
      if (ok) setCommitMsg('');
    } finally {
      setCommitting(false);
    }
  };

  const handleCommitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runCommit(false);
  };

  const toggleCommit = async (hash: string) => {
    if (expandedCommits[hash]) {
      setExpandedCommits((p) => {
        const next = { ...p };
        delete next[hash];
        return next;
      });
      return;
    }
    setLoadingCommit((p) => ({ ...p, [hash]: true }));
    try {
      const files = await window.ideApi.gitGetCommitFiles(rootPath, hash);
      setExpandedCommits((p) => ({ ...p, [hash]: files }));
    } finally {
      setLoadingCommit((p) => ({ ...p, [hash]: false }));
    }
  };

  const shortName = (rel: string) => rel.split('/').pop() || rel;
  const dirPart = (rel: string) => {
    const idx = rel.lastIndexOf('/');
    return idx > 0 ? rel.slice(0, idx) : '';
  };

  return (
    <div className="sidebar-column">
      <div className="sidebar-header">
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <GitBranch size={14} /> ВЕТКИ
        </span>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
          {onOpenConsole && (
            <button className="icon-mini-btn" onClick={onOpenConsole} title="Открыть консоль в папке репозитория">
              <Terminal size={12} />
            </button>
          )}
          <button className="icon-mini-btn" onClick={onRefresh} title="Обновить статус Git">
            <RefreshCw size={12} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {status?.isRepo && (
        <form className="git-commit-box git-branches" onSubmit={async e => {
          e.preventDefault();
          const name = creating ? branchName.trim() : branchName;
          if (!name || loading) return;
          setLocalHint(null);
          if (await onBranch(name, creating)) {
            setCreating(false);
            setBranchName('');
          }
        }}>
          <div className="git-branch-row">
            <select aria-label="Локальная ветка" title={status.branch}
              disabled={loading || creating}
              value={creating ? status.branch : branchName || status.branch}
              onChange={e => setBranchName(e.target.value)}>
              <option value={status.branch}>✓ {status.branch}</option>
              {status.branches?.filter(b => b !== status.branch).map(b => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
            <button type="button" className="btn-secondary-sm" disabled={loading}
              onClick={() => { setCreating(!creating); setBranchName(''); }}>
              {creating ? 'Отмена' : <><Plus size={12} /> Новая ветка</>}
            </button>
          </div>
          {creating && <input autoFocus aria-label="Имя новой ветки" placeholder="Имя новой ветки"
            value={branchName} disabled={loading} onChange={e => setBranchName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') { setCreating(false); setBranchName(''); } }} />}
          {(creating || (branchName && branchName !== status.branch)) && (
            <button className="btn-primary-sm" disabled={loading || !branchName.trim()}>
              {creating ? 'Создать и перейти' : 'Переключиться'}
            </button>
          )}
        </form>
      )}

      <form className="git-commit-box" onSubmit={handleCommitSubmit} style={{ flexDirection: 'column', gap: 5 }}>
        <input
          ref={msgInputRef}
          type="text"
          value={commitMsg}
          onChange={(e) => {
            setCommitMsg(e.target.value);
            if (localHint) setLocalHint(null);
          }}
          placeholder="Сообщение коммита..."
        />
        <div style={{ display: 'flex', gap: 5 }}>
          <button
            type="submit"
            className="btn-primary-sm"
            style={{ flex: 1, justifyContent: 'center' }}
            disabled={committing || (staged.length === 0 && unstaged.length === 0)}
            title={staged.length > 0 ? 'Зафиксировать только индексированные файлы' : 'Проиндексировать все и зафиксировать'}
          >
            <Check size={12} /> {committing ? '...' : 'Коммит'}
          </button>
          <button
            type="button"
            className="btn-secondary-sm"
            style={{ flex: 1, justifyContent: 'center', fontSize: 11.5, padding: '4px 8px' }}
            disabled={committing || (staged.length === 0 && unstaged.length === 0)}
            onClick={() => runCommit(true)}
            title="Добавить ВСЕ изменения (включая неиндексированные) и сразу закоммитить"
          >
            <Plus size={12} /> Закоммитить всё
          </button>
        </div>
      </form>

      {(localHint || notice) && (
        <div
          style={{
            padding: '5px 8px',
            fontSize: 11,
            borderBottom: '1px solid var(--border)',
            background: localHint
              ? 'rgba(217, 119, 6, 0.14)'
              : notice?.ok
                ? 'rgba(22, 163, 74, 0.12)'
                : 'rgba(220, 38, 38, 0.12)',
            color: localHint ? '#b45309' : notice?.ok ? '#15803d' : '#b91c1c',
            wordBreak: 'break-word',
          }}
        >
          {localHint || notice?.text}
        </div>
      )}

      <div className="tree-scroll">
        {renderAgentChangesSection()}
        {/* Staged changes */}
        {staged.length > 0 && (
          <div className="git-sec">
            <div className="git-sec-head">ИНДЕКСИРОВАННЫЕ ({staged.length})</div>
            {staged.map((f) => (
              <div
                key={`st_${f.relPath}`}
                className="git-file-row"
                onClick={() => onOpenWorkingDiff(f)}
                title={`${f.relPath} (клик — сравнить версии)`}
              >
                <span className={`git-badge st-${f.status}`}>{f.status}</span>
                <span className="git-file-name">{shortName(f.relPath)}</span>
                <span className="git-file-dir">{dirPart(f.relPath)}</span>
                <button
                  className="git-act-btn"
                  title="Убрать из индекса"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUnstageFile(f.relPath);
                  }}
                >
                  <Minus size={11} />
                </button>
                <button
                  className="git-act-btn"
                  title="Сбросить изменения файла"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDiscardFile(f);
                  }}
                >
                  <RotateCcw size={11} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Unstaged changes */}
        <div className="git-sec">
          <div className="git-sec-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span>ИЗМЕНЕНИЯ ({unstaged.length})</span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              {onPartialLoadToDb && (unstaged.length > 0 || staged.length > 0) && (
                <button
                  className="git-act-btn"
                  title="Частично загрузить изменённые файлы в базу 1С (-listFile)"
                  onClick={onPartialLoadToDb}
                >
                  <FolderUp size={11} />
                </button>
              )}
              {onDiscardAll && (unstaged.length > 0 || staged.length > 0) && (
                <button
                  className="git-act-btn"
                  title="Сбросить все изменения в репозитории"
                  onClick={onDiscardAll}
                >
                  <RotateCcw size={11} />
                </button>
              )}
            </div>
          </div>
          {unstaged.length === 0 && staged.length === 0 && (
            <div className="git-empty-note">Нет изменённых файлов</div>
          )}
          {unstaged.map((f) => (
            <div
              key={`un_${f.relPath}`}
              className="git-file-row"
              onClick={() => onOpenWorkingDiff(f)}
              title={`${f.relPath} (клик — сравнить версии)`}
            >
              <span className={`git-badge st-${f.status}`}>{f.status}</span>
              <span className="git-file-name">{shortName(f.relPath)}</span>
              <span className="git-file-dir">{dirPart(f.relPath)}</span>
              <button
                className="git-act-btn"
                title="Добавить в индекс (Stage)"
                onClick={(e) => {
                  e.stopPropagation();
                  onStageFile(f.relPath);
                }}
              >
                <Plus size={11} />
              </button>
              <button
                className="git-act-btn"
                title="Откатить изменения"
                onClick={(e) => {
                  e.stopPropagation();
                  onDiscardFile(f);
                }}
              >
                <RotateCcw size={11} />
              </button>
            </div>
          ))}
        </div>

        {/* Commit history */}
        <div className="git-sec">
          <div className="git-sec-head">ИСТОРИЯ КОММИТОВ ({status?.commits.length ?? 0})</div>
          {(status?.commits ?? []).length === 0 && (
            <div className="git-empty-note">Коммитов пока нет</div>
          )}
          {(status?.commits ?? []).map((c) => {
            const files = expandedCommits[c.hash];
            const isOpen = Boolean(files);
            return (
              <div key={c.hash} className="git-commit-item">
                <div className="git-commit-row" onClick={() => toggleCommit(c.hash)}>
                  {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  <GitCommit size={12} className="accent-blue" />
                  <span className="git-commit-msg" title={`${c.message}\n${c.author} • ${c.date}`}>
                    {c.message}
                  </span>
                </div>
                <div className="git-commit-meta">
                  <span>{c.shortHash}</span>
                  <span>{c.author}</span>
                  <span>{c.date}</span>
                </div>
                {loadingCommit[c.hash] && <div className="git-empty-note">Загрузка файлов...</div>}
                {isOpen &&
                  files.map((cf) => (
                    <div
                      key={`${c.hash}_${cf.relPath}`}
                      className="git-file-row git-commit-file"
                      onClick={() => onOpenCommitFileDiff(c.hash, cf.relPath)}
                      title={`Сравнить ${cf.relPath} в коммите ${c.shortHash}`}
                    >
                      <span className={`git-badge st-${cf.status}`}>{cf.status}</span>
                      <FileCode2 size={11} className="muted-icon" />
                      <span className="git-file-name">{shortName(cf.relPath)}</span>
                      <span className="git-file-dir">{dirPart(cf.relPath)}</span>
                      <button
                        className="git-act-btn"
                        title={`Восстановить версию файла из коммита ${c.shortHash}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onRestoreCommitFile(c.hash, cf.relPath);
                        }}
                      >
                        <RotateCcw size={11} />
                      </button>
                    </div>
                  ))}
                {isOpen && files.length === 0 && (
                  <div className="git-empty-note">В этом коммите нет изменённых файлов</div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
