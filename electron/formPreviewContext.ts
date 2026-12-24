import crypto from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import os from 'os';
import path from 'path';
import { FormPreviewContextData } from './types';

interface FormContextModule {
  resolve: (
    formPath: string,
    formXml: string,
    io: {
      exists: (filePath: string) => Promise<boolean>;
      readBytes: (filePath: string, limit?: number) => Promise<Uint8Array | null>;
      existsMany: (paths: string[]) => Promise<boolean[]>;
      readMany: (paths: string[], limit?: number, filter?: string) => Promise<(Uint8Array | null)[]>;
      statMany: (paths: string[]) => Promise<(string | null)[]>;
      cacheGet: (directory: string, key: string) => Promise<string | null>;
      cachePut: (directory: string, key: string, text: string) => Promise<void>;
      baseConfigurations: (extensionRoot: string) => Promise<string[]>;
    },
    options?: { maxBytes?: number }
  ) => Promise<{
    baseForm?: string;
    objectMeta?: string;
    interfaceMode?: string;
    configInterfaceMode?: string;
    refMeta?: Record<string, string>;
    commonCommands?: Record<string, string>;
    commonPictures?: Record<string, { mime: string; data: string }>;
    styleItems?: Record<string, string>;
  }>;
  decodeText: (bytes: Uint8Array) => { content: string; encoding: string };
  filterText: (text: string, filter: string) => string;
  referencedCommonPictures?: (xml: string) => string[];
  pictureMime?: (name: string) => string;
}

const DIRECT_PIC_EXTS = new Set(['.png', '.svg', '.zip', '.gif', '.bmp', '.jpg', '.jpeg']);
const DISK_CACHE_DIR = path.join(os.tmpdir(), 'nexo-bsl-cache');

let cachedModule: FormContextModule | null = null;
const memoryCache = new Map<string, string>();
const directPictureCache = new Map<string, { mime: string; data: string } | null>();
const configRootCache = new Map<string, string>();
const resolvedFormCache = new Map<string, { mtimeMs: number; data: FormPreviewContextData }>();

function diskCachePath(directory: string, key: string): string {
  const hash = crypto
    .createHash('sha1')
    .update(`${path.resolve(directory).toLowerCase()}::${key}`)
    .digest('hex')
    .slice(0, 16);
  return path.join(DISK_CACHE_DIR, `fp_ctx_${hash}.json`);
}

