import { app, net, session, shell } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { ProxySettings } from './types';

const GITHUB_REPO = 'Uleov/nexo-bsl';

export const DEFAULT_PROXY_SETTINGS: ProxySettings = {
  mode: 'system',
  protocol: 'http',
  host: '',
  port: '',
  username: '',
  password: '',
};

let activeProxySettings: ProxySettings = { ...DEFAULT_PROXY_SETTINGS };

export function getProxySettingsFilePath(): string {
  return path.join(app.getPath('userData'), 'proxy-settings.json');
}

export function normalizeProxySettings(raw?: Partial<ProxySettings> | null): ProxySettings {
  const mode = raw?.mode === 'manual' || raw?.mode === 'none' ? raw.mode : 'system';
  const protocol = raw?.protocol === 'https' || raw?.protocol === 'socks5' ? raw.protocol : 'http';
  const host = String(raw?.host ?? '').trim().replace(/^[a-z0-9+.-]+:\/\//i, '').replace(/\/.*$/, '');
  const port = String(raw?.port ?? '').trim().replace(/[^0-9]/g, '');
  const username = String(raw?.username ?? '').trim();
  const password = String(raw?.password ?? '');
  return { mode, protocol, host, port, username, password };
}

export function getActiveProxyAuth(): { username: string; password: string } | null {
  if (activeProxySettings.mode !== 'manual') return null;
  if (!activeProxySettings.username) return null;
  return {
    username: activeProxySettings.username,
    password: activeProxySettings.password,
  };
}

export function buildElectronProxyConfig(proxy: ProxySettings): Electron.ProxyConfig {
  if (proxy.mode === 'none') {
    return { mode: 'direct' };
  }
  if (proxy.mode === 'manual' && proxy.host) {
    const scheme = proxy.protocol === 'socks5' ? 'socks5' : proxy.protocol === 'https' ? 'https' : 'http';
    const hostPort = proxy.port ? `${proxy.host}:${proxy.port}` : proxy.host;
    return {
      mode: 'fixed_servers',
      proxyRules: `${scheme}://${hostPort}`,
      proxyBypassRules: '<local>;localhost;127.0.0.1;::1',
    };
  }
  return { mode: 'system' };
}

export async function applyProxySettings(
  raw?: Partial<ProxySettings> | null,
  persist = true
): Promise<{ ok: boolean; proxy: ProxySettings; message?: string }> {
  const normalized = normalizeProxySettings(raw);
  activeProxySettings = normalized;
  if (persist) {
    try {
      const filePath = getProxySettingsFilePath();
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(normalized, null, 2), 'utf8');
    } catch {
      // ignore persistence failure
    }
  }
  try {
    const cfg = buildElectronProxyConfig(normalized);
    await session.defaultSession.setProxy(cfg);
    return { ok: true, proxy: normalized };
  } catch (err) {
    return { ok: false, proxy: normalized, message: String(err) };
  }
}

export async function loadAndApplySavedProxySettings(): Promise<ProxySettings> {
  try {
    const filePath = getProxySettingsFilePath();
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<ProxySettings>;
      const res = await applyProxySettings(parsed, false);
      return res.proxy;
    }
  } catch {
    // ignore corrupted file
  }
  const res = await applyProxySettings(DEFAULT_PROXY_SETTINGS, false);
  return res.proxy;
}

export interface AppUpdateInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseTitle: string;
  releaseNotes: string;
  releaseUrl: string;
  downloadUrl: string | null;
  assetName: string | null;
  assetSize: number;
  error?: string;
}

