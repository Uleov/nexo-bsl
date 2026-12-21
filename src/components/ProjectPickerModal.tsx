import React from 'react';
import { Folder, FolderOpen, X } from 'lucide-react';

export interface RecentProjectEntry {
  path: string;
  name: string;
  lastOpenedAt: number;
}

interface ProjectPickerModalProps {
  open: boolean;
  standalone?: boolean;
  hasActiveProject: boolean;
  recentProjects: RecentProjectEntry[];
  autoOpenLast: boolean;
  onToggleAutoOpenLast: (next: boolean) => void;
  onPickFolder: () => void;
  onOpenRecent: (projectPath: string) => void;
  onRemoveRecent: (projectPath: string) => void;
  onClose: () => void;
}

export const ProjectPickerModal: React.FC<ProjectPickerModalProps> = ({
  open,
  standalone = false,
  hasActiveProject,
  recentProjects,
  autoOpenLast,
  onToggleAutoOpenLast,
  onPickFolder,
  onOpenRecent,
  onRemoveRecent,
  onClose,
}) => {
  if (!open) return null;

  const content = (
    <div
      className={standalone ? 'proj-launcher-card' : 'proj-picker-modal'}
      onClick={(e) => e.stopPropagation()}
    >
      {standalone && (
        <div className="proj-launcher-dragbar">
          <span className="proj-launcher-drag-title">Nexo BSL</span>
        </div>
      )}

      <div className="proj-picker-head">
        <div className="proj-picker-head-title">
          <div>
            <div className="proj-picker-title">Выбор проекта</div>
            <div className="proj-picker-sub">
              Откройте папку с XML-выгрузкой конфигурации или расширения 1С
            </div>
          </div>
        </div>
        {!standalone && (
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            title="Закрыть"
          >
            <X size={16} />
          </button>
        )}
      </div>

      <div className="proj-picker-body">
        <button
          type="button"
          className="btn-primary-sm proj-picker-open-btn"
          onClick={onPickFolder}
        >
          <FolderOpen size={15} />
          <span>Открыть папку проекта...</span>
        </button>

        <div className="proj-picker-section-label">Недавние проекты</div>
        {recentProjects.length === 0 ? (
          <div className="proj-picker-empty">
            Список недавних проектов пока пуст. Выберите папку с конфигурацией выше.
          </div>
        ) : (
          <div className="proj-picker-list">
            {recentProjects.map((item) => (
              <div
                key={item.path}
                className="proj-picker-row"
                onClick={() => onOpenRecent(item.path)}
                title={item.path}
              >
                <Folder size={16} className="proj-picker-row-icon" />
                <div className="proj-picker-row-text">
                  <div className="proj-picker-row-name">{item.name}</div>
                  <div className="proj-picker-row-path">{item.path}</div>
                </div>
                <button
                  type="button"
                  className="dbg-mini-btn proj-picker-row-del"
                  title="Убрать из списка"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveRecent(item.path);
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="proj-picker-foot">
        <label className="proj-picker-auto-check">
          <input
            type="checkbox"
            className="dbg-check"
            checked={autoOpenLast}
            onChange={(e) => onToggleAutoOpenLast(e.target.checked)}
          />
          <span>Сразу открывать последний проект при запуске</span>
        </label>
        <div className="proj-picker-foot-btns">
          <button
            type="button"
            className="btn-secondary-sm"
            onClick={onClose}
          >
            {hasActiveProject ? 'Отмена' : 'Открыть без проекта'}
          </button>
        </div>
      </div>
    </div>
  );

  if (standalone) {
    return content;
  }

  return (
    <div className="modal-backdrop proj-picker-backdrop" onClick={onClose}>
      {content}
    </div>
  );
};
