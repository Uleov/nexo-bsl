import React, { useEffect, useState } from 'react';
import { Save, X } from 'lucide-react';
import { OneCSettings } from '../types';

const DEFAULT_AUTO_ATTACH_TYPES = [
  'Client',
  'ManagedClient',
  'WEBClient',
  'Server',
  'ServerEmulation',
  'HTTPService',
  'WEBService',
];

const AUTO_ATTACH_ITEMS: { key: string; label: string }[] = [
  { key: 'ManagedClient', label: 'Тонкий клиент' },
  { key: 'Client', label: 'Толстый клиент' },
  { key: 'ServerEmulation', label: 'Файловый сервер' },
  { key: 'Server', label: 'Сервер 1С' },
  { key: 'JOB', label: 'Фоновые задания' },
  { key: 'JobFileMode', label: 'Фоновые (файл)' },
  { key: 'HTTPService', label: 'HTTP-сервисы' },
  { key: 'WEBService', label: 'Веб-сервисы' },
  { key: 'WEBClient', label: 'Веб-клиент' },
  { key: 'COMConnector', label: 'Внешнее соединение' },
];

interface DebugSettingsModalProps {
  open: boolean;
  settings: OneCSettings;
  onClose: () => void;
  onSave: (next: OneCSettings) => void;
}

export const DebugSettingsModal: React.FC<DebugSettingsModalProps> = ({
  open,
  settings,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<OneCSettings>(settings);

  useEffect(() => {
    if (open) setDraft(settings);
  }, [open, settings]);

  if (!open) return null;

  const currentTypes = draft.debugAutoAttachTypes ?? DEFAULT_AUTO_ATTACH_TYPES;

  return (
    <div className="modal-backdrop proj-picker-backdrop" onClick={onClose}>
      <div className="settings-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
        <div className="settings-head">
          <h3>Настройки отладки 1С (HTTP / DBGS)</h3>
          <button type="button" className="icon-btn" onClick={onClose} title="Закрыть">
            <X size={16} />
          </button>
        </div>

        <div className="settings-body">
          <div className="settings-row">
            <label>Режим сервера отладки</label>
            <select
              value={draft.debugMode ?? 'auto'}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  debugMode: e.target.value as 'auto' | 'external',
                })
              }
            >
              <option value="auto">Автоматический запуск локального dbgs.exe (рекомендуется)</option>
              <option value="external">Подключение к внешнему серверу отладки (URL)</option>
            </select>
          </div>

          {(draft.debugMode ?? 'auto') === 'external' ? (
            <div className="settings-two-col">
              <div className="settings-row">
                <label>Адрес сервера отладки (URL)</label>
                <input
                  type="text"
                  value={draft.debuggerUrl ?? ''}
                  onChange={(e) => setDraft({ ...draft, debuggerUrl: e.target.value })}
                  placeholder="http://localhost:1550"
                />
              </div>
              <div className="settings-row">
                <label>Пароль сервера отладки (если задан)</label>
                <input
                  type="password"
                  value={draft.debugPassword ?? ''}
                  onChange={(e) => setDraft({ ...draft, debugPassword: e.target.value })}
                  placeholder="(опционально)"
                />
              </div>
            </div>
          ) : (
            <div className="settings-two-col">
              <div className="settings-row">
                <label>Порт dbgs.exe (0 — автовыбор)</label>
                <input
                  type="number"
                  min={0}
                  max={65535}
                  value={draft.debugPort ?? 0}
                  onChange={(e) => setDraft({ ...draft, debugPort: Number(e.target.value) || 0 })}
                  placeholder="0 (свободный порт 15880+)"
                />
              </div>
              <div className="settings-row">
                <label>Алиас базы (infoBaseAlias)</label>
                <input
                  type="text"
                  value={draft.debugInfoBaseAlias ?? ''}
                  onChange={(e) => setDraft({ ...draft, debugInfoBaseAlias: e.target.value })}
                  placeholder="Авто (DefAlias / имя базы)"
                />
              </div>
            </div>
          )}

          {(draft.debugMode ?? 'auto') === 'external' && (
            <div className="settings-row">
              <label>Алиас базы (infoBaseAlias)</label>
              <input
                type="text"
                value={draft.debugInfoBaseAlias ?? ''}
                onChange={(e) => setDraft({ ...draft, debugInfoBaseAlias: e.target.value })}
                placeholder="Авто (DefAlias для файловой / имя базы для серверной)"
              />
            </div>
          )}

          <label className="settings-check">
            <input
              type="checkbox"
              checked={draft.debugUseThinClient !== false}
              onChange={(e) => setDraft({ ...draft, debugUseThinClient: e.target.checked })}
            />
            <span>Запускать тонкий клиент (1cv8c.exe) при старте отладки</span>
          </label>

          <div className="settings-row">
            <label>Автоматическое подключение предметов отладки</label>
            <div className="dbg-settings-targets-grid">
              {AUTO_ATTACH_ITEMS.map((item) => {
                const checked = currentTypes.includes(item.key);
                return (
                  <label key={item.key} className="dbg-settings-target-item">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...new Set([...currentTypes, item.key])]
                          : currentTypes.filter((x) => x !== item.key);
                        setDraft({ ...draft, debugAutoAttachTypes: next });
                      }}
                    />
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        <div className="settings-foot">
          <button type="button" className="btn-secondary-sm" onClick={onClose}>
            Отмена
          </button>
          <button
            type="button"
            className="btn-primary-sm"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
          >
            <Save size={13} /> Сохранить настройки
          </button>
        </div>
      </div>
    </div>
  );
};
