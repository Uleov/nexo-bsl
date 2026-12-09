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
  extensions = [],
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<OneCSettings>(settings);
  const [customExtMode, setCustomExtMode] = useState(false);

  React.useEffect(() => {
    if (open) {
      setDraft(settings);
      const inList = extensions.some(
        (ex) => ex.name.toLowerCase() === settings.extensionName.trim().toLowerCase()
      );
      setCustomExtMode(extensions.length === 0 || (Boolean(settings.extensionName.trim()) && !inList));
    }
  }, [open, settings, extensions]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="settings-head">
          <span>Настройки запуска 1С, отладки и выгрузки расширения (.cfe)</span>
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

          <div className="settings-section">Расширение и выгрузка в .cfe</div>
          <div className="settings-two-col">
            <div className="settings-row">
              <label>Имя расширения</label>
              {extensions.length > 0 && !customExtMode ? (
                <select
                  value={
                    extensions.find(
                      (ex) => ex.name.toLowerCase() === draft.extensionName.trim().toLowerCase()
                    )?.name || ''
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__custom__') {
                      setCustomExtMode(true);
                      return;
                    }
                    const found = extensions.find((ex) => ex.name === val);
                    if (found) {
                      setDraft((d) => ({
                        ...d,
                        extensionName: found.name,
                        extensionSourcePath: found.xmlPath || d.extensionSourcePath,
                      }));
                    }
                  }}
                >
                  {!draft.extensionName && <option value="">— Выберите расширение —</option>}
                  {extensions.map((ex) => (
                    <option key={ex.id} value={ex.name}>
                      {ex.name}
                      {ex.relPath ? ` (${ex.relPath})` : ex.inDatabase ? ' (в базе)' : ''}
                    </option>
                  ))}
                  <option value="__custom__">Ввести имя вручную...</option>
                </select>
              ) : (
                <div className="settings-input-btn">
                  <input
                    type="text"
                    value={draft.extensionName}
                    onChange={(e) => setDraft({ ...draft, extensionName: e.target.value })}
                    placeholder="МоеРасширение"
                  />
                  {extensions.length > 0 && (
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      onClick={() => setCustomExtMode(false)}
                      title="Выбрать из списка расширений"
                    >
                      Список
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="settings-row">
              <label>Папка исходников (XML)</label>
              <div className="settings-input-btn">
                <input
                  type="text"
                  value={draft.extensionSourcePath}
                  onChange={(e) => setDraft({ ...draft, extensionSourcePath: e.target.value })}
                  placeholder="C:\Projects\MyConfig\ext"
                />
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={async () => {
                    const p = await window.ideApi.pickDirectory('Выберите папку XML-исходников расширения');
                    if (p) setDraft((d) => ({ ...d, extensionSourcePath: p }));
                  }}
                >
                  <FolderOpen size={13} />
                </button>
              </div>
            </div>
          </div>

          <div className="settings-row">
            <label>Выходной файл расширения (.cfe)</label>
            <div className="settings-input-btn">
              <input
                type="text"
                value={draft.cfeOutputPath}
                onChange={(e) => setDraft({ ...draft, cfeOutputPath: e.target.value })}
                placeholder="Куда сохранять собранный .cfe"
              />
              <button
                className="btn-secondary-sm"
                onClick={async () => {
                  const p = await window.ideApi.pickSaveCfeFile(draft.extensionName || 'extension');
                  if (p) setDraft((d) => ({ ...d, cfeOutputPath: p }));
                }}
              >
                <FolderOpen size={13} /> Выбрать...
              </button>
            </div>
          </div>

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

          <div className="settings-row">
            <label>Дополнительные параметры запуска 1С (опционально)</label>
            <input
              type="text"
              value={draft.extraArgs}
              onChange={(e) => setDraft({ ...draft, extraArgs: e.target.value })}
              placeholder="/DisableStartupMessages /DebuggerURL http://localhost:1550"
            />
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
