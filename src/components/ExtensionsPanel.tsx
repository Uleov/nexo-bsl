import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Database,
  FileDown,
  FileUp,
  FolderDown,
  FolderOpen,
  FolderUp,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { ExtensionActionKind, ExtensionListEntry, OneCSettings } from '../types';
import { IconConfigRoot } from './MetaIcons';

interface ExtensionsPanelProps {
  projectRoot: string | null;
  settings: OneCSettings;
  extensions: ExtensionListEntry[];
  onRefreshLocal: () => void;
  onLoadFromInfobase: () => void;
  onOpenExtensionInTree: (ext: ExtensionListEntry) => void;
  onSetActiveExtension: (ext: ExtensionListEntry) => void;
  onAddExtensionFolder: () => void;
  onCheckModules: (ext: ExtensionListEntry) => void;
  onRunExtensionAction: (
    ext: ExtensionListEntry,
    action: ExtensionActionKind,
    forcePickDir?: boolean
  ) => void;
}

export const ExtensionsPanel: React.FC<ExtensionsPanelProps> = ({
  projectRoot,
  settings,
  extensions,
  onRefreshLocal,
  onLoadFromInfobase,
  onOpenExtensionInTree,
  onSetActiveExtension,
  onAddExtensionFolder,
  onCheckModules,
  onRunExtensionAction,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(extensions[0]?.id ?? null);
  const [toggleOverrides, setToggleOverrides] = useState<
    Record<string, { active?: boolean; safeMode?: boolean }>
  >({});
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    ext: ExtensionListEntry;
    subOpen: boolean;
  } | null>(null);
  const [cfgToolbarOpen, setCfgToolbarOpen] = useState(false);

  const selectedExt = extensions.find((e) => e.id === selectedId) ?? extensions[0] ?? null;

  useEffect(() => {
    const close = () => {
      setCtxMenu(null);
      setCfgToolbarOpen(false);
    };
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, []);

  return (
    <div className="ext-manager-root">
      {/* Single Clean Action Bar */}
      <div className="ext-modern-actions" onClick={(e) => e.stopPropagation()}>
        <button
          className="ext-btn ext-btn-accent"
          disabled={!selectedExt}
          onClick={() => selectedExt && onRunExtensionAction(selectedExt, 'load-xml')}
          title="Загрузить XML-исходники выбранного расширения в базу 1С"
        >
          <FolderUp size={13} /> Загрузить в базу
        </button>

        <button
          className="ext-btn"
          disabled={!selectedExt || !selectedExt.xmlPath}
          onClick={() => selectedExt && onOpenExtensionInTree(selectedExt)}
          title="Открыть конфигурацию расширения в дереве слева"
        >
          <FolderOpen size={13} /> Открыть в дереве
        </button>

        <div className="ext-tb-dropdown-wrap">
          <button
            className="ext-btn"
            disabled={!selectedExt}
            onClick={() => setCfgToolbarOpen((o) => !o)}
          >
            Конфигурация ▾
          </button>
          {cfgToolbarOpen && selectedExt && (
            <div className="onec-ctx-menu onec-ctx-drop">
              <div
                className="onec-ctx-item"
                onClick={() => {
                  setCfgToolbarOpen(false);
                  onRunExtensionAction(selectedExt, 'load-cfe');
                }}
              >
                <FileUp size={13} color="#3b82f6" /> Загрузить расширение из файла (.cfe)...
              </div>
              <div
                className="onec-ctx-item"
                onClick={() => {
                  setCfgToolbarOpen(false);
                  onRunExtensionAction(selectedExt, selectedExt.xmlPath ? 'load-and-dump-cfe' : 'dump-cfe');
                }}
              >
                <FileDown size={13} /> Выгрузить расширение в файл (.cfe)...
              </div>
              <div className="onec-ctx-sep" />
              <div
                className="onec-ctx-item"
                onClick={() => {
                  setCfgToolbarOpen(false);
                  onRunExtensionAction(selectedExt, 'load-xml', true);
                }}
              >
                <FolderUp size={13} color="#3b82f6" /> Загрузить расширение из файлов (XML)...
              </div>
              <div
                className="onec-ctx-item"
                onClick={() => {
                  setCfgToolbarOpen(false);
                  onRunExtensionAction(selectedExt, 'dump-xml');
                }}
              >
                <FolderDown size={13} /> Выгрузить расширение в файлы (XML)...
              </div>
              <div className="onec-ctx-sep" />
              <div
                className="onec-ctx-item"
                onClick={() => {
                  setCfgToolbarOpen(false);
                  onCheckModules(selectedExt);
                }}
              >
                <CheckCircle2 size={13} color="#16a34a" /> Проверка модулей (BSL)
              </div>
              <div
                className="onec-ctx-item"
                onClick={() => {
                  setCfgToolbarOpen(false);
                  onRunExtensionAction(selectedExt, 'check-config');
                }}
              >
                <ShieldAlert size={13} color="#ca8a04" /> Проверка конфигурации (1cv8)
              </div>
            </div>
          )}
        </div>

        <button
          className="ext-btn ext-btn-danger"
          disabled={!selectedExt}
          onClick={() => selectedExt && onRunExtensionAction(selectedExt, 'delete-ext')}
          title="Удалить расширение из базы"
        >
          <Trash2 size={13} /> Удалить
        </button>

        <div className="ext-modern-header-right" style={{ marginLeft: 'auto' }}>
          <button
            className="ext-btn"
            onClick={onLoadFromInfobase}
            title="Прочитать список расширений из базы, указанной в Настройках 1С"
          >
            <Database size={13} color="#3b82f6" /> Прочитать из базы
          </button>
          <button
            className="ext-btn"
            onClick={onRefreshLocal}
            title="Обновить локальный список расширений"
          >
            <RefreshCw size={13} /> Обновить
          </button>
          <button
            className="ext-btn ext-btn-primary"
            onClick={onAddExtensionFolder}
            title="Добавить папку расширения в список"
          >
            <Plus size={14} /> Добавить
          </button>
        </div>
      </div>

      {/* Modern Clean Table */}
      <div className="ext-grid-wrap">
        <table className="ext-modern-table">
          <thead>
            <tr>
              <th>Имя</th>
              <th style={{ width: 96 }}>Версия</th>
              <th style={{ width: 120 }}>Назначение</th>
              <th style={{ width: 84, textAlign: 'center' }}>Активно</th>
              <th style={{ width: 132, textAlign: 'center' }}>Безопасный режим</th>
              <th style={{ width: 165 }}>Область действия</th>
              <th>Исходники (XML)</th>
            </tr>
          </thead>
          <tbody>
            {extensions.map((ext) => {
              const isSel = selectedExt?.id === ext.id;
              const isCurrentTarget =
                settings.extensionName.trim().toLowerCase() === ext.name.trim().toLowerCase();
              return (
                <tr
                  key={ext.id}
                  className={isSel ? 'selected' : ''}
                  onClick={() => setSelectedId(ext.id)}
                  onDoubleClick={() => {
                    if (ext.xmlPath) onOpenExtensionInTree(ext);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setSelectedId(ext.id);
                    setCfgToolbarOpen(false);
                    setCtxMenu({
                      x: Math.min(e.clientX, window.innerWidth - 480),
                      y: Math.min(e.clientY, window.innerHeight - 320),
                      ext,
                      subOpen: false,
                    });
                  }}
                >
                  <td>
                    <div className="ext-name-cell">
                      <IconConfigRoot isExtension={true} />
                      <span className="ext-name-text">{ext.name}</span>
                      {isCurrentTarget && <span className="ext-active-badge">активно для .cfe</span>}
                      {ext.inDatabase && <span className="ext-db-badge">в базе</span>}
                    </div>
                  </td>
                  <td>
                    {ext.version ? <span className="ext-ver-pill">{ext.version}</span> : <span className="ext-muted">—</span>}
                  </td>
                  <td>
                    <span className="ext-scope-cell">{ext.purpose}</span>
                  </td>
                  <td className="center-cell">
                    {(() => {
                      const isOn = toggleOverrides[ext.id]?.active ?? ext.active;
                      return (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isOn}
                          className={`ext-toggle ${isOn ? 'on' : ''}`}
                          title={isOn ? 'Активно (нажмите, чтобы переключить)' : 'Неактивно (нажмите, чтобы переключить)'}
                          onClick={(e) => {
                            e.stopPropagation();
                            setToggleOverrides((prev) => ({
                              ...prev,
                              [ext.id]: { ...prev[ext.id], active: !isOn },
                            }));
                          }}
                        >
                          <span className="ext-toggle-thumb" />
                        </button>
                      );
                    })()}
                  </td>
                  <td className="center-cell">
                    {(() => {
                      const isOn = toggleOverrides[ext.id]?.safeMode ?? ext.safeMode;
                      return (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isOn}
                          className={`ext-toggle ${isOn ? 'on' : ''}`}
                          title={isOn ? 'Безопасный режим включён' : 'Безопасный режим выключен'}
                          onClick={(e) => {
                            e.stopPropagation();
                            setToggleOverrides((prev) => ({
                              ...prev,
                              [ext.id]: { ...prev[ext.id], safeMode: !isOn },
                            }));
                          }}
                        >
                          <span className="ext-toggle-thumb" />
                        </button>
                      );
                    })()}
                  </td>
                  <td className="ext-scope-cell">{ext.scope}</td>
                  <td>
                    <span className="ext-path-pill">{ext.relPath || ext.xmlPath || '—'}</span>
                  </td>
                </tr>
              );
            })}
            {extensions.length === 0 && (
              <tr>
                <td colSpan={7} className="onec-empty-cell">
                  Расширения не найдены. Нажмите «Добавить» или «Прочитать из базы».
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Subtle Footer with project path */}
      <div className="ext-modern-footer">
        <span>Всего расширений: {extensions.length}</span>
        {projectRoot && (
          <span className="ext-footer-path" title={projectRoot}>
            • {projectRoot}
          </span>
        )}
        <span className="ext-tb-hint">
          ПКМ по строке — выгрузка / загрузка • Двойной клик — открыть в дереве
        </span>
      </div>

      {/* Right-Click Context Menu 1-to-1 like Screenshot 2 */}
      {ctxMenu && (
        <div
          className="onec-ctx-menu"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="onec-ctx-item"
            onClick={() => {
              setCtxMenu(null);
              onAddExtensionFolder();
            }}
          >
            <Plus size={13} color="#16a34a" /> Добавить
          </div>
          <div
            className={`onec-ctx-item ${!ctxMenu.ext.xmlPath ? 'disabled' : ''}`}
            onClick={() => {
              if (!ctxMenu.ext.xmlPath) return;
              setCtxMenu(null);
              onOpenExtensionInTree(ctxMenu.ext);
            }}
          >
            <FolderOpen size={13} color="#2563eb" /> Открыть исходники в дереве
          </div>
          <div
            className="onec-ctx-item"
            onClick={() => {
              const target = ctxMenu.ext;
              setCtxMenu(null);
              onRunExtensionAction(target, 'load-xml');
            }}
          >
            <FolderUp size={13} color="#2563eb" /> Загрузить расширение в базу (из XML)
          </div>
          <div
            className="onec-ctx-item"
            onClick={() => {
              const target = ctxMenu.ext;
              setCtxMenu(null);
              onRunExtensionAction(target, 'delete-ext');
            }}
          >
            <Trash2 size={13} color="#dc2626" /> Удалить
            <span className="onec-ctx-key">Del</span>
          </div>

          <div
            className="onec-ctx-item has-sub"
            onMouseEnter={() => setCtxMenu((m) => (m ? { ...m, subOpen: true } : m))}
            onClick={() => setCtxMenu((m) => (m ? { ...m, subOpen: !m.subOpen } : m))}
          >
            <span style={{ width: 13, display: 'inline-block' }} />
            <span>Конфигурация</span>
            <ChevronRight size={13} style={{ marginLeft: 'auto' }} />

            {ctxMenu.subOpen && (
              <div className="onec-ctx-menu onec-ctx-submenu">
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    const target = ctxMenu.ext;
                    setCtxMenu(null);
                    onRunExtensionAction(target, 'load-cfe');
                  }}
                >
                  <FileUp size={13} color="#2563eb" /> Загрузить расширение из файла (.cfe)...
                </div>
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    const target = ctxMenu.ext;
                    setCtxMenu(null);
                    onRunExtensionAction(target, target.xmlPath ? 'load-and-dump-cfe' : 'dump-cfe');
                  }}
                >
                  <FileDown size={13} /> Выгрузить расширение в файл (.cfe)...
                </div>
                <div className="onec-ctx-sep" />
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    const target = ctxMenu.ext;
                    setCtxMenu(null);
                    onRunExtensionAction(target, 'load-xml', true);
                  }}
                >
                  <FolderUp size={13} color="#2563eb" /> Загрузить расширение из файлов (XML)...
                </div>
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    const target = ctxMenu.ext;
                    setCtxMenu(null);
                    onRunExtensionAction(target, 'dump-xml');
                  }}
                >
                  <FolderDown size={13} /> Выгрузить расширение в файлы (XML)...
                </div>
                <div className="onec-ctx-sep" />
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    const target = ctxMenu.ext;
                    setCtxMenu(null);
                    onCheckModules(target);
                  }}
                >
                  <CheckCircle2 size={13} color="#16a34a" /> Проверка модулей (BSL)
                </div>
                <div
                  className="onec-ctx-item"
                  onClick={() => {
                    const target = ctxMenu.ext;
                    setCtxMenu(null);
                    onRunExtensionAction(target, 'check-config');
                  }}
                >
                  <ShieldAlert size={13} color="#ca8a04" /> Проверка конфигурации (1cv8)
                </div>
              </div>
            )}
          </div>

          <div className="onec-ctx-sep" />
          <div
            className="onec-ctx-item"
            onClick={() => {
              const target = ctxMenu.ext;
              setCtxMenu(null);
              onSetActiveExtension(target);
            }}
          >
            <IconConfigRoot isExtension={true} /> Выбрать для авто-выгрузки (.cfe)
          </div>
          <div
            className="onec-ctx-item"
            onClick={() => {
              setCtxMenu(null);
              onRefreshLocal();
            }}
          >
            <RefreshCw size={13} color="#16a34a" /> Обновить
            <span className="onec-ctx-key">Ctrl+Shift+R</span>
          </div>
        </div>
      )}
    </div>
  );
};