function loadFormContextModule(): FormContextModule | null {
  if (cachedModule) return cachedModule;
  const candidates = [
    path.join(__dirname, '..', 'dist', 'form-preview', 'form-context.js'),
    path.join(__dirname, '..', 'public', 'form-preview', 'form-context.js'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        cachedModule = require(candidate) as FormContextModule;
        return cachedModule;
      } catch {
        // try next
      }
    }
  }
  return null;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fsp.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function readFileBounded(
  filePath: string,
  limit?: number,
  filter?: string,
  mod?: FormContextModule
): Promise<Uint8Array | null> {
  try {
    const st = await fsp.stat(filePath);
    if (!st.isFile()) return null;
    if (limit && limit > 0 && st.size > limit) return null;
    const buf = await fsp.readFile(filePath);
    const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    if (filter && mod) {
      const decoded = mod.decodeText(bytes);
      const filtered = mod.filterText(decoded.content, filter);
      const out = Buffer.from(filtered, 'utf8');
      return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function findConfigRoot(startPath: string): Promise<string> {
  const dirKey = path.dirname(path.resolve(startPath)).toLowerCase();
  if (configRootCache.has(dirKey)) return configRootCache.get(dirKey)!;
  let cur = path.dirname(path.resolve(startPath));
  for (let i = 0; i < 12; i++) {
    if (await fileExists(path.join(cur, 'Configuration.xml'))) {
      configRootCache.set(dirKey, cur);
      return cur;
    }
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  configRootCache.set(dirKey, '');
  return '';
}

async function fillDirectDesignerPictures(
  formXmlPath: string,
  sourcesXml: string,
  commonPictures: Record<string, { mime: string; data: string }>,
  mod: FormContextModule,
  baseSourcePath?: string
): Promise<void> {
  if (!mod.referencedCommonPictures || !mod.pictureMime) return;
  const names = mod.referencedCommonPictures(sourcesXml);
  const missing = names.filter((n) => !commonPictures[n]);
  if (missing.length === 0) return;

  const roots: string[] = [];
  const cfgRoot = await findConfigRoot(formXmlPath);
  if (cfgRoot) roots.push(cfgRoot);
  if (baseSourcePath && !roots.some((r) => r.toLowerCase() === path.resolve(baseSourcePath).toLowerCase())) {
    roots.push(path.resolve(baseSourcePath));
  }
  if (roots.length === 0) return;

  await Promise.all(
    missing.slice(0, 128).map(async (name) => {
      for (const root of roots) {
        const cacheKey = `${root.toLowerCase()}::${name.toLowerCase()}`;
        if (directPictureCache.has(cacheKey)) {
          const cached = directPictureCache.get(cacheKey);
          if (cached) {
            commonPictures[name] = cached;
            return;
          }
          continue;
        }
        const extDir = path.join(root, 'CommonPictures', name, 'Ext');
        try {
          const entries = await fsp.readdir(extDir);
          const match = entries.find((f) => {
            const low = f.toLowerCase();
            if (!low.startsWith('picture.')) return false;
            return DIRECT_PIC_EXTS.has(path.extname(low));
          });
          if (match) {
            const bytes = await readFileBounded(path.join(extDir, match), 4 * 1024 * 1024);
            const mime = mod.pictureMime!(match);
            if (bytes && mime) {
              const entry = { mime, data: Buffer.from(bytes).toString('base64') };
              directPictureCache.set(cacheKey, entry);
              commonPictures[name] = entry;
              return;
            }
          }
          directPictureCache.set(cacheKey, null);
        } catch {
          directPictureCache.set(cacheKey, null);
        }
      }
    })
  );
}

async function isNonExtensionConfigDir(dirPath: string): Promise<boolean> {
  const cfgXml = path.join(dirPath, 'Configuration.xml');
  if (!(await fileExists(cfgXml))) return false;
  try {
    const fh = await fsp.open(cfgXml, 'r');
    try {
      const buf = Buffer.alloc(4096);
      const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
      const head = buf.subarray(0, bytesRead).toString('utf8');
      return !/<ConfigurationExtensionPurpose>/i.test(head);
    } finally {
      await fh.close();
    }
  } catch {
    return false;
  }
}

export async function resolveFormPreviewContext(
  formXmlPath: string,
  baseSourcePath?: string
): Promise<FormPreviewContextData> {
  const mod = loadFormContextModule();
  if (!mod) return {};

  const normKey = `${path.resolve(formXmlPath).toLowerCase()}::${baseSourcePath ? path.resolve(baseSourcePath).toLowerCase() : ''}`;
  let mtimeMs = 0;
  let rawXml = '';
  try {
    const st = await fsp.stat(formXmlPath);
    mtimeMs = Math.floor(st.mtimeMs);
    const cachedForm = resolvedFormCache.get(normKey);
    if (cachedForm && cachedForm.mtimeMs === mtimeMs) {
      return cachedForm.data;
    }
    rawXml = await fsp.readFile(formXmlPath, 'utf8');
  } catch {
    return {};
  }

  const io = {
    exists: (p: string) => fileExists(p),
    readBytes: (p: string, limit?: number) => readFileBounded(p, limit),
    existsMany: (paths: string[]) => Promise.all(paths.map((p) => fileExists(p))),
    readMany: (paths: string[], limit?: number, filter?: string) =>
      Promise.all(paths.map((p) => readFileBounded(p, limit, filter, mod))),
    statMany: (paths: string[]) =>
      Promise.all(
        paths.map(async (p) => {
          try {
            const st = await fsp.stat(p);
            if (!st.isFile()) return null;
            return `${st.size}:${Math.floor(st.mtimeMs)}`;
          } catch {
            return null;
          }
        })
      ),
    cacheGet: async (directory: string, key: string) => {
      const k = `${path.resolve(directory).toLowerCase()}::${key}`;
      const mem = memoryCache.get(k);
      if (mem !== undefined) return mem;
      try {
        const text = await fsp.readFile(diskCachePath(directory, key), 'utf8');
        memoryCache.set(k, text);
        return text;
      } catch {
        return null;
      }
    },
    cachePut: async (directory: string, key: string, text: string) => {
      const k = `${path.resolve(directory).toLowerCase()}::${key}`;
      memoryCache.set(k, text);
      try {
        await fsp.mkdir(DISK_CACHE_DIR, { recursive: true });
        await fsp.writeFile(diskCachePath(directory, key), text, 'utf8');
      } catch {
        // non-fatal disk cache write failure
      }
    },
    baseConfigurations: async (extensionRoot: string) => {
      const out: string[] = [];
      const seen = new Set<string>();
      const pushIfValid = async (dir: string) => {
        if (!dir) return;
        const resolved = path.resolve(dir);
        const low = resolved.toLowerCase();
        if (seen.has(low)) return;
        if (await isNonExtensionConfigDir(resolved)) {
          seen.add(low);
          out.push(resolved);
        }
      };
      if (baseSourcePath) await pushIfValid(baseSourcePath);
      const parent = path.dirname(extensionRoot);
      await pushIfValid(parent);
      await pushIfValid(path.join(parent, 'src'));
      await pushIfValid(path.join(parent, 'cf'));
      await pushIfValid(path.join(path.dirname(parent), 'src'));
      await pushIfValid(path.join(path.dirname(parent), 'cf'));
      return out;
    },
  };

  try {
    const ctx = await mod.resolve(formXmlPath, rawXml, io, { maxBytes: 32 * 1024 * 1024 });
    const commonPictures = ctx.commonPictures ? { ...ctx.commonPictures } : {};
    const commonCommands = ctx.commonCommands || {};
    const picSources = [rawXml, ctx.baseForm || '', ...Object.values(commonCommands)].join('\n');
    await fillDirectDesignerPictures(formXmlPath, picSources, commonPictures, mod, baseSourcePath);
    const data: FormPreviewContextData = {
      objectMetaXml: ctx.objectMeta || '',
      baseFormXml: ctx.baseForm || '',
      interfaceMode: ctx.interfaceMode || '',
      configInterfaceMode: ctx.configInterfaceMode || '',
      styleItems: ctx.styleItems || {},
      commonCommands,
      commonPictures,
      refMeta: ctx.refMeta || {},
    };
    if (resolvedFormCache.size > 60) {
      const oldest = resolvedFormCache.keys().next().value;
      if (oldest) resolvedFormCache.delete(oldest);
    }
    resolvedFormCache.set(normKey, { mtimeMs, data });
    return data;
  } catch {
    return {};
  }
}
