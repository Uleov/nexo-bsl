import React, { useEffect, useMemo, useState } from 'react';
import {
  Bug,
  Check,
  Copy,
  Cpu,
  Database,
  Eye,
  EyeOff,
  FolderOpen,
  FolderSearch,
  GitBranch,
  Globe,
  KeyRound,
  LogOut,
  Moon,
  Palette,
  Play,
  Save,
  Search,
  Sun,
  User,
  X,
} from 'lucide-react';
import {
  ExtensionListEntry,
  GitAccountInfo,
  McpServerStatus,
  McpSettings,
  OneCSettings,
  ProxySettings,
} from '../types';

const DEFAULT_PROXY: ProxySettings = {
  mode: 'system',
  protocol: 'http',
  host: '',
  port: '',
  username: '',
  password: '',
};

const DEFAULT_MCP: McpSettings = {
  enabled: true,
  port: 19450,
  allowWrites: true,
  allowOneCActions: true,
};

const DEBUG_ATTACH_TARGETS = [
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

const DEFAULT_DEBUG_ATTACH_TYPES = [
  'Client',
  'ManagedClient',
  'WEBClient',
  'Server',
  'ServerEmulation',
  'HTTPService',
  'WEBService',
];

export type SettingsSectionId =
  | 'connection'
  | 'launch'
  | 'debug'
  | 'appearance'
  | 'project'
  | 'gitAccount'
  | 'mcp'
  | 'proxy';

export function getAccountInitials(name?: string, login?: string): string {
  const src = (name || login || '').trim();
  if (!src) return '';
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

interface NavItemDef {
  id: SettingsSectionId;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
  keywords: string;
}

interface NavGroupDef {
  title: string;
  items: NavItemDef[];
}

const NAV_GROUPS: NavGroupDef[] = [
  {
    title: '1С:ПРЕДПРИЯТИЕ',
    items: [
      {
        id: 'connection',
        label: 'Платформа и база',
        subtitle: 'Путь к 1cv8.exe, тип подключения к информационной базе и учётные данные.',
        icon: <Database size={15} />,
        keywords:
          'платформа 1cv8.exe база файловая серверная строка подключения ibconnectionstring пользователь пароль логин /f /s /n /p',
      },
      {
        id: 'launch',
        label: 'Запуск и загрузка',
        subtitle: 'Автозагрузка расширений при сохранении и перед запуском, параметры /LoadConfigFromFiles.',
        icon: <Play size={15} />,
        keywords:
          'запуск автозагрузка cfe xml loadconfigfromfiles listfile частичная полная format hierarchical plain jobscount потоки updateconfigdumpinfo nocheck аргументы параметры',
      },
      {
        id: 'debug',
        label: 'Отладка (dbgs)',
        subtitle: 'Сервер отладки 1С, порт или внешний URL, тонкий клиент и предметы автоподключения.',
        icon: <Bug size={15} />,
        keywords:
          'отладка debug dbgs.exe порт url сервер отладки alias infobasealias тонкий клиент 1cv8c.exe предметы автоподключение фоновые http веб',
      },
    ],
  },
  {
    title: 'СРЕДА И ПРОЕКТ',
    items: [
      {
        id: 'appearance',
        label: 'Внешний вид',
        subtitle: 'Цветовая тема интерфейса редактора и информация о текущей версии приложения.',
        icon: <Palette size={15} />,
        keywords: 'внешний вид тема светлая тёмная темная интерфейс версия приложение о программе',
      },
      {
        id: 'project',
        label: 'Проект и поиск',
        subtitle: 'Управление областями сканирования дерева, поиска по коду и индексации символов.',
        icon: <FolderSearch size={15} />,
        keywords: 'проект поиск сканирование исключённые исключенные каталоги папки epf erf cf cfe индексация',
      },
    ],
  },
  {
    title: 'ИНТЕГРАЦИИ И СЕТЬ',
    items: [
      {
        id: 'gitAccount',
        label: 'Git и аккаунт',
        subtitle: 'Профиль автора коммитов (user.name / email) и вход в GitHub, GitLab или корпоративный Git.',
        icon: <GitBranch size={15} />,
        keywords: 'git аккаунт account github gitlab логин email user.name user.email токен pat вход выйти авторизация',
      },
      {
        id: 'mcp',
        label: 'AI и MCP-сервер',
        subtitle: 'Встроенный локальный MCP-сервер для подключения OpenCode, Cursor и Claude Code.',
        icon: <Cpu size={15} />,
        keywords: 'mcp ai агент opencode cursor claude порт localhost sse streamable http конфиг права редактирование',
      },
      {
        id: 'proxy',
        label: 'Сеть и прокси',
        subtitle: 'Настройки прокси-сервера для проверки обновлений и сетевых запросов в корпоративных сетях.',
        icon: <Globe size={15} />,
        keywords: 'сеть прокси proxy http https socks5 хост порт логин пароль обновления соединение',
      },
    ],
  },
];

const ALL_NAV_ITEMS: NavItemDef[] = NAV_GROUPS.flatMap((g) => g.items);

interface SettingsModalProps {
  open: boolean;
  settings: OneCSettings;
  extensions?: ExtensionListEntry[];
  mcpStatus?: McpServerStatus | null;
  initialSection?: 'default' | SettingsSectionId;
  themeMode?: 'dark' | 'light';
  onChangeTheme?: (next: 'dark' | 'light') => void;
  appVersion?: string;
  projectName?: string;
  gitAccount?: GitAccountInfo | null;
  onSaveGitAccount?: (payload: {
    userName?: string;
    userEmail?: string;
    host?: string;
    login?: string;
    token?: string;
  }) => Promise<{ ok: boolean; message: string; account?: GitAccountInfo }>;
  onSignOutGitAccount?: (host: string) => Promise<{ ok: boolean; message: string; account?: GitAccountInfo }>;
  onClose: () => void;
  onSave: (next: OneCSettings) => void;
}

const SwitchToggle: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
}> = ({ checked, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    className={`settings-v2-switch ${checked ? 'is-on' : ''}`}
    onClick={() => onChange(!checked)}
  >
    <span className="settings-v2-switch-thumb" />
  </button>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  mcpStatus,
  initialSection = 'default',
  themeMode = 'light',
  onChangeTheme,
  appVersion,
  projectName,
  gitAccount,
  onSaveGitAccount,
  onSignOutGitAccount,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<OneCSettings>(settings);
  const [activeSection, setActiveSection] = useState<SettingsSectionId>('connection');
  const [searchQuery, setSearchQuery] = useState('');
  const [proxyTesting, setProxyTesting] = useState(false);
  const [proxyTestResult, setProxyTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [mcpTesting, setMcpTesting] = useState(false);
  const [mcpTestResult, setMcpTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [mcpCopied, setMcpCopied] = useState<'config' | 'url' | null>(null);
  const [gitNameInput, setGitNameInput] = useState('');
  const [gitEmailInput, setGitEmailInput] = useState('');
  const [gitHostInput, setGitHostInput] = useState('github.com');
  const [gitLoginInput, setGitLoginInput] = useState('');
  const [gitTokenInput, setGitTokenInput] = useState('');
  const [gitShowToken, setGitShowToken] = useState(false);
  const [gitAccBusy, setGitAccBusy] = useState(false);
  const [gitAccResult, setGitAccResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(settings);
      setSearchQuery('');
      setProxyTestResult(null);
      setMcpTestResult(null);
      setMcpCopied(null);
      setGitAccResult(null);
      setGitTokenInput('');
      setGitShowToken(false);
      setActiveSection(initialSection === 'default' ? 'connection' : initialSection);
    }
  }, [open, settings, initialSection]);

  useEffect(() => {
    if (open && gitAccount) {
      setGitNameInput(gitAccount.userName || '');
      setGitEmailInput(gitAccount.userEmail || '');
      setGitHostInput(gitAccount.host || 'github.com');
      setGitLoginInput(gitAccount.login || '');
    }
  }, [open, gitAccount]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const hasChanges = useMemo(() => {
    try {
      return JSON.stringify(draft) !== JSON.stringify(settings);
    } catch {
      return true;
    }
  }, [draft, settings]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchingSectionIds = useMemo(() => {
    if (!normalizedQuery) return null;
    const matched = new Set<SettingsSectionId>();
    for (const item of ALL_NAV_ITEMS) {
      const hay = `${item.label} ${item.subtitle} ${item.keywords}`.toLowerCase();
      if (hay.includes(normalizedQuery)) {
        matched.add(item.id);
      }
    }
    return matched;
  }, [normalizedQuery]);

  if (!open) return null;

  const proxyDraft: ProxySettings = { ...DEFAULT_PROXY, ...(draft.proxy ?? {}) };
  const updateProxy = (patch: Partial<ProxySettings>) => {
    setProxyTestResult(null);
    setDraft((d) => ({ ...d, proxy: { ...DEFAULT_PROXY, ...(d.proxy ?? {}), ...patch } }));
  };

  const mcpDraft: McpSettings = { ...DEFAULT_MCP, ...(draft.mcp ?? {}) };
  const updateMcp = (patch: Partial<McpSettings>) => {
    setMcpTestResult(null);
    setDraft((d) => ({ ...d, mcp: { ...DEFAULT_MCP, ...(d.mcp ?? {}), ...patch } }));
  };

  const mcpUrl = `http://127.0.0.1:${mcpDraft.port || 19450}/mcp`;
  const mcpConfigJson = JSON.stringify(
    {
      mcpServers: {
        'nexo-bsl': {
          url: mcpUrl,
        },
      },
    },
    null,
    2
  );

  const copyText = (kind: 'config' | 'url', text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setMcpCopied(kind);
      setTimeout(() => setMcpCopied((cur) => (cur === kind ? null : cur)), 2000);
    });
  };

  const currentNav = ALL_NAV_ITEMS.find((i) => i.id === activeSection) ?? ALL_NAV_ITEMS[0];

  const renderConnectionSection = () => (
    <div className="settings-v2-section-body">
      <div className="settings-v2-group-title">Платформа 1С:Предприятие</div>
      <div className="settings-v2-card">
        <div className="settings-v2-card-row is-stacked">
          <div className="settings-v2-row-meta">
            <div className="settings-v2-row-title">Путь к 1cv8.exe</div>
            <div className="settings-v2-row-desc">
              Исполняемый файл толстого клиента/конфигуратора, используемый для запуска, загрузки и отладки.
            </div>
          </div>
          <div className="settings-v2-input-btn">
            <input
              type="text"
              value={draft.platformExePath}
              onChange={(e) => setDraft({ ...draft, platformExePath: e.target.value })}
              placeholder="Например: C:\Program Files\1cv8\8.3.25.1374\bin\1cv8.exe"
            />
            <button
              type="button"
              className="settings-v2-btn"
              onClick={async () => {
                const p = await window.ideApi.pickExeFile();
                if (p) setDraft((d) => ({ ...d, platformExePath: p }));
              }}
            >
              <FolderOpen size={14} /> Обзор...
            </button>
          </div>
        </div>
      </div>

      <div className="settings-v2-group-title">Информационная база</div>
      <div className="settings-v2-card">
        <div className="settings-v2-card-row">
          <div className="settings-v2-row-meta">
            <div className="settings-v2-row-title">Тип подключения</div>
            <div className="settings-v2-row-desc">Способ подключения к базе 1С</div>
          </div>
          <div className="settings-v2-segmented" role="radiogroup" aria-label="Тип подключения">
            {[
              { value: 'file', label: 'Файловая (/F)' },
              { value: 'server', label: 'Серверная (/S)' },
              { value: 'custom', label: 'Строка' },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`settings-v2-seg-btn ${draft.connectionType === opt.value ? 'active' : ''}`}
                onClick={() =>
                  setDraft({
                    ...draft,
                    connectionType: opt.value as OneCSettings['connectionType'],
                  })
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {draft.connectionType === 'file' && (
          <div className="settings-v2-card-row is-stacked">
            <div className="settings-v2-row-meta">
              <div className="settings-v2-row-title">Папка файловой базы</div>
              <div className="settings-v2-row-desc">Каталог, содержащий файл 1Cv8.1CD</div>
            </div>
            <div className="settings-v2-input-btn">
              <input
                type="text"
                value={draft.infobasePath}
                onChange={(e) => setDraft({ ...draft, infobasePath: e.target.value })}
                placeholder="Укажите папку с 1Cv8.1CD"
              />
              <button
                type="button"
                className="settings-v2-btn"
                onClick={async () => {
                  const p = await window.ideApi.pickInfobaseFolder();
                  if (p) setDraft((d) => ({ ...d, infobasePath: p }));
                }}
              >
                <FolderOpen size={14} /> Обзор...
              </button>
            </div>
          </div>
        )}

        {draft.connectionType === 'server' && (
          <div className="settings-v2-card-row is-stacked">
            <div className="settings-v2-two-col">
              <div className="settings-v2-field">
                <label>Сервер 1С</label>
                <input
                  type="text"
                  value={draft.serverName}
                  onChange={(e) => setDraft({ ...draft, serverName: e.target.value })}
                  placeholder="localhost:1541"
                />
              </div>
              <div className="settings-v2-field">
                <label>Имя базы на сервере</label>
                <input
                  type="text"
                  value={draft.refName}
                  onChange={(e) => setDraft({ ...draft, refName: e.target.value })}
                  placeholder="ka_dev"
                />
              </div>
            </div>
          </div>
        )}

        {draft.connectionType === 'custom' && (
          <div className="settings-v2-card-row is-stacked">
            <div className="settings-v2-row-meta">
              <div className="settings-v2-row-title">Строка подключения (/IBConnectionString)</div>
            </div>
            <input
              type="text"
              value={draft.customConnString}
              onChange={(e) => setDraft({ ...draft, customConnString: e.target.value })}
              placeholder='File="..."; или Srvr="...";Ref="...";'
            />
          </div>
        )}

        <div className="settings-v2-card-row is-stacked">
          <div className="settings-v2-two-col">
            <div className="settings-v2-field">
              <label>Пользователь (/N)</label>
              <input
                type="text"
                value={draft.userName}
                onChange={(e) => setDraft({ ...draft, userName: e.target.value })}
                placeholder="Администратор"
              />
            </div>
            <div className="settings-v2-field">
              <label>Пароль (/P)</label>
              <input
                type="password"
                value={draft.password}
                onChange={(e) => setDraft({ ...draft, password: e.target.value })}
                placeholder="(если требуется)"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const renderLaunchSection = () => (
    <div className="settings-v2-section-body">
      <div className="settings-v2-group-title">Автозагрузка расширений</div>
      <div className="settings-v2-card">
        <div className="settings-v2-card-row">
          <div className="settings-v2-row-meta">
            <div className="settings-v2-row-title">Загружать XML перед запуском 1С / Отладки</div>
            <div className="settings-v2-row-desc">
              Перед запуском 1С:Предприятия или отладчика автоматически обновлять изменённые расширения в базе.
            </div>
          </div>
          <SwitchToggle
            checked={draft.autoLoadToDbBeforeRun}
            onChange={(v) => setDraft({ ...draft, autoLoadToDbBeforeRun: v })}
            ariaLabel="Загружать XML расширения в базу перед запуском 1С:Предприятие / Отладки"
          />
        </div>

        <div className="settings-v2-card-row">
          <div className="settings-v2-row-meta">
            <div className="settings-v2-row-title">Автосборка и выгрузка в .cfe при сохранении</div>
            <div className="settings-v2-row-desc">
              Автоматически загружать изменения в базу и пересобирать файл .cfe при каждом сохранении файла расширения.
            </div>
          </div>
          <SwitchToggle
            checked={draft.autoBuildCfeOnSave}
            onChange={(v) => setDraft({ ...draft, autoBuildCfeOnSave: v })}
            ariaLabel="Автоматически загружать в базу и выгружать в .cfe при сохранении файлов расширения"
          />
        </div>
      </div>

      <div className="settings-v2-group-title">Загрузка из файлов (/LoadConfigFromFiles, 1С 8.3 / 8.5.5+)</div>
      <div className="settings-v2-card">
        <div className="settings-v2-card-row">
          <div className="settings-v2-row-meta">
            <div className="settings-v2-row-title">Режим автозагрузки</div>
            <div className="settings-v2-row-desc">
              Частичная (-listFile) загружает только изменённые файлы по сохранениям и Git; новое расширение загружается целиком.
            </div>
          </div>
          <div className="settings-v2-segmented" role="radiogroup" aria-label="Режим автозагрузки">
            <button
              type="button"
              className={`settings-v2-seg-btn ${(draft.loadFilesMode ?? 'partial') === 'partial' ? 'active' : ''}`}
              onClick={() => setDraft({ ...draft, loadFilesMode: 'partial' })}
            >
              Частичная (-listFile)
            </button>
            <button
              type="button"
              className={`settings-v2-seg-btn ${draft.loadFilesMode === 'full' ? 'active' : ''}`}
              onClick={() => setDraft({ ...draft, loadFilesMode: 'full' })}
            >
              Полная
            </button>
          </div>
        </div>

        <div className="settings-v2-card-row is-stacked">
          <div className="settings-v2-two-col">
            <div className="settings-v2-field">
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
            <div className="settings-v2-field">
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
        </div>

        <div className="settings-v2-card-row">
          <div className="settings-v2-row-meta">
            <div className="settings-v2-row-title">Обновлять ConfigDumpInfo.xml</div>
            <div className="settings-v2-row-desc">Передавать ключ -updateConfigDumpInfo при загрузке из файлов.</div>
          </div>
          <SwitchToggle
            checked={draft.loadUpdateConfigDumpInfo !== false}
            onChange={(v) => setDraft({ ...draft, loadUpdateConfigDumpInfo: v })}
            ariaLabel="Обновлять ConfigDumpInfo.xml"
          />
        </div>

        <div className="settings-v2-card-row">
          <div className="settings-v2-row-meta">
            <div className="settings-v2-row-title">Пропускать проверку при загрузке (-NoCheck)</div>
            <div className="settings-v2-row-desc">Ускоряет загрузку, отключая встроенную проверку конфигурации.</div>
          </div>
          <SwitchToggle
            checked={Boolean(draft.loadNoCheck)}
            onChange={(v) => setDraft({ ...draft, loadNoCheck: v })}
            ariaLabel="Пропускать проверку конфигурации при загрузке"
          />
        </div>

        <div className="settings-v2-card-row is-stacked">
          <div className="settings-v2-row-meta">
            <div className="settings-v2-row-title">Дополнительные параметры запуска 1С</div>
            <div className="settings-v2-row-desc">Произвольные ключи командной строки (опционально)</div>
          </div>
          <input
            type="text"
            value={draft.extraArgs}
            onChange={(e) => setDraft({ ...draft, extraArgs: e.target.value })}
            placeholder="/DisableStartupMessages"
          />
        </div>
      </div>
    </div>
  );

  const renderDebugSection = () => {
    const currentTypes = draft.debugAutoAttachTypes ?? DEFAULT_DEBUG_ATTACH_TYPES;
    return (
      <div className="settings-v2-section-body">
        <div className="settings-v2-group-title">Сервер отладки 1С (HTTP / dbgs)</div>
        <div className="settings-v2-card">
          <div className="settings-v2-card-row">
            <div className="settings-v2-row-meta">
              <div className="settings-v2-row-title">Режим сервера отладки</div>
              <div className="settings-v2-row-desc">
                Локальный dbgs.exe запускается автоматически рядом с платформой.
              </div>
            </div>
            <div className="settings-v2-segmented" role="radiogroup" aria-label="Режим сервера отладки">
              <button
                type="button"
                className={`settings-v2-seg-btn ${(draft.debugMode ?? 'auto') === 'auto' ? 'active' : ''}`}
                onClick={() => setDraft({ ...draft, debugMode: 'auto' })}
              >
                Локальный dbgs.exe
              </button>
              <button
                type="button"
                className={`settings-v2-seg-btn ${draft.debugMode === 'external' ? 'active' : ''}`}
                onClick={() => setDraft({ ...draft, debugMode: 'external' })}
              >
                Внешний URL
              </button>
            </div>
          </div>

          {(draft.debugMode ?? 'auto') === 'external' ? (
            <>
              <div className="settings-v2-card-row is-stacked">
                <div className="settings-v2-two-col">
                  <div className="settings-v2-field">
                    <label>Адрес сервера отладки (URL)</label>
                    <input
                      type="text"
                      value={draft.debuggerUrl ?? ''}
                      onChange={(e) => setDraft({ ...draft, debuggerUrl: e.target.value })}
                      placeholder="http://localhost:1550"
                    />
                  </div>
                  <div className="settings-v2-field">
                    <label>Пароль сервера отладки</label>
                    <input
                      type="password"
                      value={draft.debugPassword ?? ''}
                      onChange={(e) => setDraft({ ...draft, debugPassword: e.target.value })}
                      placeholder="(опционально)"
                    />
                  </div>
                </div>
              </div>
              <div className="settings-v2-card-row is-stacked">
                <div className="settings-v2-field">
                  <label>Алиас базы (infoBaseAlias)</label>
                  <input
                    type="text"
                    value={draft.debugInfoBaseAlias ?? ''}
                    onChange={(e) => setDraft({ ...draft, debugInfoBaseAlias: e.target.value })}
                    placeholder="Авто (DefAlias для файловой / имя базы для серверной)"
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="settings-v2-card-row is-stacked">
              <div className="settings-v2-two-col">
                <div className="settings-v2-field">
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
                <div className="settings-v2-field">
                  <label>Алиас базы (infoBaseAlias)</label>
                  <input
                    type="text"
                    value={draft.debugInfoBaseAlias ?? ''}
                    onChange={(e) => setDraft({ ...draft, debugInfoBaseAlias: e.target.value })}
                    placeholder="Авто (DefAlias / имя базы)"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="settings-v2-card-row">
            <div className="settings-v2-row-meta">
              <div className="settings-v2-row-title">Запускать тонкий клиент (1cv8c.exe)</div>
              <div className="settings-v2-row-desc">Использовать тонкий клиент при старте сеанса отладки.</div>
            </div>
            <SwitchToggle
              checked={draft.debugUseThinClient !== false}
              onChange={(v) => setDraft({ ...draft, debugUseThinClient: v })}
              ariaLabel="Запускать тонкий клиент при старте отладки"
            />
          </div>
        </div>

        <div className="settings-v2-group-title">Автоподключение предметов отладки</div>
        <div className="settings-v2-card">
          <div className="settings-v2-card-row is-stacked">
            <div className="settings-v2-targets-grid">
              {DEBUG_ATTACH_TARGETS.map((item) => {
                const checked = currentTypes.includes(item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`settings-v2-target-chip ${checked ? 'is-selected' : ''}`}
                    onClick={() => {
                      const next = checked
                        ? currentTypes.filter((x) => x !== item.key)
                        : [...new Set([...currentTypes, item.key])];
                      setDraft({ ...draft, debugAutoAttachTypes: next });
                    }}
                  >
                    <span className="settings-v2-chip-check">{checked ? <Check size={11} /> : null}</span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderAppearanceSection = () => (
    <div className="settings-v2-section-body">
      <div className="settings-v2-group-title">Тема оформления</div>
      <div className="settings-v2-choice-cards">
        <button
          type="button"
          className={`settings-v2-choice-card ${themeMode === 'light' ? 'active' : ''}`}
          onClick={() => onChangeTheme?.('light')}
        >
          <div className="settings-v2-choice-icon">
            <Sun size={18} />
          </div>
          <div className="settings-v2-choice-title">Светлая тема</div>
          <div className="settings-v2-choice-desc">
            Классическая светлая палитра с высокой контрастностью для дневной работы.
          </div>
        </button>

        <button
          type="button"
          className={`settings-v2-choice-card ${themeMode === 'dark' ? 'active' : ''}`}
          onClick={() => onChangeTheme?.('dark')}
        >
          <div className="settings-v2-choice-icon">
            <Moon size={18} />
          </div>
          <div className="settings-v2-choice-title">Тёмная тема</div>
          <div className="settings-v2-choice-desc">
            Комфортная тёмная палитра для длительной работы с кодом и макетами.
          </div>
        </button>
      </div>

      <div className="settings-v2-group-title">Приложение</div>
      <div className="settings-v2-card">
        <div className="settings-v2-card-row">
          <div className="settings-v2-row-meta">
            <div className="settings-v2-row-title">Версия Nexo BSL</div>
            <div className="settings-v2-row-desc">Установленная сборка редактора</div>
          </div>
          <span className="settings-v2-version-val">{appVersion ? `v${appVersion}` : '—'}</span>
        </div>
        {projectName && (
          <div className="settings-v2-card-row">
            <div className="settings-v2-row-meta">
              <div className="settings-v2-row-title">Текущий проект</div>
              <div className="settings-v2-row-desc">Активная открытая конфигурация</div>
            </div>
            <span className="settings-v2-version-val">{projectName}</span>
          </div>
        )}
      </div>
    </div>
  );

  const renderProjectSection = () => (
    <div className="settings-v2-section-body">
      <div className="settings-v2-group-title">Поиск и индексация</div>
      <div className="settings-v2-card">
        <div className="settings-v2-card-row is-stacked">
          <div className="settings-v2-row-meta">
            <div className="settings-v2-row-title">Исключённые каталоги (через запятую)</div>
            <div className="settings-v2-row-desc">
              Указанные папки исключаются из дерева проекта, поиска по коду и индексации символов (например, чтобы оставить только расширения в <code>cfe</code>).
            </div>
          </div>
          <input
            type="text"
            value={draft.excludedDirs ?? ''}
            onChange={(e) => setDraft({ ...draft, excludedDirs: e.target.value })}
            placeholder="Например: epf, erf, cf или src/epf, src/erf"
          />
        </div>
      </div>
    </div>
  );

  const renderMcpSection = () => (
    <div className="settings-v2-section-body">
      <div className="settings-v2-group-title">Состояние и доступ</div>
      <div className="settings-v2-card">
        <div className="settings-v2-card-row">
          <div className="settings-v2-row-meta">
            <div className="settings-v2-row-title">Встроенный MCP-сервер</div>
            <div className="settings-v2-row-desc">
              Слушает только локальный адрес 127.0.0.1 для безопасной работы AI-агентов с окном IDE.
            </div>
          </div>
          <SwitchToggle
            checked={mcpDraft.enabled}
            onChange={(v) => updateMcp({ enabled: v })}
            ariaLabel="Включить встроенный MCP-сервер"
          />
        </div>

        <div className="settings-v2-card-row is-stacked">
          <div className="settings-v2-two-col">
            <div className="settings-v2-field">
              <label>Порт MCP-сервера</label>
              <input
                type="number"
                min={1024}
                max={65535}
                value={mcpDraft.port}
                onChange={(e) =>
                  updateMcp({ port: Math.max(1024, Math.min(65535, Number(e.target.value) || 19450)) })
                }
                placeholder="19450"
              />
            </div>
            <div className="settings-v2-field">
              <label>Текущее состояние</label>
              <div className="settings-v2-status-pill">
                {mcpStatus?.running ? (
                  <>
                    <span className="status-mcp-dot on" />
                    <span>
                      Запущен ({mcpStatus.url})
                      {mcpStatus.toolCallsCount > 0 ? ` • вызовов: ${mcpStatus.toolCallsCount}` : ''}
                    </span>
                  </>
                ) : mcpStatus?.error ? (
                  <>
                    <span className="status-mcp-dot err" />
                    <span>{mcpStatus.error}</span>
                  </>
                ) : (
                  <>
                    <span className="status-mcp-dot" />
                    <span>Остановлен</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="settings-v2-card-row">
          <div className="settings-v2-row-meta">
            <div className="settings-v2-row-title">Редактирование файлов, форм и метаданных</div>
            <div className="settings-v2-row-desc">Разрешить AI-агенту вносить изменения в проект.</div>
          </div>
          <SwitchToggle
            checked={mcpDraft.allowWrites}
            onChange={(v) => updateMcp({ allowWrites: v })}
            ariaLabel="Разрешить агенту редактировать файлы, управляемые формы и метаданные"
          />
        </div>

        <div className="settings-v2-card-row">
          <div className="settings-v2-row-meta">
            <div className="settings-v2-row-title">Операции с 1С</div>
            <div className="settings-v2-row-desc">
              Разрешить агенту проверку конфигурации, загрузку расширений и запуск 1С.
            </div>
          </div>
          <SwitchToggle
            checked={mcpDraft.allowOneCActions}
            onChange={(v) => updateMcp({ allowOneCActions: v })}
            ariaLabel="Разрешить агенту операции с 1С"
          />
        </div>
      </div>

      <div className="settings-v2-group-title">Подключение AI-агента</div>
      <div className="settings-v2-card">
        <div className="settings-v2-card-row is-stacked">
          <div className="settings-v2-row-meta">
            <div className="settings-v2-row-title">Конфигурация Streamable HTTP MCP</div>
            <div className="settings-v2-row-desc">
              Поддерживаются Streamable HTTP (<code>{mcpUrl}</code>) и legacy SSE (
              <code>http://127.0.0.1:{mcpDraft.port || 19450}/sse</code>).
            </div>
          </div>
          <pre className="mcp-config-box">{mcpConfigJson}</pre>
          <div className="settings-v2-actions-row">
            <button type="button" className="settings-v2-btn" onClick={() => copyText('config', mcpConfigJson)}>
              {mcpCopied === 'config' ? <Check size={13} /> : <Copy size={13} />}
              {mcpCopied === 'config' ? 'Конфиг скопирован' : 'Скопировать конфиг MCP'}
            </button>
            <button type="button" className="settings-v2-btn" onClick={() => copyText('url', mcpUrl)}>
              {mcpCopied === 'url' ? <Check size={13} /> : <Copy size={13} />}
              {mcpCopied === 'url' ? 'URL скопирован' : 'Скопировать URL'}
            </button>
            <button
              type="button"
              className="settings-v2-btn"
              disabled={mcpTesting}
              onClick={async () => {
                setMcpTesting(true);
                setMcpTestResult(null);
                try {
                  const res = await window.ideApi.mcpTestServer();
                  setMcpTestResult(res);
                } catch (err) {
                  setMcpTestResult({ ok: false, message: String(err) });
                } finally {
                  setMcpTesting(false);
                }
              }}
            >
              <Cpu size={13} /> {mcpTesting ? 'Проверка...' : 'Проверить MCP'}
            </button>
          </div>
          {mcpTestResult && (
            <div className={`settings-v2-test-result ${mcpTestResult.ok ? 'is-ok' : 'is-err'}`}>
              {mcpTestResult.message}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderProxySection = () => (
    <div className="settings-v2-section-body">
      <div className="settings-v2-group-title">Прокси-сервер</div>
      <div className="settings-v2-card">
        <div className="settings-v2-card-row">
          <div className="settings-v2-row-meta">
            <div className="settings-v2-row-title">Режим прокси</div>
            <div className="settings-v2-row-desc">
              Используется для проверки и скачивания обновлений Nexo BSL в корпоративных сетях.
            </div>
          </div>
          <div className="settings-v2-segmented" role="radiogroup" aria-label="Режим прокси">
            {[
              { value: 'system', label: 'Системный' },
              { value: 'manual', label: 'Вручную' },
              { value: 'none', label: 'Без прокси' },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`settings-v2-seg-btn ${proxyDraft.mode === opt.value ? 'active' : ''}`}
                onClick={() => updateProxy({ mode: opt.value as ProxySettings['mode'] })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {proxyDraft.mode === 'manual' && (
          <>
            <div className="settings-v2-card-row is-stacked">
              <div className="settings-v2-two-col">
                <div className="settings-v2-field">
                  <label>Протокол</label>
                  <select
                    aria-label="Протокол прокси"
                    value={proxyDraft.protocol}
                    onChange={(e) => updateProxy({ protocol: e.target.value as ProxySettings['protocol'] })}
                  >
                    <option value="http">HTTP</option>
                    <option value="https">HTTPS</option>
                    <option value="socks5">SOCKS5</option>
                  </select>
                </div>
                <div className="settings-v2-field">
                  <label>Порт</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={proxyDraft.port}
                    onChange={(e) => updateProxy({ port: e.target.value.replace(/[^0-9]/g, '') })}
                    placeholder="8080"
                  />
                </div>
              </div>
            </div>

            <div className="settings-v2-card-row is-stacked">
              <div className="settings-v2-field">
                <label>Адрес прокси-сервера (хост)</label>
                <input
                  type="text"
                  value={proxyDraft.host}
                  onChange={(e) => updateProxy({ host: e.target.value })}
                  placeholder="proxy.company.local или 10.0.0.1"
                />
              </div>
            </div>

            <div className="settings-v2-card-row is-stacked">
              <div className="settings-v2-two-col">
                <div className="settings-v2-field">
                  <label>Логин (если требуется)</label>
                  <input
                    type="text"
                    value={proxyDraft.username}
                    onChange={(e) => updateProxy({ username: e.target.value })}
                    placeholder="(опционально)"
                  />
                </div>
                <div className="settings-v2-field">
                  <label>Пароль (если требуется)</label>
                  <input
                    type="password"
                    value={proxyDraft.password}
                    onChange={(e) => updateProxy({ password: e.target.value })}
                    placeholder="(опционально)"
                  />
                </div>
              </div>
            </div>
          </>
        )}

        <div className="settings-v2-card-row is-stacked">
          <div className="settings-v2-actions-row">
            <button
              type="button"
              className="settings-v2-btn"
              disabled={proxyTesting}
              onClick={async () => {
                setProxyTesting(true);
                setProxyTestResult(null);
                try {
                  const res = await window.ideApi.testProxyConnection(proxyDraft);
                  setProxyTestResult(res);
                } catch (err) {
                  setProxyTestResult({ ok: false, message: String(err) });
                } finally {
                  setProxyTesting(false);
                }
              }}
            >
              <Globe size={13} /> {proxyTesting ? 'Проверка...' : 'Проверить соединение'}
            </button>
          </div>
          {proxyTestResult && (
            <div className={`settings-v2-test-result ${proxyTestResult.ok ? 'is-ok' : 'is-err'}`}>
              {proxyTestResult.message}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderGitAccountSection = () => {
    const initials = getAccountInitials(gitAccount?.userName, gitAccount?.login);
    const displayName = gitAccount?.userName || gitAccount?.login || 'Аккаунт Git не настроен';
    const displaySub =
      gitAccount?.userEmail ||
      (gitAccount?.authenticated ? `${gitAccount.login}@${gitAccount.host}` : 'Укажите профиль автора и токен для входа');

    return (
      <div className="settings-v2-section-body">
        <div className="settings-v2-card">
          <div className="settings-v2-account-hero">
            <div
              className={`settings-v2-account-avatar ${
                gitAccount?.avatarUrl ? 'has-img' : gitAccount?.authenticated ? 'is-auth' : ''
              }`}
            >
              {gitAccount?.avatarUrl ? (
                <img src={gitAccount.avatarUrl} alt={displayName} />
              ) : initials ? (
                <span>{initials}</span>
              ) : (
                <User size={20} />
              )}
            </div>
            <div className="settings-v2-account-hero-info">
              <div className="settings-v2-account-hero-name">{displayName}</div>
              <div className="settings-v2-account-hero-sub">{displaySub}</div>
            </div>
            <div className={`settings-v2-account-pill ${gitAccount?.authenticated ? 'is-auth' : ''}`}>
              <span className={`status-mcp-dot ${gitAccount?.authenticated ? 'on' : ''}`} />
              <span>
                {gitAccount?.authenticated
                  ? `Вход выполнен (${gitAccount.host})`
                  : 'Не авторизован'}
              </span>
            </div>
          </div>
        </div>

        <div className="settings-v2-group-title">Профиль автора коммитов (git config --global)</div>
        <div className="settings-v2-card">
          <div className="settings-v2-card-row is-stacked">
            <div className="settings-v2-two-col">
              <div className="settings-v2-field">
                <label>Имя автора (user.name)</label>
                <input
                  type="text"
                  value={gitNameInput}
                  onChange={(e) => setGitNameInput(e.target.value)}
                  placeholder="Например: Артур Иванов или Uleov"
                  disabled={gitAccBusy}
                />
              </div>
              <div className="settings-v2-field">
                <label>Email (user.email)</label>
                <input
                  type="text"
                  value={gitEmailInput}
                  onChange={(e) => setGitEmailInput(e.target.value)}
                  placeholder="user@example.com"
                  disabled={gitAccBusy}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="settings-v2-group-title">Авторизация (HTTPS / Windows Credential Manager)</div>
        <div className="settings-v2-card">
          <div className="settings-v2-card-row is-stacked">
            <div className="settings-v2-two-col">
              <div className="settings-v2-field">
                <label>Хост Git-сервера</label>
                <input
                  type="text"
                  value={gitHostInput}
                  onChange={(e) => setGitHostInput(e.target.value)}
                  placeholder="github.com"
                  disabled={gitAccBusy}
                />
              </div>
              <div className="settings-v2-field">
                <label>Логин (Username)</label>
                <input
                  type="text"
                  value={gitLoginInput}
                  onChange={(e) => setGitLoginInput(e.target.value)}
                  placeholder="Uleov"
                  disabled={gitAccBusy}
                />
              </div>
            </div>
          </div>

          <div className="settings-v2-card-row is-stacked">
            <div className="settings-v2-row-meta">
              <div className="settings-v2-row-title">Токен доступа (PAT) или пароль</div>
              <div className="settings-v2-row-desc">
                Оставьте пустым, чтобы обновить только имя и email. Токен сохраняется в системный Windows Credential Manager.
              </div>
            </div>
            <div className="settings-v2-input-btn">
              <input
                type={gitShowToken ? 'text' : 'password'}
                value={gitTokenInput}
                onChange={(e) => setGitTokenInput(e.target.value)}
                placeholder={gitAccount?.authenticated ? '•••••••• (введите новый для замены)' : 'ghp_... или пароль'}
                disabled={gitAccBusy}
              />
              <button
                type="button"
                className="settings-v2-btn"
                onClick={() => setGitShowToken((v) => !v)}
                title={gitShowToken ? 'Скрыть' : 'Показать'}
              >
                {gitShowToken ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>

          <div className="settings-v2-card-row is-stacked">
            <div className="settings-v2-actions-row">
              {onSaveGitAccount && (
                <button
                  type="button"
                  className="btn-primary-sm settings-v2-save-btn"
                  disabled={gitAccBusy}
                  onClick={async () => {
                    setGitAccBusy(true);
                    setGitAccResult(null);
                    try {
                      const res = await onSaveGitAccount({
                        userName: gitNameInput,
                        userEmail: gitEmailInput,
                        host: gitHostInput,
                        login: gitLoginInput,
                        token: gitTokenInput || undefined,
                      });
                      setGitAccResult({ ok: res.ok, message: res.message });
                      if (res.ok) setGitTokenInput('');
                    } finally {
                      setGitAccBusy(false);
                    }
                  }}
                >
                  <KeyRound size={13} />{' '}
                  {gitAccBusy
                    ? 'Сохранение...'
                    : gitTokenInput.trim()
                      ? 'Войти и сохранить'
                      : 'Сохранить профиль'}
                </button>
              )}
              {onSignOutGitAccount && gitAccount?.authenticated && (
                <button
                  type="button"
                  className="settings-v2-btn"
                  disabled={gitAccBusy}
                  onClick={async () => {
                    setGitAccBusy(true);
                    setGitAccResult(null);
                    try {
                      const res = await onSignOutGitAccount(gitHostInput || gitAccount.host);
                      setGitAccResult({ ok: res.ok, message: res.message });
                    } finally {
                      setGitAccBusy(false);
                    }
                  }}
                >
                  <LogOut size={13} /> Выйти ({gitHostInput || gitAccount.host})
                </button>
              )}
            </div>
            {gitAccResult && (
              <div className={`settings-v2-test-result ${gitAccResult.ok ? 'is-ok' : 'is-err'}`}>
                {gitAccResult.message}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderSectionById = (id: SettingsSectionId) => {
    switch (id) {
      case 'connection':
        return renderConnectionSection();
      case 'launch':
        return renderLaunchSection();
      case 'debug':
        return renderDebugSection();
      case 'appearance':
        return renderAppearanceSection();
      case 'project':
        return renderProjectSection();
      case 'gitAccount':
        return renderGitAccountSection();
      case 'mcp':
        return renderMcpSection();
      case 'proxy':
        return renderProxySection();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="settings-v2-modal" onClick={(e) => e.stopPropagation()}>
        <aside className="settings-v2-sidebar">
          <div className="settings-v2-search-wrap">
            <Search size={14} className="settings-v2-search-icon" />
            <input
              type="text"
              className="settings-v2-search-input"
              placeholder="Поиск по настройкам"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="settings-v2-search-clear"
                onClick={() => setSearchQuery('')}
                title="Очистить поиск"
              >
                <X size={12} />
              </button>
            )}
          </div>

          <nav className="settings-v2-nav" aria-label="Разделы настроек">
            {NAV_GROUPS.map((group) => {
              const visibleItems = matchingSectionIds
                ? group.items.filter((i) => matchingSectionIds.has(i.id))
                : group.items;
              if (visibleItems.length === 0) return null;
              return (
                <div key={group.title} className="settings-v2-nav-group">
                  <div className="settings-v2-nav-group-title">{group.title}</div>
                  {visibleItems.map((item) => {
                    const isActive = !matchingSectionIds && activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`settings-v2-nav-item ${isActive ? 'active' : ''}`}
                        onClick={() => {
                          setActiveSection(item.id);
                          if (searchQuery) setSearchQuery('');
                        }}
                      >
                        <span className="settings-v2-nav-icon">{item.icon}</span>
                        <span className="settings-v2-nav-label">{item.label}</span>
                        {item.id === 'mcp' && (
                          <span
                            className={`status-mcp-dot ${
                              mcpStatus?.running ? 'on' : mcpStatus?.error ? 'err' : ''
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>

          <button
            type="button"
            className={`settings-v2-sidebar-foot ${activeSection === 'gitAccount' && !matchingSectionIds ? 'active' : ''}`}
            onClick={() => {
              setActiveSection('gitAccount');
              if (searchQuery) setSearchQuery('');
            }}
            title="Настройки аккаунта Git"
          >
            <div className="settings-v2-badge-wrap">
              <div
                className={`settings-v2-app-badge ${
                  gitAccount?.avatarUrl ? 'has-img' : gitAccount?.authenticated ? 'is-auth' : ''
                }`}
              >
                {gitAccount?.avatarUrl ? (
                  <img src={gitAccount.avatarUrl} alt="" />
                ) : getAccountInitials(gitAccount?.userName, gitAccount?.login) ? (
                  <span>{getAccountInitials(gitAccount?.userName, gitAccount?.login)}</span>
                ) : (
                  <User size={14} />
                )}
              </div>
              {gitAccount?.authenticated && <span className="settings-v2-badge-dot" />}
            </div>
            <div className="settings-v2-app-meta">
              <div className="settings-v2-app-name">
                {gitAccount?.userName || gitAccount?.login || 'Войти в Git'}
              </div>
              <div className="settings-v2-app-ver">
                {gitAccount?.userEmail ||
                  (gitAccount?.authenticated ? gitAccount.host : appVersion ? `Nexo BSL v${appVersion}` : 'Настроить аккаунт')}
              </div>
            </div>
          </button>
        </aside>

        <div className="settings-v2-main">
          <header className="settings-v2-header">
            <div className="settings-v2-header-text">
              <h2 className="settings-v2-title">
                {matchingSectionIds ? `Результаты поиска: «${searchQuery.trim()}»` : currentNav.label}
              </h2>
              <p className="settings-v2-subtitle">
                {matchingSectionIds
                  ? `Найдено разделов: ${matchingSectionIds.size}`
                  : currentNav.subtitle}
              </p>
            </div>
            <button type="button" onClick={onClose} className="settings-v2-close" title="Закрыть (Esc)">
              <X size={16} />
            </button>
          </header>

          <div className="settings-v2-content">
            {matchingSectionIds ? (
              matchingSectionIds.size === 0 ? (
                <div className="settings-v2-empty">
                  <Search size={28} strokeWidth={1.5} />
                  <div>По запросу «{searchQuery.trim()}» ничего не найдено</div>
                  <button
                    type="button"
                    className="settings-v2-btn"
                    onClick={() => setSearchQuery('')}
                  >
                    Сбросить поиск
                  </button>
                </div>
              ) : (
                ALL_NAV_ITEMS.filter((item) => matchingSectionIds.has(item.id)).map((item) => (
                  <div key={item.id} className="settings-v2-search-block">
                    <div className="settings-v2-search-block-head">
                      {item.icon}
                      <span>{item.label}</span>
                    </div>
                    {renderSectionById(item.id)}
                  </div>
                ))
              )
            ) : (
              renderSectionById(activeSection)
            )}
          </div>

          <footer className="settings-v2-footer">
            <div className="settings-v2-footer-hint">
              {hasChanges ? 'Есть несохранённые изменения' : 'Все изменения сохранены'}
            </div>
            <div className="settings-v2-footer-actions">
              <button type="button" className="settings-v2-btn" onClick={onClose}>
                Отмена
              </button>
              <button
                type="button"
                className="btn-primary-sm settings-v2-save-btn"
                onClick={() => {
                  onSave(draft);
                  onClose();
                }}
              >
                <Save size={13} /> Сохранить настройки
              </button>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
};
