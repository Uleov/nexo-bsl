import React, { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FolderUp,
  GitBranch,
  GitCommit,
  KeyRound,
  Link2,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { AgentFileChange, GitChangedFile, GitStatusResult } from '../types';

type GitShell = 'powershell' | 'cmd' | 'bash';

interface GitPanelProps {
  onEditFile: (file: GitChangedFile) => void;
  rootPath: string | null;
  status: GitStatusResult | null;
  loading: boolean;
  switchingBranch?: boolean;
  remoteBusy?: string | null;
  notice?: { ok: boolean; text: string } | null;
  agentChanges?: AgentFileChange[];
  onRefresh: () => void;
  onInitRepo: () => void;
  onBranch: (name: string, create: boolean) => Promise<boolean>;
  onStageFile: (relPath: string) => void;
  onUnstageFile: (relPath: string) => void;
  onDiscardFile: (file: GitChangedFile) => void;
  onDiscardAll?: () => void;
  onStashPush?: (customName?: string) => Promise<boolean>;
  onStashApply?: (stashRef: string, pop?: boolean) => Promise<void>;
  onStashDrop?: (stashRef: string) => Promise<void>;
  onFetch?: (prune: boolean) => Promise<void>;
  onPull?: (rebase: boolean) => Promise<void>;
  onPush?: (forceMode: 'none' | 'force' | 'force-with-lease') => Promise<void>;
  onSetRemote?: (url: string) => Promise<boolean>;
  onSaveCredentials?: (remoteUrl: string, username: string, password: string) => Promise<{ ok: boolean; message: string }>;
  onEraseCredentials?: (remoteUrl: string) => Promise<{ ok: boolean; message: string }>;
  onOpenConsole?: (shell: GitShell) => void;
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
  switchingBranch = false,
  remoteBusy = null,
  notice,
  agentChanges = [],
  onRefresh,
  onInitRepo,
  onBranch,
  onStageFile,
  onUnstageFile,
  onDiscardFile,
  onDiscardAll,
  onStashPush,
  onStashApply,
  onStashDrop,
  onFetch,
  onPull,
  onPush,
  onSetRemote,
  onSaveCredentials,
  onEraseCredentials,
  onOpenConsole,
  onEditFile,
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
  const [shell, setShell] = useState<GitShell>(() => {
    const saved = localStorage.getItem('git.shell');
    return saved === 'cmd' || saved === 'bash' ? saved : 'powershell';
  });
  const [creating, setCreating] = useState(false);
  const [branchName, setBranchName] = useState('');
  const [commitMsg, setCommitMsg] = useState('');
  const [committing, setCommitting] = useState(false);
  const [localHint, setLocalHint] = useState<string | null>(null);
  const msgInputRef = React.useRef<HTMLInputElement | null>(null);
  const [expandedCommits, setExpandedCommits] = useState<Record<string, { relPath: string; status: string }[]>>({});
  const [loadingCommit, setLoadingCommit] = useState<Record<string, boolean>>({});
  const [stashesOpen, setStashesOpen] = useState(true);
  const [creatingStash, setCreatingStash] = useState(false);
  const [stashNameInput, setStashNameInput] = useState('');
  const [forcePushModalOpen, setForcePushModalOpen] = useState(false);
  const [editingRemote, setEditingRemote] = useState(false);
  const [remoteUrlInput, setRemoteUrlInput] = useState('');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authUrlInput, setAuthUrlInput] = useState('');
  const [authUsername, setAuthUsername] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authShowPass, setAuthShowPass] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const openAuthModal = (prefillUrl?: string) => {
    setAuthUrlInput((prefillUrl ?? remoteUrlInput) || status?.remoteUrl || '');
    setAuthPassword('');
    setAuthShowPass(false);
    setAuthError(null);
    setAuthModalOpen(true);
  };

  const isAuthErrorNotice = Boolean(
    notice &&
      !notice.ok &&
      /authentication failed|could not read username|terminal prompts disabled|invalid username|logon failed|permission.*denied|401|403|авторизац|токен|учётн|доступ/i.test(
        notice.text
      )
  );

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
      <div className="sidebar-header git-panel-header">
        <span className="git-panel-title">
          <GitBranch size={14} /> GIT
        </span>
        <div className="git-head-actions">
          {status?.isRepo && onSetRemote && (
            <button
              type="button"
              className={`git-head-btn ${editingRemote ? 'active' : ''}`}
              onClick={() => {
                setRemoteUrlInput(status.remoteUrl || '');
                setEditingRemote((v) => !v);
              }}
              title={
                status.remoteUrl
                  ? `Удалённый репозиторий (origin): ${status.remoteUrl}`
                  : 'Настроить удалённый репозиторий (origin)'
              }
            >
              <Link2 size={13} strokeWidth={2} />
              <span>Remote</span>
            </button>
          )}
          <button
            type="button"
            className="git-head-btn git-head-btn-icon"
            onClick={onRefresh}
            title="Обновить статус Git"
            aria-label="Обновить статус Git"
          >
            <RefreshCw size={13} strokeWidth={2} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {onOpenConsole && (
        <div className="git-console-bar">
          <select
            aria-label="Консоль Git"
            className="git-console-select"
            value={shell}
            onChange={(e) => {
              setShell(e.target.value as GitShell);
              localStorage.setItem('git.shell', e.target.value);
            }}
          >
            <option value="powershell">PowerShell</option>
            <option value="cmd">CMD</option>
            <option value="bash">Git Bash</option>
          </select>
          <button
            type="button"
            className="git-head-btn git-console-open-btn"
            onClick={() => onOpenConsole(shell)}
            title="Открыть консоль в папке репозитория"
          >
            <Terminal size={13} strokeWidth={2} />
            <span>Консоль</span>
          </button>
        </div>
      )}

      {status?.isRepo && (
        <form className="git-commit-box git-branches" onSubmit={async e => {
          e.preventDefault();
          const name = creating ? branchName.trim() : branchName;
          if (!name || loading || switchingBranch) return;
          setLocalHint(null);
          if (await onBranch(name, creating)) {
            setCreating(false);
            setBranchName('');
          }
        }}>
          <div className="git-branch-row">
            <select aria-label="Локальная ветка" title={status.branch}
              disabled={loading || switchingBranch || creating}
              value={creating ? status.branch : branchName || status.branch}
              onChange={e => setBranchName(e.target.value)}>
              <option value={status.branch}>✓ {status.branch}</option>
              {status.branches?.filter(b => b !== status.branch).map(b => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
            <button type="button" className="btn-secondary-sm" disabled={loading || switchingBranch}
              onClick={() => { setCreating(!creating); setBranchName(''); }}>
              {creating ? 'Отмена' : <><Plus size={12} /> Новая ветка</>}
            </button>
          </div>
          {creating && <input autoFocus aria-label="Имя новой ветки" placeholder="Имя новой ветки"
            value={branchName} disabled={loading || switchingBranch} onChange={e => setBranchName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') { setCreating(false); setBranchName(''); } }} />}
          {(creating || (branchName && branchName !== status.branch)) && (
            <button className="btn-primary-sm" disabled={loading || switchingBranch || !branchName.trim()}>
              {creating ? 'Создать и перейти' : 'Переключиться'}
            </button>
          )}
          {switchingBranch && (
            <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
              <RefreshCw size={11} className="spin" />
              <span>Переключение ветки в фоне...</span>
            </div>
          )}
        </form>
      )}

      {status?.isRepo && (onFetch || onPull || onPush) && (
        <div
          className="git-remote-bar"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 4,
            padding: '6px 8px',
            borderBottom: '1px solid var(--border)',
          }}
        >
          {onFetch && (
            <>
              <button
                type="button"
                className="btn-secondary-sm"
                style={{ justifyContent: 'center', fontSize: 11, padding: '3px 4px', gap: 3 }}
                disabled={Boolean(remoteBusy) || switchingBranch}
                title="Получить изменения с сервера (git fetch --all)"
                onClick={() => void onFetch(false)}
              >
                <Download size={11} /> {remoteBusy === 'fetch' ? '...' : 'Fetch'}
              </button>
              <button
                type="button"
                className="btn-secondary-sm"
                style={{ justifyContent: 'center', fontSize: 11, padding: '3px 4px', gap: 3 }}
                disabled={Boolean(remoteBusy) || switchingBranch}
                title="Fetch с очисткой удалённых веток (git fetch --all --prune)"
                onClick={() => void onFetch(true)}
              >
                <Download size={11} /> {remoteBusy === 'fetch-prune' ? '...' : 'Prune'}
              </button>
            </>
          )}
          {onPull && (
            <>
              <button
                type="button"
                className="btn-secondary-sm"
                style={{ justifyContent: 'center', fontSize: 11, padding: '3px 4px', gap: 3 }}
                disabled={Boolean(remoteBusy) || switchingBranch}
                title="Получить и слить изменения (git pull)"
                onClick={() => void onPull(false)}
              >
                <ArrowDownToLine size={11} /> {remoteBusy === 'pull' ? '...' : 'Pull'}
              </button>
              <button
                type="button"
                className="btn-secondary-sm"
                style={{ justifyContent: 'center', fontSize: 11, padding: '3px 4px', gap: 3 }}
                disabled={Boolean(remoteBusy) || switchingBranch}
                title="Получить изменения с перебазированием (git pull --rebase)"
                onClick={() => void onPull(true)}
              >
                <ArrowDownToLine size={11} /> {remoteBusy === 'pull-rebase' ? '...' : 'Rebase'}
              </button>
            </>
          )}
          {onPush && (
            <>
              <button
                type="button"
                className="btn-secondary-sm"
                style={{ justifyContent: 'center', fontSize: 11, padding: '3px 4px', gap: 3 }}
                disabled={Boolean(remoteBusy) || switchingBranch}
                title="Отправить коммиты на сервер (git push)"
                onClick={() => void onPush('none')}
              >
                <ArrowUpFromLine size={11} /> {remoteBusy === 'push' ? '...' : 'Push'}
              </button>
              <button
                type="button"
                className="btn-secondary-sm"
                style={{ justifyContent: 'center', fontSize: 11, padding: '3px 4px', gap: 3 }}
                disabled={Boolean(remoteBusy) || switchingBranch}
                title="Принудительная отправка (выбор между --force-with-lease и -f)"
                onClick={() => setForcePushModalOpen(true)}
              >
                <ArrowUpFromLine size={11} /> {remoteBusy === 'force-push' ? '...' : 'Force'}
              </button>
            </>
          )}
        </div>
      )}

      {status?.isRepo && editingRemote && onSetRemote && (
        <form
          className="git-commit-box"
          style={{ flexDirection: 'column', gap: 5 }}
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await onSetRemote(remoteUrlInput);
            if (ok) setEditingRemote(false);
          }}
        >
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Адрес удалённого репозитория (origin):
          </div>
          <input
            type="text"
            autoFocus
            value={remoteUrlInput}
            onChange={(e) => setRemoteUrlInput(e.target.value)}
            placeholder="https://github.com/user/repo.git"
            onKeyDown={(e) => {
              if (e.key === 'Escape') setEditingRemote(false);
            }}
          />
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            <button type="submit" className="btn-primary-sm" style={{ flex: 1, justifyContent: 'center', fontSize: 11 }}>
              Сохранить remote
            </button>
            {onSaveCredentials && (
              <button
                type="button"
                className="btn-secondary-sm"
                style={{ fontSize: 11 }}
                title="Ввести логин и токен (PAT) для Windows Credential Manager"
                onClick={() => openAuthModal(remoteUrlInput || status.remoteUrl)}
              >
                <KeyRound size={11} /> Авторизация
              </button>
            )}
            <button
              type="button"
              className="btn-secondary-sm"
              style={{ fontSize: 11 }}
              onClick={() => setEditingRemote(false)}
            >
              Отмена
            </button>
          </div>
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
          {!localHint && notice && !notice.ok && onSetRemote && !status?.hasRemote && (
            <div style={{ marginTop: 5 }}>
              <button
                type="button"
                className="btn-secondary-sm"
                style={{ fontSize: 11, padding: '2px 8px' }}
                onClick={() => {
                  setRemoteUrlInput(status?.remoteUrl || '');
                  setEditingRemote(true);
                }}
              >
                <Link2 size={11} /> Настроить remote (origin)
              </button>
            </div>
          )}
          {!localHint && isAuthErrorNotice && onSaveCredentials && (
            <div style={{ marginTop: 5 }}>
              <button
                type="button"
                className="btn-secondary-sm"
                style={{ fontSize: 11, padding: '2px 8px' }}
                onClick={() => openAuthModal(status?.remoteUrl)}
              >
                <KeyRound size={11} /> Войти / указать токен
              </button>
            </div>
          )}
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
                {f.status !== 'D' && /\.(?:bsl|os|xml|json|txt|md|yml|yaml|ini|css|html|js|ts|csv|sql)$/i.test(f.relPath) &&
                  <button className="git-act-btn" title="Открыть для редактирования"
                    onClick={e => { e.stopPropagation(); onEditFile(f); }}><FileCode2 size={13} /></button>}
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
                {f.status !== 'D' && /\.(?:bsl|os|xml|json|txt|md|yml|yaml|ini|css|html|js|ts|csv|sql)$/i.test(f.relPath) &&
                  <button className="git-act-btn" title="Открыть для редактирования"
                    onClick={e => { e.stopPropagation(); onEditFile(f); }}><FileCode2 size={13} /></button>}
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

        {/* Stashes panel below commits */}
        <div className="git-sec">
          <div
            className="git-sec-head"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, cursor: 'pointer' }}
            onClick={() => setStashesOpen((o) => !o)}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              {stashesOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
              <Archive size={11} />
              STASH ({status?.stashes?.length ?? 0})
            </span>
            {onStashPush && (staged.length > 0 || unstaged.length > 0) && (
              <button
                type="button"
                className="git-act-btn"
                title="Сохранить текущие изменения в Stash"
                onClick={(e) => {
                  e.stopPropagation();
                  setStashesOpen(true);
                  setCreatingStash((v) => !v);
                }}
              >
                <Plus size={11} />
              </button>
            )}
          </div>

          {stashesOpen && creatingStash && onStashPush && (
            <form
              style={{ display: 'flex', flexDirection: 'column', gap: 5, padding: '6px 8px', borderBottom: '1px solid var(--border)' }}
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await onStashPush(stashNameInput);
                if (ok) {
                  setStashNameInput('');
                  setCreatingStash(false);
                }
              }}
            >
              <input
                type="text"
                autoFocus
                value={stashNameInput}
                onChange={(e) => setStashNameInput(e.target.value)}
                placeholder="Имя stash (пусто = ветка + дата/время)"
                style={{ fontSize: 11.5 }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setCreatingStash(false);
                    setStashNameInput('');
                  }
                }}
              />
              <div style={{ display: 'flex', gap: 5 }}>
                <button type="submit" className="btn-primary-sm" style={{ flex: 1, justifyContent: 'center', fontSize: 11 }}>
                  В Stash
                </button>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  style={{ fontSize: 11 }}
                  onClick={() => {
                    setCreatingStash(false);
                    setStashNameInput('');
                  }}
                >
                  Отмена
                </button>
              </div>
            </form>
          )}

          {stashesOpen && (status?.stashes ?? []).length === 0 && (
            <div className="git-empty-note">Нет сохранённых Stash</div>
          )}
          {stashesOpen &&
            (status?.stashes ?? []).map((st) => (
              <div key={st.ref} className="git-commit-item" style={{ padding: '4px 8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span
                    className="git-file-name"
                    style={{ flex: 1, fontSize: 11.5 }}
                    title={`${st.ref}: ${st.message}\n${st.date}`}
                  >
                    {st.message}
                  </span>
                  {onStashApply && (
                    <button
                      type="button"
                      className="git-act-btn"
                      title={`Применить ${st.ref} (git stash apply)`}
                      onClick={() => void onStashApply(st.ref, false)}
                    >
                      <Check size={11} />
                    </button>
                  )}
                  {onStashApply && (
                    <button
                      type="button"
                      className="git-act-btn"
                      title={`Достать и удалить ${st.ref} (git stash pop)`}
                      onClick={() => void onStashApply(st.ref, true)}
                    >
                      <ArchiveRestore size={11} />
                    </button>
                  )}
                  {onStashDrop && (
                    <button
                      type="button"
                      className="git-act-btn"
                      title={`Удалить ${st.ref} (git stash drop)`}
                      onClick={() => void onStashDrop(st.ref)}
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>
                <div className="git-commit-meta">
                  <span>{st.ref}</span>
                  <span>{st.date}</span>
                </div>
              </div>
            ))}
        </div>
      </div>

      {forcePushModalOpen && onPush && (
        <div className="modal-backdrop" onClick={() => setForcePushModalOpen(false)}>
          <div className="settings-modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="settings-head">
              <span>Force Push — выбор режима</span>
            </div>
            <div className="settings-body" style={{ gap: 10 }}>
              <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.45 }}>
                Принудительная отправка перезапишет историю ветки <strong>{status?.branch}</strong> на удалённом сервере. Выберите способ отправки:
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  type="button"
                  className="btn-primary-sm"
                  style={{ justifyContent: 'center', padding: '7px 12px' }}
                  onClick={() => {
                    setForcePushModalOpen(false);
                    void onPush('force-with-lease');
                  }}
                >
                  git push --force-with-lease (безопасный, рекомендуется)
                </button>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  style={{ justifyContent: 'center', padding: '7px 12px' }}
                  onClick={() => {
                    setForcePushModalOpen(false);
                    void onPush('force');
                  }}
                >
                  git push -f (принудительный)
                </button>
              </div>
            </div>
            <div className="settings-foot">
              <button type="button" className="btn-secondary-sm" onClick={() => setForcePushModalOpen(false)}>
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}

      {authModalOpen && onSaveCredentials && (
        <div className="modal-backdrop" onClick={() => !authBusy && setAuthModalOpen(false)}>
          <div className="settings-modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="settings-head">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <KeyRound size={14} /> Авторизация Git (HTTPS)
              </span>
              <button type="button" className="tab-close" onClick={() => !authBusy && setAuthModalOpen(false)}>
                <X size={14} />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (authBusy) return;
                setAuthError(null);
                setAuthBusy(true);
                try {
                  const res = await onSaveCredentials(authUrlInput, authUsername, authPassword);
                  if (res.ok) {
                    setAuthPassword('');
                    setAuthModalOpen(false);
                  } else {
                    setAuthError(res.message);
                  }
                } finally {
                  setAuthBusy(false);
                }
              }}
            >
              <div className="settings-body" style={{ gap: 10 }}>
                <div className="settings-row">
                  <label>HTTPS-адрес репозитория</label>
                  <input
                    type="text"
                    value={authUrlInput}
                    onChange={(e) => setAuthUrlInput(e.target.value)}
                    placeholder="https://github.com/user/repo.git"
                    disabled={authBusy}
                  />
                </div>
                <div className="settings-row">
                  <label>Логин (Username)</label>
                  <input
                    type="text"
                    autoFocus
                    value={authUsername}
                    onChange={(e) => setAuthUsername(e.target.value)}
                    placeholder="Например: Uleov"
                    disabled={authBusy}
                  />
                </div>
                <div className="settings-row">
                  <label>Пароль или токен доступа (PAT)</label>
                  <div className="settings-input-btn">
                    <input
                      type={authShowPass ? 'text' : 'password'}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="ghp_... или пароль корпоративного Git"
                      disabled={authBusy}
                    />
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      onClick={() => setAuthShowPass((v) => !v)}
                      title={authShowPass ? 'Скрыть' : 'Показать'}
                    >
                      {authShowPass ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.4 }}>
                  Учётные данные сохраняются в системном хранилище Windows (Git Credential Manager через{' '}
                  <code>git credential approve</code>) и не записываются в файлы проекта.
                </div>
                {authError && (
                  <div
                    style={{
                      fontSize: 11.5,
                      color: '#b91c1c',
                      background: 'rgba(220, 38, 38, 0.1)',
                      border: '1px solid rgba(220, 38, 38, 0.3)',
                      borderRadius: 6,
                      padding: '6px 9px',
                    }}
                  >
                    {authError}
                  </div>
                )}
              </div>
              <div className="settings-foot" style={{ justifyContent: 'space-between' }}>
                <div>
                  {onEraseCredentials && (
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      disabled={authBusy || !authUrlInput.trim()}
                      onClick={async () => {
                        setAuthError(null);
                        setAuthBusy(true);
                        try {
                          const res = await onEraseCredentials(authUrlInput);
                          if (res.ok) setAuthModalOpen(false);
                          else setAuthError(res.message);
                        } finally {
                          setAuthBusy(false);
                        }
                      }}
                    >
                      Сбросить сохранённые
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    disabled={authBusy}
                    onClick={() => setAuthModalOpen(false)}
                  >
                    Отмена
                  </button>
                  <button
                    type="submit"
                    className="btn-primary-sm"
                    disabled={authBusy || !authUsername.trim() || !authPassword.trim()}
                  >
                    <KeyRound size={12} /> {authBusy ? 'Сохранение...' : 'Сохранить'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
