import { app, shell } from 'electron';
import fs from 'fs';
import https from 'https';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';

const GITHUB_REPO = 'Uleov/nexo-bsl';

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

function fetchJson(url: string, currentVersion: string): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': `Nexo-BSL/${currentVersion}`,
          Accept: 'application/vnd.github+json',
        },
        timeout: 8000,
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          fetchJson(res.headers.location, currentVersion).then(resolve, reject);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Таймаут проверки обновлений'));
    });
  });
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
    const data = await fetchJson(
      `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
      currentVersion
    );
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
    return { ...base, error: String(err) };
  }
}

function downloadFileWithRedirects(
  url: string,
  destPath: string,
  onProgress: (received: number, total: number) => void,
  redirectsLeft = 6
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (redirectsLeft <= 0) {
      reject(new Error('Слишком много перенаправлений при скачивании'));
      return;
    }
    const req = https.get(
      url,
      {
        headers: { 'User-Agent': `Nexo-BSL/${app.getVersion()}` },
        timeout: 60000,
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          downloadFileWithRedirects(res.headers.location, destPath, onProgress, redirectsLeft - 1).then(
            resolve,
            reject
          );
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`Ошибка загрузки: HTTP ${res.statusCode}`));
          return;
        }

        const total = Number(res.headers['content-length'] ?? 0);
        let received = 0;
        const fileStream = fs.createWriteStream(destPath);

        res.on('data', (chunk: Buffer) => {
          received += chunk.length;
          onProgress(received, total);
        });
        res.pipe(fileStream);
        fileStream.on('finish', () => {
          fileStream.close(() => resolve());
        });
        fileStream.on('error', (err) => {
          fs.unlink(destPath, () => undefined);
          reject(err);
        });
      }
    );
    req.on('error', (err) => {
      fs.unlink(destPath, () => undefined);
      reject(err);
    });
    req.on('timeout', () => {
      req.destroy(new Error('Превышено время ожидания загрузки обновления'));
    });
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
      // Self-replace portable exe after current process exits, then relaunch it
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

    // Launch downloaded NSIS installer via Windows ShellExecute so UI/UAC always shows
    const openErr = await shell.openPath(destPath);
    if (openErr) {
      return { ok: false, message: `Не удалось запустить установщик: ${openErr}` };
    }

    setTimeout(() => {
      app.quit();
    }, 600);

    return { ok: true, message: 'Установщик запущен, приложение перезапустится...' };
  } catch (err) {
    return { ok: false, message: `Не удалось скачать обновление: ${String(err)}` };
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
    const raw = await new Promise<unknown>((resolve, reject) => {
      const req = https.get(
        `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=15`,
        {
          headers: {
            'User-Agent': `Nexo-BSL/${currentVersion}`,
            Accept: 'application/vnd.github+json',
          },
          timeout: 8000,
        },
        (res) => {
          if (res.statusCode !== 200) {
            res.resume();
            reject(new Error(`HTTP ${res.statusCode}`));
            return;
          }
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => {
            try {
              resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
            } catch (e) {
              reject(e);
            }
          });
        }
      );
      req.on('error', reject);
      req.on('timeout', () => req.destroy(new Error('Таймаут загрузки релизов')));
    });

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
    return { currentVersion, releases: [], error: String(err) };
  }
}

export function openExternalUrl(url: string): void {
  if (/^https?:\/\//i.test(url)) {
    void shell.openExternal(url);
  }
}
