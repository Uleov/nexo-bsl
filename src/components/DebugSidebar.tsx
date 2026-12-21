import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  Calculator,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  EyeOff,
  ListChecks,
  Link2,
  Play,
  Plus,
  RefreshCw,
  Settings,
  Square,
  Trash2,
  Unplug,
  X,
} from 'lucide-react';
import {
  DebugBreakOnErrorSettings,
  DebugBreakpoint,
  DebugSessionState,
  DebugStackFrame,
  DebugVariable,
  DebugWatchItem,
} from '../types';
import { DebugVariableTree } from './DebugVariableTree';

interface DebugSidebarProps {
  session: DebugSessionState;
  breakpoints: DebugBreakpoint[];
  localVariables: DebugVariable[];
  localsLoading: boolean;
  watches: DebugWatchItem[];
  onStartDebug: (launchClient: boolean) => void;
  onStopDebug: () => void;
  onOpenSettings: () => void;
  onOpenBreakpointsModal: () => void;
  onOpenEvaluateModal: (initialExpr?: string) => void;
  onToggleBreakOnError: (next: DebugBreakOnErrorSettings) => void;
  onRefreshLocals: () => void;
  onAddWatch: (expr: string) => void;
  onRemoveWatch: (id: string) => void;
  onClearWatches: () => void;
  onRefreshWatches: () => void;
  onSelectStackFrame: (targetId: string, frame: DebugStackFrame) => void;
  onAttachTarget: (targetId: string, attach: boolean) => void;
  onTerminateTarget: (targetId: string) => void;
  onJumpToBreakpoint: (bp: DebugBreakpoint) => void;
  onToggleBreakpointEnabled: (id: string) => void;
  onEditBreakpoint: (bp: DebugBreakpoint) => void;
  onRemoveBreakpoint: (id: string) => void;
  onToggleModuleBreakpoints: (filePath: string, enable: boolean) => void;
  onRemoveModuleBreakpoints: (filePath: string) => void;
  onToggleAllBreakpoints: (enable: boolean) => void;
  onRemoveAllBreakpoints: () => void;
}

