import React, { useState } from 'react';
import { FolderOpen, Save, X } from 'lucide-react';
import { ExtensionListEntry, OneCSettings } from '../types';

interface SettingsModalProps {
  open: boolean;
  settings: OneCSettings;
  extensions?: ExtensionListEntry[];
  onClose: () => void;
  onSave: (next: OneCSettings) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<OneCSettings>(settings);

  React.useEffect(() => {
    if (open) {
      setDraft(settings);
    }
  }, [open, settings]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="settings-head">
          <span>Настройки запуска 1С и отладки</span>
          <button onClick={onClose} className="tab-close">
            <X size={15} />
          </button>
        </div>

        <div className="settings-body">
          <div className="settings-section">Платформа 1С:Предприятие</div>
          <div className="settings-row">
            <label>Путь к 1cv8.exe</label>
            <div className="settings-input-btn">
              <input
                type="text"
                value={draft.platformExePath}
                onChange={(e) => setDraft({ ...draft, platformExePath: e.target.value })}
                placeholder="Например: C:\Program Files\1cv8\8.3.25.1374\bin\1cv8.exe"
              />
              <button
                className="btn-secondary-sm"
                onClick={async () => {
                  const p = await window.ideApi.pickExeFile();
                  if (p) setDraft((d) => ({ ...d, platformExePath: p }));
                }}
              >
                <FolderOpen size={13} /> Обзор...
              </button>
            </div>
          </div>

          <div className="settings-section">Информационная база</div>
          <div className="settings-row">
            <label>Тип подключения</label>
            <select
              value={draft.connectionType}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  connectionType: e.target.value as OneCSettings['connectionType'],
                })
              }
            >
              <option value="file">Файловая информационная база (/F)</option>
              <option value="server">Клиент-серверная база (/S)</option>
              <option value="custom">Произвольная строка подключения (/IBConnectionString)</option>
            </select>
          </div>

          {draft.connectionType === 'file' && (
            <div className="settings-row">
              <label>Папка файловой базы</label>
              <div className="settings-input-btn">
                <input
                  type="text"
                  value={draft.infobasePath}
                  onChange={(e) => setDraft({ ...draft, infobasePath: e.target.value })}
                  placeholder="Укажите папку с 1Cv8.1CD"
                />
                <button
                  className="btn-secondary-sm"
                  onClick={async () => {
                    const p = await window.ideApi.pickInfobaseFolder();
                    if (p) setDraft((d) => ({ ...d, infobasePath: p }));
                  }}
                >
                  <FolderOpen size={13} /> Обзор...
                </button>
              </div>
            </div>
          )}

          {draft.connectionType === 'server' && (
            <div className="settings-two-col">
              <div className="settings-row">
                <label>Сервер 1С</label>
                <input
                  type="text"
                  value={draft.serverName}
                  onChange={(e) => setDraft({ ...draft, serverName: e.target.value })}
                  placeholder="localhost:1541"
                />
              </div>
              <div className="settings-row">
                <label>Имя базы на сервере</label>
                <input
                  type="text"
                  value={draft.refName}
                  onChange={(e) => setDraft({ ...draft, refName: e.target.value })}
                  placeholder="ka_dev"
                />
              </div>
            </div>
          )}

          {draft.connectionType === 'custom' && (
            <div className="settings-row">
              <label>Строка подключения</label>
              <input
                type="text"
                value={draft.customConnString}
                onChange={(e) => setDraft({ ...draft, customConnString: e.target.value })}
                placeholder='File="..."; или Srvr="...";Ref="...";'
              />
            </div>
          )}

          <div className="settings-two-col">
            <div className="settings-row">
              <label>Пользователь (/N)</label>
              <input
                type="text"
                value={draft.userName}
                onChange={(e) => setDraft({ ...draft, userName: e.target.value })}
                placeholder="Администратор"
              />
            </div>
            <div className="settings-row">
              <label>Пароль (/P)</label>
              <input
                type="password"
                value={draft.password}
                onChange={(e) => setDraft({ ...draft, password: e.target.value })}
                placeholder="(если требуется)"
              />
            </div>
          </div>

          <div className="settings-section">Запуск и автозагрузка</div>

          <label className="settings-check">
            <input
              type="checkbox"
              checked={draft.autoBuildCfeOnSave}
              onChange={(e) => setDraft({ ...draft, autoBuildCfeOnSave: e.target.checked })}
            />
            <span>Автоматически загружать в базу и выгружать в .cfe при сохранении файлов расширения</span>
          </label>

          <label className="settings-check">
            <input
              type="checkbox"
              checked={draft.autoLoadToDbBeforeRun}
              onChange={(e) => setDraft({ ...draft, autoLoadToDbBeforeRun: e.target.checked })}
            />
            <span>Загружать XML расширения в базу перед запуском 1С:Предприятие / Отладки</span>
          </label>

          <div className="settings-section">Загрузка конфигурации из файлов (/LoadConfigFromFiles, 1С 8.3 / 8.5.5+)</div>

          <div className="settings-row">
            <label>Режим автозагрузки перед запуском базы</label>
            <select
              value={draft.loadFilesMode ?? 'partial'}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  loadFilesMode: e.target.value as 'full' | 'partial',
                })
              }
            >
              <option value="full">Полная загрузка изменённых расширений</option>
              <option value="partial">Частичная загрузка только изменённых файлов (-listFile)</option>
            </select>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Новое расширение загружается целиком. Для существующего загружаются изменения по сохранениям в IDE и Git. Если список файлов пуст, загружается всё расширение. При ошибке частичной загрузки полная не запускается.
            </span>
          </div>

          <div className="settings-two-col">
            <div className="settings-row">
              <label>Формат файлов (-Format)</label>
              <select
                value={draft.loadFormat ?? ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    loadFormat: e.target.value as '' | 'Hierarchical' | 'Plain',
                  })
                }
              >
                <option value="">По умолчанию</option>
                <option value="Hierarchical">Иерархический (Hierarchical)</option>
                <option value="Plain">Линейный (Plain)</option>
              </select>
            </div>
            <div className="settings-row">
              <label>Потоки загрузки 8.5.5+ (-JobsCount)</label>
              <input
                type="number"
                min={0}
                max={64}
                value={draft.loadJobsCount ?? 0}
                onChange={(e) => setDraft({ ...draft, loadJobsCount: Math.max(0, Number(e.target.value) || 0) })}
                placeholder="0 (авто)"
              />
            </div>
          </div>

          <label className="settings-check">
            <input
              type="checkbox"
              checked={draft.loadUpdateConfigDumpInfo !== false}
              onChange={(e) => setDraft({ ...draft, loadUpdateConfigDumpInfo: e.target.checked })}
            />
            <span>Обновлять ConfigDumpInfo.xml (-updateConfigDumpInfo)</span>
          </label>

          <label className="settings-check">
            <input
              type="checkbox"
              checked={Boolean(draft.loadNoCheck)}
              onChange={(e) => setDraft({ ...draft, loadNoCheck: e.target.checked })}
            />
            <span>Пропускать проверку конфигурации при загрузке (-NoCheck)</span>
          </label>

          <div className="settings-row">
            <label>Дополнительные параметры запуска 1С (опционально)</label>
            <input
              type="text"
              value={draft.extraArgs}
              onChange={(e) => setDraft({ ...draft, extraArgs: e.target.value })}
              placeholder="/DisableStartupMessages"
            />
          </div>

          <div className="settings-section">Отладка 1С (HTTP / dbgs)</div>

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
              {[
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
              ].map((item) => {
                const currentTypes = draft.debugAutoAttachTypes ?? [
                  'Client',
                  'ManagedClient',
                  'WEBClient',
                  'Server',
                  'ServerEmulation',
                  'HTTPService',
                  'WEBService',
                ];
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

          <div className="settings-section">Поиск и сканирование проекта</div>
          <div className="settings-row">
            <label>Исключённые каталоги (через запятую)</label>
            <input
              type="text"
              value={draft.excludedDirs ?? ''}
              onChange={(e) => setDraft({ ...draft, excludedDirs: e.target.value })}
              placeholder="Например: epf, erf, cf или src/epf, src/erf"
            />
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Указанные папки исключаются из дерева проекта, поиска по коду и индексации символов (например, чтобы оставить только расширения в <code>cfe</code>).
            </span>
          </div>
        </div>

        <div className="settings-foot">
          <button className="btn-secondary-sm" onClick={onClose}>
            Отмена
          </button>
          <button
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
