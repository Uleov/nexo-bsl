import fs from 'fs';
import os from 'os';
import path from 'path';
import { app } from 'electron';

const MAX_LOG_BYTES = 5 * 1024 * 1024; // 5 MB

let cachedLogPath: string | null = null;

export function getLogFilePath(): string {
  if (cachedLogPath) return cachedLogPath;
  const dir = path.join(app.getPath('userData'), 'logs');
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    // ignore
  }
  cachedLogPath = path.join(dir, 'nexo-bsl.log');
  return cachedLogPath;
}

export function maskSensitiveArgs(args: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    out.push(a);
    if (/^\/P$/i.test(a) && i + 1 < args.length) {
      out.push('***');
      i++;
    } else if (/^--password=/i.test(a)) {
      out[out.length - 1] = '--password=***';
    }
  }
  return out;
}

function formatLocalTimestamp(d = new Date()): string {
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  const offsetMin = -d.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const absMin = Math.abs(offsetMin);
  const tz = `${sign}${pad(Math.floor(absMin / 60))}:${pad(absMin % 60)}`;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)} ${tz}`;
}

export function buildDiagnosticHeader(appVersion: string, extraContext?: Record<string, unknown>): string {
  const totalGb = (os.totalmem() / 1024 ** 3).toFixed(1);
  const freeGb = (os.freemem() / 1024 ** 3).toFixed(1);
  const lines = [
    '============================================================',
    `Nexo BSL Diagnostic Log`,
    `Exported at: ${formatLocalTimestamp()}`,
    `App version: ${appVersion}`,
    `Electron: ${process.versions.electron} | Node: ${process.versions.node} | Chrome: ${process.versions.chrome}`,
    `OS: ${os.type()} ${os.release()} (${process.platform} ${process.arch})`,
    `CPU: ${os.cpus()[0]?.model || 'unknown'} (${os.cpus().length} cores) | RAM: ${freeGb} GB free / ${totalGb} GB total`,
  ];
  if (extraContext && Object.keys(extraContext).length > 0) {
    lines.push('--- Context ---');
    lines.push(JSON.stringify(extraContext, null, 2));
  }
  lines.push('============================================================');
  return lines.join('\n') + '\n\n';
}

export function writeAppLog(level: 'INFO' | 'WARN' | 'ERROR', source: string, message: string): void {
  try {
    const logPath = getLogFilePath();
    if (fs.existsSync(logPath)) {
      const st = fs.statSync(logPath);
      if (st.size > MAX_LOG_BYTES) {
        const bakPath = `${logPath}.old`;
        try {
          if (fs.existsSync(bakPath)) fs.unlinkSync(bakPath);
          fs.renameSync(logPath, bakPath);
        } catch {
          // ignore rotation failure
        }
      }
    }
    const ts = formatLocalTimestamp();
    const cleanMsg = String(message ?? '').replace(/\r\n/g, '\n').trimEnd();
    const line = `[${ts}] [${level}] [${source}] ${cleanMsg}\n`;
    fs.appendFileSync(logPath, line, 'utf8');
  } catch {
    // never crash on logging
  }
}