function cleanWatchError(err: string): string {
  return err
    .replace(/^\s*\{<[^>]+>\(\d+,\d+\)\}\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const DebugSidebar: React.FC<DebugSidebarProps> = ({
  session,
  breakpoints,
  localVariables,
  localsLoading,
  watches,
  onStartDebug,
  onStopDebug,
  onOpenSettings,
  onOpenBreakpointsModal,
  onOpenEvaluateModal,
  onToggleBreakOnError,
  onRefreshLocals,
  onAddWatch,
  onRemoveWatch,
  onClearWatches,
  onRefreshWatches,
  onSelectStackFrame,
  onAttachTarget,
  onTerminateTarget,
  onJumpToBreakpoint,
  onToggleBreakpointEnabled,
  onEditBreakpoint,
  onRemoveBreakpoint,
  onToggleModuleBreakpoints,
  onRemoveModuleBreakpoints,
  onToggleAllBreakpoints,
  onRemoveAllBreakpoints,
}) => {
  const [secOpen, setSecOpen] = useState({
    conn: true,
    vars: true,
    watch: true,
    stack: true,
    bps: true,
  });
  const [collapsedBpModules, setCollapsedBpModules] = useState<Record<string, boolean>>({});
  const [watchInput, setWatchInput] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const isRunningOrPaused = session.status === 'running' || session.status === 'paused';
  const isPaused = session.status === 'paused';
  const isStarting = session.status === 'starting';

  const groupedBps = useMemo(() => {
    const map = new Map<string, { filePath: string; moduleTitle: string; items: DebugBreakpoint[] }>();
    for (const bp of breakpoints) {
      const key = bp.filePath.toLowerCase();
      let grp = map.get(key);
      if (!grp) {
        grp = { filePath: bp.filePath, moduleTitle: bp.moduleTitle, items: [] };
        map.set(key, grp);
      }
      grp.items.push(bp);
    }
    const list = Array.from(map.values());
    for (const grp of list) {
      grp.items.sort((a, b) => a.line - b.line);
    }
    list.sort((a, b) => a.moduleTitle.localeCompare(b.moduleTitle, 'ru'));
    return list;
  }, [breakpoints]);

  const anyBpEnabled = breakpoints.some((b) => b.enabled);

  const handleCopyUrl = () => {
    if (!session.debuggerUrl) return;
    navigator.clipboard?.writeText(session.debuggerUrl).catch(() => {});
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1400);
  };

  const handleWatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const expr = watchInput.trim();
    if (!expr) return;
    onAddWatch(expr);
    setWatchInput('');
  };

  return (
    <div className="sidebar-column dbg-sidebar">
      <div className="sidebar-header dbg-sidebar-header">
        <span>ОТЛАДКА</span>
        <div className="dbg-header-actions">
          <button
            type="button"
            className="dbg-icon-btn"
            title="Список точек останова (Alt+F9)"
            onClick={onOpenBreakpointsModal}
          >
            <ListChecks size={15} />
          </button>
          <button
            type="button"
            className="dbg-icon-btn"
            title="Вычислить выражение (Shift+F9)"
            onClick={() => onOpenEvaluateModal('')}
          >
            <Calculator size={15} />
          </button>
          <button
            type="button"
            className="dbg-icon-btn"
            title="Настройки отладки и 1С"
            onClick={onOpenSettings}
          >
            <Settings size={15} />
          </button>
        </div>
      </div>

      <div className="tree-scroll dbg-scroll">
        {/* 1. ПОДКЛЮЧЕНИЕ */}
        <div className="dbg-section">
          <div className="dbg-section-head-row">
            <button
              type="button"
              className="dbg-section-head"
              onClick={() => setSecOpen((s) => ({ ...s, conn: !s.conn }))}
            >
              <span className="dbg-section-chev">
                {secOpen.conn ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </span>
              <span className="dbg-section-title">Подключение</span>
            </button>
            <span className={`dbg-status-badge status-${session.status}`}>
              <span className={`dbg-dot ${isPaused ? 'amber' : isRunningOrPaused ? 'green' : 'gray'}`} />
              <span>
                {session.status === 'paused'
                  ? 'Пауза'
                  : session.status === 'running'
                    ? 'Активна'
                    : session.status === 'starting'
                      ? 'Запуск'
                      : session.status === 'error'
                        ? 'Ошибка'
                        : 'Остановлена'}
              </span>
            </span>
          </div>
          {secOpen.conn && (
            <div className="dbg-section-body dbg-conn-box">
              {isRunningOrPaused && session.debuggerUrl ? (
                <div className="dbg-conn-active">
                  <div className="dbg-conn-url-row">
                    <div className="dbg-conn-url-info">
                      <div className="dbg-conn-url-label">Сервер отладки</div>
                      <div className="dbg-conn-url-val" title={session.debuggerUrl}>
                        {session.debuggerUrl}
                      </div>
                    </div>
                    <div className="dbg-conn-actions">
                      <button
                        type="button"
                        className="dbg-icon-btn"
                        title={copiedUrl ? 'Скопировано' : 'Копировать URL'}
                        onClick={handleCopyUrl}
                      >
                        <Copy size={14} />
                      </button>
                      <button
                        type="button"
                        className="dbg-icon-btn danger"
                        title="Завершить отладку (Shift+F5)"
                        onClick={onStopDebug}
                      >
                        <Square size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="dbg-conn-idle">
                  <div className="dbg-conn-btns">
                    <button
                      type="button"
                      className="btn-primary-sm dbg-launch-btn"
                      disabled={isStarting}
                      onClick={() => onStartDebug(true)}
                      title="Запустить сервер отладки и 1С:Предприятие (F5)"
                    >
                      <Play size={12} /> {isStarting ? 'Запуск...' : 'Запустить отладку'}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      disabled={isStarting}
                      onClick={() => onStartDebug(false)}
                      title="Подключиться к серверу отладки без запуска нового окна 1С"
                    >
                      <Link2 size={12} /> Подключиться
                    </button>
                  </div>
                  {session.errorMessage && (
                    <div className="dbg-conn-error">{session.errorMessage}</div>
                  )}
                </div>
              )}

              <label className="dbg-rte-toggle" title="Останавливаться при возникновении необработанных ошибок BSL">
                <input
                  type="checkbox"
                  className="dbg-check"
                  checked={session.breakOnError.stopOnErrors}
                  onChange={(e) =>
                    onToggleBreakOnError({
                      ...session.breakOnError,
                      stopOnErrors: e.target.checked,
                    })
                  }
                />
                <AlertOctagon size={14} className="dbg-rte-icon" />
                <span>Остановка по ошибке</span>
              </label>

              {isPaused && session.lastExceptionText && (
                <div className="dbg-exc-banner">
                  <strong>Исключение 1С:</strong> {session.lastExceptionText}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 2. ПЕРЕМЕННЫЕ */}
        <div className="dbg-section">
          <div className="dbg-section-head-row">
            <button
              type="button"
              className="dbg-section-head"
              onClick={() => setSecOpen((s) => ({ ...s, vars: !s.vars }))}
            >
              <span className="dbg-section-chev">
                {secOpen.vars ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </span>
              <span className="dbg-section-title">Переменные</span>
              {isPaused && localVariables.length > 0 && (
                <span className="dbg-count-pill">{localVariables.length}</span>
              )}
            </button>
            {isPaused && (
              <div className="dbg-section-tools">
                <button
                  type="button"
                  className="dbg-icon-btn"
                  title="Обновить локальные переменные"
                  onClick={onRefreshLocals}
                >
                  <RefreshCw size={14} className={localsLoading ? 'spin' : ''} />
                </button>
              </div>
            )}
          </div>
          {secOpen.vars && (
            <div className="dbg-section-body">
              {!isPaused ? (
                <div className="dbg-section-empty">Доступны после остановки</div>
              ) : localsLoading && localVariables.length === 0 ? (
                <div className="dbg-section-empty">Чтение переменных...</div>
              ) : (
                <DebugVariableTree
                  variables={localVariables}
                  targetId={session.activeTargetId ?? undefined}
                  stackLevel={session.activeFrameLevel}
                  onAddWatch={onAddWatch}
                  onModified={onRefreshLocals}
                  emptyText="Локальных переменных нет"
                />
              )}
            </div>
          )}
        </div>

        {/* 3. ТАБЛО / ВЫРАЖЕНИЯ */}
        <div className="dbg-section">
          <div className="dbg-section-head-row">
            <button
              type="button"
              className="dbg-section-head"
              onClick={() => setSecOpen((s) => ({ ...s, watch: !s.watch }))}
            >
              <span className="dbg-section-chev">
                {secOpen.watch ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </span>
              <span className="dbg-section-title">Табло</span>
              {watches.length > 0 && <span className="dbg-count-pill">{watches.length}</span>}
            </button>
            <div className="dbg-section-tools">
              {isPaused && watches.length > 0 && (
                <button
                  type="button"
                  className="dbg-icon-btn"
                  title="Пересчитать Табло"
                  onClick={onRefreshWatches}
                >
                  <RefreshCw size={14} />
                </button>
              )}
              {watches.length > 0 && (
                <button
                  type="button"
                  className="dbg-icon-btn danger"
                  title="Очистить Табло"
                  onClick={onClearWatches}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>
          {secOpen.watch && (
            <div className="dbg-section-body">
              <form className="dbg-watch-form" onSubmit={handleWatchSubmit}>
                <input
                  type="text"
                  value={watchInput}
                  onChange={(e) => setWatchInput(e.target.value)}
                  placeholder="Выражение BSL (Enter)..."
                />
                <button type="submit" className="dbg-watch-add-btn" title="Добавить выражение">
                  <Plus size={15} />
                </button>
              </form>
              {watches.length === 0 ? (
                <div className="dbg-section-empty">Добавьте выражение или нажмите Shift+F9</div>
              ) : (
                <div className="dbg-watch-list">
                  {watches.map((w) => (
                    <div key={w.id} className="dbg-watch-item">
                      <div className="dbg-watch-item-main">
                        {w.variable ? (
                          <DebugVariableTree
                            variables={[
                              {
                                ...w.variable,
                                name: w.expression,
                                children: w.children && w.children.length > 0 ? w.children : undefined,
                              },
                            ]}
                            targetId={session.activeTargetId ?? undefined}
                            stackLevel={session.activeFrameLevel}
                            onModified={onRefreshWatches}
                          />
                        ) : (
                          (() => {
                            const errText = w.error ? cleanWatchError(w.error) : '';
                            return (
                              <div
                                className="dbg-watch-simple"
                                title={errText ? `${w.expression}: ${errText}` : w.expression}
                              >
                                <span className="dbg-var-name">{w.expression}</span>
                                <span className="dbg-var-sep">=</span>
                                <span className={`dbg-watch-val ${w.error ? 'dbg-val-error' : 'dbg-val-null'}`}>
                                  {w.loading ? '...' : w.error ? errText : isPaused ? '—' : 'Ожидание останова'}
                                </span>
                              </div>
                            );
                          })()
                        )}
                      </div>
                      <button
                        type="button"
                        className="dbg-mini-btn danger dbg-watch-del"
                        title="Удалить из Табло"
                        onClick={() => onRemoveWatch(w.id)}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 4. СТЕК ВЫЗОВОВ И ПРЕДМЕТЫ ОТЛАДКИ */}
        <div className="dbg-section">
          <div className="dbg-section-head-row">
            <button
              type="button"
              className="dbg-section-head"
              onClick={() => setSecOpen((s) => ({ ...s, stack: !s.stack }))}
            >
              <span className="dbg-section-chev">
                {secOpen.stack ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </span>
              <span className="dbg-section-title">Стек вызовов</span>
              {session.targets.length > 0 && (
                <span className="dbg-count-pill">{session.targets.length}</span>
              )}
            </button>
          </div>
          {secOpen.stack && (
            <div className="dbg-section-body">
              {session.targets.length === 0 ? (
                <div className="dbg-section-empty">
                  <div>{isRunningOrPaused ? 'Ожидание подключения клиента 1С...' : 'Нет активных сеансов'}</div>
                  {isRunningOrPaused && session.waitingHint && (
                    <div className="dbg-wait-hint">
                      <div>{session.waitingHint}</div>
                      <button
                        type="button"
                        className="btn-secondary-sm dbg-wait-hint-btn"
                        onClick={() => onStartDebug(true)}
                      >
                        <Play size={12} /> Перезапустить 1С (F5)
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="dbg-targets-list">
                  {session.targets.map((t) => {
                    const isActiveTarget = t.id === session.activeTargetId;
                    return (
                      <div key={t.id} className={`dbg-target-block ${t.state}`}>
                        <div className="dbg-target-head">
                          <span
                            className={`dbg-dot ${t.state === 'stopped' ? 'amber' : 'green'}`}
                            title={t.state === 'stopped' ? 'Остановлен' : 'Выполняется'}
                          />
                          <div className="dbg-target-info">
                            <div className="dbg-target-name" title={`${t.targetTypeLabel} (${t.targetType})`}>
                              {t.targetTypeLabel}
                            </div>
                            <div className="dbg-target-sub">
                              {t.userName ? `${t.userName} · ` : ''}Сеанс {t.seanceNo || '?'}
                              {t.state === 'stopped' ? ' · Пауза' : ''}
                            </div>
                          </div>
                          <div className="dbg-target-btns">
                            <button
                              type="button"
                              className="dbg-mini-btn"
                              title={t.attached ? 'Отключить от отладки' : 'Подключить к отладке'}
                              onClick={() => onAttachTarget(t.id, !t.attached)}
                            >
                              {t.attached ? <Unplug size={14} /> : <Link2 size={14} />}
                            </button>
                            <button
                              type="button"
                              className="dbg-mini-btn danger"
                              title="Завершить предмет отладки"
                              onClick={() => onTerminateTarget(t.id)}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </div>

                        {t.callStack.length > 0 && (
                          <div className="dbg-frames-list">
                            {t.callStack.map((frame) => {
                              const isSelectedFrame =
                                isActiveTarget && session.activeFrameLevel === frame.level;
                              return (
                                <div
                                  key={`${t.id}_${frame.level}`}
                                  className={`dbg-frame-row ${isSelectedFrame ? 'active' : ''}`}
                                  onClick={() => onSelectStackFrame(t.id, frame)}
                                  title={frame.presentation}
                                >
                                  <div className="dbg-frame-method">{frame.methodName}</div>
                                  <div className="dbg-frame-loc">
                                    {frame.moduleName} · стр. {frame.line}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 5. ТОЧКИ ОСТАНОВА */}
        <div className="dbg-section">
          <div className="dbg-section-head-row">
            <button
              type="button"
              className="dbg-section-head"
              onClick={() => setSecOpen((s) => ({ ...s, bps: !s.bps }))}
            >
              <span className="dbg-section-chev">
                {secOpen.bps ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </span>
              <span className="dbg-section-title">Точки останова</span>
              {breakpoints.length > 0 && (
                <span className="dbg-count-pill">{breakpoints.length}</span>
              )}
            </button>
            <div className="dbg-section-tools">
              {breakpoints.length > 0 && (
                <>
                  <button
                    type="button"
                    className="dbg-icon-btn"
                    title={anyBpEnabled ? 'Отключить все точки останова' : 'Включить все точки останова'}
                    onClick={() => onToggleAllBreakpoints(!anyBpEnabled)}
                  >
                    <EyeOff size={14} />
                  </button>
                  <button
                    type="button"
                    className="dbg-icon-btn"
                    title="Список точек останова (Alt+F9)"
                    onClick={onOpenBreakpointsModal}
                  >
                    <ListChecks size={14} />
                  </button>
                  <button
                    type="button"
                    className="dbg-icon-btn danger"
                    title="Удалить все точки останова"
                    onClick={onRemoveAllBreakpoints}
                  >
                    <Trash2 size={14} />
                  </button>
                </>
              )}
            </div>
          </div>
          {secOpen.bps && (
            <div className="dbg-section-body">
              {groupedBps.length === 0 ? (
                <div className="dbg-section-empty">
                  Кликните слева от номера строки или нажмите F9
                </div>
              ) : (
                <div className="dbg-bp-groups">
                  {groupedBps.map((grp) => {
                    const key = grp.filePath.toLowerCase();
                    const isCollapsed = Boolean(collapsedBpModules[key]);
                    const allModEnabled = grp.items.every((b) => b.enabled);
                    return (
                      <div key={key} className="dbg-bp-group">
                        <div className="dbg-bp-group-head">
                          <button
                            type="button"
                            className="dbg-bp-group-toggle"
                            onClick={() =>
                              setCollapsedBpModules((prev) => ({ ...prev, [key]: !prev[key] }))
                            }
                          >
                            <span className="dbg-section-chev">
                              {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                            </span>
                            <span className="dbg-bp-group-title" title={grp.filePath}>
                              {grp.moduleTitle}
                            </span>
                            <span className="dbg-bp-group-count">{grp.items.length}</span>
                          </button>
                          <div className="dbg-bp-group-actions">
                            <input
                              type="checkbox"
                              className="dbg-check"
                              checked={allModEnabled}
                              title={
                                allModEnabled
                                  ? 'Отключить все точки в этом модуле'
                                  : 'Включить все точки в этом модуле'
                              }
                              onChange={(e) => onToggleModuleBreakpoints(grp.filePath, e.target.checked)}
                            />
                            <button
                              type="button"
                              className="dbg-mini-btn danger"
                              title="Удалить все точки в этом модуле"
                              onClick={() => onRemoveModuleBreakpoints(grp.filePath)}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </div>

                        {!isCollapsed && (
                          <div className="dbg-bp-items">
                            {grp.items.map((bp) => {
                              const hasCond = Boolean(bp.condition?.trim() || (bp.hitCount && bp.hitCount > 0));
                              return (
                                <div
                                  key={bp.id}
                                  className={`dbg-bp-row ${bp.enabled ? '' : 'disabled'}`}
                                  onClick={() => onJumpToBreakpoint(bp)}
                                >
                                  <button
                                    type="button"
                                    className="dbg-bp-toggle-btn"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onToggleBreakpointEnabled(bp.id);
                                    }}
                                    title={bp.enabled ? 'Отключить точку' : 'Включить точку'}
                                    aria-label={bp.enabled ? 'Отключить точку' : 'Включить точку'}
                                  >
                                    <span
                                      className={`dbg-bp-dot ${
                                        !bp.enabled ? 'off' : hasCond ? 'cond' : 'on'
                                      }`}
                                    />
                                  </button>
                                  <div className="dbg-bp-row-text">
                                    <div className="dbg-bp-row-top">
                                      <span className="dbg-bp-line">Стр. {bp.line}</span>
                                      {bp.condition?.trim() && (
                                        <span className="dbg-bp-cond-tag" title={`Условие: ${bp.condition}`}>
                                          if: {bp.condition.trim()}
                                        </span>
                                      )}
                                      {bp.hitCount && bp.hitCount > 0 ? (
                                        <span className="dbg-bp-cond-tag">#{bp.hitCount}</span>
                                      ) : null}
                                    </div>
                                    {bp.codePreview && (
                                      <div className="dbg-bp-preview" title={bp.codePreview}>
                                        {bp.codePreview}
                                      </div>
                                    )}
                                  </div>
                                  <div className="dbg-bp-row-actions" onClick={(e) => e.stopPropagation()}>
                                    <button
                                      type="button"
                                      className="dbg-mini-btn"
                                      title="Условие / параметры (Ctrl+F9)"
                                      onClick={() => onEditBreakpoint(bp)}
                                    >
                                      <Edit3 size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      className="dbg-mini-btn danger"
                                      title="Удалить точку останова"
                                      onClick={() => onRemoveBreakpoint(bp.id)}
                                    >
                                      <X size={14} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