function parseSemver(ver: string): [number, number, number] {
  const clean = ver.trim().replace(/^v/i, '').split('-')[0];
  const parts = clean.split('.').map((n) => parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function isNewerVersion(latest: string, current: string): boolean {
  const a = parseSemver(latest);
  const b = parseSemver(current);
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

function formatNetworkError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/ERR_PROXY_CONNECTION_FAILED/i.test(raw)) {
    return 'Не удалось подключиться к прокси-серверу. Проверьте адрес, порт и протокол в настройках прокси.';
  }
  if (/ERR_TUNNEL_CONNECTION_FAILED/i.test(raw)) {
    return 'Прокси-сервер отклонил HTTPS-туннель (ERR_TUNNEL_CONNECTION_FAILED). Проверьте логин/пароль или права прокси.';
  }
  if (/ERR_PROXY_AUTH_UNSUPPORTED|HTTP 407/i.test(raw)) {
    return 'Требуется авторизация на прокси-сервере (HTTP 407). Проверьте логин и пароль в настройках прокси.';
  }
  if (/ERR_NAME_NOT_RESOLVED/i.test(raw)) {
    return 'Не удалось разрешить адрес сервера (ERR_NAME_NOT_RESOLVED). Проверьте интернет или настройки прокси.';
  }
  if (/ERR_CONNECTION_TIMED_OUT|ERR_TIMED_OUT/i.test(raw)) {
    return 'Превышено время ожидания соединения. Проверьте доступность сети или настройки прокси.';
  }
  return raw;
}

function fetchJson(
  url: string,
  currentVersion: string,
  timeoutMs = 12000,
  authOverride?: { username: string; password: string } | null
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };

    const req = net.request({
      method: 'GET',
      url,
      redirect: 'follow',
      useSessionCookies: false,
    });
    req.setHeader('User-Agent', `Nexo-BSL/${currentVersion}`);
    req.setHeader('Accept', 'application/vnd.github+json');

    const timer = setTimeout(() => {
      try {
        req.abort();
      } catch {
        // ignore
      }
      done(() => reject(new Error('Таймаут проверки обновлений')));
    }, timeoutMs);

    let authAttempts = 0;
    req.on('login', (_authInfo, callback) => {
      const creds = authOverride !== undefined ? authOverride : getActiveProxyAuth();
      if (creds && authAttempts === 0) {
        authAttempts++;
        callback(creds.username, creds.password);
      } else {
        callback();
      }
    });

    req.on('response', (res) => {
      const status = res.statusCode ?? 0;
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => {
        if (status !== 200) {
          done(() => reject(new Error(`HTTP ${status}`)));
          return;
        }
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          done(() => resolve(parsed));
        } catch (e) {
          done(() => reject(e));
        }
      });
      res.on('error', (err: Error) => done(() => reject(err)));
    });

    req.on('error', (err: Error) => {
      done(() => reject(err));
    });

    req.end();
  });
}

export async function testProxyConnection(
  candidate?: Partial<ProxySettings> | null
): Promise<{ ok: boolean; message: string }> {
  const prev = { ...activeProxySettings };
  const normalized = normalizeProxySettings(candidate);
  if (normalized.mode === 'manual' && !normalized.host) {
    return { ok: false, message: 'Укажите адрес прокси-сервера.' };
  }
  try {
    await applyProxySettings(normalized, false);
    const auth = normalized.mode === 'manual' && normalized.username
      ? { username: normalized.username, password: normalized.password }
      : null;
    const data = (await fetchJson(
      `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
      app.getVersion(),
      10000,
      auth
    )) as Record<string, unknown>;
    const tag = String(data?.tag_name ?? '').trim();
    return {
      ok: true,
      message: tag
        ? `Соединение успешно установлено (последний релиз: ${tag}).`
        : 'Соединение с сервером обновлений успешно установлено.',
    };
  } catch (err) {
    return { ok: false, message: formatNetworkError(err) };
  } finally {
    await applyProxySettings(prev, false);
  }
}

export async function checkForAppUpdate(): Promise<AppUpdateInfo> {
  const currentVersion = app.getVersion();
  const base: AppUpdateInfo = {
    hasUpdate: false,
    currentVersion,
    latestVersion: currentVersion,
    releaseTitle: '',
    releaseNotes: '',
    releaseUrl: `https://github.com/${GITHUB_REPO}/releases`,
    downloadUrl: null,
    assetName: null,
    assetSize: 0,
  };

  try {
    const data = (await fetchJson(
      `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
      currentVersion
    )) as Record<string, unknown>;
    const tag = String(data.tag_name ?? '').trim();
    if (!tag) return base;

    const latestVersion = tag.replace(/^v/i, '');
    const assets = Array.isArray(data.assets) ? (data.assets as Record<string, unknown>[]) : [];
    const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_FILE);
    const preferredPattern = isPortable ? /portable.*\.exe$/i : /setup.*\.exe$/i;
    const setupAsset =
      assets.find((a) => preferredPattern.test(String(a.name ?? ''))) ??
      assets.find((a) => /setup.*\.exe$/i.test(String(a.name ?? ''))) ??
      assets.find((a) => /\.exe$/i.test(String(a.name ?? '')));

    return {
      hasUpdate: isNewerVersion(latestVersion, currentVersion),
      currentVersion,
      latestVersion,
      releaseTitle: String(data.name ?? `Nexo BSL v${latestVersion}`),
      releaseNotes: String(data.body ?? ''),
      releaseUrl: String(data.html_url ?? base.releaseUrl),
      downloadUrl: setupAsset ? String(setupAsset.browser_download_url ?? '') : null,
      assetName: setupAsset ? String(setupAsset.name ?? '') : null,
      assetSize: setupAsset ? Number(setupAsset.size ?? 0) : 0,
    };
  } catch (err) {
    return { ...base, error: formatNetworkError(err) };
  }
}

function downloadFileWithRedirects(
  url: string,
  destPath: string,
  onProgress: (received: number, total: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let fileStream: fs.WriteStream | null = null;
    const cleanup = () => {
      if (fileStream) {
        try {
          fileStream.destroy();
        } catch {
          // ignore
        }
        fileStream = null;
      }
      fs.unlink(destPath, () => undefined);
    };
    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(idleTimer);
      fn();
    };

    const req = net.request({
      method: 'GET',
      url,
      redirect: 'follow',
      useSessionCookies: false,
    });
    req.setHeader('User-Agent', `Nexo-BSL/${app.getVersion()}`);

    let idleTimer = setTimeout(() => {
      try {
        req.abort();
      } catch {
        // ignore
      }
      cleanup();
      done(() => reject(new Error('Превышено время ожидания загрузки обновления')));
    }, 60000);

    const resetIdle = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        try {
          req.abort();
        } catch {
          // ignore
        }
        cleanup();
        done(() => reject(new Error('Превышено время ожидания загрузки обновления')));
      }, 60000);
    };

    let authAttempts = 0;
    req.on('login', (_authInfo, callback) => {
      const creds = getActiveProxyAuth();
      if (creds && authAttempts === 0) {
        authAttempts++;
        callback(creds.username, creds.password);
      } else {
        callback();
      }
    });

    req.on('response', (res) => {
      resetIdle();
      const status = res.statusCode ?? 0;
      if (status !== 200) {
        done(() => reject(new Error(`Ошибка загрузки: HTTP ${status}`)));
        return;
      }

      const rawLen = res.headers['content-length'];
      const total = Number(Array.isArray(rawLen) ? rawLen[0] : rawLen ?? 0);
      let received = 0;
      fileStream = fs.createWriteStream(destPath);

      fileStream.on('error', (err) => {
        cleanup();
        done(() => reject(err));
      });

      res.on('data', (chunk: Buffer) => {
        resetIdle();
        received += chunk.length;
        onProgress(received, total);
        if (fileStream && !fileStream.destroyed) {
          fileStream.write(chunk);
        }
      });

      res.on('end', () => {
        if (!fileStream) {
          done(() => resolve());
          return;
        }
        const stream = fileStream;
        fileStream = null;
        stream.end(() => done(() => resolve()));
      });

      res.on('error', (err: Error) => {
        cleanup();
        done(() => reject(err));
      });
    });

    req.on('error', (err: Error) => {
      cleanup();
      done(() => reject(err));
    });

    req.end();
  });
}

export async function downloadAndInstallUpdate(
  downloadUrl: string,
  assetName: string,
  onProgress: (payload: { percent: number; receivedBytes: number; totalBytes: number }) => void
): Promise<{ ok: boolean; message: string }> {
  try {
    const safeName = assetName.replace(/[^a-zA-Z0-9._-]/g, '_') || 'Nexo_BSL_Update.exe';
    const destPath = path.join(os.tmpdir(), safeName);
    if (fs.existsSync(destPath)) {
      fs.unlinkSync(destPath);
    }

    let lastEmit = 0;
    await downloadFileWithRedirects(downloadUrl, destPath, (received, total) => {
      const now = Date.now();
      if (now - lastEmit >= 120 || (total > 0 && received >= total)) {
        lastEmit = now;
        const percent = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;
        onProgress({ percent, receivedBytes: received, totalBytes: total });
      }
    });

    onProgress({ percent: 100, receivedBytes: 1, totalBytes: 1 });

    const portableExe = process.env.PORTABLE_EXECUTABLE_FILE;
    if (portableExe && fs.existsSync(portableExe) && /portable/i.test(safeName)) {
      const batPath = path.join(os.tmpdir(), `nexo_portable_update_${Date.now()}.cmd`);
      const batContent = [
        '@echo off',
        'chcp 65001 > nul',
        'set "SRC=' + destPath + '"',
        'set "DST=' + portableExe + '"',
        'for /L %%i in (1,1,15) do (',
        '  ping 127.0.0.1 -n 2 > nul',
        '  copy /Y "%SRC%" "%DST%" > nul 2>&1',
        '  if not errorlevel 1 goto launched',
        ')',
        ':launched',
        'del /F /Q "%SRC%" > nul 2>&1',
        'start "" "%DST%"',
        'del /F /Q "%~f0" > nul 2>&1',
      ].join('\r\n');
      fs.writeFileSync(batPath, batContent, 'utf8');
      const child = spawn('cmd.exe', ['/c', batPath], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();

      setTimeout(() => {
        app.quit();
      }, 400);

      return { ok: true, message: 'Обновление портативной версии, приложение перезапустится...' };
    }

    const openErr = await shell.openPath(destPath);
    if (openErr) {
      return { ok: false, message: `Не удалось запустить установщик: ${openErr}` };
    }

    setTimeout(() => {
      app.quit();
    }, 600);

    return { ok: true, message: 'Установщик запущен, приложение перезапустится...' };
  } catch (err) {
    return { ok: false, message: `Не удалось скачать обновление: ${formatNetworkError(err)}` };
  }
}

export interface AppReleaseEntry {
  version: string;
  tag: string;
  title: string;
  body: string;
  publishedAt: string;
  htmlUrl: string;
  downloadUrl: string | null;
  assetName: string | null;
  assetSize: number;
  isNewer: boolean;
  isCurrent: boolean;
}

export function getAppVersion(): string {
  return app.getVersion();
}

export async function listAppReleases(): Promise<{
  currentVersion: string;
  releases: AppReleaseEntry[];
  error?: string;
}> {
  const currentVersion = app.getVersion();
  try {
    const raw = await fetchJson(
      `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=15`,
      currentVersion
    );

    const arr = Array.isArray(raw) ? (raw as Record<string, unknown>[]) : [];
    const curNorm = parseSemver(currentVersion).join('.');
    const releases: AppReleaseEntry[] = arr
      .filter((r) => !r.draft)
      .map((r) => {
        const tag = String(r.tag_name ?? '').trim();
        const version = tag.replace(/^v/i, '');
        const assets = Array.isArray(r.assets) ? (r.assets as Record<string, unknown>[]) : [];
        const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_FILE);
        const preferredPattern = isPortable ? /portable.*\.exe$/i : /setup.*\.exe$/i;
        const setupAsset =
          assets.find((a) => preferredPattern.test(String(a.name ?? ''))) ??
          assets.find((a) => /setup.*\.exe$/i.test(String(a.name ?? ''))) ??
          assets.find((a) => /\.exe$/i.test(String(a.name ?? '')));
        return {
          version,
          tag,
          title: String(r.name ?? `Nexo BSL v${version}`),
          body: String(r.body ?? ''),
          publishedAt: String(r.published_at ?? ''),
          htmlUrl: String(r.html_url ?? `https://github.com/${GITHUB_REPO}/releases`),
          downloadUrl: setupAsset ? String(setupAsset.browser_download_url ?? '') : null,
          assetName: setupAsset ? String(setupAsset.name ?? '') : null,
          assetSize: setupAsset ? Number(setupAsset.size ?? 0) : 0,
          isNewer: isNewerVersion(version, currentVersion),
          isCurrent: parseSemver(version).join('.') === curNorm,
        };
      });

    return { currentVersion, releases };
  } catch (err) {
    return { currentVersion, releases: [], error: formatNetworkError(err) };
  }
}

export function openExternalUrl(url: string): void {
  if (/^https?:\/\//i.test(url)) {
    void shell.openExternal(url);
  }
}
